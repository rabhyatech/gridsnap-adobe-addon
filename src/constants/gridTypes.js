export const GRID_TYPES = {
  FOUR_COLUMN: '4-column',
  EIGHT_COLUMN: '8-column',
  TWELVE_COLUMN: '12-column',
  RESPONSIVE: 'responsive',
};

export const GRID_TYPE_OPTIONS = [
  { id: GRID_TYPES.FOUR_COLUMN, label: '4 Column Grid', columns: 4 },
  { id: GRID_TYPES.EIGHT_COLUMN, label: '8 Column Grid', columns: 8 },
  { id: GRID_TYPES.TWELVE_COLUMN, label: '12 Column Grid', columns: 12 },
  { id: GRID_TYPES.RESPONSIVE, label: 'Responsive Grid', columns: 'responsive' },
];

export const GRID_TYPE_CONFIG = {
  [GRID_TYPES.FOUR_COLUMN]: { columns: 4, gutterPercent: 0.02, marginPercent: 0.08 },
  [GRID_TYPES.EIGHT_COLUMN]: { columns: 8, gutterPercent: 0.015, marginPercent: 0.06 },
  [GRID_TYPES.TWELVE_COLUMN]: { columns: 12, gutterPercent: 0.012, marginPercent: 0.05 },
  [GRID_TYPES.RESPONSIVE]: { columns: 'responsive', gutterPercent: 0.018, marginPercent: 0.07 },
};

export function getColumnCount(gridType, imageWidth, imageHeight) {
  const config = GRID_TYPE_CONFIG[gridType];
  if (config.columns === 'responsive') {
    const aspect = imageWidth / imageHeight;
    if (aspect > 1.5) return 12;
    if (aspect > 0.8) return 8;
    return 4;
  }
  return config.columns;
}
