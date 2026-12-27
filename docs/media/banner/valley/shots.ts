// World axes: x east, z south, hub at (8, 0). Heights are above the ground. yaw 0 faces south, PI faces north.
export type P2 = [number, number];
export type Person = { model: string; at: P2; yaw: number; clip: string; scale?: number; t?: number; lift?: number; child?: boolean };
export type Path = { kind: 'cards' | 'blocks' | 'code' | 'light' | 'lane'; pts: P2[]; width?: number; lift?: number; /** Lane only. */ color?: string; far?: number };
export type SkyStyle = { zenith: string; mid: string; horizon: string; ground: string; fog: string; stars?: boolean };
export type Shot = {
  /** Output size before --scale. */
  size: [number, number];
  hour: number;
  eye: [number, number, number];
  look: [number, number, number];
  fov: number;
  /** A floating island in place of the valley: x, z, half depth, half width. */
  /** Averages many pictures for soft shadows. */
  polish?: import('./bake').Polish;
  island?: [number, number, number, number];
  /** Cuts everything east of this x, to open the horizon behind the hub. */
  edge?: number;
  /** Golden sand over the valley floor. */
  sand?: boolean;
  /** The rough island with ledges. */
  chunky?: boolean;
  /** Size of each building in camp. */
  campScale?: number[];
  /** Moves the whole picture up, in output pixels. */
  up?: number;
  /** The camp, laid out for this picture: building type, x, z, rotation in degrees. */
  camp: [string, number, number, number?][];
  /** Buildings still going up: index in camp -> how far, 0 to 1. */
  rising?: Record<number, number>;
  /** Lit rings around programmed buildings: x, z, radius, colour. */
  rings?: [number, number, number, string][];
  carts: { at: P2; yaw: number; lift?: number; scale?: number }[];
  /** Scrap piles and other pick-up places: name in the game, x, z. */
  nodes?: [string, number, number][];
  /** Dotted route on the ground, as the game draws a cart's path. */
  route?: P2[];
  /** Radius of the route's dots. */
  dot?: number;
  people: Person[];
  paths: Path[];
  /** Roads made of a readable program: near end first, width near and far. */
  programs?: { kind: 'cards' | 'blocks' | 'code'; pts: P2[]; near: number; far: number }[];
  /** Roads of large command tiles. */
  tiles?: import('./tiles').Road[];
  ways?: Omit<import('./ways').Ways, 'eye'>;
  trails?: import('./ways2').Trails;
  signs?: import('./ways3').Signs;
  /** Where the air starts to fade the distance, and where it hides it. */
  haze?: [number, number];
  /** A low bank of mist behind the city: z, height. */
  mist?: [number, number];
  sky: SkyStyle;
  /** Soft sky light on top of the game's own rig. */
  fill?: number;
  lights?: [string, number, number, number, number, number][];
  /** Cuts a square piece of the valley: centre x, z and half side. */
  tile?: [number, number, number];
};
const N = Math.PI;
const HERO = 'p3-programmer-hero', TECH = 'p3-worker-technician', MAN = 'p3-survivor-male', WOMAN = 'p3-worker-builder-female', SCOUT = 'p3-scout-female', ELDER = 'p3-survivor-elder';
/** A medium camp: one clear ring around the Hub, nothing in front of it. */
const RING: Shot['camp'] = [
  ['hub', 8, 0], ['comms', -6, -14], ['generator', 23, -15, 180], ['water', -10, -2], ['workshop', 27, -1],
  ['warehouse', -11, 13], ['solar', 26, 13], ['shelter', 8, -19], ['lamp', -1.5, 10], ['lamp', 17.5, 10],
];
const FOLK: Person[] = [
  { model: WOMAN, at: [-3.5, 17], yaw: 1.2, clip: 'Walk_Loop', t: 0.3, scale: 1.15 },
  { model: ELDER, at: [21.4, 19], yaw: -1.4, clip: 'Idle_Talking_Loop', scale: 1.15 },
  { model: MAN, at: [19.6, 18.4], yaw: 1.7, clip: 'Idle_Loop', scale: 1.15 },
];

