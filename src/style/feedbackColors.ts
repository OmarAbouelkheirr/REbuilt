/**
 * Non-palette colors used for state feedback and rendering helpers.
 * Palette colors must come from `getPaletteHex` (src/style/tokens.ts); the locked
 * `tokens.json` is never edited for these. ESLint forbids raw hex literals elsewhere.
 */
export const FEEDBACK_COLORS = {
  /** Desaturated tint for inactive / powered-off building previews. */
  inactiveTint: '#B5BFC7',
  /** Brownish tint for damaged building previews. */
  damagedTint: '#8A6A58',
  /** Ember glow on damaged building previews. */
  damagedEmissive: '#A83A1E',
  /** Mixed into the outline ink for a softer silhouette. */
  outlineSoftener: '#4B4E4B',
  /** Concrete skirt under placed building pads. */
  padSkirt: '#9E9789',
  /** Hot spark particle color. */
  sparkHot: '#FFBA49',
  /** Previewer floor grid cells. */
  gridCell: '#6E6A58',
  /** Neutral white base for vertex-colored / particle materials. */
  neutralWhite: '#ffffff',
} as const;

export type FeedbackColor = keyof typeof FEEDBACK_COLORS;
