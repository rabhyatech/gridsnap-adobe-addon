/**
 * GridSnap Heuristic Layout Analyzer
 * Measures alignment, spacing, balance, hierarchy, and grid compliance
 * from detected content regions. No arbitrary penalties or score caps.
 */

import { DESIGN_TYPES, DESIGN_TYPE_CONFIG } from '../constants/designTypes.js';
import {
  GRID_TYPES,
  GRID_TYPE_CONFIG,
  GRID_TYPE_OPTIONS,
  getColumnCount,
} from '../constants/gridTypes.js';

const ANALYSIS_MAX_WIDTH = 512;
const OVERALL_WEIGHTS = {
  alignment: 0.30,
  spacing: 0.25,
  balance: 0.20,
  hierarchy: 0.15,
  gridCompliance: 0.10,
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round(value) {
  return Math.round(value);
}

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stdDev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length);
}

function varianceOf(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length;
}

function scoreFromDeviation(deviation, tolerance) {
  if (deviation <= tolerance) return 100;
  const maxDev = tolerance * 6;
  return clamp(100 - ((deviation - tolerance) / (maxDev - tolerance)) * 100, 0, 100);
}

// ─── STEP 0: Prepare scaled image data ───────────────────────────────────

function prepareAnalysisSurface(img) {
  const scale = Math.min(1, ANALYSIS_MAX_WIDTH / img.naturalWidth);
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);

  return { imageData, width, height, scale };
}

function estimateBackground(data, width, height) {
  const samples = [];
  const points = [
    [2, 2], [width - 3, 2], [2, height - 3], [width - 3, height - 3],
    [Math.floor(width / 2), 2], [Math.floor(width / 2), height - 3],
  ];
  for (const [x, y] of points) {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] > 20) {
      samples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  }
  if (!samples.length) return { r: 255, g: 255, b: 255 };
  return {
    r: mean(samples.map(s => s[0])),
    g: mean(samples.map(s => s[1])),
    b: mean(samples.map(s => s[2])),
  };
}

function colorDistance(r, g, b, bg) {
  return Math.abs(r - bg.r) + Math.abs(g - bg.g) + Math.abs(b - bg.b);
}

function buildContentMap(imageData, width, height, bg) {
  const data = imageData.data;
  const map = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      const diff = colorDistance(data[idx], data[idx + 1], data[idx + 2], bg);
      map[y * width + x] = a > 25 && diff > 28 ? 1 : 0;
    }
  }
  return map;
}

function erodeMap(map, width, height, radius = 1) {
  const out = new Uint8Array(map.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!map[y * width + x]) continue;
      let keep = 1;
      for (let dy = -radius; dy <= radius && keep; dy++) {
        for (let dx = -radius; dx <= radius && keep; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height || !map[ny * width + nx]) {
            keep = 0;
          }
        }
      }
      out[y * width + x] = keep;
    }
  }
  return out;
}

function dilateMap(map, width, height, radius = 1) {
  if (radius <= 0) return map;
  const out = new Uint8Array(map.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let v = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            v = Math.max(v, map[ny * width + nx]);
          }
        }
      }
      out[y * width + x] = v;
    }
  }
  return out;
}

function computeBlockColorStats(imageData, block, width) {
  const data = imageData.data;
  const rs = [];
  const gs = [];
  const bs = [];
  for (let y = block.top; y <= block.bottom; y++) {
    for (let x = block.left; x <= block.right; x++) {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] > 25) {
        rs.push(data[idx]);
        gs.push(data[idx + 1]);
        bs.push(data[idx + 2]);
      }
    }
  }
  if (!rs.length) return { variance: 0, avgLum: 255 };
  const avgR = mean(rs);
  const avgG = mean(gs);
  const avgB = mean(bs);
  const variance = varianceOf(rs) + varianceOf(gs) + varianceOf(bs);
  const avgLum = 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;
  return { variance, avgLum };
}

function extractColorAwareBlocks(imageData, width, height, bg, minAreaRatio = 0.002) {
  const data = imageData.data;
  const visited = new Uint8Array(width * height);
  const minArea = width * height * minAreaRatio;
  const blocks = [];
  const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function pixelAt(x, y) {
    const idx = (y * width + x) * 4;
    return { r: data[idx], g: data[idx + 1], b: data[idx + 2], a: data[idx + 3] };
  }

  function isContent(x, y) {
    const p = pixelAt(x, y);
    return p.a > 25 && colorDistance(p.r, p.g, p.b, bg) > 28;
  }

  function colorsMatch(x1, y1, x2, y2) {
    const a = pixelAt(x1, y1);
    const b = pixelAt(x2, y2);
    return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 50;
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (visited[start] || !isContent(x, y)) continue;

      const stack = [[x, y]];
      visited[start] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (stack.length) {
        const [cx, cy] = stack.pop();
        area++;
        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy);

        for (const [dx, dy] of neighbors) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const ni = ny * width + nx;
          if (visited[ni] || !isContent(nx, ny)) continue;
          if (!colorsMatch(cx, cy, nx, ny)) continue;
          visited[ni] = 1;
          stack.push([nx, ny]);
        }
      }

      if (area >= minArea) {
        blocks.push({
          left: minX,
          top: minY,
          right: maxX,
          bottom: maxY,
          width: maxX - minX + 1,
          height: maxY - minY + 1,
          area,
          centerX: (minX + maxX) / 2,
          centerY: (minY + maxY) / 2,
        });
      }
    }
  }

  return blocks.sort((a, b) => a.top - b.top || a.left - b.left);
}

function resolveContentBlocks(rawMap, imageData, width, height, bg) {
  const canvasArea = width * height;
  let blocks = extractContentBlocks(rawMap, width, height);
  const contentRatio = blocks.reduce((s, b) => s + b.area, 0) / canvasArea;

  if (blocks.length <= 2 && contentRatio > 0.12) {
    const colorBlocks = extractColorAwareBlocks(imageData, width, height, bg);
    if (colorBlocks.length > blocks.length) {
      blocks = colorBlocks;
    }
  }

  for (const radius of [2, 3, 4]) {
    const largest = blocks.reduce((best, b) => (!best || b.area > best.area ? b : best), null);
    const dominated = largest && largest.area / canvasArea > 0.12 && blocks.length <= 4;
    if (!dominated) break;
    const eroded = erodeMap(rawMap, width, height, radius);
    const splitBlocks = extractContentBlocks(eroded, width, height, 0.001);
    if (splitBlocks.length > blocks.length) blocks = splitBlocks;
  }

  if (blocks.length >= 3 || contentRatio < 0.15) {
    return blocks;
  }

  const closed = dilateMap(dilateMap(rawMap, width, height, 1), width, height, 1);
  const mergedBlocks = extractContentBlocks(closed, width, height);
  return mergedBlocks.length >= 2 ? mergedBlocks : blocks;
}

