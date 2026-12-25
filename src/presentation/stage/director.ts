import * as THREE from 'three';
import { jumpToChapter } from '../../game/session';
import type { BuildingType } from '../../game/sim/defs';
import type { Building, Machine } from '../../game/sim/types';
import type { GameWorld } from '../../game/sim/world';
import { useGame } from '../../game/store';
import { sampleWorldHeight } from '../../world/mapTerrain';

export type Vec3 = [number, number, number];

/** A camera pose: `at` is a ground point (x, z) plus a height above it; `from` is an offset from it. */
export interface Shot {
  at: Vec3;
  /** Compass bearing of the camera around the target, degrees. */
  bearing: number;
  /** Camera elevation above the horizon, degrees. */
  pitch: number;
  distance: number;
  fov?: number;
  /** Seconds the move takes to settle. */
  time?: number;
  /** Slow orbit while the shot holds, degrees per second. */
  drift?: number;
  /** Shifts the subject sideways on screen (−1 left … 1 right) to leave room for text. */
  shift?: number;
  follow?: 'cart';
}

export type Look = 'real' | 'notebook' | 'blueprint';

/**
 * Everything the 3D stage reads each frame. Beats set targets here; the stage eases toward them.
 * Kept outside React: it changes every frame.
 */
export const stage = {
  world: null as GameWorld | null,
  shot: null as Shot | null,
  shotAt: 0,
  /** Next frame jumps to the shot instead of easing (used while the paper hides the stage). */
  snap: true,
  hour: 9,
  hourGoal: 9,
  hourSpeed: 1.2,
  /** Radius of the "real" area around `origin`; outside it the world is drawn in `look`. */
  look: 'notebook' as Exclude<Look, 'real'>,
  radius: 0,
  radiusGoal: 0,
  radiusFrom: 0,
  radiusStart: 0,
  radiusTime: 1,
  /** 0..1: how much of the drawing the pen has finished. */
  pen: 0,
  penGoal: 0,
  penSpeed: 0.4,
  /** Vertical scale of the whole city: 0 is the flat plan on the page. */
  rise: 1,
  riseGoal: 1,
  riseSpeed: 0.5,
  origin: new THREE.Vector3(8, 2, 0),
  speed: 1,
  running: false,
  shake: 0,
  sign: 0,
  signGoal: 0,
  /** Building types shown; null shows everything. */
  only: null as ReadonlySet<BuildingType> | null,
  settlers: true,
  carts: true,
  flows: 0,
  flowsGoal: 0,
  pins: 0,
  pinsGoal: 0,
  pinFocus: 0,
  ghosts: 0,
  /** When the "what comes next" slide started, for the carts and the signal in it. */
  nextAt: 0,
  ghostsGoal: 0,
  /** 0..1: how much of the grown-up city around the first camp is built. */
  metro: 0,
  metroGoal: 0,
  metroSpeed: 0.32,
  farmLamp: false,
  /** Buildings between the camera and the cart turn to glass, so the cart is never hidden. */
  clear: false,
  eye: new THREE.Vector3(),
  /** Projected screen positions of tracked subjects, for DOM labels. */
  track: new Map<string, { x: number; y: number; on: boolean }>(),
  /** Trips counted for the running demo program. */
  delivered: 0,
};

export const FAR = 3200;

export function ground(x: number, z: number): number {
  return sampleWorldHeight(x, z);
}

export function shot(s: Shot): void {
  stage.shot = s;
  stage.shotAt = performance.now();
}

/** Moves the light to an hour of the day. Time runs forward, except for small corrections. */
export function setHour(h: number, speed = 1.2): void {
  const now = stage.hour;
  let ahead = (((h - now) % 24) + 24) % 24;
  if (ahead > 19) ahead -= 24;
  stage.hourGoal = now + ahead;
  stage.hourSpeed = Math.max(speed, Math.abs(ahead) / 3);
}

/** Turns the world real (radius grows from the origin) or back into a drawing (radius shrinks). */
export function wave(to: Look, seconds = 3.2, at?: { x: number; z: number }): void {
  if (to !== 'real') stage.look = to;
  if (at) stage.origin.set(at.x, ground(at.x, at.z), at.z);
  const goal = to === 'real' ? FAR : 0;
  if (stage.radiusGoal === goal) return;
  stage.radiusFrom = stage.radius;
  stage.radiusGoal = goal;
  stage.radiusStart = performance.now();
  stage.radiusTime = seconds * 1000;
}

export function jumpLook(to: Look): void {
  if (to !== 'real') stage.look = to;
  stage.radius = stage.radiusGoal = stage.radiusFrom = to === 'real' ? FAR : 0;
}

let cityWorld: GameWorld | null = null;

export function cartOf(w: GameWorld): Machine {
  return w.machines.find((m) => m.name === 'Cart-1') ?? w.machines[0];
}

export function buildingOf(type: BuildingType, index = 0): Building | undefined {
  return stage.world?.buildings.filter((b) => b.type === type)[index];
}

/** The city used by every scene: the game's own Free Play valley, with its programs already written. */
export function ensureCity(): GameWorld {
  if (cityWorld) return cityWorld;
  jumpToChapter('free');
  cityWorld = useGame.getState().world!;
  const w = cityWorld;
  w.dialogue = [];
  w.setClockTo(9);
  const c2 = w.machines.find((m) => m.name === 'Cart-2');
  if (c2) {
    const p = w.addProgram(
      'Cart-2 program',
      'repeat forever:\n    go to east scrap pile\n    pick up materials\n    go to warehouse\n    drop all',
      [c2.id],
    );
    w.assignProgram(c2.id, p.id);
    w.runProgram(p.id, { recordLearning: false });
  }
  stage.world = w;
  useGame.setState({ screen: 'title', cinematic: null, toasts: [] });
  return w;
}

/** An empty stock at the Hub, so the 16-material job starts from zero every time. */
export function emptyHub(free = 200): void {
  const hub = buildingOf('hub');
  const w = stage.world;
  if (!hub || !w) return;
  hub.stock.materials = 0;
  const pile = w.nodes.find((n) => n.name === 'scrap pile');
  if (pile) pile.amount = Math.max(pile.amount, free);
}

export function fillHub(): void {
  const hub = buildingOf('hub');
  if (hub && stage.world) hub.stock.materials += stage.world.freeSpace(hub);
}

let baseDelivered = 0;

/** Puts Cart-1 beside the scrap pile and runs a program on it with the game's own interpreter. */
export function runCart(source: string | null, opts: { speed?: number; reset?: boolean } = {}): void {
  const w = stage.world;
  if (!w) return;
  const cart = cartOf(w);
  stage.speed = opts.speed ?? 1;
  w.stopMachine(cart.id);
  if (opts.reset !== false) {
    const start = w.snapWalkable(-4, 9);
    cart.x = start.x;
    cart.z = start.z;
    cart.yaw = -Math.PI / 2;
    cart.cargo = 0;
    cart.cargoKind = null;
    baseDelivered = cart.stats.delivered;
    stage.delivered = 0;
  }
  if (!source) return;
  const id = cart.programId ?? w.addProgram('Cart-1 program', source, [cart.id]).id;
  if (!cart.programId) w.assignProgram(cart.id, id);
  w.setProgramSource(id, source);
  w.runProgram(id, { recordLearning: false });
}

export function cartLine(): number {
  const w = stage.world;
  if (!w) return 0;
  const r = cartOf(w).runtime;
  return r && !r.finished ? r.currentLine : 0;
}

export function cartDelivered(): number {
  const w = stage.world;
  return w ? cartOf(w).stats.delivered - baseDelivered : 0;
}
