export type WorldLocationId =
  | 'central'
  | 'north-plateau'
  | 'industrial'
  | 'old-city'
  | 'dry-gorge'
  | 'south-frontier'
  | 'closeup'
  | 'overview';

export const WORLD_LOCATIONS: Record<
  WorldLocationId,
  { label: string; target: [number, number, number]; halfSpan: number }
> = {
  central: { label: 'Central Valley', target: [2, 1.0, 10], halfSpan: 38.0 },
  'north-plateau': { label: 'Northern Plateau', target: [-4, 8.0, -76], halfSpan: 36.0 },
  industrial: { label: 'Industrial Basin', target: [84, 2.5, 6], halfSpan: 34.0 },
  'old-city': { label: 'Old City Terrace', target: [-98, 2.5, 6], halfSpan: 36.0 },
  'dry-gorge': { label: 'Southern Gorge', target: [-8, -1.5, 76], halfSpan: 34.0 },
  'south-frontier': { label: 'South Frontier', target: [14, 4.5, 114], halfSpan: 32.0 },
  closeup: { label: 'Highway & Cliff Close-Up', target: [-46, 3.0, -24], halfSpan: 15.0 },
  overview: { label: 'Full Map Overview', target: [0, 3.0, 0], halfSpan: 186.0 },
};

export type AssetVisualState = 'operational' | 'inactive' | 'damaged' | 'construction';
