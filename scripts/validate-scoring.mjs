/**
 * Scoring validation harness — run in browser console or via Vite import.
 * Generates synthetic layouts and validates score ranges.
 */
import { analyzeLayout } from '../src/utils/analysisEngine.js';

function createCanvas(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  return canvas.toDataURL('image/png');
}

function drawCleanPresentation(ctx, w, h) {
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1473e6';
  ctx.fillRect(w * 0.08, h * 0.08, w * 0.84, h * 0.12);
  ctx.fillStyle = '#333';
  ctx.fillRect(w * 0.08, h * 0.24, w * 0.84, h * 0.48);
  ctx.fillStyle = '#666';
  ctx.fillRect(w * 0.08, h * 0.76, w * 0.4, h * 0.14);
  ctx.fillRect(w * 0.52, h * 0.76, w * 0.4, h * 0.14);
}

function drawCleanDashboard(ctx, w, h) {
  ctx.fillStyle = '#eef0f3';
  ctx.fillRect(0, 0, w, h);
  const cols = 3;
  const rows = 2;
  const pad = w * 0.04;
  const gap = w * 0.02;
  const cardW = (w - pad * 2 - gap * (cols - 1)) / cols;
  const cardH = (h - pad * 2 - gap) / rows;
  ctx.fillStyle = '#fff';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad + c * (cardW + gap);
      const y = pad + r * (cardH + gap);
      ctx.fillRect(x, y, cardW, cardH);
      ctx.strokeStyle = '#ddd';
      ctx.strokeRect(x, y, cardW, cardH);
    }
  }
}

function drawMarketingBanner(ctx, w, h) {
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#e94560';
  ctx.fillRect(w * 0.06, h * 0.15, w * 0.45, h * 0.7);
  ctx.fillStyle = '#fff';
  ctx.fillRect(w * 0.55, h * 0.2, w * 0.35, h * 0.15);
  ctx.fillRect(w * 0.55, h * 0.42, w * 0.35, h * 0.08);
  ctx.fillStyle = '#0f3460';
  ctx.fillRect(w * 0.55, h * 0.58, w * 0.2, h * 0.12);
}

function drawMessyPoster(ctx, w, h, seed = 42) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  const colors = ['#e74', '#4ae', '#4e4', '#ee4', '#e4e', '#4ee', '#f4f', '#4ff'];
  let s = seed;
  for (let i = 0; i < 35; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(
      (s % 850) / 1000 * w,
      (s % 1100) / 1000 * h,
      ((s >> 8) % 250) / 1000 * w + 40,
      ((s >> 16) % 150) / 1000 * h + 30
    );
  }
}

function drawCrowdedFlyer(ctx, w, h) {
  ctx.fillStyle = '#ff0';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = i % 2 ? '#000' : '#f00';
    ctx.fillRect(w * 0.02, h * (0.02 + i * 0.045), w * 0.96, h * 0.04);
  }
}

export async function runValidation() {
  const tests = [
    { name: 'Clean Presentation', img: createCanvas(1920, 1080, drawCleanPresentation), type: 'presentation', grid: '12-column', min: 85, max: 95 },
    { name: 'Professional Dashboard', img: createCanvas(1440, 900, drawCleanDashboard), type: 'ui-mockup', grid: '12-column', min: 80, max: 95 },
    { name: 'Marketing Banner', img: createCanvas(1200, 400, drawMarketingBanner), type: 'marketing-banner', grid: '8-column', min: 70, max: 90 },
    { name: 'Clean Social Post', img: createCanvas(1080, 1350, drawCleanPresentation), type: 'social-media', grid: '4-column', min: 70, max: 90 },
    { name: 'Messy Candy Poster', img: createCanvas(1080, 1350, drawMessyPoster), type: 'social-media', grid: '4-column', min: 15, max: 60 },
    { name: 'Random Cluttered', img: createCanvas(1080, 1080, drawMessyPoster), type: 'social-media', grid: '4-column', min: 15, max: 50 },
    { name: 'Crowded Flyer', img: createCanvas(850, 1100, drawCrowdedFlyer), type: 'marketing-banner', grid: '8-column', min: 35, max: 75 },
  ];

  const results = [];
  for (const t of tests) {
    const r = await analyzeLayout(t.img, t.type, t.grid);
    const pass = r.metrics.overall >= t.min && r.metrics.overall <= t.max;
    results.push({
      name: t.name,
      overall: r.metrics.overall,
      range: `${t.min}-${t.max}`,
      pass,
      tier: r.metrics.structureTier,
      alignment: r.metrics.alignment,
      spacing: r.metrics.spacing,
      issues: r.issues.length,
      recs: r.recommendations.length,
    });
  }
  return results;
}
