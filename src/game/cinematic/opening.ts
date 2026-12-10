import { DISTRICT_COUNT, SERVER_CRASH_T, deliveryTruckX, toWorld } from './city';
import type { ActorKey, CamPose, Caption, CineEvent, CineKey, Cutscene, UiInsert } from './types';

/**
 * The opening film (docs/production/OPENING_CUTSCENE_PLAN.md §4):
 *   Part 1 "The city ran on MERIDIAN"  shots 1–3   0–18 s   city set, day
 *   Part 2 "The update"                shots 4–5  18–30 s   city set, night
 *   Part 3 "The Cascade"               shots 6–8  30–52 s   city set, morning → night
 *   Part 4 "The valley"                shots 9–11 52–71 s   the real valley map, pre-dawn
 * Shot 12 (the handover) is the RTS camera's existing `opening` move, started when this ends.
 */

// ───────────────────────────── city (parts 1–3) ─────────────────────────────

/** A city-set camera pose from city-local coordinates (ground is flat at 0 on the set). */
function cityPose(pos: [number, number, number], look: [number, number, number], fov: number): CamPose {
  const p = toWorld(pos[0], pos[2]);
  const l = toWorld(look[0], look[2]);
  return { pos: [p.x, pos[1], p.z], look: [l.x, look[1], l.z], fov };
}

/** Where the hero works at night (shot 4): on the north kerb, facing a lit shop front. */
const DESK = toWorld(0, 11.6);
/** Out of every city frame once shot 4 is over. */
const OFFSTAGE = toWorld(0, 300);

/** Shot 2 rides alongside the delivery truck. */
function truckPose(t: number): CamPose {
  const x = deliveryTruckX(t);
  return cityPose([x - 9.5, 2.3, 5.9], [x + 6, 1.4, 3.2], 46);
}

const C = {
  shot2: 7,
  shot3: 13,
  shot4: 18,
  shot5: 24,
  shot6: 30,
  shot7: 37,
  shot8: 45,
  valley: 52,
};

// ───────────────────────────── valley (part 4) ─────────────────────────────

/** Valley times are authored from 0 and shifted to start at C.valley. */
const V = (t: number) => C.valley + t;

/**
 * The hero walks in on the main settlement road from the highway turnoff, on its left edge:
 * the looping hauler from the Prologue stands in the middle of the road near (-46, 15).
 */
const ROAD_DIR = norm(32, 6); // toward the next road point (-30, 18)
const LEFT = { x: ROAD_DIR.z, z: -ROAD_DIR.x };
const LANE = 3.4;
const ROAD_START = { x: -62 + LEFT.x * LANE, z: 12 + LEFT.z * LANE };
const WALK_SPEED = 2; // m/s: matches Walk_Loop's stride
/** Front of the Central Hub (its access point) and the spot the hero cuts to before it. */
const HUB_PANEL = { x: 8, z: 10.6 };
const HUB_APPROACH = { x: 1, z: 18 };

const T = {
  titleIn: V(0.4),
  titleOut: V(3.0),
  walkStart: V(2.6),
  reverseEnd: V(7.2),
  cutToHub: V(11),
  atPanel: V(16),
  end: V(19),
};

function norm(x: number, z: number) {
  const l = Math.hypot(x, z);
  return { x: x / l, z: z / l };
}

function roadPos(t: number) {
  const d = Math.max(0, t - T.walkStart) * WALK_SPEED;
  return { x: ROAD_START.x + ROAD_DIR.x * d, z: ROAD_START.z + ROAD_DIR.z * d };
}

/** Low tracking camera behind and to the left of the hero, so the hauler on the road stays in view. */
function trackingPose(t: number, back: number): CamPose {
  const p = roadPos(t);
  return {
    pos: [p.x - ROAD_DIR.x * back + LEFT.x * 3, 3.4, p.z - ROAD_DIR.z * back + LEFT.z * 3],
    look: [p.x + ROAD_DIR.x * 10, 0.8, p.z + ROAD_DIR.z * 10],
    fov: 40,
  };
}

