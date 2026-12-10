import type { CharacterClip } from '../sim/types';
import { CITY_ORIGIN } from './ground';

/**
 * Layout of the opening film's city set, in city-local metres (x east, z south; the main avenue
 * runs along x at z = 0). `toWorld` places it at CITY_ORIGIN. Actors are pure functions of film time.
 */

export const toWorld = (x: number, z: number) => ({ x: CITY_ORIGIN.x + x, z: CITY_ORIGIN.z + z });

/**
 * The core is a grid: the main avenue (z = 0) crossed by four streets. Between the cross streets
 * are three blocks; each block has a north and a south side, and each side is one district.
 */
export const CROSS_XS = [-126, -42, 42, 126];
/** Half the width of a 4-lane street tile (road 12 m + two 3 m sidewalks). */
export const STREET_HALF = 9;
/** Half the side of the 4-way intersection tile. */
export const CROSSING_HALF = 12.35;
const BLOCKS: [number, number][] = [
  [-126 + STREET_HALF, -42 - STREET_HALF],
  [-42 + STREET_HALF, 42 - STREET_HALF],
  [42 + STREET_HALF, 126 - STREET_HALF],
];

/** Six districts, west → east, south side first; district i goes dark when server i crashes. */
export const DISTRICT_COUNT = 6;
export function districtOf(x: number, z: number): number {
  const block = x < -42 ? 0 : x < 42 ? 1 : 2;
  return block * 2 + (z >= 0 ? 0 : 1);
}

/** When each server crashes (film seconds). District i follows server i. */
export const SERVER_CRASH_T = [35, 38.4, 39.6, 40.8, 42, 43.2];
/** Traffic stops when the first districts lose their servers. */
export const TRAFFIC_STOP_T = 38.4;

export type BuildingPart = 'city_building_large' | 'city_building_medium' | 'city_building_small';

export interface CityBuilding {
  part: BuildingPart;
  x: number;
  z: number;
  rot: number;
  scale: number;
}

/** Footprint widths (x) and depths (z) of the kit buildings at scale 1. */
export const BUILDING_SIZE: Record<BuildingPart, { w: number; d: number }> = {
  city_building_large: { w: 20.6, d: 16.6 },
  city_building_medium: { w: 15.1, d: 13.1 },
  city_building_small: { w: 12.5, d: 14.5 },
};

const L = 'city_building_large';
const M = 'city_building_medium';
const S = 'city_building_small';

/**
 * One row of buildings packed across a block with even gaps; the front face sits `setback` metres
 * from the avenue. Large buildings (windows on every side) stand on the corners.
 */
function blockRow(
  block: [number, number],
  parts: BuildingPart[],
  side: 1 | -1,
  setback: number,
  scale: number,
) {
  const widths = parts.map((p) => BUILDING_SIZE[p].w * scale);
  const gap = (block[1] - block[0] - widths.reduce((a, b) => a + b, 0)) / (parts.length + 1);
  let x = block[0] + gap;
  return parts.map((part, i) => {
    const cx = x + widths[i] / 2;
    x += widths[i] + gap;
    const d = BUILDING_SIZE[part].d * scale;
    return { part, x: cx, z: side * (setback + d / 2), rot: side > 0 ? Math.PI : 0, scale };
  });
}

export const CITY_BUILDINGS: CityBuilding[] = BLOCKS.flatMap((b, i) => [
  ...blockRow(b, i === 1 ? [L, S, L] : [L, M, L], -1, 12.6, 1),
  ...blockRow(b, i === 1 ? [L, M, L] : [L, S, L], 1, 12.6, 1),
  ...blockRow(b, [L, L], -1, 40, 1.3),
  ...blockRow(b, [L, L], 1, 40, 1.3),
]);

/** Street tiles: the avenue (x positions, 6 m each) and the cross streets (z positions). */
export const AVENUE_TILES = Array.from({ length: 70 }, (_, i) => -207 + i * 6).filter((x) =>
  CROSS_XS.every((c) => Math.abs(x - c) >= CROSSING_HALF + 3),
);
export const CROSS_TILES = CROSS_XS.flatMap((x) =>
  Array.from({ length: 34 }, (_, i) => CROSSING_HALF + 3 + i * 6).flatMap((d) => [
    { x, z: d },
    { x, z: -d },
  ]),
);

