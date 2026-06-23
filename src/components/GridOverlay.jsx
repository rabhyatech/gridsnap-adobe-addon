import React, { useMemo } from 'react';
import { GRID_TYPE_CONFIG, getColumnCount } from '../constants/gridTypes.js';
import { DESIGN_TYPE_CONFIG } from '../constants/designTypes.js';

export default function GridOverlay({
  designType,
  gridType,
  toggles,
  analysis,
  imageDimensions,
}) {
  const overlayData = useMemo(() => {
    const gridConfig = GRID_TYPE_CONFIG[gridType];
    const designConfig = DESIGN_TYPE_CONFIG[designType];
    const marginPercent = gridConfig.marginPercent || designConfig.marginPercent || 0.08;
    const width = imageDimensions?.width || 1080;
    const height = imageDimensions?.height || 1080;
    const columns = analysis?.columns || getColumnCount(gridType, width, height);

    return { marginPercent, columns };
  }, [designType, gridType, analysis, imageDimensions]);

  const { marginPercent, columns } = overlayData;
  const margin = marginPercent * 100;
  const contentWidth = 100 - margin * 2;
  const colWidth = contentWidth / columns;

  const gridLines = [];
  for (let i = 0; i <= columns; i++) {
    gridLines.push(margin + i * colWidth);
  }

  const rowGuides = columns <= 8 ? [25, 50, 75] : [33.3, 66.6];
  const alignmentGuides = [];
  if (toggles.showAlignmentGuides) {
    for (let i = 1; i < columns; i++) {
      if (i % 2 === 0 || columns <= 4) {
        alignmentGuides.push(margin + i * colWidth);
      }
    }
  }

  const cornerSize = 2.5;
  const corners = [
    [margin, margin],
    [100 - margin, margin],
    [margin, 100 - margin],
    [100 - margin, 100 - margin],
  ];

  return (
    <div className="grid-overlay" aria-hidden="true">
      <div className="grid-overlay-vignette" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="grid-overlay-svg">
        <defs>
          <linearGradient id="gridFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(20,115,230,0.12)" />
            <stop offset="100%" stopColor="rgba(20,115,230,0.02)" />
          </linearGradient>
        </defs>

        {toggles.showMarginGuides && (
          <>
            <rect
              className="safe-region"
              x={margin}
              y={margin}
              width={100 - margin * 2}
              height={100 - margin * 2}
            />
            <rect
              className="safe-region-fill"
              x={margin}
              y={margin}
              width={100 - margin * 2}
              height={100 - margin * 2}
              fill="url(#gridFade)"
            />
            <line className="margin-guide margin-v" x1={margin} y1="0" x2={margin} y2="100" />
            <line className="margin-guide margin-v" x1={100 - margin} y1="0" x2={100 - margin} y2="100" />
            <line className="margin-guide margin-h" x1="0" y1={margin} x2="100" y2={margin} />
            <line className="margin-guide margin-h" x1="0" y1={100 - margin} x2="100" y2={100 - margin} />
            {corners.map(([cx, cy], i) => (
              <g key={`corner-${i}`} className="margin-corner">
                <line x1={cx} y1={cy} x2={cx + (cx < 50 ? cornerSize : -cornerSize)} y2={cy} />
                <line x1={cx} y1={cy} x2={cx} y2={cy + (cy < 50 ? cornerSize : -cornerSize)} />
              </g>
            ))}
          </>
        )}

        {toggles.showGrid && gridLines.map((x, i) => (
          <line
            key={`grid-${i}`}
            className={`grid-line ${i === 0 || i === gridLines.length - 1 ? 'grid-edge' : ''}`}
            x1={x}
            y1={margin}
            x2={x}
            y2={100 - margin}
          />
        ))}

        {toggles.showGrid && rowGuides.map(y => (
          <line
            key={`h-grid-${y}`}
            className="grid-line grid-row"
            x1={margin}
            y1={y}
            x2={100 - margin}
            y2={y}
          />
        ))}

        {toggles.showCenterLines && (
          <>
            <line className="center-line center-v" x1="50" y1={margin} x2="50" y2={100 - margin} />
            <line className="center-line center-h" x1={margin} y1="50" x2={100 - margin} y2="50" />
            <circle className="center-dot" cx="50" cy="50" r="0.6" />
          </>
        )}

        {toggles.showAlignmentGuides && alignmentGuides.map((x, i) => (
          <line
            key={`align-${i}`}
            className="alignment-guide"
            x1={x}
            y1={margin}
            x2={x}
            y2={100 - margin}
          />
        ))}

        {toggles.showGrid && columns >= 4 && (
          <rect
            className="column-highlight"
            x={margin + colWidth}
            y={margin}
            width={colWidth * (columns - 2)}
            height={100 - margin * 2}
          />
        )}
      </svg>

      {toggles.showGrid && (
        <div className="grid-column-label">
          {columns}-col
        </div>
      )}
    </div>
  );
}