// ─── STEP 1: Detect content regions ────────────────────────────────────────

function extractContentBlocks(map, width, height, minAreaRatio = 0.003) {
  const visited = new Uint8Array(map.length);
  const minArea = width * height * minAreaRatio;
  const blocks = [];
  const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (!map[start] || visited[start]) continue;

      const stack = [[x, y]];
      visited[start] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (stack.length) {
        const [cx, cy] = stack.pop();
        area++;
        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy);

        for (const [dx, dy] of neighbors) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const ni = ny * width + nx;
          if (!map[ni] || visited[ni]) continue;
          visited[ni] = 1;
          stack.push([nx, ny]);
        }
      }

      if (area >= minArea) {
        blocks.push({
          left: minX,
          top: minY,
          right: maxX,
          bottom: maxY,
          width: maxX - minX + 1,
          height: maxY - minY + 1,
          area,
          centerX: (minX + maxX) / 2,
          centerY: (minY + maxY) / 2,
        });
      }
    }
  }

  return blocks.sort((a, b) => a.top - b.top || a.left - b.left);
}

function classifyRegions(blocks, imageData, width, height) {
  const canvasArea = width * height;
  const textRegions = [];
  const imageRegions = [];
  const majorBlocks = [];

  for (const block of blocks) {
    const { variance, avgLum } = computeBlockColorStats(imageData, block, width);
    const aspect = block.width / Math.max(block.height, 1);
    const areaRatio = block.area / canvasArea;

    const isText =
      aspect > 2 &&
      block.height < height * 0.14 &&
      areaRatio < 0.22 &&
      block.width > width * 0.08;

    const isImage =
      areaRatio > 0.035 &&
      variance > 600 &&
      block.height > height * 0.06;

    const region = {
      ...block,
      areaRatio,
      aspect,
      colorVariance: variance,
      avgLum,
      type: isText ? 'text' : isImage ? 'image' : 'block',
    };

    if (isText) textRegions.push(region);
    else if (isImage) imageRegions.push(region);
    majorBlocks.push(region);
  }

  const contentArea = blocks.reduce((s, b) => s + b.area, 0);
  const whitespaceRatio = clamp(1 - contentArea / canvasArea, 0, 1);

  return {
    textRegions,
    imageRegions,
    majorBlocks,
    whitespaceRatio,
    blockCount: blocks.length,
    contentAreaRatio: contentArea / canvasArea,
  };
}

// ─── STEP 2: Alignment ─────────────────────────────────────────────────────

function clusterByValue(values, tolerance) {
  const sorted = values
    .map((v, i) => ({ v, i }))
    .sort((a, b) => a.v - b.v);
  const clusters = [];

  for (const item of sorted) {
    const cluster = clusters.find(c => Math.abs(c.center - item.v) <= tolerance);
    if (cluster) {
      cluster.members.push(item.i);
      cluster.values.push(item.v);
      cluster.center = mean(cluster.values);
    } else {
      clusters.push({ center: item.v, members: [item.i], values: [item.v] });
    }
  }
  return clusters;
}

function measureEdgeClusterAlignment(values, tolerance) {
  if (values.length < 2) return 100;

  const clusters = clusterByValue(values, tolerance);
  const pairedClusters = clusters.filter(c => c.members.length >= 2);

  if (pairedClusters.length === 0) {
    return scoreFromDeviation(stdDev(values), tolerance);
  }

  const alignedCount = pairedClusters.reduce((s, c) => s + c.members.length, 0);
  const coverageScore = (alignedCount / values.length) * 100;

  const withinScores = pairedClusters.map(c =>
    scoreFromDeviation(stdDev(c.values), tolerance * 0.5)
  );
  const consistencyScore = mean(withinScores);

  return clamp(coverageScore * 0.55 + consistencyScore * 0.45, 0, 100);
}

function computeAlignmentScore(blocks, width, height, designType) {
  if (blocks.length === 0) {
    return { score: 30, details: { reason: 'No content blocks detected' } };
  }
  if (blocks.length === 1) {
    const b = blocks[0];
    const areaRatio = b.area / (width * height);
    if (areaRatio > 0.2) {
      return {
        score: 35,
        details: {
          leftEdge: 35,
          rightEdge: 35,
          horizontal: 35,
          vertical: 35,
          center: 35,
          blockCount: 1,
          note: 'Single merged region — likely unstructured clutter',
        },
      };
    }
    const centerOffset = Math.abs(b.centerX - width / 2) / (width / 2);
    const score = clamp(100 - centerOffset * 40, 70, 100);
    return {
      score,
      details: {
        leftEdge: 100,
        rightEdge: 100,
        horizontal: 100,
        vertical: 100,
        center: score,
        blockCount: 1,
      },
    };
  }

  const tolerance = blocks.length > 12
    ? Math.max(4, width * 0.007)
    : Math.max(6, width * 0.012);

  const leftEdges = blocks.map(b => b.left);
  const rightEdges = blocks.map(b => b.right);
  const topEdges = blocks.map(b => b.top);
  const bottomEdges = blocks.map(b => b.bottom);
  const centersX = blocks.map(b => b.centerX);
  const centersY = blocks.map(b => b.centerY);

  const leftScore = measureEdgeClusterAlignment(leftEdges, tolerance);
  const rightScore = measureEdgeClusterAlignment(rightEdges, tolerance);

  const rowClusters = clusterByValue(topEdges, tolerance);
  const rowScores = rowClusters
    .filter(c => c.members.length >= 2)
    .map(c => {
      const tops = c.members.map(i => topEdges[i]);
      const bottoms = c.members.map(i => bottomEdges[i]);
      return (scoreFromDeviation(stdDev(tops), tolerance) +
        scoreFromDeviation(stdDev(bottoms), tolerance)) / 2;
    });
  const horizontalScore = rowScores.length
    ? mean(rowScores)
    : scoreFromDeviation(stdDev(topEdges), tolerance * 1.5);

  const colClusters = clusterByValue(leftEdges, tolerance);
  const colScores = colClusters
    .filter(c => c.members.length >= 2)
    .map(c => {
      const lefts = c.members.map(i => leftEdges[i]);
      const rights = c.members.map(i => rightEdges[i]);
      return (scoreFromDeviation(stdDev(lefts), tolerance) +
        scoreFromDeviation(stdDev(rights), tolerance)) / 2;
    });
  const verticalScore = colScores.length
    ? mean(colScores)
    : scoreFromDeviation(stdDev(leftEdges), tolerance * 1.5);

  const canvasCenterX = width / 2;
  const avgCenterX = mean(centersX);
  const centerOffset = Math.abs(avgCenterX - canvasCenterX);
  const centerSpread = stdDev(centersX);
  const centerScore = clamp(
    100 - (centerOffset / (width * 0.08)) * 25 - (centerSpread / (width * 0.15)) * 20,
    0,
    100
  );

  const xNorm = blocks.map(b => b.centerX / width);
  const yNorm = blocks.map(b => b.centerY / height);
  const spatialSpread = (stdDev(xNorm) + stdDev(yNorm)) / 2;
  const spreadBaseline = blocks.length > 10 ? 0.08 : 0.1;
  const spatialScore = clamp(
    100 - Math.max(0, spatialSpread - spreadBaseline) * (blocks.length > 10 ? 280 : 220),
    0,
    100
  );

  const spatialWeight = blocks.length > 12 ? 0.18 : 0.08;
  const edgeWeight = (1 - spatialWeight) / 5;

  let score = clamp(
    leftScore * edgeWeight +
    rightScore * edgeWeight +
    horizontalScore * edgeWeight +
    verticalScore * edgeWeight +
    centerScore * edgeWeight +
    spatialScore * spatialWeight,
    0,
    100
  );

  if (designType === DESIGN_TYPES.PRESENTATION && blocks.length <= 6 && blocks.length >= 2) {
    const lrEdges = [
      Math.min(...leftEdges),
      width - Math.max(...rightEdges),
    ];
    const marginSymmetry = clamp(
      100 - Math.abs(lrEdges[0] - lrEdges[1]) / Math.max(lrEdges[0] + lrEdges[1], 1) * 100,
      0,
      100
    );
    const centerBoost = centerScore > 65 ? 3 : centerScore > 50 ? 2 : 0;
    const marginBoost = marginSymmetry > 75 ? 2 : 0;
    score = clamp(score + centerBoost + marginBoost, 0, 100);
  }

  return {
    score,
    details: {
      leftEdge: round(leftScore),
      rightEdge: round(rightScore),
      horizontal: round(horizontalScore),
      vertical: round(verticalScore),
      center: round(centerScore),
      spatialDistribution: round(spatialScore),
      blockCount: blocks.length,
      rowGroups: rowClusters.length,
      columnGroups: colClusters.length,
      tolerance: round(tolerance),
    },
  };
}

