import { continueRender, delayRender, staticFile } from 'remotion';

export const FPS = 30;
export const W = 1920;
export const H = 1080;

// From src/style/tokens.json (safety-amber, ink-charcoal); lighter/darker steps are mixes, not new hues.
export const AMBER = '#E09F2D';
export const AMBER_LIGHT = 'color-mix(in srgb, #E09F2D 55%, white)';
export const AMBER_DEEP = 'color-mix(in srgb, #E09F2D 70%, #24272B)';
export const INK = '#24272B';
export const WHITE = '#FFF8EC';

export const DISPLAY = 'Fredoka, sans-serif';
export const BODY = 'Nunito, sans-serif';

/** Seconds → frames. */
export const s = (sec: number) => Math.round(sec * FPS);

let fontsLoaded = false;
export function loadFonts() {
  if (fontsLoaded || typeof document === 'undefined') return;
  fontsLoaded = true;
  const handle = delayRender('fonts');
  const faces = [
    new FontFace('Fredoka', `url(${staticFile('fonts/fredoka-latin.woff2')})`, { weight: '400 700' }),
    new FontFace('Nunito', `url(${staticFile('fonts/nunito-latin.woff2')})`, { weight: '400 800' }),
  ];
  Promise.all(faces.map((f) => f.load()))
    .then((loaded) => loaded.forEach((f) => (document.fonts as unknown as { add: (f: FontFace) => void }).add(f)))
    .finally(() => continueRender(handle));
}

/** Deterministic pseudo-random in [0,1) from a number seed. */
export function rand(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}
