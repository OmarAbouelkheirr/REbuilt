/** Light and sky of the landing page's valley (landing.html): a dark night that ends in a clear morning. */
export const LANDING_SKY = {
  night: {
    top: '#071a33',
    mid: '#12406a',
    low: '#3f7fa0',
    fog: '#1d4a68',
    hemi: '#6fa5dc',
    ground: '#26363a',
    sun: '#a9cdff',
  },
  dawn: {
    top: '#2b5f9e',
    mid: '#e79a78',
    low: '#ffd79a',
    fog: '#d99f7c',
    hemi: '#ffd9c0',
    ground: '#6b5a4c',
    sun: '#ffb469',
  },
  day: {
    top: '#1769b5',
    mid: '#5fb0e2',
    low: '#e6f0dc',
    fog: '#a9cfdc',
    hemi: '#cfe4f5',
    ground: '#7d7a52',
    sun: '#fff1d6',
  },
} as const;

export const LANDING_GLOW = {
  hub: '#7fe6f5',
  warm: '#ffd08a',
  farm: '#9dfbb0',
  workshop: '#ffc070',
  solar: '#8fd8ff',
  generator: '#ffb060',
  ring: '#6ff0ff',
  headlight: '#ffe2ad',
  hero: '#8fdcff',
} as const;