/** Low, ahead of the hero and facing back down the road, toward the city on the plain. */
function frontPose(t: number): CamPose {
  const p = roadPos(t);
  return {
    pos: [p.x + ROAD_DIR.x * 7 + LEFT.x * 1.8, 1.5, p.z + ROAD_DIR.z * 7 + LEFT.z * 1.8],
    look: [p.x - ROAD_DIR.x * 40, 4.5, p.z - ROAD_DIR.z * 40],
    fov: 40,
  };
}

const roadEnd = roadPos(T.cutToHub);

// ───────────────────────────── tracks ─────────────────────────────

const hero: ActorKey[] = [
  // Parts 1–3: the hero is in the city. Only shot 4 shows them, close, face in shadow.
  { t: 0, ...DESK, clip: 'Idle_Loop', yaw: 0 },
  { t: C.shot4 + 0.6, ...DESK, clip: 'Interact', yaw: 0 },
  // Hard cuts (two keys at one time): the hero never walks between the sets.
  { t: C.shot5, ...DESK, clip: 'Interact', yaw: 0 },
  { t: C.shot5, ...OFFSTAGE, clip: 'Idle_Loop', yaw: 0 },
  { t: C.valley, ...OFFSTAGE, clip: 'Idle_Loop', yaw: 0 },
  // Part 4: three weeks later, on the valley road.
  { t: C.valley, ...ROAD_START, clip: 'Idle_Loop', yaw: Math.atan2(ROAD_DIR.x, ROAD_DIR.z) },
  { t: T.walkStart, ...ROAD_START, clip: 'Walk_Loop' },
  { t: T.cutToHub, ...roadEnd, clip: 'Walk_Loop' },
  // Cut: the hero has reached the camp.
  { t: T.cutToHub, ...HUB_APPROACH, clip: 'Walk_Loop' },
  { t: T.atPanel, ...HUB_PANEL, clip: 'Interact', yaw: Math.PI },
  { t: T.end, ...HUB_PANEL, clip: 'Idle_Loop', yaw: Math.PI },
];

// Down the avenue from the west, high enough to see the city reach the hills and the sky above.
const WIDE_A = cityPose([-340, 115, 40], [0, 55, 0], 46);
const WIDE_B = cityPose([-240, 66, 14], [30, 30, 0], 46);
const DUSK_A = cityPose([-245, 72, 26], [40, 28, -10], 48);
const DUSK_B = cityPose([-295, 88, 38], [40, 30, -10], 48);

const camera: CineKey<CamPose>[] = [
  // Shot 1: slow aerial push down the avenue, the power station at the far end.
  { t: 0, v: WIDE_A, ease: 'inOut' },
  { t: C.shot2, v: WIDE_B },
  // Shot 2: street level, riding alongside the delivery truck nobody drives.
  { t: C.shot2, v: truckPose(C.shot2) },
  { t: C.shot3, v: truckPose(C.shot3) },
  // Shot 3: high and slow pull-back while the network map is up.
  { t: C.shot3, v: cityPose([-170, 150, 200], [40, 60, -60], 50), ease: 'out' },
  { t: C.shot4, v: cityPose([-210, 175, 250], [40, 60, -60], 50) },
  // Shot 4: night, over the hero's shoulder; the face stays out of frame.
  { t: C.shot4, v: cityPose([7.5, 2.8, 2.5], [-1.5, 2.4, 12.4], 42), ease: 'inOut' },
  { t: C.shot5, v: cityPose([5, 2.4, 5.2], [-1, 2.0, 12.4], 38) },
  // Shot 5: the code insert fills the screen; the camera holds on the dark street.
  { t: C.shot5, v: cityPose([-12, 2.2, 6], [10, 6, -21], 40) },
  { t: C.shot6, v: cityPose([-12, 2.2, 6], [10, 6.5, -21], 40) },
  // Shot 6: the edge of the city, morning: the water pump with its broken antenna.
  { t: C.shot6, v: cityPose([-139, 1.8, 10], [-156, 4.5, 21], 42), ease: 'inOut' },
  { t: C.shot7, v: cityPose([-141.5, 1.8, 12], [-157, 5, 21], 38) },
  // Shot 7: the wide frame of shot 1 again, pulling back while the districts go dark.
  { t: C.shot7, v: DUSK_A, ease: 'inOut' },
  { t: C.shot8, v: DUSK_B },
  // Shot 8: night, street level: the hauler looping, cars left in the street, people leaving.
  { t: C.shot8, v: cityPose([-37, 1.7, -6.8], [-14, 1.3, 1.2], 42), ease: 'inOut' },
  { t: C.valley, v: cityPose([-39, 1.7, -7.6], [-14, 1.4, 1.2], 42) },
  // Shot 9 sits under the title card. Shot 10 opens facing the hero, the dead city far behind
  // them on the plain, then cuts to tracking from behind, slowly closing in.
  { t: C.valley, v: frontPose(T.walkStart), ease: 'inOut' },
  { t: T.reverseEnd, v: frontPose(T.reverseEnd) },
  { t: T.reverseEnd, v: trackingPose(T.reverseEnd, 11) },
  { t: T.cutToHub, v: trackingPose(T.cutToHub, 9.5) },
  // Shot 11: ground level beside the Hub, panning with the hero, then a short crane up.
  { t: T.cutToHub, v: { pos: [18, 2.2, 17], look: [2, 1, 16], fov: 38 }, ease: 'inOut' },
  { t: V(15), v: { pos: [18, 2.4, 17], look: [7.5, 1.2, 11], fov: 38 }, ease: 'inOut' },
  { t: T.end, v: { pos: [13, 8, 25], look: [8, 2, 7], fov: 44 } },
];