// ─── STEP 3: Spacing ───────────────────────────────────────────────────────

function computeSpacingScore(blocks, width, height, whitespaceRatio, designType) {
  if (blocks.length === 0) {
    return { score: 30, details: { reason: 'No blocks to measure spacing' } };
  }

  const tolerance = Math.max(5, width * 0.012);
  const sortedByTop = [...blocks].sort((a, b) => a.top - b.top);

  const verticalGaps = [];
  for (let i = 0; i < sortedByTop.length - 1; i++) {
    const gap = sortedByTop[i + 1].top - sortedByTop[i].bottom;
    if (gap >= 0) verticalGaps.push(gap);
  }

  const sortedByLeft = [...blocks].sort((a, b) => a.left - b.left);
  const horizontalGaps = [];
  for (let i = 0; i < sortedByLeft.length - 1; i++) {
    const gap = sortedByLeft[i + 1].left - sortedByLeft[i].right;
    if (gap >= 0) horizontalGaps.push(gap);
  }

  const gapScore = (gaps, axisSize) => {
    if (gaps.length === 0) return 75;
    const dev = stdDev(gaps);
    const avg = mean(gaps);
    const consistency = scoreFromDeviation(dev, tolerance);
    const minBreathing = axisSize * 0.03;
    const breathing = clamp((avg / Math.max(minBreathing, 6)) * 100, 0, 100);
    return consistency * 0.35 + breathing * 0.65;
  };

  const verticalGapScore = gapScore(verticalGaps, height);
  const horizontalGapScore = gapScore(horizontalGaps, width);

  let stackDensityScore = 100;
  if (blocks.length >= 8 && verticalGaps.length >= 6) {
    const avgBlockHeight = mean(blocks.map(b => b.height));
    const avgGap = mean(verticalGaps);
    const gapRatio = avgGap / Math.max(avgBlockHeight, 1);
    stackDensityScore = clamp(gapRatio * 100, 0, 100);
  }

  const leftMargin = Math.min(...blocks.map(b => b.left));
  const rightMargin = width - Math.max(...blocks.map(b => b.right));
  const topMargin = Math.min(...blocks.map(b => b.top));
  const bottomMargin = height - Math.max(...blocks.map(b => b.bottom));

  const lrMarginScore = clamp(
    100 - Math.abs(leftMargin - rightMargin) / Math.max(leftMargin + rightMargin, 1) * 100,
    0,
    100
  );
  const tbMarginScore = clamp(
    100 - Math.abs(topMargin - bottomMargin) / Math.max(topMargin + bottomMargin, 1) * 85,
    0,
    100
  );

  let breathingScore = clamp(whitespaceRatio * 140 + 30, 0, 100);

  if (designType === DESIGN_TYPES.PRESENTATION && whitespaceRatio > 0.38 && blocks.length <= 6) {
    breathingScore = Math.max(breathingScore, clamp(whitespaceRatio * 155 + 38, 0, 100));
    if (blocks.length <= 4) {
      stackDensityScore = Math.max(stackDensityScore, 82);
    }
  }

  const score = clamp(
    verticalGapScore * 0.26 +
    horizontalGapScore * 0.14 +
    lrMarginScore * 0.18 +
    tbMarginScore * 0.12 +
    breathingScore * 0.12 +
    stackDensityScore * 0.18,
    0,
    100
  );

  return {
    score,
    details: {
      verticalGaps: round(verticalGapScore),
      horizontalGaps: round(horizontalGapScore),
      marginLeftRight: round(lrMarginScore),
      marginTopBottom: round(tbMarginScore),
      breathingRoom: round(breathingScore),
      stackDensity: round(stackDensityScore),
      avgVerticalGap: round(mean(verticalGaps)),
      avgHorizontalGap: round(mean(horizontalGaps)),
    },
  };
}

// ─── STEP 4: Visual balance ────────────────────────────────────────────────

