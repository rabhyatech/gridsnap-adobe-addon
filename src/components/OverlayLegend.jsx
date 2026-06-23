import React from 'react';
import { getColumnCount } from '../constants/gridTypes.js';
import './OverlayLegend.css';

const LEGEND_ITEMS = [
  { key: 'showGrid', label: 'Columns', className: 'legend-grid' },
  { key: 'showCenterLines', label: 'Center Axis', className: 'legend-center' },
  { key: 'showMarginGuides', label: 'Safe Area', className: 'legend-margin' },
  { key: 'showAlignmentGuides', label: 'Snap Lines', className: 'legend-align' },
];

export default function OverlayLegend({ toggles, columns, gridType, imageDimensions }) {
  const activeItems = LEGEND_ITEMS.filter(item => toggles[item.key]);
  if (activeItems.length === 0) return null;

  const resolvedColumns = columns || getColumnCount(
    gridType,
    imageDimensions?.width || 1080,
    imageDimensions?.height || 1080
  );

  return (
    <div className="overlay-legend" aria-label="Grid overlay legend">
      <div className="legend-items">
        {activeItems.map(item => (
          <span key={item.key} className="legend-item">
            <span className={`legend-swatch ${item.className}`} />
            {item.label}
          </span>
        ))}
      </div>
      {toggles.showGrid && (
        <span className="legend-meta">{resolvedColumns}-column</span>
      )}
    </div>
  );
}