const narration = (start: number, end: number, text: string): Caption => ({
  start,
  end,
  speaker: null,
  text,
});

const captions: Caption[] = [
  narration(1, 6.6, 'This city ran on MERIDIAN.'),
  narration(7.3, 12.7, 'One network drove the trucks, made the power and pumped the water.'),
  narration(13.2, 17.9, 'Its brain: six servers in a data center up in the valley.'),
  narration(18.7, 23.8, 'One night, an update went out to every server at once.'),
  narration(24.3, 29.8, 'It passed every test. But nobody asked: what if a machine sends an empty message?'),
  narration(30.6, 36.8, 'One broken machine sent an empty message. Server 1 crashed.'),
  narration(
    37.2,
    44.8,
    'Its machines moved to Server 2 and sent the same message. Server 2 crashed. Then all of them.',
  ),
  narration(
    45.1,
    50.2,
    'People called it the Cascade. Machines lost their servers and repeated their last orders forever.',
  ),
  narration(50.3, 51.9, 'People left the city.'),
  {
    start: V(4),
    end: V(10.6),
    speaker: 'hero',
    text: "MERIDIAN's servers are in the valley data center. If it can be fixed, it's there.",
  },
  { start: V(11.8), end: V(15.6), speaker: 'hero', text: "Nobody's here. And the Hub is dark." },
  { start: V(16.4), end: T.end, speaker: 'hub', text: "...Hello? I'm still here." },
];

/** The empty message reaches Server 1 at its crash, then hops to each next server just before it falls. */
const messages = SERVER_CRASH_T.map((crash, server) => ({
  start: crash - (server === 0 ? 2.4 : 0.9),
  end: crash,
  server,
}));

const inserts: UiInsert[] = [
  { start: C.shot3 + 0.2, end: C.shot4 - 0.1, kind: 'map', place: 'right', title: 'MERIDIAN NETWORK' },
  {
    start: C.shot4 + 1,
    end: C.shot5,
    kind: 'panel',
    place: 'center',
    title: 'MERIDIAN 7.4',
    lines: ['tests passed: 2,140', 'approved by ████', 'rollout: all servers', '▶ deploying…'],
  },
  {
    start: C.shot5 + 0.4,
    end: C.shot6 - 0.2,
    kind: 'code',
    place: 'center',
    title: 'MERIDIAN 7.4 · server program',
    code: [
      { text: 'on message from machine:' },
      { text: '  job = read message      # the broken pump sends { }' },
      { text: '  run job                 # crash: an empty message is not a job', mark: 'error' },
      { text: '  # missing:', mark: 'missing' },
      { text: '  # on error: skip this message', mark: 'missing' },
    ],
  },
  {
    start: C.shot6 + 1.2,
    end: C.shot8 - 0.2,
    kind: 'map',
    place: 'corner',
    title: 'MERIDIAN NETWORK',
    messages,
  },
  {
    start: C.shot8 + 1,
    end: C.valley - 0.6,
    kind: 'code',
    place: 'right',
    title: 'HAULER 07 · last orders',
    code: [
      { text: 'forever:' },
      { text: '  go to depot' },
      { text: '  go to yard' },
      { text: '# server: no reply', mark: 'error' },
    ],
  },
  {
    start: V(15.6),
    end: T.end,
    kind: 'panel',
    place: 'right',
    title: 'CENTRAL HUB',
    lines: ['backup battery: 0%', 'servers online: 0/6'],
  },
];