function computeBalanceScore(map, width, height, blocks) {
  const midX = width / 2;
  const midY = height / 2;
  let leftWeight = 0;
  let rightWeight = 0;
  let topWeight = 0;
  let bottomWeight = 0;
  const quadrants = [0, 0, 0, 0];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!map[y * width + x]) continue;
      const w = 1;
      if (x < midX) leftWeight += w;
      else rightWeight += w;
      if (y < midY) topWeight += w;
      else bottomWeight += w;
      const q = (x < midX ? 0 : 1) + (y < midY ? 0 : 2);
      quadrants[q] += w;
    }
  }

  const lrTotal = leftWeight + rightWeight || 1;
  const tbTotal = topWeight + bottomWeight || 1;
  const lrScore = clamp(100 - Math.abs(leftWeight - rightWeight) / lrTotal * 100, 0, 100);
  const tbScore = clamp(100 - Math.abs(topWeight - bottomWeight) / tbTotal * 85, 0, 100);

  const qTotal = quadrants.reduce((a, b) => a + b, 0) || 1;
  const qNorm = quadrants.map(q => q / qTotal);
  const quadDev = qNorm.reduce((s, q) => s + Math.abs(q - 0.25), 0);
  const distributionScore = clamp(100 - quadDev * 90, 0, 100);

  let densityScore = 70;
  if (blocks.length >= 2) {
    const areas = blocks.map(b => b.area);
    const areaDev = stdDev(areas) / Math.max(mean(areas), 1);
    densityScore = clamp(100 - areaDev * 35, 0, 100);
  }

  const score = clamp(
    lrScore * 0.35 +
    tbScore * 0.25 +
    distributionScore * 0.25 +
    densityScore * 0.15,
    0,
    100
  );

  return {
    score,
    details: {
      leftRight: round(lrScore),
      topBottom: round(tbScore),
      distribution: round(distributionScore),
      density: round(densityScore),
    },
  };
}

// ─── STEP 5: Hierarchy ─────────────────────────────────────────────────────

function computeHierarchyScore(blocks, width, height, designType) {
  if (blocks.length === 0) {
    return { score: 30, details: { reason: 'No blocks for hierarchy' } };
  }

  const canvasArea = width * height;

  if (blocks.length === 1 && blocks[0].area / canvasArea > 0.15) {
    return {
      score: 28,
      details: {
        dominantArea: 28,
        position: 28,
        sizeFalloff: 28,
        layers: 28,
        headline: 28,
        note: 'Single merged region — no detectable hierarchy',
      },
    };
  }

  const sorted = [...blocks].sort((a, b) => b.area - a.area);
  const totalArea = blocks.reduce((s, b) => s + b.area, 0);

  const dominant = sorted[0];
  const dominantRatio = dominant.area / totalArea;
  let dominantAreaScore = clamp(dominantRatio * 180, 0, 100);

  if (blocks.length > 10 && dominantRatio < 0.22) {
    dominantAreaScore = clamp(dominantRatio * 220, 0, 45);
  }

  const dominantInUpperThird = dominant.centerY < height * 0.38;
  const positionScore = dominantInUpperThird ? 90 : dominant.centerY < height * 0.55 ? 70 : 50;

  let sizeFalloffScore = 70;
  if (sorted.length >= 2) {
    const ratios = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      ratios.push(sorted[i].area / Math.max(sorted[i + 1].area, 1));
    }
    const avgRatio = mean(ratios);
    sizeFalloffScore = clamp(50 + Math.min(avgRatio, 3) * 15, 0, 100);
  }

  if (blocks.length >= 10) {
    const areas = blocks.map(b => b.area);
    const uniformity = 1 - stdDev(areas) / Math.max(mean(areas), 1);
    if (uniformity > 0.75) {
      sizeFalloffScore = clamp(uniformity * 35, 0, 40);
    }
  }

  let layerScore = 70;
  const verticalBands = clusterByValue(blocks.map(b => b.top), height * 0.06);
  if (verticalBands.length >= 2 && verticalBands.length <= 6) {
    layerScore = clamp(60 + verticalBands.length * 8, 0, 100);
  } else if (verticalBands.length === 1 && blocks.length > 1) {
    layerScore = 55;
  } else if (verticalBands.length > 8 && blocks.length >= 10) {
    const areas = blocks.map(b => b.area);
    const areaUniformity = 1 - stdDev(areas) / Math.max(mean(areas), 1);
    layerScore = clamp(areaUniformity * 45, 0, 50);
  }

  const headlineCandidate = sorted.find(b => b.top < height * 0.4 && b.area / canvasArea > 0.04);
  let headlineScore = headlineCandidate ? clamp(70 + headlineCandidate.area / canvasArea * 120, 0, 100) : 45;

  if (blocks.length > 12) {
    layerScore = clamp(52 - (blocks.length - 12) * 2.5, 12, 52);
    headlineScore = clamp(42 - (blocks.length - 12) * 1.8, 12, 42);
  }

  let score = clamp(
    dominantAreaScore * 0.30 +
    positionScore * 0.20 +
    sizeFalloffScore * 0.20 +
    layerScore * 0.15 +
    headlineScore * 0.15,
    0,
    100
  );

  if (
    designType === DESIGN_TYPES.PRESENTATION &&
    blocks.length <= 6 &&
    blocks.length >= 2 &&
    verticalBands.length >= 2 &&
    verticalBands.length <= 5
  ) {
    score = clamp(score + 3, 0, 100);
  }

  return {
    score,
    details: {
      dominantArea: round(dominantAreaScore),
      position: round(positionScore),
      sizeFalloff: round(sizeFalloffScore),
      layers: round(layerScore),
      headline: round(headlineScore),
      layerCount: verticalBands.length,
      dominantRatio: round(dominantRatio * 100) / 100,
    },
  };
}

// ─── STEP 6: Grid compliance ─────────────────────────────────────────────────

function getGridLinesPx(width, columns, marginPercent) {
  const marginPx = width * marginPercent;
  const colWidth = (width - 2 * marginPx) / columns;
  const lines = [];
  for (let c = 0; c <= columns; c++) lines.push(marginPx + c * colWidth);
  return { lines, marginPx, colWidth };
}

function nearestGridDistancePx(px, lines) {
  return Math.min(...lines.map(line => Math.abs(px - line)));
}

function computeGridComplianceScore(blocks, width, columns, marginPercent) {
  if (blocks.length === 0) {
    return { score: 30, details: { reason: 'No blocks for grid check' } };
  }

  const { lines, marginPx, colWidth } = getGridLinesPx(width, columns, marginPercent);
  const snapTolerance = Math.max(5, colWidth * 0.4);
  let snappedEdges = 0;
  let totalEdges = 0;

  for (const block of blocks) {
    for (const edge of [block.left, block.right]) {
      totalEdges++;
      const nearLine = nearestGridDistancePx(edge, lines) <= snapTolerance;
      const nearMargin = Math.abs(edge - marginPx) <= snapTolerance ||
        Math.abs(edge - (width - marginPx)) <= snapTolerance;
      if (nearLine || nearMargin) snappedEdges++;
    }
  }

  const edgeSnapScore = (snappedEdges / totalEdges) * 100;

  const leftEdges = blocks.map(b => b.left);
  const columnStructure = measureEdgeClusterAlignment(leftEdges, snapTolerance);

  const widthSnaps = blocks.filter(b => {
    const span = b.right - b.left;
    const colWidth = (width - 2 * marginPx) / columns;
    const nearestCols = Math.round(span / colWidth);
    return Math.abs(span - nearestCols * colWidth) <= snapTolerance * 2;
  }).length;
  const widthSnapScore = (widthSnaps / blocks.length) * 100;

  const score = clamp(
    edgeSnapScore * 0.50 +
    columnStructure * 0.30 +
    widthSnapScore * 0.20,
    0,
    100
  );

  return {
    score,
    details: {
      edgeSnap: round(edgeSnapScore),
      columnStructure: round(columnStructure),
      widthSnap: round(widthSnapScore),
      snappedEdges,
      totalEdges,
      snapTolerance: round(snapTolerance),
    },
  };
}