/** Street trees and lamps along the kerbs; each lamp belongs to the district it lights. */
export const KERB = 6.9;
export const STREET_TREES: { x: number; z: number; kind: number }[] = [];
/** `yaw` turns the lamp's arm (local +x) toward the road. */
export const STREET_LAMPS: { x: number; z: number; yaw: number; district: number }[] = [];
for (let x = -198; x <= 198; x += 14) {
  if (CROSS_XS.some((c) => Math.abs(x - c) < CROSSING_HALF + 2)) continue;
  for (const side of [-1, 1]) {
    STREET_TREES.push({ x, z: side * KERB, kind: Math.abs(Math.round(x / 14) + side) % 5 });
    const lx = x + 7;
    if (CROSS_XS.some((c) => Math.abs(lx - c) < CROSSING_HALF + 2)) continue;
    STREET_LAMPS.push({ x: lx, z: side * KERB, yaw: (side * Math.PI) / 2, district: districtOf(lx, side) });
  }
}
for (const cx of CROSS_XS) {
  for (let d = CROSSING_HALF + 8; d < 200; d += 21) {
    for (const zs of [-1, 1]) {
      for (const xs of [-1, 1]) {
        STREET_LAMPS.push({
          x: cx + xs * KERB,
          z: zs * d,
          yaw: xs > 0 ? Math.PI : 0,
          district: districtOf(cx + xs * KERB, zs),
        });
      }
    }
  }
}

/** Cars parked along the cross streets: they never move, and are still there after everyone leaves. */
export const PARKED_CARS: { part: CarPart; x: number; z: number; yaw: number }[] = [];
{
  const parts: CarPart[] = ['car_sedan', 'car_hatchback', 'car_suv', 'car_van', 'car_taxi', 'car_truck'];
  let n = 0;
  for (const cx of CROSS_XS) {
    for (let d = CROSSING_HALF + 7; d < 120; d += 7.5) {
      for (const zs of [-1, 1]) {
        for (const xs of [-1, 1]) {
          n += 1;
          if ((n * 7) % 5 < 2) continue;
          PARKED_CARS.push({
            part: parts[n % parts.length],
            x: cx + xs * 4.6,
            z: zs * d,
            yaw: zs * xs > 0 ? 0 : Math.PI,
          });
        }
      }
    }
  }
}

/** The power station stands past the east end of the avenue; the broken pump past the west end. */
export const POWER_STATION = { x: 156, z: -30 };
export const WATER_PUMP = { x: -152, z: 22 };

/** A small seeded random generator, so the far city is the same every time. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface FarBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  district: number;
  tone: number;
}

/** Open ground kept around the story props (the film frames them up close). */
const PUMP_YARD = 34;
const STATION_YARD = 36;
/** Blocks keep this far from the avenue's centre line and from each cross street. */
const AVENUE_CLEAR = 13;
const CROSS_CLEAR = 12;

/** Core (kit) building footprints, for keeping the simple blocks off them. */
const CORE_BOXES = CITY_BUILDINGS.map((b) => {
  const { w, d } = BUILDING_SIZE[b.part];
  return { x: b.x, z: b.z, hw: (w * b.scale) / 2 + 2.5, hd: (d * b.scale) / 2 + 2.5 };
});

function blockFits(x: number, z: number, w: number, d: number): boolean {
  if (Math.abs(z) - d / 2 < AVENUE_CLEAR) return false;
  if (CROSS_XS.some((c) => Math.abs(x - c) - w / 2 < CROSS_CLEAR)) return false;
  return !CORE_BOXES.some((c) => Math.abs(x - c.x) < c.hw + w / 2 && Math.abs(z - c.z) < c.hd + d / 2);
}

/**
 * Fills one 34 m cell with one or two blocks. A block that would cover a street or a core
 * building is shrunk until it fits, so the town reads as packed streets, not empty squares.
 */
function fillCell(cx: number, cz: number, cell: number, rnd: () => number, out: FarBlock[]): void {
  const r = Math.hypot(cx / 1.15, cz);
  const near = Math.max(0, 1 - r / 480);
  const lots = rnd() < 0.5 ? 1 : 2;
  for (let k = 0; k < lots; k++) {
    const w0 = lots === 1 ? 22 + rnd() * 6 : 12.5 + rnd() * 2.5;
    const d0 = 21 + rnd() * 7;
    const tower = rnd() < 0.08 * near;
    const h = tower ? 70 + rnd() * 50 : 9 + rnd() * (14 + near * 48);
    const ox = lots === 1 ? 0 : (k === 0 ? -1 : 1) * (cell / 4);
    const x = cx + ox + (rnd() - 0.5) * 2;
    const z = cz + (rnd() - 0.5) * 3;
    const tone = rnd();
    for (const f of [1, 0.78, 0.58]) {
      const w = w0 * f;
      const d = d0 * f;
      if (!blockFits(x, z, w, d)) continue;
      out.push({ x, z, w, d, h: f < 1 ? Math.max(9, h * 0.8) : h, district: districtOf(cx, cz), tone });
      break;
    }
  }
}