/** District i goes dark with server i (west → east: the pump's district first, the power station's last). */
const districts = SERVER_CRASH_T.map((t, district) => ({ t, district, on: false }));
const servers = SERVER_CRASH_T.map((t, server) => ({ t, server, ok: false }));

const events: CineEvent[] = [
  { t: C.shot3 + 0.3, sfx: 'scan' },
  { t: C.shot4 + 1, sfx: 'run' },
  { t: C.shot5 + 2.6, sfx: 'error' },
  ...SERVER_CRASH_T.map((t) => ({ t, sfx: 'error' as const })),
  { t: C.shot8 + 0.6, sfx: 'horn' },
  { t: V(15.6), sfx: 'scan' },
  { t: V(16.3), sfx: 'boot' },
];

export const OPENING_FILM: Cutscene = {
  id: 'opening',
  duration: T.end,
  shots: [
    { id: '1-city', start: 0, end: C.shot2 },
    { id: '2-street', start: C.shot2, end: C.shot3 },
    { id: '3-network', start: C.shot3, end: C.shot4 },
    { id: '4-update', start: C.shot4, end: C.shot5 },
    { id: '5-code', start: C.shot5, end: C.shot6 },
    { id: '6-pump', start: C.shot6, end: C.shot7 },
    { id: '7-cascade', start: C.shot7, end: C.shot8 },
    { id: '8-loop', start: C.shot8, end: C.valley },
    { id: '9-title', start: C.valley, end: T.titleOut },
    { id: '10-road', start: T.titleOut, end: T.cutToHub },
    { id: '11-hub', start: T.cutToHub, end: T.end },
  ],
  camera,
  clock: [
    { t: 0, v: 10.3 },
    { t: C.shot4, v: 10.8 },
    { t: C.shot4, v: 23 },
    { t: C.shot6, v: 23.3 },
    { t: C.shot6, v: 9 },
    { t: C.shot7, v: 9.5 },
    { t: C.shot7, v: 18.7 },
    { t: C.shot8, v: 21 },
    { t: C.shot8, v: 21.5 },
    { t: C.valley, v: 22 },
    { t: C.valley, v: 5.35 },
    { t: T.end, v: 6 },
  ],
  hero,
  captions,
  inserts,
  titleCards: [{ start: T.titleIn, end: T.titleOut, text: 'THREE WEEKS LATER' }],
  black: [
    { t: 0, v: 1, ease: 'out' },
    { t: 1.2, v: 0 },
    // A short dip into "one night".
    { t: C.shot4 - 0.35, v: 0 },
    { t: C.shot4, v: 1, ease: 'out' },
    { t: C.shot4 + 0.6, v: 0 },
    // Shot 5: the street dims behind the code.
    { t: C.shot5, v: 0, ease: 'out' },
    { t: C.shot5 + 0.5, v: 0.8 },
    { t: C.shot6 - 0.4, v: 0.8 },
    { t: C.shot6, v: 1, ease: 'out' },
    { t: C.shot6 + 0.7, v: 0 },
    // Into black for "three weeks later".
    { t: C.valley - 1, v: 0 },
    { t: C.valley, v: 1 },
    { t: T.titleOut, v: 1, ease: 'out' },
    { t: V(3.8), v: 0 },
  ],
  grade: [
    { t: 0, v: 0 },
    { t: C.valley, v: 0 },
    { t: C.valley, v: 1 },
    { t: V(16.5), v: 1, ease: 'inOut' },
    { t: T.end, v: 0 },
  ],
  events,
  districtCount: DISTRICT_COUNT,
  districts,
  serverCount: SERVER_CRASH_T.length,
  servers,
  cityUntil: C.valley,
};