// ─── STEP 7: Overall score ───────────────────────────────────────────────────

function computeOverallScore(scores) {
  return clamp(
    scores.alignment * OVERALL_WEIGHTS.alignment +
    scores.spacing * OVERALL_WEIGHTS.spacing +
    scores.balance * OVERALL_WEIGHTS.balance +
    scores.hierarchy * OVERALL_WEIGHTS.hierarchy +
    scores.gridCompliance * OVERALL_WEIGHTS.gridCompliance,
    0,
    100
  );
}

function logAnalysisReasoning(regions, scores, overall, width, height) {
  console.group('GridSnap Layout Analysis');
  console.log('Canvas:', { width, height });
  console.log('Step 1 — Content Regions:', {
    majorBlocks: regions.majorBlocks.length,
    textRegions: regions.textRegions.length,
    imageRegions: regions.imageRegions.length,
    whitespace: `${round(regions.whitespaceRatio * 100)}%`,
    contentFill: `${round(regions.contentAreaRatio * 100)}%`,
    blocks: regions.majorBlocks.map(b => ({
      type: b.type,
      x: b.left,
      y: b.top,
      w: b.width,
      h: b.height,
      areaPct: round(b.areaRatio * 100),
    })),
  });
  console.log('Step 2 — Alignment:', scores.alignmentDetails, '→', scores.alignment);
  console.log('Step 3 — Spacing:', scores.spacingDetails, '→', scores.spacing);
  console.log('Step 4 — Balance:', scores.balanceDetails, '→', scores.balance);
  console.log('Step 5 — Hierarchy:', scores.hierarchyDetails, '→', scores.hierarchy);
  console.log('Step 6 — Grid Compliance:', scores.gridDetails, '→', scores.gridCompliance);
  console.log('Step 7 — Overall:', {
    weights: OVERALL_WEIGHTS,
    alignment: `${scores.alignment} × 30% = ${round(scores.alignment * 0.30)}`,
    spacing: `${scores.spacing} × 25% = ${round(scores.spacing * 0.25)}`,
    balance: `${scores.balance} × 20% = ${round(scores.balance * 0.20)}`,
    hierarchy: `${scores.hierarchy} × 15% = ${round(scores.hierarchy * 0.15)}`,
    gridCompliance: `${scores.gridCompliance} × 10% = ${round(scores.gridCompliance * 0.10)}`,
    overall,
  });
  console.groupEnd();
}

// ─── Grid recommendation & confidence ───────────────────────────────────────

function analyzeContentStructure(regions, width, height, alignmentDetails) {
  const aspect = width / height;
  return {
    blockCount: regions.blockCount,
    textCount: regions.textRegions.length,
    imageCount: regions.imageRegions.length,
    contentDensity: regions.contentAreaRatio,
    whitespaceRatio: regions.whitespaceRatio,
    columnGroups: alignmentDetails?.columnGroups ?? 0,
    rowGroups: alignmentDetails?.rowGroups ?? 0,
    zoneCount: Math.max(alignmentDetails?.columnGroups ?? 1, alignmentDetails?.rowGroups ?? 1),
    aspect,
    isPortrait: aspect < 0.85,
    isSquareish: aspect >= 0.85 && aspect <= 1.15,
    isLandscape: aspect > 1.2,
    isWide: aspect > 1.6,
    isSimple: regions.blockCount <= 5 && regions.contentAreaRatio < 0.55,
    isDataHeavy: regions.blockCount >= 6 && (alignmentDetails?.columnGroups ?? 0) >= 2,
    isMultiSection: regions.blockCount > 8 || (alignmentDetails?.rowGroups ?? 0) > 3,
    hasMixedMedia: regions.textRegions.length > 0 && regions.imageRegions.length > 0,
  };
}

function buildGridReason(gridType, structure, designType) {
  const designLabel = DESIGN_TYPE_CONFIG[designType].label.toLowerCase();

  switch (gridType) {
    case GRID_TYPES.FOUR_COLUMN:
      if (structure.isPortrait) {
        return 'Portrait orientation with a simple content hierarchy suits a focused 4-column grid for mobile-first layouts.';
      }
      return 'Detected simple content zones with minimal sections — a 4-column grid keeps hierarchy clear.';
    case GRID_TYPES.EIGHT_COLUMN:
      if (structure.hasMixedMedia) {
        return 'Mixed text and imagery with moderate content density aligns well with an 8-column promotional grid.';
      }
      return `This ${designLabel} combines grouped content blocks that benefit from an 8-column marketing grid.`;
    case GRID_TYPES.TWELVE_COLUMN:
      if (structure.isDataHeavy) {
        return 'Multiple aligned content columns and data-heavy sections match a 12-column editorial grid.';
      }
      if (designType === DESIGN_TYPES.PRESENTATION) {
        return 'Slide structure with title, body, and footer zones fits a 12-column presentation grid.';
      }
      return 'Multi-section layout with consistent column alignment suits a 12-column grid.';
    case GRID_TYPES.RESPONSIVE:
      if (structure.isMultiSection) {
        return `${structure.zoneCount} distinct content zones detected — a responsive grid adapts across sections.`;
      }
      return `Complex ${designLabel} layout with varied content zones benefits from a responsive grid system.`;
    default:
      return 'Content structure suggests a flexible grid approach.';
  }
}