const S = (right: number, front: number): P2 => [8 - front, right];
export const SHOTS: Record<string, Shot> = {
  // The game's own valley in the late afternoon: three programs lead to the hub.
  r1: {
    size: [762, 1436], hour: 15.6, eye: [8, 27, 80], look: [8, 2.6, 0], fov: 60, fill: 1.1,
    camp: [
      ['hub', 8, 0], ['water', -9.6, -5], ['workshop', 26, -4], ['farm', -7.4, 11], ['solar', 24.4, 11], ['generator', 21.5, -18, 180], ['shelter', -5, -18], ['shelter', -18, -17], ['shelter', 34, -17],
    ],
    carts: [{ at: [18.6, 16.6], yaw: -2.2, scale: 1.3 }],
    nodes: [['scrap pile', 22.6, 26]], route: [[21.6, 23.6], [20.6, 21], [18.6, 16.6], [15, 13.6], [10.4, 11.6]], dot: 0.32,
    people: [
      { model: HERO, at: [13.1, 17.6], yaw: N + 0.16, clip: 'Jog_Fwd_Loop', scale: 2.1, t: 0.2, lift: 0.5, child: true },
      { model: SCOUT, at: [8, 17.6], yaw: N, clip: 'Walk_Loop', scale: 2.4, t: 0.2, lift: 0.85 },
      { model: TECH, at: [2.9, 17.6], yaw: N - 0.16, clip: 'Walk_Loop', scale: 2.5, t: 0.7, lift: 0.45 },
    ],
    paths: [],
    tiles: [
      { kind: 'code', near: [-0.6, 45], mid: [1.7, 29], far: [3.6, 15], w: [7, 4.2] },
      { kind: 'blocks', near: [8, 45], mid: [8, 30], far: [8, 15], w: [7, 4.2] },
      { kind: 'cards', near: [16.6, 45], mid: [14.3, 29], far: [12.4, 15], w: [7, 4.2] },
    ],
    haze: [84, 640], mist: [-27, 19],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  // Seen from the west. S(right, front): right of the hub on screen, in front of it toward the viewer.
  v17: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -4.4, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -3), -90], ['water', ...S(-18, -15), -90], ['workshop', ...S(18, -15), -90], ['farm', ...S(-17.5, 6), -90], ['solar', ...S(17.5, 6), -90]],
    carts: [{ at: S(3.6, 13), yaw: Math.PI / 2 + 0.75, scale: 1.6 }],
    nodes: [['scrap pile', ...S(12, 15.5)]], route: [S(10.4, 15.6), S(7, 14.8), S(3.6, 13), S(1, 10.5), S(0, 6)], dot: 0.3,
    people: [{ model: HERO, at: S(-4.6, 14.5), yaw: Math.PI / 2 - 0.5, clip: 'Idle_Loop', scale: 2.1, child: true }], paths: [],
    ways: {
      dirt: [
        { pts: [S(-9.6, 62), S(-10, 36), S(-7.6, 24), S(-2, 15), S(0, 6)], w: [10, 6] },
        { pts: [S(9.6, 62), S(10, 36), S(7.6, 24), S(2, 15), S(0, 6)], w: [10, 6] },
        { pts: [S(0, 62), S(0, 30), S(0, 6)], w: [10, 7] },
      ],
      roads: [
        { kind: 'code', pts: [S(-8.7, 46.5), S(-9.4, 36), S(-7.4, 23.5)], w: [6.7, 5.2] },
        { kind: 'blocks', pts: [S(0, 46.5), S(0, 36), S(0, 23.5)], w: [6.7, 5.2] },
        { kind: 'cards', pts: [S(8.7, 46.5), S(9.4, 36), S(7.4, 23.5)], w: [6.7, 5.2] },
      ],
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v18: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -4.4, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -19), -90], ['water', ...S(-20, -32), -90], ['workshop', ...S(20, -32), -90], ['farm', ...S(-20, -9), -90], ['solar', ...S(20, -9), -90]],
    carts: [{ at: S(3.6, 0), yaw: Math.PI / 2 + 0.75, scale: 1.6 }],
    nodes: [['scrap pile', ...S(12, 2.5)]], route: [S(10.4, 2.6), S(7, 1.8), S(3.6, 0), S(1, -2.5), S(0, -7)], dot: 0.3,
    people: [{ model: HERO, at: S(-4.6, 1.5), yaw: Math.PI / 2 - 0.5, clip: 'Idle_Loop', scale: 2.1, child: true }], paths: [],
    ways: {
      dirt: [
        { pts: [S(-9.6, 62), S(-10, 36), S(-7.6, 22), S(-2, 9), S(0, -8)], w: [10, 6] },
        { pts: [S(9.6, 62), S(10, 36), S(7.6, 22), S(2, 9), S(0, -8)], w: [10, 6] },
        { pts: [S(0, 62), S(0, 25), S(0, -8)], w: [10, 7] },
      ],
      roads: [
        { kind: 'code', pts: [S(-8.7, 45), S(-9.4, 33.5), S(-7.4, 19.5)], w: [6.7, 5.2] },
        { kind: 'blocks', pts: [S(0, 45), S(0, 33.5), S(0, 19.5)], w: [6.7, 5.2] },
        { kind: 'cards', pts: [S(8.7, 45), S(9.4, 33.5), S(7.4, 19.5)], w: [6.7, 5.2] },
      ],
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v19: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -4.4, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -33), -90], ['farm', ...S(-20, -11), -90], ['solar', ...S(20, -11), -90]],
    carts: [{ at: S(8.6, -1), yaw: Math.PI / 2 + 0.75, scale: 1.6 }],
    nodes: [['scrap pile', ...S(17, 2.4)]], route: [S(15, 1.8), S(12, 0.6), S(8.6, -1), S(4, -6), S(0, -10)], dot: 0.3,
    people: [
      { model: HERO, at: S(9.6, 41), yaw: Math.PI / 2, clip: 'Jog_Fwd_Loop', scale: 1.75, t: 0.2, lift: 0.7, child: true },
      { model: SCOUT, at: S(0.6, 41), yaw: Math.PI / 2, clip: 'Walk_Loop', scale: 2, t: 0.2, lift: 1.1 },
      { model: TECH, at: S(-9.6, 41), yaw: Math.PI / 2, clip: 'Walk_Loop', scale: 2.05, t: 0.7, lift: 0.8 },
    ],
    paths: [],
    trails: {
      dirt: [
        { pts: [S(-9, 64), S(-10.4, 40), S(-9.6, 26), S(-3, 13), S(0, -10)], w: [9, 6] },
        { pts: [S(9, 64), S(10.4, 40), S(9.6, 26), S(3, 13), S(0, -10)], w: [9, 6] },
        { pts: [S(0, 64), S(0, 25), S(0, -10)], w: [9, 7] },
      ],
      cards: { pts: [S(8.8, 49.5), S(9.8, 40), S(10, 30), S(8, 18.5)], w: 5 },
      blocks: { pts: [S(0, 49.5), S(0.7, 40), S(-0.7, 29), S(0, 18.5)], w: 5 },
      code: { pts: [S(-8.9, 49.5), S(-9.8, 40), S(-10.2, 30), S(-7.6, 18.5)], w: 5 },
      robot: { at: S(0, 8), scale: 0.8 },
      guides: [[S(-3, 10), S(-5, 13), S(-6.8, 17)], [S(0, 11.5), S(0, 17)], [S(3, 10), S(5, 13), S(7.2, 17)]],
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v20: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -4.4, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -33), -90], ['farm', ...S(-21, -12.5), -90], ['solar', ...S(21, -12.5), -90]],
    carts: [{ at: S(-9.3, 24), yaw: Math.PI / 2 - 0.3, scale: 1.35 }, { at: S(0, 25), yaw: Math.PI / 2, scale: 1.35 }, { at: S(9.3, 24), yaw: Math.PI / 2 + 0.3, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [
        { pts: [S(-7.4, 47), S(-9.8, 40), S(-9.8, 26), S(-6, 12), S(-1, 4)], w: [8.4, 7] },
        { pts: [S(0, 47), S(0, 25), S(0, -12)], w: [8, 8] },
        { pts: [S(7.4, 47), S(9.8, 40), S(9.8, 26), S(6, 12), S(1, 4)], w: [7, 6] },
      ],
      asphalt: [S(-7.4, 48), S(-9.8, 40), S(-9.8, 26), S(-6.4, 12), S(-1.5, 4)],
      plates: [S(0, 48), S(0, 30), S(0, 5)], w: 5, plaza: [...S(0, 1.5), 6.4],
      signs: [{ kind: 'code', at: S(-7.25, 51), turn: 0 }, { kind: 'blocks', at: S(0, 51), turn: 0 }, { kind: 'cards', at: S(7.25, 51), turn: 0 }],
      size: [6.3, 7.3], robot: { at: S(0, 3), scale: 0.78 },
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v21: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -4.4, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -33), -90], ['generator', ...S(-21, -14), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(-1.2, 49), yaw: Math.PI, scale: 1.25 }, { at: S(-1, 32.6), yaw: 0.06, scale: 1.35 }, { at: S(5, 13.6), yaw: 2.45, scale: 1.5 }],
    nodes: [['scrap pile', ...S(10.7, 44.6)]], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(18, 49.4), S(10, 49.2), S(2, 49), S(-4, 48.4), S(-8.4, 45.4), S(-9.6, 40), S(-6.8, 34.6), S(0, 32.6), S(7, 31.6), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.4, 0.7] },
      signs: [{ kind: 'cards', at: S(4.4, 44.4), turn: 0, scale: 0.98 }, { kind: 'blocks', at: S(-7.6, 28), turn: 0, scale: 1.14 }, { kind: 'code', at: S(16.2, 9.6), turn: 0, scale: 1.4 }],
      size: [6.6, 5.7], robot: { at: S(-6, 3), scale: 0.72 },
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v22: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -39), -90], ['generator', ...S(-21, -14), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(-1.2, 49), yaw: Math.PI, scale: 1.25 }, { at: S(-2, 32.7), yaw: 0.06, scale: 1.35 }, { at: S(5, 13.6), yaw: 2.45, scale: 1.5 }],
    nodes: [['scrap pile', ...S(11, 45)]], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(18, 49.4), S(10, 49.2), S(2, 49), S(-4, 48.4), S(-8.4, 45.4), S(-9.6, 40), S(-6.8, 34.6), S(0, 32.6), S(7, 31.6), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.4, 0.7] },
      signs: [{ kind: 'cards', at: S(5.2, 44.6), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-7.4, 27.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(15.4, 11), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], robot: { at: S(-7.2, 55.2), scale: 0.62 }, english: true,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v23: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -39), -90], ['generator', ...S(-21, -14), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(-1, 52.8), yaw: Math.PI, scale: 1.25 }, { at: S(-2, 32.7), yaw: 0.06, scale: 1.35 }, { at: S(5, 13.6), yaw: 2.45, scale: 1.5 }],
    nodes: [['scrap pile', ...S(10.2, 48.4)]], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(18, 53.2), S(10, 53), S(2, 52.8), S(-3.6, 52), S(-7.8, 48.6), S(-9.2, 42), S(-6.8, 35.2), S(0, 32.6), S(7, 31.6), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.4, 0.7] },
      signs: [{ kind: 'cards', at: S(4.6, 47.2), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-7.4, 27.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(15.4, 11), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], english: true,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v24: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -39), -90], ['generator', ...S(-21, -14), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(-1, 52.8), yaw: Math.PI, scale: 1.25 }, { at: S(-2, 32.7), yaw: 0.06, scale: 1.35 }, { at: S(5, 13.6), yaw: 2.45, scale: 1.5 }],
    nodes: [['scrap pile', ...S(10.2, 48.4)]], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(18, 53.2), S(10, 53), S(2, 52.8), S(-3.6, 52), S(-7.8, 48.6), S(-9.2, 42), S(-6.8, 35.2), S(0, 32.6), S(7, 31.6), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.4, 0.7] },
      signs: [{ kind: 'cards', at: S(4.6, 47.2), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-7.4, 27.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(15.4, 11), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], robot: { at: S(0.9, 26), scale: 0.55 }, english: true,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v25: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 60, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -39), -90], ['generator', ...S(-21, -14), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(-1, 52.8), yaw: Math.PI, scale: 1.25 }, { at: S(-2, 32.7), yaw: 0.06, scale: 1.35 }, { at: S(5, 13.6), yaw: 2.45, scale: 1.5 }],
    nodes: [['scrap pile', ...S(10.2, 48.4)]], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(18, 53.2), S(10, 53), S(2, 52.8), S(-3.6, 52), S(-7.8, 48.6), S(-9.2, 42), S(-6.8, 35.2), S(0, 32.6), S(7, 31.6), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.4, 0.7] },
      signs: [{ kind: 'cards', at: S(4.6, 47.2), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-7.4, 27.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(15.4, 11), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], robot: { at: S(-7.6, 0.5), scale: 0.62 }, english: true,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v28: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -39), -90], ['generator', ...S(-21, -14), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(-8.3, 47), yaw: 2, scale: 1.25 }, { at: S(-2, 32.7), yaw: 0.06, scale: 1.35 }, { at: S(5, 13.6), yaw: 2.45, scale: 1.5 }],
    nodes: [['scrap pile', ...S(2.6, 52.4)]], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(4.4, 52.6), S(1.6, 52.8), S(-3.6, 52), S(-7.8, 48.6), S(-9.2, 42), S(-6.8, 35.2), S(0, 32.6), S(7, 31.6), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.299, 0.649] },
      signs: [{ kind: 'cards', at: S(4.6, 47.2), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-7.4, 27.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(15.4, 11), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], robot: { at: S(0.9, 26), scale: 0.55 }, english: true, fade: 5,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v29: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -39), -90], ['generator', ...S(-22.5, -12), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(2.6, 33), yaw: 0.1, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(3, 62), S(-1.4, 57.4), S(-6, 53), S(-9, 48), S(-9.6, 42.4), S(-6.8, 36.4), S(0, 33.4), S(7, 32.2), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.299, 0.649] },
      signs: [{ kind: 'cards', at: S(4.4, 48), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-11, 27.4), turn: 0, scale: 1.36 }, { kind: 'code', at: S(15.4, 11), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], robot: { at: S(-1.9, 25.4), scale: 0.55 }, english: true, fade: 5,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v30: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -39), -90], ['generator', ...S(-22.5, -12), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(2.6, 33), yaw: 0.1, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(17, 60), S(9.5, 56.6), S(2.5, 53), S(-3.8, 49.4), S(-8.2, 45), S(-9.2, 40.4), S(-6.4, 36), S(0, 33.4), S(7, 32.2), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.299, 0.649] },
      signs: [{ kind: 'cards', at: S(4.8, 47.4), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-11, 27.4), turn: 0, scale: 1.36 }, { kind: 'code', at: S(15.4, 11), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], robot: { at: S(-1.9, 25.4), scale: 0.55 }, english: true, fade: 5,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v31: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -21), -90], ['water', ...S(-20, -33), -90], ['workshop', ...S(20, -39), -90], ['generator', ...S(-22.5, -12), 90]],
    rising: { 3: 0.5 },
    carts: [{ at: S(-4, 34.7), yaw: 0.36, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(17, 60), S(9.5, 56.6), S(2.5, 53), S(-3.8, 49.4), S(-8.2, 45), S(-9.2, 40.4), S(-6.4, 36), S(0, 33.4), S(7, 32.2), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(3.4, 12), S(0.4, 6), S(0, -11)], cut: [0.299, 0.649] },
      signs: [{ kind: 'cards', at: S(4.8, 47.4), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-11, 27.4), turn: 0, scale: 1.36 }, { kind: 'code', at: S(15.4, 11), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], robot: { at: S(-1.9, 25.4), scale: 0.55 }, english: true, fade: 5,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v33: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -8), -90], ['water', ...S(-22, -34), -90], ['workshop', ...S(22, -38), -90], ['generator', ...S(-25.5, -17), 90]], campScale: [1.15, 0.85, 0.85, 0.8],
    rising: { 3: 0.5 },
    carts: [{ at: S(-4, 34.7), yaw: 0.36, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(17, 60), S(9.5, 56.6), S(2.5, 53), S(-3.8, 49.4), S(-8.2, 45), S(-9.2, 40.4), S(-6.4, 36), S(0, 33.4), S(7, 32.2), S(12, 28), S(13, 22.8), S(9.6, 17.4), S(4.4, 12.8), S(0.8, 8.4), S(0, 1)], cut: [0.385, 0.75] },
      signs: [{ kind: 'cards', at: S(4.3, 47.6), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-9.8, 28.4), turn: 0, scale: 1.36 }, { kind: 'code', at: S(14.8, 12), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], robot: { at: S(-1.9, 25.4), scale: 0.55 }, english: true, fade: 5,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v39: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -8), -90], ['water', ...S(-22, -34), -90], ['workshop', ...S(22, -38), -90], ['generator', ...S(-25.5, -17), 90]], campScale: [1.15, 0.85, 0.85, 0.8],
    rising: { 3: 0.5 },
    carts: [{ at: S(-2.6, 33), yaw: 0.36, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(22, 53), S(13, 51.8), S(4, 50.4), S(-3.6, 47.4), S(-8, 43), S(-8.8, 38.6), S(-5.8, 34.8), S(0, 32), S(7, 30.4), S(11.6, 26.4), S(12.4, 21.4), S(9.2, 16.8), S(4.4, 12.8), S(0.8, 8.4), S(0, 1)], cut: [0.385, 0.75] },
      signs: [{ kind: 'cards', at: S(4.8, 45.3), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-9.4, 26.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(14.8, 12), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], english: true, fade: 5,
    },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v44: {
    polish: { frames: 72, dome: 0.34, soft: 0.055, sun: [-0.62, 0.8, 0.6], key: 4.3, color: '#ffedcf', ambient: 0.84 },
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -8), -90], ['water', ...S(-22, -34), -90], ['workshop', ...S(22, -38), -90], ['generator', ...S(-25.5, -17), 90]], campScale: [1.15, 0.85, 0.85, 0.8],
    rising: { 3: 0.5 },
    carts: [{ at: S(-2.6, 33), yaw: 0.36, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(22, 53), S(13, 51.8), S(4, 50.4), S(-3.6, 47.4), S(-8, 43), S(-8.8, 38.6), S(-5.8, 34.8), S(0, 32), S(7, 30.4), S(11.6, 26.4), S(12.4, 21.4), S(9.2, 16.8), S(4.4, 12.8), S(0.8, 8.4), S(0, 1)], cut: [0.385, 0.75] },
      signs: [{ kind: 'cards', at: S(4.8, 45.3), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-9.4, 26.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(14.8, 12), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], english: true, fade: 5,
    },
    haze: [130, 900],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v40: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -8), -90], ['water', ...S(-22, -34), -90], ['workshop', ...S(22, -38), -90], ['generator', ...S(-25.5, -17), 90]], campScale: [1.15, 0.85, 0.85, 0.8],
    rising: { 3: 0.5 },
    carts: [{ at: S(-2.6, 33), yaw: 0.36, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(22, 53), S(13, 51.8), S(4, 50.4), S(-3.6, 47.4), S(-8, 43), S(-8.8, 38.6), S(-5.8, 34.8), S(0, 32), S(7, 30.4), S(11.6, 26.4), S(12.4, 21.4), S(9.2, 16.8), S(4.4, 12.8), S(0.8, 8.4), S(0, 1)], cut: [0.385, 0.75] },
      signs: [{ kind: 'cards', at: S(4.8, 45.3), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-9.4, 26.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(14.8, 12), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], english: true, fade: 5, tint: '#b88b76',
    },
    sand: true, haze: [92, 330],
    sky: { zenith: '#1a1838', mid: '#5a3048', horizon: '#c9704a', ground: '#a8593c', fog: '#c0694a' },
  },
  v41: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -8), -90], ['water', ...S(-22, -34), -90], ['workshop', ...S(22, -38), -90], ['generator', ...S(-25.5, -17), 90]], campScale: [1.15, 0.85, 0.85, 0.8],
    rising: { 3: 0.5 },
    carts: [{ at: S(-2.6, 33), yaw: 0.36, scale: 1.35 }],
    nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(22, 53), S(13, 51.8), S(4, 50.4), S(-3.6, 47.4), S(-8, 43), S(-8.8, 38.6), S(-5.8, 34.8), S(0, 32), S(7, 30.4), S(11.6, 26.4), S(12.4, 21.4), S(9.2, 16.8), S(4.4, 12.8), S(0.8, 8.4), S(0, 1)], cut: [0.385, 0.75] },
      signs: [{ kind: 'cards', at: S(4.8, 45.3), turn: 0, scale: 1.04 }, { kind: 'blocks', at: S(-9.4, 26.6), turn: 0, scale: 1.36 }, { kind: 'code', at: S(14.8, 12), turn: 0, scale: 1.46 }],
      size: [6.6, 5.7], english: true, fade: 5,
    },
    haze: [100, 420],
    sky: { zenith: '#1a1838', mid: '#5a3048', horizon: '#c9704a', ground: '#a8593c', fog: '#c0694a' },
  },
  // Floating camp, taken with &pass=cut so the page behind it is the sky.
  v34: {
    size: [762, 1436], hour: 15.6, eye: [-104, 38, 0], look: [8, -2, 0], fov: 53, up: 165, fill: 1.1, island: [6, 0, 20.5, 25.5],
    camp: [['hub', ...S(0, -4), -90], ['water', ...S(-15.5, -9), -90], ['comms', ...S(15.5, -9), -90], ['shelter', ...S(-17.8, 2), -90], ['shelter', ...S(17.8, 2), -90], ['solar', ...S(-12, 11), -90]],
    carts: [{ at: S(4.5, 13), yaw: Math.PI - 0.15, scale: 1.6 }], nodes: [['scrap pile', ...S(15, 11)]], people: [], paths: [],
    signs: { dirt: [{ pts: [S(15, 11.5), S(9, 13.2), S(3.5, 12.6), S(0.6, 9.6), S(0, 4)], w: [5, 5.4] }], plates: [S(0, 4.5), S(0, 4)], asphalt: [S(0, 4.1), S(0, 4)], w: 0.1, signs: [], size: [1, 1], english: true, fade: 4 },
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  v37: {
    size: [762, 1436], hour: 15.6, eye: [-104, 40, 0], look: [8, -2, 0], fov: 54, up: 165, fill: 0.9, island: [6.5, 0, 20.5, 27.5], chunky: true,
    camp: [['hub', ...S(0, -4), -90], ['water', ...S(-15.5, -9.5), -90], ['comms', ...S(15.5, -9.5), -90], ['shelter', ...S(-18.6, 3.2), -90], ['shelter', ...S(18.6, 3.2), -90], ['solar', ...S(-12, 11.4), -90], ['shelter', ...S(-17.6, -3), -90], ['shelter', ...S(17.6, -3), -90]], campScale: [1.12],
    carts: [{ at: S(5, 13.4), yaw: Math.PI + 0.45, scale: 1.6 }], nodes: [['scrap pile', ...S(14.6, 11.4)]], people: [], paths: [],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  // The same camp as v37, standing in the valley.
  v38: {
    size: [762, 1436], hour: 15.6, eye: [-72, 31, 0], look: [8, -9, 0], fov: 64.2, up: 48, fill: 1.1,
    camp: [['hub', ...S(0, -8), -90], ['water', ...S(-17.5, -20), -90], ['comms', ...S(18, -20), -90], ['shelter', ...S(-18.5, 0.5), -90], ['shelter', ...S(18.5, 0.5), -90], ['solar', ...S(-14, 11), -90]], campScale: [1.15],
    carts: [{ at: S(3.6, 21.5), yaw: 2.2, scale: 1.7 }], nodes: [], people: [], paths: [],
    signs: { dirt: [{ pts: [S(20, 44), S(14, 34), S(8, 27), S(3.4, 21), S(0.6, 13), S(0, 3)], w: [9, 6.5] }], plates: [S(0, 0.5), S(0, 0)], asphalt: [S(0, 0.1), S(0, 0)], w: 0.1, signs: [], size: [1, 1], english: true },
    haze: [100, 700],
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  // Low camera inside the scene at sunset: truck in front, hub against the sun.
  v42: {
    size: [762, 1436], hour: 18.1, eye: [-54, 17, 0], look: [13, 2, 0], fov: 64, up: 138, edge: 56, fill: 1.35,
    camp: [['hub', ...S(0, -6), -90], ['water', ...S(-18, -16), -90], ['comms', ...S(17.5, -17), -90]], campScale: [1.15],
    carts: [{ at: S(-4.2, 34), yaw: 0.5, scale: 1.55 }], nodes: [], people: [], paths: [],
    signs: {
      dirt: [], plates: [], asphalt: [], w: 5,
      one: { pts: [S(-16, 45), S(-10.5, 39.5), S(-4.5, 34.4), S(0.6, 29), S(3.6, 23.6), S(4.4, 17.8), S(2.2, 12.4), S(0.3, 7.6), S(0, 2)], cut: [0.3, 0.64] },
      signs: [{ kind: 'cards', at: S(5.1, 36.2), turn: 0, scale: 0.8 }, { kind: 'blocks', at: S(-8, 23), turn: 0, scale: 1.04 }, { kind: 'code', at: S(12, 11.5), turn: 0, scale: 1.2 }],
      size: [6.6, 5.7], english: true, fade: 5,
    },
    lights: [['#ffc06a', 160, S(0, 6)[0], 6, S(0, 6)[1], 26], ['#ffb870', 90, S(-8, 41)[0], 5, S(-8, 41)[1], 22]],
    sky: { zenith: '#1a1838', mid: '#7a3b50', horizon: '#f0904a', ground: '#a8593c', fog: '#d9834e' },
  },
  /** The robot alone. */
  bot: {
    size: [762, 1436], hour: 15.6, eye: [-60, 8, 0], look: [8, 2, 0], fov: 14, fill: 1.1, island: [400, 400, 1, 1],
    camp: [], carts: [], nodes: [], people: [], paths: [],
    signs: { dirt: [], plates: [S(0, 6.5), S(0, 5.5)], asphalt: [S(0, 5.6), S(0, 5.5)], w: 0.1, signs: [], size: [1, 1], robot: { at: S(0, 0), scale: 1 }, english: true },
    sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' },
  },
  xn: { size: [381, 718], hour: 15.6, eye: [8, 27, -80], look: [8, 2.6, 0], fov: 60, fill: 1.1, camp: [['hub', 8, 0, 180]], carts: [], people: [], paths: [], sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' } },
  xe: { size: [381, 718], hour: 15.6, eye: [88, 27, 0], look: [8, 2.6, 0], fov: 60, fill: 1.1, camp: [['hub', 8, 0, 90]], carts: [], people: [], paths: [], sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' } },
  xw: { size: [381, 718], hour: 15.6, eye: [-72, 27, 0], look: [8, 2.6, 0], fov: 60, fill: 1.1, camp: [['hub', 8, 0, -90]], carts: [], people: [], paths: [], sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' } },
  xsw: { size: [381, 718], hour: 15.6, eye: [-48, 27, 56], look: [8, 2.6, 0], fov: 60, fill: 1.1, camp: [['hub', 8, 0, -45]], carts: [], people: [], paths: [], sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' } },
  xse: { size: [381, 718], hour: 15.6, eye: [64, 27, 56], look: [8, 2.6, 0], fov: 60, fill: 1.1, camp: [['hub', 8, 0, 45]], carts: [], people: [], paths: [], sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' } },
  xnw: { size: [381, 718], hour: 15.6, eye: [-48, 27, -56], look: [8, 2.6, 0], fov: 60, fill: 1.1, camp: [['hub', 8, 0, -135]], carts: [], people: [], paths: [], sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' } },
  xne: { size: [381, 718], hour: 15.6, eye: [64, 27, -56], look: [8, 2.6, 0], fov: 60, fill: 1.1, camp: [['hub', 8, 0, 135]], carts: [], people: [], paths: [], sky: { zenith: '#6FB7E0', mid: '#BFE0EA', horizon: '#FDE9C4', ground: '#B9BE96', fog: '#E9E6D0' } },
};