function cityGrid(keep: (cx: number, cz: number) => boolean, seed: number): FarBlock[] {
  const rnd = seeded(seed);
  const out: FarBlock[] = [];
  const cell = 34;
  for (let gx = -15; gx <= 15; gx++) {
    for (let gz = -13; gz <= 13; gz++) {
      const cx = gx * cell;
      const cz = gz * cell;
      const r = Math.hypot(cx / 1.15, cz);
      // Packed out to ~300 m, thinning toward the edge of town.
      const density = r < 300 ? 1 : Math.max(0, 1 - (r - 300) / 230);
      const roll = rnd();
      if (r > 520 || roll > density || !keep(cx, cz)) continue;
      fillCell(cx, cz, cell, rnd, out);
    }
  }
  return out;
}

const inPumpYard = (x: number, z: number) => Math.hypot(x - WATER_PUMP.x, z - WATER_PUMP.z) < PUMP_YARD;
const inStationYard = (x: number, z: number) =>
  Math.hypot(x - POWER_STATION.x, z - POWER_STATION.z) < STATION_YARD;

/**
 * The rest of the city, as simple lit blocks out to the horizon (the detailed core is only the
 * frames the camera gets close to). Taller near the centre, lower toward the edge of town.
 */
export function farCityBlocks(): FarBlock[] {
  return cityGrid((x, z) => !inPumpYard(x, z) && !inStationYard(x, z), 7);
}

/**
 * Blocks for the open yard around the water pump, shown only behind the title screen (the pump
 * belongs to the film's story and is hidden there, so its yard would read as an empty square).
 */
export function pumpYardBlocks(): FarBlock[] {
  return cityGrid((x, z) => inPumpYard(x, z), 11);
}

// ─────────────────────────────── traffic ───────────────────────────────

export type CarPart =
  | 'car_sedan'
  | 'car_hatchback'
  | 'car_suv'
  | 'car_van'
  | 'car_taxi'
  | 'car_delivery'
  | 'car_truck'
  | 'car_garbage';

interface CarSpec {
  part: CarPart;
  lane: number;
  dir: 1 | -1;
  x0: number;
  speed: number;
}

const CAR_SPECS: CarSpec[] = [
  { part: 'car_delivery', lane: 4.5, dir: 1, x0: -40, speed: 6 },
  { part: 'car_sedan', lane: 4.5, dir: 1, x0: 10, speed: 7 },
  { part: 'car_van', lane: 1.5, dir: 1, x0: -70, speed: 8 },
  { part: 'car_taxi', lane: 1.5, dir: 1, x0: 30, speed: 8.5 },
  { part: 'car_suv', lane: -1.5, dir: -1, x0: 50, speed: 8 },
  { part: 'car_hatchback', lane: -1.5, dir: -1, x0: -20, speed: 9 },
  { part: 'car_truck', lane: -4.5, dir: -1, x0: 80, speed: 6 },
  { part: 'car_garbage', lane: -4.5, dir: -1, x0: 0, speed: 5 },
  { part: 'car_taxi', lane: 4.5, dir: 1, x0: 110, speed: 6.5 },
  { part: 'car_suv', lane: 1.5, dir: 1, x0: 150, speed: 8 },
  { part: 'car_sedan', lane: -1.5, dir: -1, x0: -120, speed: 8.5 },
  { part: 'car_van', lane: -4.5, dir: -1, x0: -160, speed: 6 },
];

const SPAN = 400;
const wrap = (x: number) => ((((x + SPAN / 2) % SPAN) + SPAN) % SPAN) - SPAN / 2;

export interface CarPose {
  part: CarPart;
  x: number;
  z: number;
  yaw: number;
}

/** Cars drive their lanes, slow down and stop for good when the servers go (they are left there). */
export function carPoses(t: number): CarPose[] {
  return CAR_SPECS.map((c) => {
    const braking = 2.5;
    const driven =
      t < TRAFFIC_STOP_T
        ? t
        : TRAFFIC_STOP_T +
          Math.min(braking, t - TRAFFIC_STOP_T) * (1 - Math.min(braking, t - TRAFFIC_STOP_T) / (2 * braking));
    const x = wrap(c.x0 + c.dir * c.speed * driven);
    // Stopped cars end up slightly askew, as if abandoned.
    const askew = t > TRAFFIC_STOP_T + braking ? (c.x0 % 3) * 0.08 : 0;
    return { part: c.part, x, z: c.lane, yaw: (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) + askew };
  });
}