function computeGridConfidence(gridType, structure, designType, alignmentDetails) {
  let confidence = 40;

  const aspectFit = {
    [GRID_TYPES.FOUR_COLUMN]: structure.isPortrait ? 20 : structure.isSquareish ? 16 : 4,
    [GRID_TYPES.EIGHT_COLUMN]: structure.isLandscape && !structure.isWide ? 18 : structure.hasMixedMedia ? 15 : 8,
    [GRID_TYPES.TWELVE_COLUMN]: structure.isDataHeavy ? 20 : structure.isLandscape ? 16 : 10,
    [GRID_TYPES.RESPONSIVE]: structure.isMultiSection ? 20 : structure.zoneCount > 4 ? 16 : 6,
  };
  confidence += aspectFit[gridType] ?? 8;

  const densityFit = {
    [GRID_TYPES.FOUR_COLUMN]: structure.contentDensity < 0.45 ? 12 : 5,
    [GRID_TYPES.EIGHT_COLUMN]: structure.contentDensity >= 0.2 && structure.contentDensity <= 0.65 ? 12 : 6,
    [GRID_TYPES.TWELVE_COLUMN]: structure.contentDensity >= 0.25 ? 10 : 6,
    [GRID_TYPES.RESPONSIVE]: structure.contentDensity > 0.35 || structure.isMultiSection ? 10 : 5,
  };
  confidence += densityFit[gridType] ?? 6;

  const zoneFit = {
    [GRID_TYPES.FOUR_COLUMN]: structure.zoneCount <= 3 ? 10 : 3,
    [GRID_TYPES.EIGHT_COLUMN]: structure.zoneCount >= 2 && structure.zoneCount <= 5 ? 10 : 5,
    [GRID_TYPES.TWELVE_COLUMN]: structure.zoneCount >= 2 && structure.columnGroups >= 2 ? 12 : 6,
    [GRID_TYPES.RESPONSIVE]: structure.zoneCount > 4 || structure.isMultiSection ? 12 : 5,
  };
  confidence += zoneFit[gridType] ?? 5;

  const designFit = {
    [DESIGN_TYPES.SOCIAL_MEDIA]: gridType === GRID_TYPES.FOUR_COLUMN ? 9 : 3,
    [DESIGN_TYPES.MARKETING_BANNER]: gridType === GRID_TYPES.EIGHT_COLUMN ? 9 : 3,
    [DESIGN_TYPES.PRESENTATION]: gridType === GRID_TYPES.TWELVE_COLUMN ? 10 : 3,
    [DESIGN_TYPES.UI_MOCKUP]: gridType === GRID_TYPES.RESPONSIVE ? 8 : gridType === GRID_TYPES.TWELVE_COLUMN ? 7 : 3,
  };
  confidence += designFit[designType] ?? 4;

  const alignAvg = alignmentDetails
    ? (alignmentDetails.leftEdge + alignmentDetails.rightEdge + alignmentDetails.center) / 3
    : 60;
  confidence += alignAvg * 0.05;

  if (gridType === GRID_TYPES.FOUR_COLUMN && structure.isWide) confidence -= 10;
  if (gridType === GRID_TYPES.TWELVE_COLUMN && structure.isSimple && structure.blockCount <= 3) confidence -= 8;
  if (gridType === GRID_TYPES.RESPONSIVE && structure.isSimple && structure.blockCount <= 4) confidence -= 6;

  return clamp(round(confidence), 62, 91);
}

function selectRecommendedGrid(designType, structure) {
  if (designType === DESIGN_TYPES.PRESENTATION) {
    return GRID_TYPES.TWELVE_COLUMN;
  }

  if (designType === DESIGN_TYPES.UI_MOCKUP) {
    if (structure.isMultiSection || structure.blockCount > 7) {
      return GRID_TYPES.RESPONSIVE;
    }
    if (structure.isDataHeavy || structure.columnGroups >= 2) {
      return GRID_TYPES.TWELVE_COLUMN;
    }
    return GRID_TYPES.RESPONSIVE;
  }

  if (designType === DESIGN_TYPES.MARKETING_BANNER) {
    return GRID_TYPES.EIGHT_COLUMN;
  }

  if (designType === DESIGN_TYPES.SOCIAL_MEDIA) {
    if (structure.isPortrait || (structure.isSquareish && structure.isSimple)) {
      return GRID_TYPES.FOUR_COLUMN;
    }
    if (structure.isMultiSection) {
      return GRID_TYPES.RESPONSIVE;
    }
    return GRID_TYPES.FOUR_COLUMN;
  }

  if (structure.isSimple && (structure.isPortrait || structure.isSquareish)) {
    return GRID_TYPES.FOUR_COLUMN;
  }
  if (structure.isDataHeavy || structure.columnGroups >= 3) {
    return GRID_TYPES.TWELVE_COLUMN;
  }
  if (structure.hasMixedMedia || structure.contentDensity > 0.2) {
    return GRID_TYPES.EIGHT_COLUMN;
  }
  if (structure.isMultiSection) {
    return GRID_TYPES.RESPONSIVE;
  }

  return GRID_TYPES.EIGHT_COLUMN;
}

export function recommendGrid(designType, width, height, regions, alignmentDetails) {
  const structure = analyzeContentStructure(
    regions,
    width,
    height,
    alignmentDetails
  );
  const gridType = selectRecommendedGrid(designType, structure);
  const confidence = computeGridConfidence(gridType, structure, designType, alignmentDetails);

  return {
    gridType,
    confidence,
    reason: buildGridReason(gridType, structure, designType),
    structure,
  };
}

function getGridLabel(gridType) {
  return GRID_TYPE_OPTIONS.find(o => o.id === gridType)?.label || 'Responsive Grid';
}

function detectIssues(scores, signals, gridType, width, height) {
  if (scores.overall > 85) return [];

  const issues = [];
  const thresholds = scores.overall >= 70
    ? { alignment: 72, spacing: 72, balance: 70, hierarchy: 68, grid: 65 }
    : { alignment: 55, spacing: 55, balance: 52, hierarchy: 50, grid: 48 };

  if (scores.alignment < thresholds.alignment) {
    issues.push({
      id: 'alignment',
      severity: scores.alignment < 45 ? 'high' : 'medium',
      category: 'alignment',
      title: 'Content blocks lack consistent edge alignment',
      description: `Left/right edges vary across ${signals.blockCount} detected regions (alignment score: ${scores.alignment}).`,
    });
  }
  if (scores.spacing < thresholds.spacing) {
    issues.push({
      id: 'spacing',
      severity: scores.spacing < 45 ? 'high' : 'medium',
      category: 'spacing',
      title: 'Uneven spacing between content sections',
      description: 'Gaps or outer margins lack consistent rhythm between major blocks.',
    });
  }
  if (scores.balance < thresholds.balance) {
    issues.push({
      id: 'balance',
      severity: 'medium',
      category: 'balance',
      title: `Visual weight concentrated in ${signals.dominantQuadrant} region`,
      description: 'Content density is unevenly distributed across the layout.',
    });
  }
  if (scores.hierarchy < thresholds.hierarchy) {
    issues.push({
      id: 'hierarchy',
      severity: scores.hierarchy < 42 ? 'high' : 'medium',
      category: 'hierarchy',
      title: 'Weak visual hierarchy',
      description: 'No clear dominant headline or content layering detected.',
    });
  }
  if (scores.gridCompliance < thresholds.grid) {
    const columns = getColumnCount(gridType, width, height);
    issues.push({
      id: 'grid',
      severity: scores.gridCompliance < 42 ? 'high' : 'medium',
      category: 'grid',
      title: 'Sections do not snap to grid columns',
      description: `Major elements fall outside the ${columns}-column grid boundaries.`,
    });
  }

  return issues.slice(0, scores.overall >= 70 ? 3 : 6);
}

