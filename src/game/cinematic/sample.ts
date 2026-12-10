import type { ActorKey, CamPose, CineEvent, CineKey, Cutscene, CutsceneFrame, Ease, Shot } from './types';

function ease(k: number, e: Ease | undefined): number {
  const x = Math.min(1, Math.max(0, k));
  if (e === 'inOut') return x * x * (3 - 2 * x);
  if (e === 'out') return 1 - (1 - x) * (1 - x);
  return x;
}

/**
 * Index of the last key at or before `t` (-1 when `t` is before the first key).
 * Two keys with the same time make a hard cut: at that time the later one wins.
 */
function keyIndex<T extends { t: number }>(keys: readonly T[], t: number): number {
  let i = -1;
  for (let j = 0; j < keys.length; j++) {
    if (keys[j].t <= t) i = j;
    else break;
  }
  return i;
}

/** Returns the segment around `t` and the eased progress through it. */
function segment<T extends { t: number; ease?: Ease }>(
  keys: readonly T[],
  t: number,
): { a: T; b: T; k: number } {
  if (keys.length === 0) throw new Error('cutscene track has no keys');
  const i = keyIndex(keys, t);
  if (i < 0) return { a: keys[0], b: keys[0], k: 0 };
  const a = keys[i];
  const b = keys[i + 1];
  if (!b || b.t <= a.t) return { a, b: a, k: 0 };
  return { a, b, k: ease((t - a.t) / (b.t - a.t), a.ease) };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerp3 = (
  a: [number, number, number],
  b: [number, number, number],
  k: number,
): [number, number, number] => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export function sampleNumber(keys: readonly CineKey<number>[], t: number): number {
  const { a, b, k } = segment(keys, t);
  return lerp(a.v, b.v, k);
}

export function sampleCamera(keys: readonly CineKey<CamPose>[], t: number): CamPose {
  const { a, b, k } = segment(keys, t);
  return {
    pos: lerp3(a.v.pos, b.v.pos, k),
    look: lerp3(a.v.look, b.v.look, k),
    fov: lerp(a.v.fov, b.v.fov, k),
  };
}

/** Hero pose: linear walk between keys, facing the direction of travel unless the key sets a yaw. */
export function sampleActor(keys: readonly ActorKey[], t: number): CutsceneFrame['hero'] {
  const i = keyIndex(keys, t);
  const a = keys[Math.max(0, i)];
  const b = i >= 0 ? keys[i + 1] : undefined;
  if (!b || b.t <= a.t || i < 0) {
    return { x: a.x, z: a.z, yaw: a.yaw ?? 0, clip: a.clip };
  }
  const k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const moving = Math.hypot(dx, dz) > 0.01;
  return {
    x: lerp(a.x, b.x, k),
    z: lerp(a.z, b.z, k),
    yaw: a.yaw ?? (moving ? Math.atan2(dx, dz) : 0),
    clip: a.clip,
  };
}

export function shotAt(cs: Cutscene, t: number): Shot | null {
  return cs.shots.find((s) => t >= s.start && t < s.end) ?? null;
}

/**
 * Samples the whole cutscene at time `t` (seconds). Pure: no rendering, no side effects.
 * With `reducedMotion`, the camera holds one still frame per shot (the shot's midpoint).
 */
export function sampleCutscene(
  cs: Cutscene,
  t: number,
  opts: { reducedMotion?: boolean } = {},
): CutsceneFrame {
  const time = Math.min(Math.max(0, t), cs.duration);
  const shot = shotAt(cs, time);
  const camT = opts.reducedMotion && shot ? (shot.start + shot.end) / 2 : time;
  const titleCard = cs.titleCards.find((c) => time >= c.start && time < c.end) ?? null;
  const districtsOn = Array.from({ length: cs.districtCount }, () => true);
  for (const k of cs.districts) if (k.t <= time) districtsOn[k.district] = k.on;
  const serversOk = Array.from({ length: cs.serverCount }, () => true);
  for (const k of cs.servers) if (k.t <= time) serversOk[k.server] = k.ok;
  const inserts = cs.inserts.filter((c) => time >= c.start && time < c.end);
  const msg = inserts.flatMap((i) => i.messages ?? []).find((m) => time >= m.start && time <= m.end);
  const message = msg
    ? { server: msg.server, p: (time - msg.start) / Math.max(0.001, msg.end - msg.start) }
    : null;
  return {
    t: time,
    onCity: time < cs.cityUntil,
    districtsOn,
    serversOk,
    message,
    shot,
    camera: sampleCamera(cs.camera, camT),
    hour: sampleNumber(cs.clock, time),
    hero: sampleActor(cs.hero, time),
    captions: cs.captions.filter((c) => time >= c.start && time < c.end),
    inserts,
    titleCard,
    black: Math.min(1, Math.max(0, sampleNumber(cs.black, time))),
    grade: Math.min(1, Math.max(0, sampleNumber(cs.grade, time))),
  };
}

/** Events in the half-open window (from, to]. Each event fires exactly once as time moves forward. */
export function eventsBetween(cs: Cutscene, from: number, to: number): CineEvent[] {
  if (to <= from) return [];
  return cs.events.filter((e) => e.t > from && e.t <= to);
}
