/**
 * Screen-UI colors: the "field kit" direction (docs/style/UI_STYLE_GUIDE.md).
 * Warm concrete-cream cards with ink outlines, steel-dark frames and glossy buttons from the
 * recoloured Kenney UI Pack (src/game/ui/kit/). Every hue is a lifted variant of a locked 3D token
 * (tokens.json), so the HUD sits in the same world as the models. These are 2D-only values; they
 * never appear on 3D assets, and tokens.json is unchanged.
 */
export const UI_THEME = {
  /** Outlines, shadows and text on light surfaces (ink-charcoal). */
  ink: '#24272B',
  /** Cards and sheets (concrete-light, lifted). */
  card: '#F3EDE0',
  cardDeep: '#E6DFCF',
  cardEdge: '#B5AEA0',
  cardShade: '#8E8477',
  /** Dark frames: top bar, command bar, code device (steel-dark). */
  frame: '#3B4148',
  frameHi: '#4A525B',
  frameDeep: '#2C3137',
  /** Code screen inside the device. */
  inset: '#1F2328',
  insetEdge: '#353C44',
  /** Text on cards. */
  text: '#2B2A27',
  textMuted: '#6F675A',
  /** Text on frames and the code screen. */
  textLight: '#FBF8F1',
  textLightMuted: '#B9C0C6',
  /** Primary action, attention, power (safety-amber). */
  amber: '#E9A93A',
  amberLight: '#FFE3A3',
  amberDark: '#8F5F12',
  /** OK, running, Run, Food (accent-teal). */
  teal: '#4FA396',
  tealLight: '#A6E3D8',
  tealDark: '#25544E',
  /** Errors, Repair Kits, cancel (accent-rust). */
  rust: '#C9663F',
  rustLight: '#F6B49A',
  rustDark: '#6E3119',
  /** People, info (solar-blue). */
  blue: '#4E7DB3',
  blueLight: '#A9C8EA',
  blueDark: '#22405F',
  /** Materials, construction (wood-crate). */
  wood: '#B68952',
  woodLight: '#E2C190',
  /** Success, completed goals (selection-green). */
  green: '#5CC25C',
  /** Knowledge: the Library. A UI-only hue (D-17). */
  violet: '#8C78C8',
  violetLight: '#D3C9F0',
  /** HUB's voice, rewind (tech-cyan). */
  cyan: '#4FD1E5',
  slate: '#69747E',
  /** Editor syntax colors (on the dark code screen). */
  codeText: '#EDE8DC',
  codeMuted: '#8A949C',
  synKeyword: '#7FD6C8',
  synCommand: '#F2C66A',
  synNumber: '#F29A78',
  synString: '#B9E08A',
  synComment: '#6F8A94',
} as const;

export type UiColor = keyof typeof UI_THEME;

/** Publishes the theme as CSS custom properties (--ui-<name>) so stylesheets share one source. */
export function applyUiThemeCssVars(root: HTMLElement): void {
  for (const [key, value] of Object.entries(UI_THEME)) {
    const name = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    root.style.setProperty(`--ui-${name}`, String(value));
  }
}

// White lettering on the Cart-1 puzzle pieces needs deeper fills than the HUD badges.
export const BLOCK_COLOURS = {
  motion: '#3378c6',
  cargo: '#008778',
  control: '#be6610',
  memory: '#9546ab',
  speech: '#7355bf',
  function: '#b8456b',
  list: '#c74b2b',
  error: '#9e3333',
  run: '#26794d',
  grid: '#adbcc1',
} as const;