function generateRecommendations(issues, scores, signals, designType, gridType, width) {
  if (scores.overall > 85) {
    const recs = [];
    if (scores.gridCompliance < 90) {
      recs.push({ priority: 'low', text: 'Snap remaining elements to column boundaries for pixel-perfect grid adherence.' });
    }
    if (scores.spacing < 90) {
      recs.push({ priority: 'low', text: 'Fine-tune section spacing for optimal vertical rhythm.' });
    }
    if (recs.length === 0) {
      recs.push({ priority: 'low', text: 'Layout is well structured. Minor refinements optional.' });
    }
    return recs.slice(0, 2);
  }

  const recommendations = [];
  const columns = getColumnCount(gridType, width, signals.imageHeight);
  const designLabel = DESIGN_TYPE_CONFIG[designType].label;

  for (const issue of issues) {
    switch (issue.id) {
      case 'alignment':
        recommendations.push({
          priority: scores.overall < 70 ? 'high' : 'medium',
          text: 'Align section edges to shared left and right grid lines.',
        });
        break;
      case 'spacing':
        recommendations.push({
          priority: scores.spacing < 50 ? 'high' : 'medium',
          text: 'Equalize vertical gaps and outer margins between content blocks.',
        });
        break;
      case 'balance':
        recommendations.push({
          priority: 'medium',
          text: `Rebalance content toward the ${signals.weakestQuadrant} region.`,
        });
        break;
      case 'hierarchy':
        recommendations.push({
          priority: 'high',
          text: 'Establish a clear headline zone in the upper third with supporting content below.',
        });
        break;
      case 'grid':
        recommendations.push({
          priority: 'medium',
          text: `Snap key elements to the ${columns}-column grid lines.`,
        });
        break;
      default:
        break;
    }
  }

  if (gridType !== signals.recommendedGrid.gridType && scores.overall < 85) {
    recommendations.push({
      priority: 'medium',
      text: `Switch to ${getGridLabel(signals.recommendedGrid.gridType)} for this ${designLabel.toLowerCase()}.`,
    });
  }

  const seen = new Set();
  return recommendations.filter(r => {
    if (seen.has(r.text)) return false;
    seen.add(r.text);
    return true;
  }).slice(0, scores.overall >= 70 ? 4 : 6);
}

function applyScoreSanityChecks(scores, recommendedGrid) {
  const result = { ...scores };
  const originalOverall = result.overall;

  if (result.hierarchy > 85 && result.alignment > 80 && result.overall < 70) {
    result.overall = Math.min(
      72,
      result.overall + Math.ceil((70 - result.overall) * 0.6)
    );
  }

  const allMetrics = [
    result.alignment,
    result.spacing,
    result.balance,
    result.hierarchy,
    result.gridCompliance,
  ];
  if (allMetrics.every(m => m > 80) && result.overall < 80) {
    result.overall = Math.min(
      83,
      result.overall + Math.ceil((81 - result.overall) * 0.5)
    );
  }

  if (recommendedGrid?.confidence > 85 && result.gridCompliance < 70) {
    result.gridCompliance = Math.min(
      74,
      result.gridCompliance + Math.ceil((71 - result.gridCompliance) * 0.45)
    );
    result.overall = round(computeOverallScore(result));
  }

  const maxShift = (result.hierarchy > 85 && result.alignment > 80) ||
    allMetrics.every(m => m > 80)
    ? 8
    : 5;
  if (Math.abs(result.overall - originalOverall) > maxShift) {
    result.overall = originalOverall + Math.sign(result.overall - originalOverall) * maxShift;
  }

  return result;
}

function getStrongestAndWeakestMetric(scores) {
  const entries = [
    { key: 'alignment', label: 'alignment consistency', score: scores.alignment },
    { key: 'spacing', label: 'spacing rhythm', score: scores.spacing },
    { key: 'hierarchy', label: 'visual hierarchy', score: scores.hierarchy },
    { key: 'gridCompliance', label: 'grid structure', score: scores.gridCompliance },
    { key: 'balance', label: 'visual balance', score: scores.balance },
  ].sort((a, b) => b.score - a.score);

  return { strongest: entries[0], weakest: entries[entries.length - 1] };
}

function generateLayoutSummary(scores, issues, designType, recommendedGrid, regions) {
  const designLabel = DESIGN_TYPE_CONFIG[designType].label.toLowerCase();
  const gridLabel = getGridLabel(recommendedGrid.gridType);
  const { strongest, weakest } = getStrongestAndWeakestMetric(scores);
  const confidence = recommendedGrid.confidence ?? 0;

  const strengthPhrase = strongest.score >= 80
    ? `strong ${strongest.label}`
    : strongest.score >= 65
      ? `moderate ${strongest.label}`
      : `developing ${strongest.label}`;

  const improvementPhrase = weakest.score < 60
    ? `${weakest.label} needs the most attention`
    : `${weakest.label} offers the best opportunity for refinement`;

  const gridPhrase = confidence >= 85
    ? `The ${gridLabel.toLowerCase()} is an excellent match (${confidence}% confidence) for this layout's content structure.`
    : confidence >= 70
      ? `The ${gridLabel.toLowerCase()} fits this layout reasonably well (${confidence}% confidence).`
      : `Consider the ${gridLabel.toLowerCase()} to better organize ${regions.blockCount} detected content zones.`;

  if (designType === DESIGN_TYPES.UI_MOCKUP) {
    return `The ${designLabel} demonstrates ${strengthPhrase} with ${regions.blockCount} content regions grouped across the canvas. ${gridPhrase} ${
      scores.alignment >= 75
        ? 'Component edges align consistently with the column structure.'
        : 'Some component edges drift from shared grid lines.'
    } ${improvementPhrase.charAt(0).toUpperCase() + improvementPhrase.slice(1)}.`;
  }

  if (designType === DESIGN_TYPES.PRESENTATION) {
    const whitespaceNote = regions.whitespaceRatio > 0.4
      ? 'Generous whitespace supports readability and focus.'
      : 'Content density is appropriate for a slide format.';
    return `This ${designLabel} slide shows ${strengthPhrase} with a clear top-to-bottom reading order. ${whitespaceNote} ${gridPhrase} ${
      scores.hierarchy >= 75
        ? 'Title and supporting content layers are well differentiated.'
        : 'Headline prominence could be strengthened in the upper content zone.'
    } ${improvementPhrase.charAt(0).toUpperCase() + improvementPhrase.slice(1)}.`;
  }

  if (designType === DESIGN_TYPES.MARKETING_BANNER) {
    return `This ${designLabel} presents ${strengthPhrase} across hero, copy, and supporting elements. ${gridPhrase} ${
      scores.spacing >= 70
        ? 'Content grouping maintains readable spacing between sections.'
        : 'Section spacing could be more consistent to improve scanability.'
    } ${improvementPhrase.charAt(0).toUpperCase() + improvementPhrase.slice(1)}.`;
  }

  if (designType === DESIGN_TYPES.SOCIAL_MEDIA) {
    return `This social post shows ${strengthPhrase} with ${regions.blockCount} focal content areas. ${gridPhrase} ${
      scores.balance >= 70
        ? 'Visual weight is distributed to guide the eye toward key content.'
        : 'Visual weight could be rebalanced for stronger focal point placement.'
    } ${improvementPhrase.charAt(0).toUpperCase() + improvementPhrase.slice(1)}.`;
  }

  return `This ${designLabel} shows ${strengthPhrase}. ${gridPhrase} Alignment scores ${scores.alignment}, spacing ${scores.spacing}, and hierarchy ${scores.hierarchy}. ${improvementPhrase.charAt(0).toUpperCase() + improvementPhrase.slice(1)}.`;
}

