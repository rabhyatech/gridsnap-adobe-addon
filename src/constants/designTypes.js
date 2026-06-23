export const DESIGN_TYPES = {
  SOCIAL_MEDIA: 'social-media',
  MARKETING_BANNER: 'marketing-banner',
  PRESENTATION: 'presentation',
  UI_MOCKUP: 'ui-mockup',
};

export const DESIGN_TYPE_OPTIONS = [
  { id: DESIGN_TYPES.SOCIAL_MEDIA, label: 'Social Media Post', icon: '📱' },
  { id: DESIGN_TYPES.MARKETING_BANNER, label: 'Marketing Banner', icon: '🎯' },
  { id: DESIGN_TYPES.PRESENTATION, label: 'Presentation', icon: '📊' },
  { id: DESIGN_TYPES.UI_MOCKUP, label: 'UI Mockup', icon: '🖥️' },
];

export const DESIGN_TYPE_CONFIG = {
  [DESIGN_TYPES.SOCIAL_MEDIA]: {
    aspectRatios: [1, 4/5, 9/16],
    marginPercent: 0.08,
    expectedColumns: 4,
    label: 'Social Media Post',
  },
  [DESIGN_TYPES.MARKETING_BANNER]: {
    aspectRatios: [16/9, 3/1, 2/1],
    marginPercent: 0.06,
    expectedColumns: 8,
    label: 'Marketing Banner',
  },
  [DESIGN_TYPES.PRESENTATION]: {
    aspectRatios: [16/9, 4/3],
    marginPercent: 0.1,
    expectedColumns: 12,
    label: 'Presentation',
  },
  [DESIGN_TYPES.UI_MOCKUP]: {
    aspectRatios: [16/10, 9/16, 1],
    marginPercent: 0.05,
    expectedColumns: 8,
    label: 'UI Mockup',
  },
};