/** The delivery truck that shot 2 follows (CAR_SPECS[0]). */
export function deliveryTruckX(t: number): number {
  return carPoses(t)[0].x;
}

// ───────────────────────────── the looping hauler (shot 8) ─────────────────────────────

export const LOOP_A = -26;
export const LOOP_B = -8;
export const LOOP_LANE = 1.5;

export function haulerPose(t: number): { x: number; z: number; yaw: number } {
  const period = 7;
  const k = (((t % period) + period) % period) / period;
  const forward = k < 0.5;
  const s = forward ? k * 2 : (1 - k) * 2;
  const e = s * s * (3 - 2 * s);
  return { x: LOOP_A + (LOOP_B - LOOP_A) * e, z: LOOP_LANE, yaw: forward ? Math.PI / 2 : -Math.PI / 2 };
}

// ─────────────────────────────── people ───────────────────────────────

export const PEDESTRIAN_MODELS = [
  'p3-survivor-male',
  'p3-survivor-female',
  'p3-worker-builder',
  'p3-medic-female',
  'p3-survivor-punk-female',
  'p3-mechanic-punk',
  'p3-survivor-male',
  'p3-survivor-female',
  'p3-operator-female',
  'p3-scout-female',
  'p3-survivor-elder',
  'p3-worker-builder-female',
] as const;

interface WalkerSpec {
  z: number;
  dir: 1 | -1;
  x0: number;
}

const WALKERS: WalkerSpec[] = [
  { z: 8, dir: 1, x0: -60 },
  { z: 8.4, dir: -1, x0: -20 },
  { z: 7.8, dir: 1, x0: 20 },
  { z: -8, dir: -1, x0: 40 },
  { z: -8.4, dir: 1, x0: -40 },
  { z: -7.8, dir: -1, x0: -75 },
  { z: 8.2, dir: 1, x0: -95 },
  { z: -8.2, dir: -1, x0: 70 },
  { z: 8.3, dir: -1, x0: 10 },
  { z: -8.1, dir: 1, x0: 5 },
  { z: 7.9, dir: 1, x0: -30 },
  { z: -8.3, dir: -1, x0: -10 },
];

const WALK = 1.4;
/** People stop and look up when the trouble starts, then leave the city carrying what they can. */
const STOP_T = 31;
const LEAVE_T = 45;

export interface PersonPose {
  model: string;
  x: number;
  z: number;
  yaw: number;
  clip: CharacterClip;
  speed: number;
  carrying: boolean;
}

/** A technician by the broken pump (shot 6) who leaves with everyone else. */
const WATCHER = { model: 'p3-worker-technician', x: -144, z: 15 };

export function pedestrianPoses(t: number): PersonPose[] {
  const watcher: PersonPose =
    t < LEAVE_T
      ? {
          model: WATCHER.model,
          x: WATCHER.x,
          z: WATCHER.z,
          yaw: Math.atan2(WATER_PUMP.x - WATCHER.x, WATER_PUMP.z - WATCHER.z),
          clip: t < STOP_T ? 'Idle_Loop' : 'Idle_FoldArms_Loop',
          speed: 0,
          carrying: false,
        }
      : {
          model: WATCHER.model,
          x: WATCHER.x - WALK * (t - LEAVE_T),
          z: WATCHER.z * 0.6,
          yaw: -Math.PI / 2,
          clip: 'Walk_Carry_Loop',
          speed: WALK,
          carrying: true,
        };
  return [...walkers(t), watcher];
}

function walkers(t: number): PersonPose[] {
  return WALKERS.map((w, i) => {
    const walked = Math.min(t, STOP_T);
    const stopX = wrap(w.x0 + w.dir * WALK * walked);
    const model = PEDESTRIAN_MODELS[i];
    if (t < STOP_T) {
      return {
        model,
        x: stopX,
        z: w.z,
        yaw: w.dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        clip: 'Walk_Loop',
        speed: WALK,
        carrying: false,
      };
    }
    if (t < LEAVE_T) {
      // Face the street and the dying lights.
      return {
        model,
        x: stopX,
        z: w.z,
        yaw: w.z > 0 ? Math.PI : 0,
        clip: 'Idle_FoldArms_Loop',
        speed: 0,
        carrying: false,
      };
    }
    const x = stopX - WALK * (t - LEAVE_T);
    return {
      model,
      x,
      z: w.z * 0.6,
      yaw: -Math.PI / 2,
      clip: 'Walk_Carry_Loop',
      speed: WALK,
      carrying: true,
    };
  });
}