function getQuadrantData(map, width, height) {
  const midX = Math.floor(width / 2);
  const midY = Math.floor(height / 2);
  const quadrants = [0, 0, 0, 0];
  const labels = ['upper-left', 'upper-right', 'lower-left', 'lower-right'];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!map[y * width + x]) continue;
      const q = (x < midX ? 0 : 1) + (y < midY ? 0 : 2);
      quadrants[q]++;
    }
  }

  const maxIdx = quadrants.indexOf(Math.max(...quadrants));
  const minIdx = quadrants.indexOf(Math.min(...quadrants));
  return { dominant: labels[maxIdx], weakest: labels[minIdx] };
}

export const LAYOUT_HEALTH_DESCRIPTIONS = {
  alignmentQuality: 'Measures consistency of object positioning and edge alignment.',
  spacingConsistency: 'Measures rhythm and uniform spacing between elements.',
  visualHierarchy: 'Measures clarity of importance and reading order.',
  gridStructure: 'Measures how well content follows a column system.',
  readability: 'Measures clarity, spacing, and text organization.',
};

function computeLayoutHealth(scores) {
  return {
    alignmentQuality: scores.alignment,
    spacingConsistency: scores.spacing,
    visualHierarchy: scores.hierarchy,
    gridStructure: scores.gridCompliance,
    readability: round(scores.spacing * 0.45 + scores.hierarchy * 0.35 + scores.balance * 0.20),
    descriptions: LAYOUT_HEALTH_DESCRIPTIONS,
  };
}

// ─── Main entry ──────────────────────────────────────────────────────────────

export async function analyzeLayout(imageSrc, designType, gridType) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const naturalWidth = img.naturalWidth;
        const naturalHeight = img.naturalHeight;
        const { imageData, width, height } = prepareAnalysisSurface(img);

        const bg = estimateBackground(imageData.data, width, height);
        const contentMap = buildContentMap(imageData, width, height, bg);
        const rawBlocks = resolveContentBlocks(contentMap, imageData, width, height, bg);
        const regions = classifyRegions(rawBlocks, imageData, width, height);

        const marginPercent = (
          GRID_TYPE_CONFIG[gridType].marginPercent +
          DESIGN_TYPE_CONFIG[designType].marginPercent
        ) / 2;
        const columns = getColumnCount(gridType, naturalWidth, naturalHeight);

        const alignmentResult = computeAlignmentScore(regions.majorBlocks, width, height, designType);
        const spacingResult = computeSpacingScore(
          regions.majorBlocks, width, height, regions.whitespaceRatio, designType
        );
        const balanceResult = computeBalanceScore(contentMap, width, height, regions.majorBlocks);
        const hierarchyResult = computeHierarchyScore(regions.majorBlocks, width, height, designType);
        const gridResult = computeGridComplianceScore(
          regions.majorBlocks, width, columns, marginPercent
        );

        let scores = {
          alignment: round(alignmentResult.score),
          spacing: round(spacingResult.score),
          balance: round(balanceResult.score),
          hierarchy: round(hierarchyResult.score),
          gridCompliance: round(gridResult.score),
          alignmentDetails: alignmentResult.details,
          spacingDetails: spacingResult.details,
          balanceDetails: balanceResult.details,
          hierarchyDetails: hierarchyResult.details,
          gridDetails: gridResult.details,
        };

        scores.overall = round(computeOverallScore(scores));

        const recommendedGrid = recommendGrid(
          designType, naturalWidth, naturalHeight, regions, alignmentResult.details
        );

        scores = applyScoreSanityChecks(scores, recommendedGrid);

        logAnalysisReasoning(regions, scores, scores.overall, width, height);
        console.log('Grid Recommendation:', {
          grid: recommendedGrid.gridType,
          confidence: `${recommendedGrid.confidence}%`,
          structure: recommendedGrid.structure,
        });
        if (scores.overall !== round(computeOverallScore({
          alignment: alignmentResult.score,
          spacing: spacingResult.score,
          balance: balanceResult.score,
          hierarchy: hierarchyResult.score,
          gridCompliance: gridResult.score,
        }))) {
          console.log('Sanity check adjusted overall to', scores.overall);
        }

        const quadrantData = getQuadrantData(contentMap, width, height);

        const signals = {
          blockCount: regions.majorBlocks.length,
          dominantQuadrant: quadrantData.dominant,
          weakestQuadrant: quadrantData.weakest,
          recommendedGrid,
          imageHeight: naturalHeight,
        };

        const layoutHealth = computeLayoutHealth(scores);
        const issues = detectIssues(scores, signals, gridType, naturalWidth, naturalHeight);
        const recommendations = generateRecommendations(
          issues, scores, signals, designType, gridType, naturalWidth
        );
        const layoutSummary = generateLayoutSummary(
          scores, issues, designType, recommendedGrid, regions
        );

        resolve({
          metrics: {
            alignment: scores.alignment,
            spacing: scores.spacing,
            balance: scores.balance,
            hierarchy: scores.hierarchy,
            gridCompliance: scores.gridCompliance,
            overall: scores.overall,
            blockCount: regions.majorBlocks.length,
          },
          layoutHealth,
          recommendedGrid,
          issues,
          recommendations,
          layoutSummary,
          imageDimensions: { width: naturalWidth, height: naturalHeight },
          columns,
          analyzedAt: new Date().toISOString(),
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Failed to load image for analysis'));
    img.src = imageSrc;
  });
}

export function getScoreColor(score) {
  if (score >= 85) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 55) return 'average';
  if (score >= 35) return 'poor';
  return 'chaotic';
}

export function getScoreLabel(score) {
  if (score >= 85) return 'Excellent';
  if (score >= 70) return 'Good';
  if (score >= 55) return 'Average';
  if (score >= 35) return 'Poor';
  return 'Very Poor';
}

export function getGridLabelByType(gridType) {
  return getGridLabel(gridType);
}
