import {
  analyzeProgram,
  hasErrors,
  parseProgram,
  ScriptRuntime,
  type ActionRequest,
  type ActionStatus,
  type Diagnostic,
  type Expr,
  type ObjectSnapshot,
  type ResourceKind,
  type ScriptHost,
  type Value,
} from '../../script';
import { createScrapPileItems, type ScrapItem } from '../ui/panels/ScrapPickingMiniGame';
import { GridPathfinder, type WalkableGridData } from '../../sim/pathfinding';
import { CampVoiceRuntime, type VoiceContext } from '../content/campVoices';
import {
  WorkOrderManager,
  getWorkOrderTemplate,
  isCartWorkOrder,
  type WorkOrderSaveData,
} from '../content/workOrders';
import { noteCodeAttempt, noteRuntimeError } from '../report/learningJournal';
import { findUnsupportedBuildingCommands, gradeLampProgram } from './buildingEval';
import { BALANCE, BUILDING_DEFS, RESOURCES, type BuildingType } from './defs';
import type {
  Building,
  DailyFlowStats,
  DialogueLine,
  EntityRef,
  ExplorationSite,
  GameEvent,
  Hero,
  I18nVars,
  LogEntry,
  Machine,
  Mover,
  Profession,
  Rover,
  Program,
  ResourceNode,
  SettlementTier,
  Settler,
  SettlerJob,
  Stock,
  Vec2,
} from './types';

export const TICK_SECONDS = 1 / 20;

/** A settler walking in from the valley road, with the fixed profession they arrive with. */
export type ArrivalSpec = Pick<Settler, 'name' | 'role' | 'model'> & { profession?: Profession };

/** A night radio message: word 1 as letter numbers (A=1), word 2 shifted letters naming who is coming. */
export interface RadioSignal {
  first: string;
  second: string;
  shift: number;
  profession: Profession;
}

/** Saves the fog as "seen" runs: one char per cell would be 9 KB, runs are tiny. */
function fogToString(fog: Uint8Array): string {
  const out: string[] = [];
  let i = 0;
  while (i < fog.length) {
    const dark = fog[i] > 127;
    let j = i;
    while (j < fog.length && fog[j] > 127 === dark) j += 1;
    out.push(`${dark ? 'd' : 's'}${j - i}`);
    i = j;
  }
  return out.join('');
}

function fogFromString(s: string, fog: Uint8Array): void {
  let i = 0;
  for (const m of s.matchAll(/([ds])(\d+)/g)) {
    const n = Number(m[2]);
    fog.fill(m[1] === 'd' ? 255 : 0, i, Math.min(fog.length, i + n));
    i += n;
  }
}

const RADIO_FIRST_WORDS = ['HELP', 'SAFE', 'COME', 'FOOD', 'CAMP', 'SOON'];

/** Radio newcomers per profession (models match the job). */
const RADIO_NEWCOMERS: Record<'worker' | 'farmer' | 'engineer', Array<{ name: string; model: string }>> = {
  worker: [
    { name: 'Rami', model: 'p3-survivor-male' },
    { name: 'Lina', model: 'p3-survivor-female' },
    { name: 'Dara', model: 'p3-survivor-punk-female' },
  ],
  engineer: [
    { name: 'Kareem', model: 'p3-worker-builder' },
    { name: 'Mona', model: 'p3-worker-builder-female' },
  ],
  farmer: [
    { name: 'Sami', model: 'p3-worker-technician' },
    { name: 'Hana', model: 'p3-operator-female' },
  ],
};

export interface PropCollider {
  x: number;
  z: number;
  r: number;
}

/** Terrain queries supplied by the render layer so the simulation stays free of Three.js. */
export interface TerrainOracle {
  grid: WalkableGridData;
  /** Optional terrain slope query for 4x4 off-road hill climbing. */
  slopeAt?: (x: number, z: number) => number;
  /** Optional exact circular colliders for trees, rocks, and cliff landmarks near (x, z). */
  nearbyProps?: (x: number, z: number, radius: number) => ReadonlyArray<PropCollider>;
  /** True when the rectangle centred on (x, z) with half extents is flat, clear land. */
  isBuildable(x: number, z: number, halfW: number, halfD: number): boolean;
}

/** Story and mission logic plugged into the world (src/game/content). */
export interface Director {
  readonly s?: { missionIndex: number; phase: string };
  onCartRun?(ok: boolean, loops: boolean): void;
  onOrdersRun?(ok: boolean, listenedReturns: boolean): void;
  tick(world: GameWorld, dt: number): void;
  onEvent(world: GameWorld, e: GameEvent): void;
  serialize(): unknown;
  restore(data: unknown, saveVersion?: number): void;
}

export function emptyStock(): Stock {
  return { materials: 0, supplies: 0, repairKits: 0 };
}

function stockTotal(s: Stock): number {
  return s.materials + s.supplies + s.repairKits;
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * The REBOOT game simulation: hero, settlers, machines running REBOOT Script, buildings,
 * construction, resources and power. Deterministic fixed-step (20 Hz), serializable, UI-free.
 */
/** Calendar day (1-based). Simulation starts at 06:00 on Day 1, so each day rolls over at 00:00. */
export function dayFromTime(time: number): number {
  const offset = (6 / 24) * BALANCE.dayNightSeconds;
  return Math.floor((time + offset) / BALANCE.dayNightSeconds) + 1;
}

export class GameWorld {
  readonly pathfinder: GridPathfinder;
  time = 0;
  paused = false;
  /** Machine id being stepped; the world runs until its program reaches the next statement. */
  steppingMachineId: string | null = null;
  buildings: Building[] = [];
  nodes: ResourceNode[] = [];
  /** Named route points used by legacy MERIDIAN code (not offered in autocomplete). */
  markers: Array<{ name: string; x: number; z: number }> = [];
  machines: Machine[] = [];
  settlers: Settler[] = [];
  hero: Hero;
  /** Personal drivable Scout SUV for fast valley exploration, night scouting, and field scanning. */
  rover: Rover;
  /** True in Hackathon Demo until Signal Match repairs the buggy. */
  roverDamaged = false;
  /** Persistent 9-item scrap arrangements per scrap pile node id (for Scrap Picking mini-game). */
  scrapPiles = new Map<string, ScrapItem[]>();
  /** Live screen-aligned world-space drive direction (dx, dz) + Shift boost while mounted in the Scout Buggy. */
  roverInput = { x: 0, z: 0, boost: false };
  /** Inverse of simulation speed (1 / speed) so WASD driving stays controllable even at 3x speed. */
  roverSpeedScale = 1;
  programs: Program[] = [];
  /** Library entries unlocked. */
  library = new Set<string>();
  /** Story flags. */
  flags = new Set<string>();
  events: GameEvent[] = [];
  dialogue: DialogueLine[] = [];
  /** Rolling log of dialogue lines since the current mission started (oldest first, max 20). */
  missionDialogueLog: DialogueLine[] = [];
  logs: LogEntry[] = [];
  private logSeq = 1;
  /** Seconds the first dialogue line has been on screen. Lines advance by themselves. */
  dialogueAge = 0;
  tier: SettlementTier = 'none';
  power = { produced: 0, demand: 0, batteryStored: 0, batteryCap: 0, batteryFlowKw: 0, overloaded: false };
  /** True after Generator starts until Mara's intro load-ordering request stabilizes it. */
  generatorOverloaded = false;
  /** Stabilizes the generator after Ch1 load-ordering request completes. */
  stabilizeGenerator(): void {
    this.generatorOverloaded = false;
    this.flags.add('generator_stabilized');
    this.updatePower(0);
    this.addLog(
      'Power Grid',
      'system',
      'Generator load sequence stabilized — steady 60 kW.',
      'info',
      'world.log.genStabilized',
    );
  }
  /** Grades the currently active work order through the simulation without advancing game time. */
  gradeWorkOrder(source: string) {
    const res = this.workOrders.gradeActive(this, source);
    if (res?.ok) {
      const activeTpl = this.workOrders.getTemplate();
      if (activeTpl?.id === 'gen-startup') this.stabilizeGenerator();
    }
    return res;
  }
  water = { produced: 0, demand: 0, pressure: 1 };
  dailyStats: DailyFlowStats = {
    day: 1,
    produced: emptyStock(),
    hauledByWorkers: emptyStock(),
    hauledByMachines: emptyStock(),
    consumed: emptyStock(),
    departed: [],
  };
  lastDayReport: DailyFlowStats | null = null;
  private lastDayNum = 1;
  explorationSites: ExplorationSite[] = [
    { id: 'poi-scrap-nw', name: 'Derelict Rail Yard', code: 'rail yard', finding: 'scrap', x: -64, z: 54, discovered: false, reward: 'scrap-large' },
    { id: 'poi-scrap-se', name: 'Collapsed Depot', code: 'depot', finding: 'scrap', x: 74, z: 46, discovered: false, reward: 'scrap-large' },
    { id: 'poi-mechanic', name: 'Old Roadside Garage', code: 'garage', finding: 'a mechanic', x: -72, z: -48, discovered: false, reward: 'mechanic' },
    { id: 'poi-supplies-ne', name: 'Sealed Relief Convoy', code: 'convoy', finding: 'food', x: 68, z: -56, discovered: false, reward: 'supplies' },
    { id: 'poi-far-valley', name: 'Far Valley Orchard', code: 'far valley', finding: 'an orchard full of food', x: 150, z: 138, discovered: false, reward: 'supplies', needsVehicle: true },
  ];
  roverUpgrades = { turbo: false, trunk: false, lights: false };
  /** Parsed Floodlight rules, re-parsed only when the code changes. */
  private lampPrograms = new Map<string, { source: string; program: ReturnType<typeof parseProgram>['program'] | null }>();
  /** Proactive camp voices (anti-spam, observation-driven). */
  voices = new CampVoiceRuntime();
  /** Active work-order engine (one active order at a time, offline fallback text). */
  workOrders = new WorkOrderManager();
  /** Permanent battery capacity multiplier bonus earned from upgrades (e.g. +0.1 from ط2 `lamp-battery`). */
  batteryCapBonus = 0;
  /** Accumulated seconds a Floodlight stayed ON during daytime (used for before/after summary). */
  lampWastedDaySeconds = 0;
  private lastPowerFloaterAt = -Infinity;
  /** UI state context passed to anti-spam voice checks (editor open / lesson running / locale). */
  voiceContext: VoiceContext = {};
  private lastImpactAt = -999;
  private lowBatteryWarned = false;
  /** Runtime outcome trackers for programming objectives (feed world.flags, no save schema change). */
  private deliveryCountSay = new Map<string, { lastTrips: number; seq: number[] }>();
  private fullHubCheckedAt = new Map<string, number>();
  /** Simulation time of the latest objective-relevant outcome (used to delay completion UI). */
  lastOutcomeAt = 0;
  /** Set when something important happens, so a running fast-forward stops and the player sees it. */
  skipInterrupt: string | null = null;
  director: Director | null = null;
  /** Settler arrivals waiting at the valley road. */
  arrivalQueue: ArrivalSpec[] = [];
  /** Radio newcomers who walk in at the next dawn. */
  dawnArrivals: ArrivalSpec[] = [];
  private nextId = 1;
  private seed = 1337;
  private economyTimer = 0;
  private arrivalTimer = 0;
  readonly spawnPoint: Vec2 = { x: -58, z: 13 };

  constructor(readonly terrain: TerrainOracle) {
    this.pathfinder = new GridPathfinder(terrain.grid);
    this.hero = {
      x: this.spawnPoint.x,
      z: this.spawnPoint.z,
      yaw: Math.PI / 2,
      path: [],
      speed: 0,
      carrying: null,
      task: { kind: 'none' },
      clip: 'Idle_Loop',
      status: 'Ready',
    };
    this.rover = {
      x: -2,
      z: 14.5,
      yaw: Math.PI * 0.72,
      speed: 0,
      odometer: 0,
      mounted: false,
      headlights: 'auto',
      scanAt: -999,
    };
  }

  /** Deterministic pseudo-random number in [0, 1) (mulberry32). */
  rand(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = this.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  uid(prefix: string): string {
    const id = `${prefix}-${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  // ───────────────────────────── Queries ─────────────────────────────

  get day(): number {
    return dayFromTime(this.time);
  }

  /** In-game clock in hours (the day starts at 06:00). */
  get clockHours(): number {
    return (6 + ((this.time % BALANCE.dayNightSeconds) / BALANCE.dayNightSeconds) * 24) % 24;
  }

  building(id: string): Building | undefined {
    return this.buildings.find((b) => b.id === id);
  }
  node(id: string): ResourceNode | undefined {
    return this.nodes.find((n) => n.id === id);
  }
  machine(id: string): Machine | undefined {
    return this.machines.find((m) => m.id === id);
  }
  settler(id: string): Settler | undefined {
    return this.settlers.find((s) => s.id === id);
  }
  program(id: string): Program | undefined {
    return this.programs.find((p) => p.id === id);
  }

  buildingStorageCap(b: Building): number {
    return b.storageCap ?? BUILDING_DEFS[b.type].storage;
  }

  /** Total stock of a resource across all operational stores. */
  totalStock(kind: ResourceKind): number {
    let n = 0;
    for (const b of this.buildings) {
      if (this.buildingStorageCap(b) > 0 || b.type === 'farm' || b.type === 'workshop') n += b.stock[kind];
    }
    return n;
  }

  storageCapacity(): number {
    return this.buildings
      .filter((b) => b.state === 'operational')
      .reduce((n, b) => n + this.buildingStorageCap(b), 0);
  }

  storageCapacityFor(kind: 'materials' | 'supplies'): number {
    return this.buildings
      .filter((b) => b.state === 'operational' && (!b.storageKind || b.storageKind === kind))
      .reduce((n, b) => n + this.buildingStorageCap(b), 0);
  }

  storageUsed(): number {
    return this.buildings.reduce(
      (n, b) => n + (this.buildingStorageCap(b) > 0 ? stockTotal(b.stock) : 0),
      0,
    );
  }

  housingCapacity(): number {
    return this.buildings
      .filter((b) => b.state === 'operational')
      .reduce((n, b) => n + BUILDING_DEFS[b.type].housing, 0);
  }

  averageMorale(): number {
    if (this.settlers.length === 0) return 0;
    return this.settlers.reduce((n, s) => n + s.morale, 0) / this.settlers.length;
  }

  /** Free space in a store, or 0 when it isn't an operational store. */
  /** True from Chapter 5 onward (and in Free Play / standalone worlds). */
  logisticsEnabled(): boolean {
    if (!this.director?.s) return true;
    if (this.director.s.phase === 'free') return true;
    return this.director.s.missionIndex >= BALANCE.logisticsFromChapter - 1;
  }

  freeSpace(b: Building, kind?: ResourceKind): number {
    const cap = this.buildingStorageCap(b);
    if (cap <= 0 || b.state !== 'operational') return 0;
    if (b.storageKind && kind) {
      const allowed = kind === b.storageKind || (b.storageKind === 'materials' && kind === 'repairKits');
      if (!allowed) return 0;
    }
    return Math.max(0, cap - stockTotal(b.stock));
  }

  /** All names a program can use as places (lower-case). */
  placeNames(): string[] {
    const names = new Set<string>();
    if (this.nodes.some((n) => n.kind === 'materials')) names.add('scraps');
    names.add('building site');
    for (const b of this.buildings) {
      names.add(b.name);
      if (b.type === 'hub') names.add('central hub');
      if (b.state === 'construction') names.add(`${b.name} site`);
    }
    if (this.buildings.some((b) => b.state === 'construction')) names.add('construction site');
    for (const n of this.nodes) names.add(n.name);
    return [...names].sort();
  }

  /** All valid place names accepted by static analysis, including smart-target and short aliases. */
  scriptPlaces(legacy = false): string[] {
    const names = new Set(this.placeNames());
    for (const alias of [
      'scraps',
      'scrap',
      'nearest scrap',
      'east scrap',
      'north scrap',
      'south scrap',
      'west scrap',
      'ridge scrap',
      'road scrap',
      'food cache',
      'building site',
      'construction site',
    ]) {
      names.add(alias);
    }
    if (legacy) {
      for (const mk of this.markers) names.add(mk.name);
    }
    return [...names];
  }

  /** Renames a player-built building (used in REBOOT Script `go to <name>`). */
  renameBuilding(id: string, rawName: string): { ok: boolean; name?: string; reason?: string } {
    const b = this.building(id);
    if (!b) return { ok: false, reason: 'Building not found.' };
    if (b.type === 'hub' || b.type === 'generator') {
      return { ok: false, reason: 'Core valley landmarks cannot be renamed.' };
    }
    const clean = rawName
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[^a-z0-9\u0621-\u064A ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length < 2) return { ok: false, reason: 'Name must be at least 2 letters/numbers.' };
    if (clean.length > 24) return { ok: false, reason: 'Keep building names under 24 characters.' };
    if (this.buildings.some((x) => x.id !== b.id && x.name === clean)) {
      return { ok: false, reason: `Another building is already named "${clean}".` };
    }
    b.name = clean;
    return { ok: true, name: clean };
  }

  /** Resolves a script place name to an entity, picking the nearest match for smart targets. */
  resolvePlace(
    name: string,
    from: Vec2 = this.hero,
  ): { kind: 'building'; b: Building } | { kind: 'node'; n: ResourceNode } | null {
    const rawKey = name.toLowerCase().trim();
    const SHORT_ALIASES: Record<string, string> = {
      'east scrap': 'east scrap pile',
      'north scrap': 'north scrap pile',
      'south scrap': 'south scrap pile',
      'west scrap': 'west scrap pile',
      'ridge scrap': 'northeast scrap pile',
      'road scrap': 'roadside scrap',
      'food cache': 'supply cache',
    };
    const key = SHORT_ALIASES[rawKey] ?? rawKey;
    if (key === 'central hub') {
      const hub = this.buildings.find((b) => b.type === 'hub');
      return hub ? { kind: 'building', b: hub } : null;
    }
    if (key === 'scraps' || key === 'scrap' || key === 'nearest scrap') {
      const mats = this.nodes.filter((n) => n.kind === 'materials');
      if (mats.length === 0) return null;
      const available = mats.filter((n) => n.amount > 0);
      const pool = available.length > 0 ? available : mats;
      let best = pool[0];
      let bestD = dist(from, best);
      for (let i = 1; i < pool.length; i++) {
        const d = dist(from, pool[i]);
        if (d < bestD) {
          bestD = d;
          best = pool[i];
        }
      }
      return { kind: 'node', n: best };
    }
    if (key === 'building site' || key === 'construction site') {
      const pool = this.buildings.filter((b) => b.state === 'construction' && b.delivered < b.required);
      if (pool.length === 0) return null;
      let best = pool[0];
      let bestD = dist(from, { x: best.accessX, z: best.accessZ });
      for (let i = 1; i < pool.length; i++) {
        const d = dist(from, { x: pool[i].accessX, z: pool[i].accessZ });
        if (d < bestD) {
          bestD = d;
          best = pool[i];
        }
      }
      return { kind: 'building', b: best };
    }
    const b = this.buildings.find(
      (x) => x.name === key || (x.state === 'construction' && `${x.name} site` === key),
    );
    if (b) return { kind: 'building', b };
    const n = this.nodes.find((x) => x.name === key);
    if (n) return { kind: 'node', n };
    const mk = this.markers.find((x) => x.name === key);
    return mk
      ? {
          kind: 'node',
          n: {
            id: `marker-${mk.name}`,
            name: mk.name,
            kind: 'materials',
            x: mk.x,
            z: mk.z,
            amount: 0,
            max: 0,
            regenPerDay: 0,
            regenAcc: 0,
          },
        }
      : null;
  }

  entityPosition(ref: EntityRef): Vec2 | null {
    switch (ref.kind) {
      case 'building': {
        const b = this.building(ref.id);
        return b ? { x: b.accessX, z: b.accessZ } : null;
      }
      case 'node':
        return this.node(ref.id) ?? null;
      case 'machine':
        return this.machine(ref.id) ?? null;
      case 'settler':
        return this.settler(ref.id) ?? null;
      case 'rover':
        return this.rover;
      case 'hero':
        return this.hero;
    }
  }

  // ───────────────────────────── World building ─────────────────────────────

  addBuilding(
    type: BuildingType,
    x: number,
    z: number,
    rotDeg = 0,
    state: Building['state'] = 'operational',
    opts: { name?: string; required?: number } = {},
  ): Building {
    const def = BUILDING_DEFS[type];
    const count = this.buildings.filter((b) => b.type === type).length;
    const name = opts.name ?? (count === 0 ? def.scriptName : `${def.scriptName} ${count + 1}`);
    const rad = (rotDeg * Math.PI) / 180;
    const quarter = rotDeg % 180 !== 0;
    const halfDepth = (quarter ? def.padW : def.padD) / 2;
    // Front of the building faces +z before rotation.
    const fx = Math.sin(rad);
    const fz = Math.cos(rad);
    const reach = halfDepth + 2.6;
    const access = this.snapWalkable(x + fx * reach, z + fz * reach);
    const b: Building = {
      id: this.uid('b'),
      type,
      name,
      x,
      z,
      rotDeg,
      accessX: access.x,
      accessZ: access.z,
      state,
      progress: state === 'operational' ? 1 : 0,
      delivered: 0,
      required: opts.required ?? (state === 'operational' ? 0 : def.cost),
      stock: emptyStock(),
      powered: false,
      workers: [],
      produce: 0,
      booted: false,
    };
    this.buildings.push(b);
    this.blockFootprint(b, true);
    if (state === 'construction') this.emit({ type: 'construction-started', buildingId: b.id });
    this.updatePower();
    return b;
  }

  footprint(type: BuildingType, rotDeg: number): { hw: number; hd: number } {
    const def = BUILDING_DEFS[type];
    const quarter = rotDeg % 180 !== 0;
    return { hw: (quarter ? def.padD : def.padW) / 2, hd: (quarter ? def.padW : def.padD) / 2 };
  }

  private blockFootprint(b: Building, blocked: boolean): void {
    const g = this.terrain.grid;
    const { hw, hd } = this.footprint(b.type, b.rotDeg);
    const inset = Math.min(0.45, Math.min(hw, hd) * 0.3);
    const minX = Math.floor((b.x - hw + inset - g.originX) / g.cellSize);
    const maxX = Math.floor((b.x + hw - inset - g.originX) / g.cellSize);
    const minZ = Math.floor((b.z - hd + inset - g.originZ) / g.cellSize);
    const maxZ = Math.floor((b.z + hd - inset - g.originZ) / g.cellSize);
    for (let cz = Math.max(0, minZ); cz <= Math.min(g.rows - 1, maxZ); cz++) {
      for (let cx = Math.max(0, minX); cx <= Math.min(g.cols - 1, maxX); cx++) {
        g.cells[cz * g.cols + cx] = blocked ? 0 : 1;
      }
    }
  }

  addNode(
    name: string,
    kind: ResourceKind,
    x: number,
    z: number,
    amount: number,
    regenPerDay = 0,
  ): ResourceNode {
    const n: ResourceNode = {
      id: this.uid('n'),
      name,
      kind,
      x,
      z,
      amount,
      max: amount,
      regenPerDay,
      regenAcc: 0,
    };
    this.nodes.push(n);
    return n;
  }

  addMachine(
    name: string,
    x: number,
    z: number,
    state: Machine['state'],
    repairCost = 0,
    repairKits = 0,
  ): Machine {
    const m: Machine = {
      id: this.uid('m'),
      name,
      kind: 'hauler',
      x,
      z,
      yaw: 0,
      path: [],
      speed: 0,
      state,
      cargo: 0,
      cargoKind: null,
      capacity: BALANCE.haulerCapacity,
      programId: null,
      runtime: null,
      action: null,
      actionResult: 'done',
      bubble: null,
      repairCost,
      repairKits,
      target: null,
      stats: { trips: 0, delivered: 0, idleSeconds: 0 },
      odometer: 0,
    };
    this.machines.push(m);
    return m;
  }

  static inferProfession(role: Settler['role'], model: string): Profession {
    if (model === 'p3-scout-female') return 'scout';
    if (model === 'p3-mechanic-punk') return 'mechanic';
    if (role === 'mara' || model === 'p3-worker-builder' || model === 'p3-worker-builder-female') return 'engineer';
    if (role === 'teo' || model === 'p3-worker-technician') return 'farmer';
    return 'worker';
  }

  addSettler(
    name: string,
    role: Settler['role'],
    model: string,
    x: number,
    z: number,
    canWork?: boolean,
    profession?: Profession,
  ): Settler {
    const prof = profession ?? GameWorld.inferProfession(role, model);
    const worker = canWork ?? (role === 'ruth' ? false : true);
    const s: Settler = {
      id: this.uid('s'),
      name,
      role,
      profession: prof,
      canWork: worker,
      model,
      x,
      z,
      yaw: 0,
      path: [],
      speed: 0,
      job: 'idle',
      homeId: null,
      morale: 60,
      hunger: 0,
      hungry: false,
      hungryDays: 0,
      task: { kind: 'none' },
      clip: 'Idle_Loop',
      carrying: null,
      status: worker ? 'Settling in' : 'Resident',
      workTimer: 0,
    };
    this.settlers.push(s);
    this.assignHomes();
    return s;
  }

  /** True when a Floodlight's last valid program passes real isolated day/night fixture grading. */
  lampHasNightRule(b: Building): boolean {
    if (!b.codeSource) return false;
    return gradeLampProgram(b.codeSource).ok;
  }

  /** True when the building is lit (daytime, Hub/Lamp/Solar/Gen, or within 24m of an active Floodlight/Hub). */
  isBuildingLit(b: Building): boolean {
    const isNight =
      this.clockHours < BALANCE.solarDayStartHour || this.clockHours >= BALANCE.solarDayEndHour;
    if (!isNight) return true;
    if (b.type === 'hub' || b.type === 'lamp' || b.type === 'generator' || b.type === 'solar') return true;
    return this.buildings.some(
      (l) =>
        l.state === 'operational' &&
        l.powered &&
        !l.switchedOff &&
        (l.type === 'lamp' || l.type === 'hub') &&
        dist(b, l) <= 24,
    );
  }

  /** True between 18:00 and 06:00 (Solar sleeps, dark buildings slow down, radio signals come in). */
  isNightNow(): boolean {
    return this.clockHours < BALANCE.solarDayStartHour || this.clockHours >= BALANCE.solarDayEndHour;
  }

  /**
   * Moves the clock straight to the next morning, for chapter jumps only (no camp simulation).
   * In play, the ⏭ button fast-forwards instead, so food, crops and haulers keep running.
   */
  setClockToMorning(): void {
    this.setClockTo(6);
  }

  /** Moves the clock forward to the next time it reads `hour` (used by tests and debug jumps). */
  setClockTo(hour: number): void {
    const cur = this.clockHours;
    let deltaHours = hour - cur;
    if (deltaHours <= 0.25) deltaHours += 24;
    this.time += (deltaHours / 24) * BALANCE.dayNightSeconds;
    this.updatePower(0);
  }

  /** Applies a Garage upgrade to the Scout Buggy (requires operational Garage + Mechanic). */
  buyRoverUpgrade(kind: 'turbo' | 'trunk' | 'lights'): boolean {
    if (this.roverUpgrades[kind]) return false;
    const cost = 12;
    if (this.totalStock('materials') < cost) {
      this.toast(`Need ${cost} Materials for this upgrade.`, 'warn', 'world.toast.upgradeNeedMaterials', { cost });
      return false;
    }
    this.withdraw('materials', cost);
    this.roverUpgrades[kind] = true;
    this.toast(`Scout Buggy upgraded: ${kind.toUpperCase()}!`, 'good', 'world.toast.buggyUpgraded', {
      kind: kind.toUpperCase(),
    });
    this.addLog(
      'Garage',
      'building',
      `Installed Scout Buggy ${kind} upgrade.`,
      'info',
      'world.log.buggyUpgrade',
      { kind },
    );
    return true;
  }

  /** Queues settlers to walk in from the valley road. */
  queueArrivals(list: ArrivalSpec[]): void {
    this.arrivalQueue.push(...list);
  }

  addProgram(
    name: string,
    source: string,
    machineIds: string[] = [],
    readOnly = false,
    meta?: Partial<Pick<Program, 'scope' | 'description' | 'pinned' | 'isTemplate'>>,
  ): Program {
    const p: Program = {
      id: this.uid('p'),
      name,
      source,
      machineIds: [],
      readOnly,
      scope: meta?.scope ?? 'machine',
      updatedAt: Date.now(),
      description: meta?.description,
      pinned: meta?.pinned,
      isTemplate: meta?.isTemplate,
    };
    this.programs.push(p);
    for (const id of machineIds) this.assignProgram(id, p.id);
    return p;
  }

  emit(e: GameEvent): void {
    this.events.push(e);
    // A finished goal or a new arrival stops fast-forward so the player sees it happen.
    if (e.type === 'objective-done' || e.type === 'mission-done') this.skipInterrupt ??= '';
    if (e.type === 'settler-arrived') this.skipInterrupt ??= '';
    this.director?.onEvent(this, e);
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  say(lines: DialogueLine[]): void {
    this.dialogue.push(...lines);
    this.recordDialogue(lines);
  }

  /** Appends lines to the current mission's dialogue log (capped at the last 20 lines). */
  recordDialogue(lines: ReadonlyArray<DialogueLine>): void {
    for (const line of lines) {
      this.missionDialogueLog.push({ speaker: line.speaker, text: line.text });
    }
    if (this.missionDialogueLog.length > 20) {
      this.missionDialogueLog.splice(0, this.missionDialogueLog.length - 20);
    }
  }

  /** Clears the mission dialogue log and optionally seeds it with the mission intro lines. */
  resetMissionDialogueLog(initial: ReadonlyArray<DialogueLine> = []): void {
    this.missionDialogueLog = [];
    this.recordDialogue(initial);
  }

  unlock(entryId: string): void {
    if (this.library.has(entryId)) return;
    this.library.add(entryId);
    this.emit({ type: 'unlock', entryId });
  }

  toast(text: string, tone: 'info' | 'good' | 'warn' = 'info', key?: string, vars?: I18nVars): void {
    this.emit({ type: 'toast', text, tone, key, vars });
  }

  addLog(
    source: string,
    sourceKind: LogEntry['sourceKind'],
    message: string,
    level: LogEntry['level'] = 'info',
    key?: string,
    vars?: I18nVars,
  ): void {
    const h = Math.floor(this.clockHours);
    const m = Math.floor((this.clockHours - h) * 60);
    const clock = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    this.logs.push({
      id: this.logSeq++,
      day: this.day,
      clock,
      source,
      sourceKind,
      level,
      message,
      ...(key ? { key, vars } : {}),
    });
    if (this.logs.length > 120) this.logs.shift();
  }

  clearLogs(): void {
    this.logs = [];
  }

  snapWalkable(x: number, z: number): Vec2 {
    const c = this.pathfinder.worldToCell(x, z);
    if (this.pathfinder.isCellWalkable(c.gx, c.gz)) return { x, z };
    const n = this.pathfinder.findNearestWalkableCell(c.gx, c.gz, 6);
    return n ? this.pathfinder.cellToWorld(n.gx, n.gz) : { x, z };
  }

  // ───────────────────────────── Placement ─────────────────────────────

  canPlace(
    type: BuildingType,
    x: number,
    z: number,
    rotDeg: number,
    ignoreBuildingId?: string,
  ): { ok: boolean; reason?: string } {
    const { hw, hd } = this.footprint(type, rotDeg);
    if (!this.terrain.isBuildable(x, z, hw, hd))
      return { ok: false, reason: 'The ground here is too steep, on a road, or blocked by terrain.' };
    for (const b of this.buildings) {
      if (b.id === ignoreBuildingId) continue;
      const f = this.footprint(b.type, b.rotDeg);
      if (Math.abs(b.x - x) < hw + f.hw + 0.5 && Math.abs(b.z - z) < hd + f.hd + 0.5) {
        return { ok: false, reason: `Too close to ${BUILDING_DEFS[b.type].label}.` };
      }
    }
    for (const n of this.nodes) {
      if (Math.abs(n.x - x) < hw + 1.8 && Math.abs(n.z - z) < hd + 1.8)
        return { ok: false, reason: `Too close to ${n.name}.` };
    }
    for (const m of this.machines) {
      if (Math.abs(m.x - x) < hw + 0.6 && Math.abs(m.z - z) < hd + 0.6)
        return { ok: false, reason: `${m.name} is in the way.` };
    }
    return { ok: true };
  }

  placeConstruction(type: BuildingType, x: number, z: number, rotDeg: number): Building | null {
    if (!this.canPlace(type, x, z, rotDeg).ok) return null;
    const b = this.addBuilding(type, x, z, rotDeg, 'construction');
    // Wake wandering or unladen gathering settlers so they re-path around the new footprint and help build right away.
    for (const s of this.settlers) {
      if (!s.canWork || s.carrying) continue;
      if (s.task.kind === 'wander' || (s.task.kind === 'gather' && s.task.phase === 'to-node')) {
        s.task = { kind: 'none' };
        s.path = [];
      }
    }
    this.toast(
      `${BUILDING_DEFS[type].label} site placed: needs ${b.required} Materials.`,
      'info',
      'world.toast.sitePlaced',
      { label: BUILDING_DEFS[type].label, labelKey: `building.${type}.label`, required: b.required },
    );
    return b;
  }

  /** Relocates an existing player-built structure to a new valid position & rotation, preserving stock & code. */
  moveBuilding(id: string, x: number, z: number, rotDeg: number): { ok: boolean; reason?: string } {
    const b = this.building(id);
    if (!b) return { ok: false, reason: 'Building not found.' };
    if (b.type === 'hub' || b.type === 'generator') {
      return { ok: false, reason: 'Fixed valley landmarks cannot be moved.' };
    }
    const check = this.canPlace(b.type, x, z, rotDeg, b.id);
    if (!check.ok) return check;
    this.blockFootprint(b, false);
    b.x = x;
    b.z = z;
    b.rotDeg = rotDeg;
    const def = BUILDING_DEFS[b.type];
    const rad = (rotDeg * Math.PI) / 180;
    const quarter = rotDeg % 180 !== 0;
    const halfDepth = (quarter ? def.padW : def.padD) / 2;
    const fx = Math.sin(rad);
    const fz = Math.cos(rad);
    const access = this.snapWalkable(x + fx * (halfDepth + 2.2), z + fz * (halfDepth + 2.2));
    b.accessX = access.x;
    b.accessZ = access.z;
    this.blockFootprint(b, true);
    // Clear stale routes so settlers/machines re-path cleanly around the relocated building.
    for (const s of this.settlers) s.path = [];
    for (const m of this.machines) {
      if (m.action?.kind === 'move' && m.action.place === b.name) {
        this.setPath(m, { x: b.accessX, z: b.accessZ }, true);
      }
    }
    this.emit({ type: 'repaired', x: b.x, z: b.z, label: def.label });
    this.toast(`Moved ${def.label}.`, 'good', 'world.toast.moved', {
      label: def.label,
      labelKey: `building.${b.type}.label`,
    });
    return { ok: true };
  }

  cancelConstruction(id: string): void {
    const b = this.building(id);
    if (!b || b.state !== 'construction') return;
    // Return delivered materials to the nearest store.
    this.depositAnywhere('materials', b.delivered);
    this.blockFootprint(b, false);
    this.buildings = this.buildings.filter((x) => x.id !== id);
    for (const s of this.settlers) {
      if ((s.task.kind === 'build' || s.task.kind === 'fetch') && s.task.siteId === id)
        s.task = { kind: 'none' };
    }
  }

  // ───────────────────────────── Resources ─────────────────────────────

  /** Removes up to `amount` from stores, fullest store first so bulk warehouses don't deadlock while the Hub empties. */
  withdraw(kind: ResourceKind, amount: number): number {
    let left = amount;
    const stores = this.buildings
      .filter((b) => BUILDING_DEFS[b.type].storage > 0 && b.stock[kind] > 0)
      .sort((a, b) => b.stock[kind] - a.stock[kind]);
    for (const b of stores) {
      if (left <= 0) break;
      const take = Math.min(left, b.stock[kind]);
      b.stock[kind] -= take;
      left -= take;
    }
    return amount - left;
  }

  depositAnywhere(kind: ResourceKind, amount: number): number {
    let left = amount;
    for (const b of this.buildings) {
      if (left <= 0) break;
      const put = Math.min(left, this.freeSpace(b));
      b.stock[kind] += put;
      left -= put;
    }
    return amount - left;
  }

  /** What a building does with a delivery of `kind`. */
  acceptance(b: Building, kind: ResourceKind): 'store' | 'construct' | 'repair' | 'none' {
    if (b.state === 'construction')
      return kind === 'materials' && b.delivered < b.required ? 'construct' : 'none';
    if (b.state === 'damaged') return kind === 'materials' && b.delivered < b.required ? 'repair' : 'none';
    if (b.type === 'workshop' && kind === 'materials' && this.logisticsEnabled()) {
      return b.stock.materials < BALANCE.bufferCapacity ? 'store' : 'none';
    }
    if (this.freeSpace(b, kind) > 0) return 'store';
    return 'none';
  }

  /** Delivers into a building. Returns the amount accepted. */
  deliverTo(b: Building, kind: ResourceKind, amount: number, by: string): number {
    const mode = this.acceptance(b, kind);
    let put = 0;
    if (mode === 'construct' || mode === 'repair') {
      put = Math.min(amount, b.required - b.delivered);
      b.delivered += put;
      if (mode === 'repair' && b.delivered >= b.required) {
        if (b.type === 'hub' || b.type === 'generator') {
          this.emit({ type: 'minigame-ready', buildingId: b.id, kind: b.type });
        } else {
          b.state = 'operational';
          b.progress = 1;
          this.emit({ type: 'repaired', x: b.x, z: b.z, label: BUILDING_DEFS[b.type].label });
        }
      }
    } else if (mode === 'store') {
      const cap =
        b.type === 'workshop' && kind === 'materials'
          ? Math.max(0, BALANCE.bufferCapacity - b.stock.materials)
          : this.freeSpace(b, kind);
      put = Math.min(amount, cap);
      b.stock[kind] += put;
    }
    if (put > 0) this.emit({ type: 'delivered', x: b.accessX, z: b.accessZ, kind, amount: put, by });
    return put;
  }

  nearestAccepting(from: Vec2, kind: ResourceKind, prefer: 'store' | 'any' = 'any'): Building | null {
    let best: Building | null = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      const mode = this.acceptance(b, kind);
      if (mode === 'none') continue;
      if (prefer === 'store' && mode !== 'store') continue;
      const d = dist(from, { x: b.accessX, z: b.accessZ });
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  // ───────────────────────────── Movement ─────────────────────────────

  setPath(m: Mover, goal: Vec2, preferRoads = false): boolean {
    const path = this.pathfinder.findPath(m.x, m.z, goal.x, goal.z, preferRoads);
    m.path = path;
    if (m === this.hero) this.heroStuck = null;
    return path.length > 0 || dist(m, goal) < 0.5;
  }

  /**
   * Pushes `pos` cleanly out of solid buildings, trees/rocks/landmarks, active scrap pile cores,
   * and vehicles so neither the Hero nor the Scout Buggy / haulers clip through world objects.
   * Returns true if any collision was resolved.
   */
  private resolveCollisions(
    pos: Vec2,
    radius: number,
    opts?: { skipMachineId?: string; isRover?: boolean; skipNodes?: boolean },
  ): boolean {
    let hit = false;
    // 1. Buildings (exact rotated AABB push-out along minimum penetration axis)
    for (const b of this.buildings) {
      const { hw: bhw, hd: bhd } = this.footprint(b.type, b.rotDeg);
      const hw = bhw + radius;
      const hd = bhd + radius;
      const dx = pos.x - b.x;
      const dz = pos.z - b.z;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        const penX = hw - Math.abs(dx);
        const penZ = hd - Math.abs(dz);
        if (penX < penZ) {
          pos.x = b.x + (dx >= 0 ? hw : -hw);
        } else {
          pos.z = b.z + (dz >= 0 ? hd : -hd);
        }
        hit = true;
      }
    }
    // 2. Natural props (trees, rocks, cliff landmarks)
    if (this.terrain.nearbyProps) {
      const props = this.terrain.nearbyProps(pos.x, pos.z, radius);
      for (const p of props) {
        const minD = p.r + radius;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2);
          if (d > 1e-4) {
            pos.x = p.x + (dx / d) * minD;
            pos.z = p.z + (dz / d) * minD;
          } else {
            pos.x = p.x + minD;
          }
          hit = true;
        }
      }
    }
    // 3. Active scrap piles / supply caches (match visual pile core so rover/hero never clip inside!)
    if (!opts?.skipNodes) {
      const nodeR = opts?.isRover ? 2.6 : 2.0;
      for (const n of this.nodes) {
        if (n.amount <= 0) continue;
        const minD = nodeR + radius;
        const dx = pos.x - n.x;
        const dz = pos.z - n.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2);
          if (d > 1e-4) {
            pos.x = n.x + (dx / d) * minD;
            pos.z = n.z + (dz / d) * minD;
          } else {
            pos.z = n.z + minD;
          }
          hit = true;
        }
      }
    }
    // 4. Hauler trucks (avoid hero/rover clipping straight through trucks; skip machine-vs-machine road deadlock)
    if (!opts?.skipMachineId) {
      for (const m of this.machines) {
        const minD = 1.35 + radius;
        const dx = pos.x - m.x;
        const dz = pos.z - m.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2);
          if (d > 1e-4) {
            pos.x = m.x + (dx / d) * minD;
            pos.z = m.z + (dz / d) * minD;
          } else {
            pos.x = m.x + minD;
          }
          hit = true;
        }
      }
    }
    // 5. Parked Scout Buggy (when unmounted and not checking the buggy itself)
    if (!opts?.isRover && !this.rover.mounted) {
      const minD = 1.4 + radius;
      const dx = pos.x - this.rover.x;
      const dz = pos.z - this.rover.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2);
        if (d > 1e-4) {
          pos.x = this.rover.x + (dx / d) * minD;
          pos.z = this.rover.z + (dz / d) * minD;
        } else {
          pos.x = this.rover.x + minD;
        }
        hit = true;
      }
    }
    return hit;
  }

  /** Follows the path; returns true on arrival. */
  private moveAlong(
    m: Mover,
    dt: number,
    maxSpeed: number,
    collider?: { radius: number; skipMachineId?: string; isRover?: boolean; skipNodes?: boolean },
  ): boolean {
    if (m.path.length === 0) {
      m.speed = Math.max(0, m.speed - maxSpeed * 4 * dt);
      return true;
    }
    const target = m.path[0];
    const dx = target.x - m.x;
    const dz = target.z - m.z;
    const d = Math.hypot(dx, dz);
    m.speed = Math.min(maxSpeed, m.speed + maxSpeed * 3 * dt);
    const step = m.speed * dt;
    if (d <= Math.max(step, 0.25)) {
      m.x = target.x;
      m.z = target.z;
      if (collider) this.resolveCollisions(m, collider.radius, collider);
      m.path.shift();
      return m.path.length === 0;
    }
    const prevX = m.x;
    const prevZ = m.z;
    m.x += (dx / d) * step;
    m.z += (dz / d) * step;
    if (collider) {
      const hit = this.resolveCollisions(m, collider.radius, collider);
      if (hit && Math.hypot(m.x - prevX, m.z - prevZ) < step * 0.2 && d < collider.radius + 3.0) {
        m.path.shift();
        return m.path.length === 0;
      }
    }
    m.yaw = lerpAngle(m.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
    return false;
  }

  private face(m: Mover, p: Vec2, dt: number): void {
    const dx = p.x - m.x;
    const dz = p.z - m.z;
    if (Math.hypot(dx, dz) > 0.2) m.yaw = lerpAngle(m.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
  }

  // ───────────────────────────── Hero commands ─────────────────────────────

  heroMoveTo(x: number, z: number): void {
    const goal = this.snapWalkable(x, z);
    if (this.setPath(this.hero, goal)) {
      this.hero.task = { kind: 'move' };
      this.hero.status = this.rover.mounted ? 'Driving Scout Buggy' : 'Walking';
    } else {
      this.emit({ type: 'hero-blocked', message: "Can't find a way there." });
    }
  }

  /** Mounts or dismounts the personal Scout SUV. Walks to it first if out of reach. */
  toggleRover(): 'mounted' | 'dismounted' | 'walking' {
    const h = this.hero;
    const r = this.rover;
    if (r.mounted) {
      r.mounted = false;
      r.speed = 0;
      this.roverInput.x = 0;
      this.roverInput.z = 0;
      this.roverInput.boost = false;
      const sideX = r.x + Math.cos(r.yaw) * 2.4;
      const sideZ = r.z - Math.sin(r.yaw) * 2.4;
      const spot = this.snapWalkable(sideX, sideZ);
      h.x = spot.x;
      h.z = spot.z;
      h.path = [];
      h.task = { kind: 'none' };
      h.status = 'Ready';
      return 'dismounted';
    }
    if (dist(h, r) <= 6.5) {
      if (this.roverDamaged) {
        if (this.totalStock('materials') < 4) {
          this.emit({
            type: 'hero-blocked',
            message: 'Repairing the Scout Buggy takes 4 Materials. Deliver scrap to the Camp Supply Crate first.',
          });
          return 'walking';
        }
        this.emit({ type: 'minigame-ready', buildingId: '', kind: 'signal-match' });
        return 'walking';
      }
      r.mounted = true;
      h.x = r.x;
      h.z = r.z;
      h.yaw = r.yaw;
      h.path = [];
      h.task = { kind: 'none' };
      h.status = 'Driving Scout Buggy';
      this.flags.add('drove_rover');
      return 'mounted';
    }
    const goal = this.snapWalkable(r.x, r.z);
    if (this.setPath(h, goal)) {
      h.task = { kind: 'mountRover' };
      h.status = 'Heading to Scout Buggy';
    }
    return 'walking';
  }

  /** Cycles Scout SUV headlights between auto (night), always on, and off. */
  cycleRoverHeadlights(): Rover['headlights'] {
    const order: Rover['headlights'][] = ['auto', 'on', 'off'];
    const next = order[(order.indexOf(this.rover.headlights) + 1) % order.length];
    this.rover.headlights = next;
    this.emit({
      type: 'toast',
      text: `Scout Buggy headlights: ${next.toUpperCase()}`,
      tone: 'info',
    });
    return next;
  }

  /** Fires a mobile field-scanner radar pulse from the Scout SUV, reporting nearby scrap & issues. */
  roverScan(): void {
    this.rover.scanAt = this.time;
    const scraps = this.nodes.filter((n) => n.kind === 'materials' && n.amount > 0);
    const totalMat = scraps.reduce((sum, n) => sum + n.amount, 0);
    scraps.sort((a, b) => dist(this.rover, a) - dist(this.rover, b));
    const nearest = scraps[0];
    const brokenMachines = this.machines.filter((m) => m.state === 'broken' || m.state === 'error').length;
    const damagedBlds = this.buildings.filter((b) => b.state === 'damaged').length;
    const parts: string[] = [];
    if (nearest) {
      parts.push(
        `${scraps.length} scrap piles (${totalMat} Mat) · Nearest: ${nearest.name} (${Math.round(dist(this.rover, nearest))}m)`,
      );
    } else {
      parts.push('No scrap piles remaining');
    }
    if (brokenMachines > 0) parts.push(`${brokenMachines} broken machine${brokenMachines > 1 ? 's' : ''}`);
    if (damagedBlds > 0) parts.push(`${damagedBlds} damaged building${damagedBlds > 1 ? 's' : ''}`);
    const summary = `Field Scan: ${parts.join(' · ')}`;
    this.addLog('Scout SUV', 'system', summary, 'info');
    this.emit({ type: 'toast', text: summary, tone: 'good' });
  }

  heroInteract(target: EntityRef): void {
    if (target.kind === 'rover') {
      this.toggleRover();
      return;
    }
    const h = this.hero;
    const pos = this.entityPosition(target);
    if (!pos) return;
    const goal = this.snapWalkable(pos.x, pos.z);
    if (target.kind === 'node') {
      const n = this.node(target.id)!;
      if (h.carrying && h.carrying.kind !== n.kind) {
        this.emit({ type: 'hero-blocked', message: 'Your hands are full. Deliver what you carry first.' });
        return;
      }
      if (h.carrying && h.carrying.amount >= BALANCE.heroCapacity) {
        this.emit({ type: 'hero-blocked', message: 'You are carrying as much as you can.' });
        return;
      }
      if (n.amount <= 0) {
        this.emit({ type: 'hero-blocked', message: `The ${n.name} is empty.` });
        return;
      }
      this.setPath(h, goal);
      h.task = { kind: 'gather', nodeId: n.id, phase: 'to-node', timer: 0 };
      h.status = `Going to ${n.name}`;
      return;
    }
    if (target.kind === 'building') {
      const b = this.building(target.id)!;
      this.setPath(h, goal);
      if (h.carrying && this.acceptance(b, h.carrying.kind) !== 'none') {
        h.task = { kind: 'deliver', buildingId: b.id };
        h.status = `Delivering to ${BUILDING_DEFS[b.type].label}`;
      } else if (b.state === 'damaged') {
        h.task = { kind: 'fix', buildingId: b.id, phase: 'to', timer: 0 };
        h.status = `Fixing the ${BUILDING_DEFS[b.type].label}`;
      } else if (b.state === 'construction') {
        h.task = { kind: 'build', buildingId: b.id, phase: 'to' };
        h.status = `Building ${BUILDING_DEFS[b.type].label}`;
      } else {
        h.task = { kind: 'interact', target, phase: 'to', timer: 0 };
        h.status = `Going to ${BUILDING_DEFS[b.type].label}`;
      }
      return;
    }
    if (target.kind === 'machine') {
      const m = this.machine(target.id)!;
      if (m.state === 'malfunction') {
        this.heroShutDown(m.id);
        return;
      }
      this.setPath(h, goal);
      if (m.state === 'broken') {
        h.task = { kind: 'repairMachine', machineId: m.id, phase: 'to', timer: 0 };
        h.status = `Repairing ${m.name}`;
      } else {
        h.task = { kind: 'interact', target, phase: 'to', timer: 0 };
        h.status = `Going to ${m.name}`;
      }
      return;
    }
    this.setPath(h, goal);
    h.task = { kind: 'interact', target, phase: 'to', timer: 0 };
  }

  /** Why the hero can't fix a damaged building yet, or null when they can. */
  fixBlocker(b: Building): string | null {
    const need = Math.max(0, b.required - b.delivered);
    if (b.type === 'hub' || b.type === 'generator') {
      if (need > 0)
        return `Carry ${need} Materials from the scrap pile to the ${BUILDING_DEFS[b.type].label} first.`;
      return null;
    }
    if (this.totalStock('materials') < need)
      return `Fixing the ${BUILDING_DEFS[b.type].label} takes ${need} Materials. Gather some from a scrap pile.`;
    return null;
  }

  getOrCreateScrapPile(nodeId: string): ScrapItem[] {
    let items = this.scrapPiles.get(nodeId);
    if (!items) {
      const n = this.node(nodeId);
      const remaining = n ? n.amount : 16;
      const pileKind = n?.kind === 'supplies' ? 'supplies' : 'materials';
      items = createScrapPileItems(() => this.rand(), remaining, pileKind);
      this.scrapPiles.set(nodeId, items);
    }
    return items;
  }

  /** Completes Scrap/Food Picking: deducts 1 from the pile per picked item and puts the scaled reward in the hero's hands. */
  completeScrapPicking(nodeId: string, totalMaterials: number, pickedCount = 1): boolean {
    const n = this.node(nodeId);
    if (!n || n.amount <= 0) return false;
    const pileLoss = Math.min(n.amount, Math.max(1, Math.round(pickedCount)));
    const gained = Math.max(0, Math.round(totalMaterials));
    n.amount -= pileLoss;
    this.scrapPiles.delete(nodeId);
    this.hero.carrying = { kind: n.kind, amount: gained };
    this.hero.task = { kind: 'none' };
    this.hero.status = n.kind === 'supplies' ? 'Carrying food' : 'Carrying salvage';
    this.flags.add(n.kind === 'supplies' ? 'hero_gathered_supplies' : 'hero_gathered_materials');
    this.emit({ type: 'picked', x: n.x, z: n.z, kind: n.kind, amount: gained, by: 'hero' });
    return true;
  }

  /** Completes Signal Match: spends 4 Materials from storage and makes the Scout Buggy drivable. */
  completeSignalMatch(): boolean {
    if (!this.roverDamaged || this.totalStock('materials') < 4) return false;
    let rem = 4;
    for (const b of this.buildings) {
      if (rem <= 0) break;
      const take = Math.min(rem, b.stock.materials);
      if (take > 0) {
        b.stock.materials -= take;
        rem -= take;
      }
    }
    this.roverDamaged = false;
    this.rover.headlights = 'on';
    this.flags.add('demo_rover_repaired');
    this.emit({ type: 'repaired', x: this.rover.x, z: this.rover.z, label: 'Scout Buggy' });
    return true;
  }

  /** Completes Power Path on the Battery Bank (substation) in Hackathon Demo without replacing Generator Logic Gates. */
  completePowerPath(): boolean {
    const b = this.buildings.find((x) => x.type === 'substation' && x.state === 'damaged');
    if (!b) return false;
    b.delivered = b.required;
    b.state = 'operational';
    b.progress = 1;
    this.flags.add('demo_power_path_done');
    this.emit({ type: 'repaired', x: b.x, z: b.z, label: BUILDING_DEFS[b.type].label });
    this.updatePower();
    return true;
  }

  /** Completes the guided boot/startup mini-game for a repaired Hub or Generator. */
  completeMinigame(kind: 'hub' | 'generator'): boolean {
    const b = this.buildings.find((x) => x.type === kind && x.state === 'damaged');
    if (!b) return false;
    b.delivered = b.required;
    b.state = 'operational';
    b.progress = 1;
    if (kind === 'hub') {
      b.booted = true;
      this.flags.add('hub_powered');
      this.emit({ type: 'hub-boot' });
    } else {
      this.flags.add('generator_powered');
      if (!this.flags.has('generator_stabilized')) {
        this.generatorOverloaded = true;
      }
      this.emit({ type: 'repaired', x: b.x, z: b.z, label: BUILDING_DEFS[b.type].label });
    }
    this.flags.add(`fixed_${kind}`);
    this.updatePower();
    this.assignHomes();
    return true;
  }

  /** Sends the hero to fix a damaged building with Materials from storage. */
  heroFix(buildingId: string): void {
    const b = this.building(buildingId);
    if (!b || b.state !== 'damaged') return;
    const blocked = this.fixBlocker(b);
    if (blocked) {
      this.emit({ type: 'hero-blocked', message: blocked });
      return;
    }
    this.setPath(this.hero, this.snapWalkable(b.accessX, b.accessZ));
    this.hero.task = { kind: 'fix', buildingId: b.id, phase: 'to', timer: 0 };
    this.hero.status = `Fixing the ${BUILDING_DEFS[b.type].label}`;
  }

  /** Sends the hero to a malfunctioning machine to switch it off at its panel. */
  heroShutDown(machineId: string): void {
    const m = this.machine(machineId);
    if (!m || m.state !== 'malfunction') return;
    if (this.heroNear(m)) {
      this.shutDownMachine(m.id);
      return;
    }
    this.setPath(this.hero, this.snapWalkable(m.x, m.z));
    this.hero.task = {
      kind: 'interact',
      target: { kind: 'machine', id: m.id },
      phase: 'to',
      timer: 0,
      then: 'shutdown',
    };
    this.hero.status = `Chasing ${m.name}`;
  }

  heroNear(p: Vec2, reach: number = BALANCE.reach + 1.5): boolean {
    return dist(this.hero, p) <= reach;
  }

  private heroStuck: { x: number; z: number; t: number } | null = null;

  private tickHero(dt: number): void {
    const h = this.hero;
    const r = this.rover;
    const t = h.task;
    const carrying = Boolean(h.carrying);
    const walkClip = carrying ? 'Walk_Carry_Loop' : 'Jog_Fwd_Loop';

    // Direct screen-aligned WASD driving when mounted in the Scout 4x4 (real-time speed, unaffected by 3x sim speed!)
    const hasInput = Math.hypot(this.roverInput.x, this.roverInput.z) > 0.05;
    if (r.mounted && (hasInput || (h.path.length === 0 && r.speed > 0.05))) {
      if (hasInput) {
        h.path = [];
        h.task = { kind: 'none' };
      }
      const rdt = dt * this.roverSpeedScale;
      const boostMult = this.roverUpgrades.turbo ? 32.0 : 25.0;
      const topSpeed = this.roverInput.boost ? boostMult : 15.0;
      const targetSpeed = hasInput ? topSpeed : 0;
      const accel = hasInput ? (this.roverInput.boost ? 65 : 42) : 45;
      if (r.speed < targetSpeed) r.speed = Math.min(targetSpeed, r.speed + accel * rdt);
      else if (r.speed > targetSpeed) r.speed = Math.max(targetSpeed, r.speed - accel * rdt);

      if (hasInput) {
        const wantYaw = Math.atan2(this.roverInput.x, this.roverInput.z);
        r.yaw = lerpAngle(r.yaw, wantYaw, Math.min(1, rdt * 10));
      }

      const step = r.speed * rdt;
      const nx = r.x + Math.sin(r.yaw) * step;
      const nz = r.z + Math.cos(r.yaw) * step;
      const half = 268;
      // 4x4 off-road capability: climbs hills & rocky ridges (slope < 0.82) that the Hero cannot walk on,
      // while colliding solidly with buildings, trees, rocks, cliff landmarks, scrap piles, and hauler trucks.
      const roverRadius = 1.35;
      const canDrive = (x: number, z: number) => {
        if (Math.abs(x) >= half || Math.abs(z) >= half) return false;
        for (const b of this.buildings) {
          const { hw: bhw, hd: bhd } = this.footprint(b.type, b.rotDeg);
          if (Math.abs(x - b.x) < bhw + roverRadius && Math.abs(z - b.z) < bhd + roverRadius) return false;
        }
        if (this.terrain.nearbyProps) {
          for (const p of this.terrain.nearbyProps(x, z, roverRadius)) {
            const minD = p.r + roverRadius;
            if ((x - p.x) * (x - p.x) + (z - p.z) * (z - p.z) < minD * minD) return false;
          }
        }
        for (const n of this.nodes) {
          if (n.amount <= 0) continue;
          const minD = 2.6 + roverRadius;
          if ((x - n.x) * (x - n.x) + (z - n.z) * (z - n.z) < minD * minD) return false;
        }
        for (const m of this.machines) {
          const minD = 1.45 + roverRadius;
          if ((x - m.x) * (x - m.x) + (z - m.z) * (z - m.z) < minD * minD) return false;
        }
        if (this.terrain.slopeAt) {
          return this.terrain.slopeAt(x, z) < 0.82;
        }
        const c = this.pathfinder.worldToCell(x, z);
        return this.pathfinder.isCellWalkable(c.gx, c.gz);
      };
      if (canDrive(nx, nz)) {
        r.x = nx;
        r.z = nz;
        r.odometer += Math.abs(step);
      } else {
        // Solid impact stop + gentle bounce-back + spark/dust/shake VFX at the exact bumper contact point
        const impactDir = r.speed >= 0 ? 1 : -1;
        const impactStrength = Math.min(1, Math.abs(r.speed) / 18);
        if (impactStrength > 0.15 && this.time - this.lastImpactAt > 0.35) {
          this.lastImpactAt = this.time;
          const bumperOffset = 1.95 * impactDir;
          this.emit({
            type: 'impact',
            x: r.x + Math.sin(r.yaw) * bumperOffset,
            z: r.z + Math.cos(r.yaw) * bumperOffset,
            strength: impactStrength,
          });
        }
        const backX = r.x - Math.sin(r.yaw) * 0.12 * impactDir;
        const backZ = r.z - Math.cos(r.yaw) * 0.12 * impactDir;
        if (canDrive(backX, backZ)) {
          r.x = backX;
          r.z = backZ;
        }
        r.speed = 0;
      }
      this.resolveCollisions(r, roverRadius, { isRover: true });
      h.x = r.x;
      h.z = r.z;
      h.yaw = r.yaw;
      h.speed = Math.abs(r.speed);
      h.status = 'Driving Scout 4×4';
      h.clip = 'Idle_Loop';
      this.heroStuck = null;
      return;
    }

    const moveSpeed = r.mounted
      ? BALANCE.roverSpeed * this.roverSpeedScale
      : carrying
        ? BALANCE.heroSpeed * 0.75
        : BALANCE.heroSpeed;
    const arrived = this.moveAlong(h, dt, moveSpeed, {
      radius: r.mounted ? 1.25 : 0.45,
      isRover: r.mounted,
    });
    if (r.mounted) {
      const dx = h.x - r.x;
      const dz = h.z - r.z;
      const moved = Math.hypot(dx, dz);
      r.x = h.x;
      r.z = h.z;
      r.yaw = h.yaw;
      r.odometer += moved;
      r.speed = dt > 0 ? moved / dt : 0;
    }
    if (!arrived) {
      if (this.flags.has('demo_mode') && !r.mounted) {
        if (t.kind === 'gather') {
          const n = this.node(t.nodeId);
          if (n && (n.kind === 'materials' || n.kind === 'supplies') && n.amount > 0 && dist(h, n) <= 3.6) {
            h.path = [];
            h.task = { kind: 'none' };
            h.status = 'Ready';
            h.clip = 'Idle_Loop';
            this.emit({ type: 'minigame-ready', buildingId: '', kind: 'scrap', nodeId: n.id });
            return;
          }
        } else if (t.kind === 'mountRover' && this.roverDamaged && dist(h, r) <= 4.5) {
          h.path = [];
          h.task = { kind: 'none' };
          h.status = 'Ready';
          h.clip = 'Idle_Loop';
          if (this.totalStock('materials') < 4) {
            this.emit({
              type: 'hero-blocked',
              message: 'Repairing the Scout Buggy takes 4 Materials. Deliver scrap to the Camp Supply Crate first.',
            });
          } else {
            this.emit({ type: 'minigame-ready', buildingId: '', kind: 'signal-match' });
          }
          return;
        } else if (t.kind === 'fix') {
          const b = this.building(t.buildingId);
          if (b && dist(h, { x: b.accessX, z: b.accessZ }) <= 4.0) {
            if (b.type === 'hub' || b.type === 'generator' || (this.flags.has('demo_mode') && b.type === 'substation')) {
              if (b.delivered >= b.required) {
                h.path = [];
                h.task = { kind: 'none' };
                h.status = 'Ready';
                h.clip = 'Idle_Loop';
                this.emit({
                  type: 'minigame-ready',
                  buildingId: b.id,
                  kind: b.type === 'substation' ? 'power-path' : b.type,
                });
                return;
              }
            }
          }
        }
      }
      if (this.heroStuck && Math.hypot(h.x - this.heroStuck.x, h.z - this.heroStuck.z) < 0.08) {
        this.heroStuck.t += dt;
        if (this.heroStuck.t > 2.5) {
          // Wedged against a building/node corner: clear waypoint so the hero advances instead of freezing forever.
          h.path.shift();
          this.heroStuck.t = 0;
        }
      } else {
        this.heroStuck = { x: h.x, z: h.z, t: 0 };
      }
      h.clip = walkClip;
      return;
    }
    this.heroStuck = null;
    switch (t.kind) {
      case 'none':
        h.clip = 'Idle_Loop';
        return;
      case 'mountRover':
        if (this.roverDamaged) {
          h.task = { kind: 'none' };
          h.status = 'Ready';
          h.clip = 'Idle_Loop';
          if (this.totalStock('materials') < 4) {
            this.emit({
              type: 'hero-blocked',
              message: 'Repairing the Scout Buggy takes 4 Materials. Deliver scrap to the Camp Supply Crate first.',
            });
          } else {
            this.emit({ type: 'minigame-ready', buildingId: '', kind: 'signal-match' });
          }
          return;
        }
        r.mounted = true;
        h.x = r.x;
        h.z = r.z;
        h.yaw = r.yaw;
        h.task = { kind: 'none' };
        h.status = 'Driving Scout Buggy';
        h.clip = 'Idle_Loop';
        this.flags.add('drove_rover');
        return;
      case 'move':
        h.task = { kind: 'none' };
        h.status = r.mounted ? 'Driving Scout Buggy' : 'Ready';
        h.clip = 'Idle_Loop';
        return;
      case 'gather': {
        const n = this.node(t.nodeId);
        if (!n) {
          h.task = { kind: 'none' };
          return;
        }
        this.face(h, n, dt);
        if (this.flags.has('demo_mode') && !this.rover.mounted && (n.kind === 'materials' || n.kind === 'supplies') && n.amount > 0) {
          h.task = { kind: 'none' };
          h.status = 'Ready';
          h.clip = 'Idle_Loop';
          this.emit({ type: 'minigame-ready', buildingId: '', kind: 'scrap', nodeId: n.id });
          return;
        }
        if (t.phase === 'to-node') {
          t.phase = 'work';
          t.timer = this.logisticsEnabled() && !this.rover.mounted ? BALANCE.heroGatherSecondsLate : BALANCE.heroGatherSeconds;
        }
        h.clip = 'PickUp_Table';
        t.timer -= dt;
        if (t.timer <= 0) {
          const roverCap = this.roverUpgrades.trunk ? 10 : BALANCE.roverCapacity;
          const cap = r.mounted ? roverCap : BALANCE.heroCapacity;
          const room = cap - (h.carrying?.amount ?? 0);
          const take = Math.min(room, n.amount);
          n.amount -= take;
          if (take > 0) {
            h.carrying = { kind: n.kind, amount: (h.carrying?.amount ?? 0) + take };
            this.emit({ type: 'picked', x: n.x, z: n.z, kind: n.kind, amount: take, by: 'hero' });
            this.flags.add(`hero_gathered_${n.kind}`);
          }
          // Auto-deliver to the nearest place that accepts it (from mission 1.1 on).
          const dest =
            h.carrying && this.flags.has('hero_auto_deliver')
              ? this.nearestAccepting(h, h.carrying.kind)
              : null;
          if (dest) {
            this.setPath(h, { x: dest.accessX, z: dest.accessZ });
            h.task = { kind: 'deliver', buildingId: dest.id };
            h.status = `Carrying to ${BUILDING_DEFS[dest.type].label}`;
          } else {
            h.task = { kind: 'none' };
            h.status = h.carrying ? 'Carrying salvage' : 'Ready';
          }
        }
        return;
      }
      case 'deliver': {
        const b = this.building(t.buildingId);
        if (b && h.carrying) {
          const amount = h.carrying.amount;
          const put = amount > 0 ? this.deliverTo(b, h.carrying.kind, amount, 'hero') : 0;
          h.carrying.amount -= put;
          if (h.carrying.amount <= 0) h.carrying = null;
          if (put === 0 && amount > 0)
            this.emit({ type: 'hero-blocked', message: `${BUILDING_DEFS[b.type].label} can't take that.` });
        }
        h.task = { kind: 'none' };
        h.status = 'Ready';
        h.clip = 'Interact';
        return;
      }
      case 'build': {
        const b = this.building(t.buildingId);
        if (!b || b.state !== 'construction') {
          h.task = { kind: 'none' };
          h.status = 'Ready';
          return;
        }
        this.face(h, b, dt);
        t.phase = 'work';
        const workable = b.delivered / Math.max(1, b.required);
        if (b.progress >= workable - 1e-6) {
          h.clip = 'Idle_FoldArms_Loop';
          h.status = 'Waiting for Materials';
          return;
        }
        h.clip = 'Fixing_Kneeling';
        h.status = `Building ${BUILDING_DEFS[b.type].label}`;
        this.addBuildWork(b, dt * 1.5);
        return;
      }
      case 'repairMachine': {
        const m = this.machine(t.machineId);
        if (!m || m.state !== 'broken') {
          h.task = { kind: 'none' };
          return;
        }
        this.face(h, m, dt);
        if (t.phase === 'to') {
          const have =
            (h.carrying?.kind === 'materials' ? h.carrying.amount : 0) + this.totalStock('materials');
          if (m.repairKits > 0 && this.totalStock('repairKits') < m.repairKits) {
            this.emit({
              type: 'hero-blocked',
              message: `${m.name} needs ${m.repairKits} Repair Kit. A Workshop makes them.`,
            });
            h.task = { kind: 'none' };
            h.status = 'Ready';
            return;
          }
          if (have < m.repairCost) {
            this.emit({
              type: 'hero-blocked',
              message: `${m.name} needs ${m.repairCost} Materials to repair. Gather some from a scrap pile.`,
            });
            h.task = { kind: 'none' };
            h.status = 'Ready';
            return;
          }
          t.phase = 'work';
          t.timer = 3;
        }
        h.clip = 'Fixing_Kneeling';
        t.timer -= dt;
        if (t.timer <= 0) {
          let need = m.repairCost;
          if (h.carrying?.kind === 'materials') {
            const use = Math.min(need, h.carrying.amount);
            h.carrying.amount -= use;
            need -= use;
            if (h.carrying.amount <= 0) h.carrying = null;
          }
          if (need > 0) this.withdraw('materials', need);
          if (m.repairKits > 0) this.withdraw('repairKits', m.repairKits);
          m.state = 'idle';
          this.emit({ type: 'repaired', x: m.x, z: m.z, label: m.name });
          this.flags.add(`repaired_${m.name.toLowerCase()}`);
          h.task = { kind: 'none' };
          h.status = 'Ready';
        }
        return;
      }
      case 'fix': {
        const b = this.building(t.buildingId);
        if (!b || b.state !== 'damaged') {
          h.task = { kind: 'none' };
          h.status = 'Ready';
          return;
        }
        this.face(h, b, dt);
        if (t.phase === 'to') {
          if (b.type === 'substation' && this.flags.has('demo_mode')) {
            h.task = { kind: 'none' };
            h.status = 'Ready';
            h.clip = 'Idle_Loop';
            this.emit({ type: 'minigame-ready', buildingId: b.id, kind: 'power-path' });
            return;
          }
          if (b.type === 'hub' || b.type === 'generator') {
            if (b.delivered >= b.required) {
              h.task = { kind: 'none' };
              h.status = 'Ready';
              h.clip = 'Idle_Loop';
              this.emit({ type: 'minigame-ready', buildingId: b.id, kind: b.type });
              return;
            }
          }
          const blocked = this.fixBlocker(b);
          if (blocked) {
            this.emit({ type: 'hero-blocked', message: blocked });
            h.task = { kind: 'none' };
            h.status = 'Ready';
            return;
          }
          t.phase = 'work';
          t.timer = BALANCE.fixSeconds;
        }
        h.clip = 'Fixing_Kneeling';
        t.timer -= dt;
        if (t.timer <= 0) {
          const need = Math.max(0, b.required - b.delivered);
          this.withdraw('materials', need);
          b.delivered = b.required;
          b.state = 'operational';
          b.progress = 1;
          if (b.type === 'hub') {
            b.booted = true;
            this.flags.add('hub_powered');
            this.emit({ type: 'hub-boot' });
          } else {
            this.emit({ type: 'repaired', x: b.x, z: b.z, label: BUILDING_DEFS[b.type].label });
          }
          this.flags.add(`fixed_${b.type}`);
          this.updatePower();
          this.assignHomes();
          h.task = { kind: 'none' };
          h.status = 'Ready';
        }
        return;
      }
      case 'interact': {
        const p = this.entityPosition(t.target);
        if (p) this.face(h, p, dt);
        if (t.phase === 'to') {
          if (t.then === 'shutdown' && t.target.kind === 'machine') {
            const m = this.machine(t.target.id);
            if (m && dist(h, m) > BALANCE.reach + 3) {
              // The machine moved on: follow it.
              this.setPath(h, this.snapWalkable(m.x, m.z));
              return;
            }
            if (m) this.shutDownMachine(m.id);
          }
          t.phase = 'act';
          t.timer = 0.6;
          this.emit({ type: 'hero-reached', target: t.target });
        }
        h.clip = 'Interact';
        t.timer -= dt;
        if (t.timer <= 0) {
          h.task = { kind: 'none' };
          h.status = 'Ready';
        }
        return;
      }
    }
  }

  // ───────────────────────────── Construction ─────────────────────────────

  addBuildWork(b: Building, seconds: number): void {
    const def = BUILDING_DEFS[b.type];
    const workable = b.delivered / Math.max(1, b.required);
    b.progress = Math.min(workable, b.progress + seconds / Math.max(1, def.buildSeconds));
    if (b.progress >= 1 - 1e-6 && b.delivered >= b.required) {
      b.state = 'operational';
      b.progress = 1;
      this.emit({ type: 'construction-done', buildingId: b.id });
      this.toast(`${def.label} complete!`, 'good', 'world.toast.complete', {
        label: def.label,
        labelKey: `building.${b.type}.label`,
      });
      this.assignHomes();
      this.updatePower();
    }
  }

  // ───────────────────────────── Programs & machines ─────────────────────────────

  assignProgram(machineId: string, programId: string): void {
    const m = this.machine(machineId);
    const p = this.program(programId);
    if (!m || !p) return;
    for (const other of this.programs) other.machineIds = other.machineIds.filter((id) => id !== machineId);
    p.machineIds.push(machineId);
    m.programId = programId;
    m.runtime = null;
  }

  /** Checks source. Legacy MERIDIAN code may also name the old route markers. */
  analyze(source: string, legacy = false): Diagnostic[] {
    return analyzeProgram(source, { places: this.scriptPlaces(legacy), orders: false }).diagnostics;
  }

  /** Saves new source. Returns diagnostics; the program only changes when there are no errors. */
  setProgramSource(programId: string, source: string): Diagnostic[] {
    const p = this.program(programId);
    if (!p || p.readOnly) return [];
    const diags = this.analyze(source);
    p.source = source;
    p.updatedAt = Date.now();
    return diags;
  }

  /** Starts (or restarts) the program on every machine assigned to it. */
  runProgram(
    programId: string,
    opts?: { recordLearning?: boolean },
  ): { ok: boolean; diagnostics: Diagnostic[] } {
    const p = this.program(programId);
    if (!p) return { ok: false, diagnostics: [] };
    const res = analyzeProgram(p.source, { places: this.scriptPlaces(), orders: false });
    const recordLearning = opts?.recordLearning !== false;
    if (recordLearning && p.machineIds.some((id) => this.machine(id)?.name === 'Cart-1')) {
      this.director?.onCartRun?.(!hasErrors(res.diagnostics), res.program.concepts.has('loops'));
    }
    if (hasErrors(res.diagnostics)) {
      if (recordLearning) {
        noteCodeAttempt({
          ok: false,
          diagnostics: res.diagnostics,
          concepts: res.program.concepts,
          kind: 'machine',
        });
      }
      return { ok: false, diagnostics: res.diagnostics };
    }
    if (this.flags.has('cond_hub_drill') && !this.flags.has('cond_handled_full_hub')) {
      const hub = this.buildings.find((b) => b.type === 'hub' && b.state === 'operational');
      if (hub) hub.stock.materials += this.freeSpace(hub);
    }
    for (const id of p.machineIds) {
      const m = this.machine(id);
      if (!m || m.state === 'broken' || m.state === 'malfunction') continue;
      this.fullHubCheckedAt.delete(m.id);
      m.runtime = new ScriptRuntime(res.program);
      m.action = null;
      m.actionResult = 'done';
      m.path = [];
      m.state = 'running';
      for (const c of res.program.concepts) this.flags.add(`used_${c}`);
    }
    this.flags.add('program_run');
    const activeTpl = this.workOrders.getTemplate();
    if (activeTpl && isCartWorkOrder(activeTpl)) {
      this.gradeWorkOrder(p.source);
    }
    if (recordLearning) {
      noteCodeAttempt({
        ok: true,
        diagnostics: res.diagnostics,
        concepts: res.program.concepts,
        kind: 'machine',
      });
    }
    return { ok: true, diagnostics: res.diagnostics };
  }

  stopMachine(machineId: string): void {
    const m = this.machine(machineId);
    if (!m) return;
    m.runtime = null;
    m.action = null;
    m.path = [];
    if (m.state === 'running' || m.state === 'error') m.state = 'idle';
  }

  /** Prologue: shutting down a malfunctioning machine at its panel. */
  shutDownMachine(machineId: string): void {
    const m = this.machine(machineId);
    if (!m || m.state !== 'malfunction') return;
    m.runtime = null;
    m.action = null;
    m.path = [];
    m.speed = 0;
    m.state = 'broken';
    this.flags.add(`shutdown_${m.name.toLowerCase()}`);
  }

  /** Step: run the world until this machine's program reaches its next statement, then pause. */
  stepMachine(machineId: string): void {
    const m = this.machine(machineId);
    if (!m?.runtime || m.runtime.finished) return;
    for (const other of this.machines) if (other.runtime) other.runtime.stepBudget = null;
    m.runtime.stepBudget = m.runtime.status === 'waiting' ? 0 : 1;
    m.runtime.heldAtBoundary = false;
    this.steppingMachineId = machineId;
    this.paused = false;
    this.flags.add('used_step');
  }

  resume(): void {
    for (const m of this.machines) if (m.runtime) m.runtime.stepBudget = null;
    this.steppingMachineId = null;
    this.paused = false;
  }

  private machineHost(m: Machine): ScriptHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object literal reads world state from its own methods
    const world = this;
    const nearSource = (): { kind: 'node'; n: ResourceNode } | { kind: 'building'; b: Building } | null => {
      let best: { kind: 'node'; n: ResourceNode } | { kind: 'building'; b: Building } | null = null;
      let bestD: number = BALANCE.reach;
      for (const n of world.nodes) {
        const d = dist(m, n);
        if (d < bestD + 1.5) {
          bestD = d;
          best = { kind: 'node', n };
        }
      }
      for (const b of world.buildings) {
        const d = dist(m, { x: b.accessX, z: b.accessZ });
        if (d < bestD) {
          bestD = d;
          best = { kind: 'building', b };
        }
      }
      return best;
    };
    return {
      startAction(req: ActionRequest) {
        m.actionResult = 'running';
        switch (req.command) {
          case 'goTo': {
            const rawPlace = req.place ?? '';
            const placeKey = rawPlace.toLowerCase().trim();
            let place = world.resolvePlace(rawPlace, m);
            let targetLabel = rawPlace;
            if (!place && (placeKey === 'building site' || placeKey === 'construction site')) {
              const store = world.nearestAccepting(m, 'materials', 'store');
              if (store) {
                place = { kind: 'building', b: store };
                targetLabel = store.name;
              } else {
                return {
                  ok: false,
                  message: 'No building site needs Materials right now, and storage is full.',
                };
              }
            }
            if (!place) return { ok: false, message: `There's no place called "${req.place}".` };
            const goal =
              place.kind === 'node'
                ? world.snapWalkable(place.n.x, place.n.z)
                : world.snapWalkable(place.b.accessX, place.b.accessZ);
            if (!world.setPath(m, goal, true))
              return { ok: false, message: `${m.name} can't find a way to ${targetLabel}.` };
            m.target = place.kind === 'node' ? place.n.name : place.b.name;
            m.action = { kind: 'move', place: m.target };
            return { ok: true };
          }
          case 'pickUp': {
            const src = nearSource();
            if (!src)
              return {
                ok: false,
                message: `There's nothing here to pick up. Use "go to" a scrap pile or store first.`,
              };
            const kind = req.resource ?? (src.kind === 'node' ? src.n.kind : undefined);
            if (!kind) return { ok: false, message: 'Pick up what? For example "pick up materials".' };
            if (src.kind === 'node' && src.n.kind !== kind) {
              return { ok: false, message: `The ${src.n.name} has ${src.n.kind}, not ${kind}.` };
            }
            if (src.kind === 'node' && src.n.amount <= 0) {
              return { ok: false, message: `The ${src.n.name} is empty.` };
            }
            if (m.cargoKind && m.cargoKind !== kind && m.cargo > 0) {
              return {
                ok: false,
                message: `${m.name} is carrying ${m.cargoKind}. Drop them before loading ${kind}.`,
              };
            }
            if (m.cargo >= m.capacity) {
              if (src.kind === 'node') world.flags.add(`picked_${src.n.name.replace(/\s+/g, '_')}`);
              m.action = null;
              m.actionResult = 'done';
              return { ok: true };
            }
            if (
              src.kind === 'building' &&
              BUILDING_DEFS[src.b.type].storage <= 0 &&
              src.b.type !== 'farm' &&
              src.b.type !== 'workshop'
            ) {
              return { ok: false, message: `You can't pick up from the ${src.b.name}.` };
            }
            m.action = {
              kind: 'pickUp',
              remaining: BALANCE.pickUpSeconds,
              sourceId: src.kind === 'node' ? src.n.id : src.b.id,
              resource: kind,
              amount: req.amount,
            };
            return { ok: true };
          }
          case 'drop': {
            if (m.cargo <= 0) return { ok: false, message: `${m.name} has nothing to drop.` };
            const buildingDist = (b: Building) => {
              const { hw, hd } = world.footprint(b.type, b.rotDeg);
              const edgeD = Math.hypot(
                Math.max(0, Math.abs(m.x - b.x) - hw),
                Math.max(0, Math.abs(m.z - b.z) - hd),
              );
              return Math.min(dist(m, { x: b.accessX, z: b.accessZ }), edgeD);
            };
            const dropReach = BALANCE.reach + 3.5;
            let target: Building | null = null;
            if (m.target) {
              const resolved = world.resolvePlace(m.target, m);
              if (resolved?.kind === 'building' && buildingDist(resolved.b) <= dropReach) {
                target = resolved.b;
              }
            }
            if (!target) {
              let bestD = dropReach;
              for (const b of world.buildings) {
                const d = buildingDist(b);
                if (d < bestD) {
                  bestD = d;
                  target = b;
                }
              }
            }
            if (!target) {
              return {
                ok: false,
                message:
                  'Nothing here can take the cargo. Drop at the hub, a warehouse or a construction site.',
              };
            }
            if (req.resource && req.resource !== m.cargoKind)
              return { ok: false, message: `${m.name} isn't carrying ${req.resource}.` };
            m.action = {
              kind: 'drop',
              remaining: BALANCE.dropSeconds,
              targetId: target.id,
              resource: req.resource,
              amount: req.amount,
            };
            return { ok: true };
          }
          case 'wait':
            m.action = { kind: 'wait', remaining: req.seconds ?? 1 };
            return { ok: true };
          case 'say': {
            // A machine saying a number sets the legacy flag; outcome-based Variables completion
            // requires strictly increasing numbers tied to real deliveries (rejects constant `say 1`).
            const trimmedSay = (req.text ?? '').trim();
            if (/^-?\d+(\.\d+)?$/.test(trimmedSay)) {
              world.flags.add('machine_said_number');
              const num = Number(trimmedSay);
              if (Number.isFinite(num) && m.stats.trips > 0) {
                const entry = world.deliveryCountSay.get(m.id) ?? { lastTrips: -1, seq: [] };
                if (m.stats.trips !== entry.lastTrips) {
                  entry.lastTrips = m.stats.trips;
                  entry.seq.push(num);
                  if (entry.seq.length >= 2 && entry.seq[entry.seq.length - 1] > entry.seq[entry.seq.length - 2]) {
                    world.flags.add('machine_counted_deliveries');
                    world.lastOutcomeAt = world.time;
                  }
                  world.deliveryCountSay.set(m.id, entry);
                }
              }
            }
            world.addLog(m.name, 'machine', req.text ?? '', 'info');
            world.flags.add('logged_machine');
            m.bubble = { text: req.text ?? '', until: world.time + 3.5 };
            world.emit({ type: 'say', machineId: m.id, text: req.text ?? '' });
            m.action = { kind: 'say', remaining: 0.6 };
            return { ok: true };
          }
          case 'send': {
            const hasComms = world.buildings.some(
              (b) => b.type === 'comms' && b.state === 'operational' && b.powered,
            );
            if (!hasComms) {
              return {
                ok: false,
                message: 'No powered Comm Tower! Build and power a Comm Tower to send messages.',
              };
            }
            const msg = req.text ?? '';
            m.bubble = { text: `📡 ${msg}`, until: world.time + 3.5 };
            world.emit({ type: 'say', machineId: m.id, text: `📡 ${msg}` });
            world.flags.add('sent_message');
            for (const other of world.machines) {
              if (other.id !== m.id && other.runtime && other.runtime.triggerMessage(msg)) {
                other.state = 'running';
              }
            }
            m.action = { kind: 'say', remaining: 0.4 };
            return { ok: true };
          }
          case 'explore':
            return {
              ok: false,
              message: 'Carts can\'t search. Only Nadia explores: click her and press "Give orders".',
            };
          default:
            return { ok: false, message: `"${req.command}" is a building command, not a hauler command.` };
        }
      },
      actionStatus(): ActionStatus {
        return m.actionResult;
      },
      sense(
        e: Extract<Expr, { kind: 'cargo' | 'batteryPercent' | 'isNight' | 'isDay' | 'stock' | 'placeState' }>,
      ): Value {
        if (e.kind === 'cargo') return m.cargo;
        if (e.kind === 'batteryPercent') {
          return world.power.batteryCap > 0
            ? Math.round((world.power.batteryStored / world.power.batteryCap) * 100)
            : 0;
        }
        if (e.kind === 'isNight') {
          return (
            world.clockHours < BALANCE.solarDayStartHour || world.clockHours >= BALANCE.solarDayEndHour
          );
        }
        if (e.kind === 'isDay') {
          return (
            world.clockHours >= BALANCE.solarDayStartHour && world.clockHours < BALANCE.solarDayEndHour
          );
        }
        if (e.kind === 'stock') {
          if (!e.place) return world.totalStock(e.resource);
          const placeKey = e.place.toLowerCase().trim();
          const p = world.resolvePlace(e.place, m);
          if (!p) {
            if (placeKey === 'building site' || placeKey === 'construction site') return 0;
            throw new Error(`There's no place called "${e.place}".`);
          }
          return p.kind === 'node' ? (p.n.kind === e.resource ? p.n.amount : 0) : p.b.stock[e.resource];
        }
        if (e.place === '__cargo__') return e.state === 'full' ? m.cargo >= m.capacity : m.cargo === 0;
        const placeKey = e.place.toLowerCase().trim();
        const p = world.resolvePlace(e.place, m);
        if (!p) {
          if (placeKey === 'building site' || placeKey === 'construction site') {
            return e.state === 'empty';
          }
          throw new Error(`There's no place called "${e.place}".`);
        }
        if (p.kind === 'node') return e.state === 'full' ? p.n.amount >= p.n.max : p.n.amount <= 0;
        const b = p.b;
        if (b.state !== 'operational')
          return e.state === 'full' ? b.delivered >= b.required : b.delivered === 0;
        const cap = BUILDING_DEFS[b.type].storage;
        const used = stockTotal(b.stock);
        const isFull = cap <= 0 || used >= cap;
        if (b.type === 'hub' && e.state === 'full' && isFull) {
          // A second full-Hub check with no crash in between means the program looped back safely.
          if (world.fullHubCheckedAt.has(m.id) && isFull) {
            world.flags.add('cond_handled_full_hub');
            world.flags.delete('cond_hub_drill');
            world.lastOutcomeAt = world.time;
          }
          world.fullHubCheckedAt.set(m.id, world.time);
        }
        return e.state === 'full' ? isFull : used === 0;
      },
      snapshot(): ObjectSnapshot {
        return { x: m.x, z: m.z, cargo: m.cargo, cargoKind: m.cargoKind, target: m.target };
      },
    };
  }

  private tickMachineAction(m: Machine, dt: number): void {
    const a = m.action;
    if (!a) {
      this.moveAlong(m, dt, BALANCE.haulerSpeed);
      return;
    }
    switch (a.kind) {
      case 'move': {
        const before = { x: m.x, z: m.z };
        // Autonomous haulers follow clean A* paths around obstacles without sideways push-out jitter.
        const arrived = this.moveAlong(m, dt, BALANCE.haulerSpeed);
        m.odometer += dist(before, m);
        if (arrived && m.speed < 0.05) {
          m.action = null;
          m.actionResult = 'done';
        }
        return;
      }
      case 'wait':
      case 'say':
        a.remaining -= dt;
        if (a.remaining <= 0) {
          m.action = null;
          m.actionResult = 'done';
        }
        return;
      case 'pickUp': {
        a.remaining -= dt;
        if (a.remaining > 0) return;
        m.action = null;
        const kind = a.resource!;
        const room = m.capacity - m.cargo;
        const node = this.node(a.sourceId);
        const store = this.building(a.sourceId);
        if (node && node.amount <= 0) {
          m.actionResult = { failed: `The ${node.name} is empty.` };
          return;
        }
        if (store && store.stock[kind] <= 0) {
          m.actionResult = { failed: `The ${store.name} has no ${kind}.` };
          return;
        }
        if (room <= 0) {
          if (m.cargoKind === kind) {
            if (node) this.flags.add(`picked_${node.name.replace(/\s+/g, '_')}`);
            m.actionResult = 'done';
            return;
          }
          m.actionResult = { failed: `${m.name} is already full of ${m.cargoKind}. Drop it first.` };
          return;
        }
        const want = Math.min(room, a.amount ?? room);
        let got = 0;
        if (node) {
          got = Math.min(want, node.amount);
          node.amount -= got;
          this.emit({ type: 'picked', x: node.x, z: node.z, kind, amount: got, by: m.id });
          this.flags.add(`picked_${node.name.replace(/\s+/g, '_')}`);
        } else if (store) {
          got = Math.min(want, store.stock[kind]);
          store.stock[kind] -= got;
        }
        m.cargo += got;
        m.cargoKind = kind;
        m.actionResult = 'done';
        return;
      }
      case 'drop': {
        a.remaining -= dt;
        if (a.remaining > 0) return;
        m.action = null;
        const b = this.building(a.targetId);
        if (!b || !m.cargoKind) {
          m.actionResult = { failed: 'There is nothing here to drop into.' };
          return;
        }
        const amount = Math.min(m.cargo, a.amount ?? m.cargo);
        const mode = this.acceptance(b, m.cargoKind);
        if (mode === 'none') {
          const label = BUILDING_DEFS[b.type].label;
          m.actionResult = {
            failed:
              BUILDING_DEFS[b.type].storage > 0 && b.state === 'operational'
                ? `The ${b.name} is full.`
                : `The ${label} can't take ${m.cargoKind}.`,
          };
          return;
        }
        const put = this.deliverTo(b, m.cargoKind, amount, m.id);
        if (put > 0) this.dailyStats.hauledByMachines[m.cargoKind] += put;
        m.cargo -= put;
        if (m.cargo <= 0) m.cargoKind = null;
        m.stats.trips += 1;
        m.stats.delivered += put;
        this.flags.add(`machine_delivered_${b.type}`);
        if (m.runtime?.handlingMessage) this.flags.add('message_triggered_delivery');
        if (m.runtime && m.runtime.errorsCaught > 0) this.flags.add('recovered_delivery');
        if (m.runtime && m.runtime.returnsExecuted > 0) this.flags.add('return_delivery');
        if (m.runtime?.program.concepts.has('functions')) this.flags.add('func_delivery');
        if (m.runtime?.program.concepts.has('lists')) this.flags.add('list_delivery');
        if (b.state === 'construction' && m.runtime?.program.concepts.has('lists')) this.flags.add(`list_site_${b.id}`);
        const guardedDrop = Boolean(m.runtime?.program.concepts.has('conditionals'));
        if (
          ((guardedDrop && put === 0 && amount > 0) || (!guardedDrop && put < amount)) &&
          mode !== 'construct' &&
          mode !== 'repair'
        ) {
          m.actionResult = { failed: `The ${b.name} is full. ${m.name} still carries ${m.cargo}.` };
          return;
        }
        m.actionResult = 'done';
        return;
      }
    }
  }

  private tickMachines(dt: number): void {
    for (const m of this.machines) {
      if (m.bubble && m.bubble.until < this.time) m.bubble = null;
      if (m.state === 'malfunction') {
        this.tickMalfunction(m, dt);
        continue;
      }
      if (m.state !== 'running' || !m.runtime) {
        m.speed = Math.max(0, m.speed - dt * 6);
        if (m.state === 'idle') m.stats.idleSeconds += dt;
        continue;
      }
      this.tickMachineAction(m, dt);
      const rt = m.runtime;
      const prevStatus = rt.status;
      try {
        rt.tick(this.machineHost(m));
      } catch (e) {
        // Sensor errors thrown as plain Errors.
        rt.status = 'error';
        rt.error = { line: rt.currentLine, message: e instanceof Error ? e.message : String(e) };
      }
      if (rt.errorsCaught > 0) this.flags.add('caught_runtime_error');
      if (rt.status === 'error' && prevStatus !== 'error') {
        this.fullHubCheckedAt.delete(m.id);
        this.flags.add('saw_machine_error');
        m.state = 'error';
        m.action = null;
        m.path = [];
        this.addLog(
          m.name,
          'machine',
          `Line ${rt.error?.line ?? 0}: ${rt.error?.message ?? 'Error'}`,
          'error',
          'world.log.machineError',
          { line: rt.error?.line ?? 0, message: rt.error?.message ?? 'Error' },
        );
        this.emit({
          type: 'machine-error',
          machineId: m.id,
          line: rt.error?.line ?? 0,
          message: rt.error?.message ?? '',
        });
      } else if (rt.status === 'done') {
        const checkedAt = this.fullHubCheckedAt.get(m.id);
        if (checkedAt !== undefined) {
          this.flags.add('cond_handled_full_hub');
          this.flags.delete('cond_hub_drill');
          this.lastOutcomeAt = this.time;
          this.fullHubCheckedAt.delete(m.id);
        }
        m.state = 'idle';
        this.emit({ type: 'machine-done', machineId: m.id });
      } else if (rt.status !== 'error') {
        const checkedAt = this.fullHubCheckedAt.get(m.id);
        if (checkedAt !== undefined && this.time - checkedAt >= 6) {
          this.flags.add('cond_handled_full_hub');
          this.flags.delete('cond_hub_drill');
          this.lastOutcomeAt = this.time;
          this.fullHubCheckedAt.delete(m.id);
        }
      }
    }
  }

  /** The Prologue's runaway hauler: an infinite back-and-forth loop shown as read-only code. */
  private tickMalfunction(m: Machine, dt: number): void {
    if (!m.runtime) return;
    this.tickMachineAction(m, dt);
    try {
      m.runtime.tick(this.machineHost(m));
    } catch {
      m.runtime.restart();
    }
    if (m.runtime.finished) m.runtime.restart();
  }

  // ───────────────────────────── Settlers ─────────────────────────────

  assignHomes(): void {
    const homes = this.buildings.filter(
      (b) => b.state === 'operational' && BUILDING_DEFS[b.type].housing > 0,
    );
    const load = new Map<string, number>();
    for (const s of this.settlers) {
      if (s.homeId && homes.some((h) => h.id === s.homeId)) load.set(s.homeId, (load.get(s.homeId) ?? 0) + 1);
      else s.homeId = null;
    }
    for (const s of this.settlers) {
      if (s.homeId) continue;
      const home = homes.find((h) => (load.get(h.id) ?? 0) < BUILDING_DEFS[h.type].housing);
      if (home) {
        s.homeId = home.id;
        load.set(home.id, (load.get(home.id) ?? 0) + 1);
      }
    }
  }

  setSettlerJob(id: string, job: SettlerJob): void {
    const s = this.settler(id);
    if (!s) return;
    s.job = job;
    s.task = { kind: 'none' };
    s.path = [];
    if (s.carrying) {
      this.depositAnywhere(s.carrying.kind, s.carrying.amount);
      s.carrying = null;
    }
    this.syncWorkers();
  }

  /**
   * Moves one worker into a staffed building's job: a resting or gathering settler first, never
   * someone already working in a building of that kind. Returns their name, or null.
   */
  assignWorker(buildingId: string): string | null {
    const b = this.building(buildingId);
    const job = b
      ? ({ water: 'water', farm: 'farm', workshop: 'workshop' } as const)[b.type as 'water']
      : undefined;
    if (!b || !job) return null;
    const rank: Partial<Record<SettlerJob, number>> = { idle: 0, gatherer: 1, builder: 2 };
    const pick = this.settlers
      .filter((s) => s.canWork && s.job !== job && rank[s.job] !== undefined)
      .sort((x, y) => (rank[x.job] ?? 9) - (rank[y.job] ?? 9))[0];
    if (!pick) return null;
    this.setSettlerJob(pick.id, job);
    return pick.name;
  }

  private syncWorkers(): void {
    for (const b of this.buildings) b.workers = [];
    for (const s of this.settlers) {
      if (s.task.kind === 'work') this.building(s.task.buildingId)?.workers.push(s.id);
    }
  }

  /** Deposits into a preferred named store first (set by building code), falling back to any store. */
  depositToPreferred(kind: ResourceKind, amount: number, preferredName?: string): number {
    if (preferredName) {
      const target = this.buildings.find(
        (b) => b.name.toLowerCase() === preferredName.toLowerCase() && this.freeSpace(b) > 0,
      );
      if (target) {
        const put = Math.min(amount, this.freeSpace(target));
        target.stock[kind] += put;
        if (put === amount) return put;
        return put + this.depositAnywhere(kind, amount - put);
      }
    }
    return this.depositAnywhere(kind, amount);
  }

  /** Default starter skeleton shown when opening a programmable building's terminal. */
  defaultBuildingCode(b: Building): string {
    if (b.type === 'workshop') {
      return ['# Workshop orders (none yet, so it makes nothing)', ''].join('\n');
    }
    if (b.type === 'farm') {
      return [
        '# Hydro Farm output routing',
        '# TODO: grow food and route output to hub or warehouse',
        '',
      ].join('\n');
    }
    if (b.type === 'lamp') {
      // No rule yet: the light just stays ON (and burns 6 kW all day). The player writes the rule.
      return '# Floodlight rules (none yet, so it stays ON day and night)\n';
    }
    if (b.type === 'water') {
      return ['# Water Pump control', '# TODO: tell the pump what to do', ''].join('\n');
    }
    if (b.type === 'warehouse') {
      return ['# Warehouse status script', '# TODO: log stock updates with say', ''].join('\n');
    }
    return [`# ${BUILDING_DEFS[b.type].label} control`, ''].join('\n');
  }

  /** Parses and runs a programmable building's REBOOT Script once (for routing & production rules). */
  runBuildingCode(
    buildingId: string,
    source: string,
  ): { ok: boolean; diagnostics: Diagnostic[]; status: string } {
    const b = this.building(buildingId);
    // A settler request can target a building with no program of its own (the Ch1 generator):
    // its terminal then only grades the request, without running anything on the building.
    if (b && !BUILDING_DEFS[b.type].programmable && this.workOrders.getTemplate()?.buildingType === b.type) {
      const grade = this.gradeWorkOrder(source);
      const status = grade?.ok
        ? 'Request solved.'
        : (grade?.syntaxError ?? 'Not solved yet. Check the order of the steps.');
      b.codeStatus = status;
      return { ok: !!grade?.ok, diagnostics: this.analyze(source), status };
    }
    if (!b || !BUILDING_DEFS[b.type].programmable) {
      return { ok: false, diagnostics: [], status: 'Building is not programmable.' };
    }
    const res = parseProgram(source);
    const diags = this.analyze(source);
    const unsupported = findUnsupportedBuildingCommands(b.type, res.program);
    if (unsupported.length > 0) {
      const msg = `${BUILDING_DEFS[b.type].label} does not support: ${unsupported.join(', ')}.`;
      b.codeStatus = msg;
      const errDiag: Diagnostic = {
        severity: 'error',
        line: 1,
        from: 0,
        to: 0,
        message: msg,
      };
      return { ok: false, diagnostics: [...diags, errDiag], status: msg };
    }
    if (hasErrors(diags)) {
      b.codeStatus = `Fix ${diags.filter((d) => d.severity === 'error').length} error(s) first.`;
      noteCodeAttempt({ ok: false, diagnostics: diags, concepts: res.program.concepts, kind: 'building' });
      return { ok: false, diagnostics: diags, status: b.codeStatus };
    }
    // Keep the last valid program separate from broken drafts: only promote after validation passes.
    b.codeSource = source;
    b.codeDraft = undefined;
    const rt = new ScriptRuntime(res.program);
    let crafted = 0;
    let cooling = 0;
    let ordered = false;
    let routedTo: string | null = null;
    const host: ScriptHost = {
      startAction: (req) => {
        if (req.command === 'say') {
          this.addLog(BUILDING_DEFS[b.type].label, 'building', req.text ?? '', 'info');
          this.flags.add('logged_building');
          return { ok: true };
        }
        if (req.command === 'turnOn') {
          b.switchedOff = false;
          this.updatePower(0);
          this.flags.add('toggled_lamp');
          return { ok: true };
        }
        if (req.command === 'turnOff') {
          b.switchedOff = true;
          this.updatePower(0);
          this.flags.add('toggled_lamp');
          return { ok: true };
        }
        if (req.command === 'route') {
          const dest = req.place ?? 'hub';
          const store = this.buildings.find(
            (x) => x.name.toLowerCase() === dest && BUILDING_DEFS[x.type].storage > 0,
          );
          if (!store)
            return { ok: false, message: `"${dest}" is not a storage building (try "hub" or "warehouse").` };
          b.outputTarget = store.name;
          routedTo = store.name;
          return { ok: true };
        }
        if (req.command === 'craft') {
          ordered = true;
          // Code decides WHEN to make a batch; it can't make goods out of nothing or faster than workers.
          if (crafted >= 1) return { ok: true };
          const since = this.time - (b.lastCraftAt ?? -Infinity);
          if (since < BALANCE.craftCooldownSeconds) {
            cooling = Math.ceil(BALANCE.craftCooldownSeconds - since);
            return { ok: true };
          }
          if (b.type === 'workshop') {
            if (this.totalStock('materials') < 2)
              return { ok: false, message: 'Workshop needs at least 2 Materials to craft a Repair Kit.' };
            this.withdraw('materials', 2);
            this.depositToPreferred('repairKits', 1, b.outputTarget);
            this.emit({
              type: 'delivered',
              x: b.accessX,
              z: b.accessZ,
              kind: 'repairKits',
              amount: 1,
              by: b.id,
            });
            crafted += 1;
            b.lastCraftAt = this.time;
            return { ok: true };
          }
          if (b.type === 'farm') {
            if (!this.hasWaterSupply())
              return { ok: false, message: 'Hydro Farm depends on a powered Water Pump!' };
            this.depositToPreferred('supplies', 1, b.outputTarget);
            this.emit({
              type: 'delivered',
              x: b.accessX,
              z: b.accessZ,
              kind: 'supplies',
              amount: 1,
              by: b.id,
            });
            crafted += 1;
            b.lastCraftAt = this.time;
            return { ok: true };
          }
          return { ok: true };
        }
        return { ok: true };
      },
      actionStatus: () => 'done',
      sense: (e) => this.buildingSense(e),
      snapshot: () => ({ x: b.x, z: b.z, cargo: 0, cargoKind: null, target: b.outputTarget ?? null }),
    };
    for (let i = 0; i < 40 && !rt.finished; i++) rt.tick(host);
    if (rt.error) {
      b.codeStatus = `Line ${rt.error.line}: ${rt.error.message}`;
      noteRuntimeError(rt.error.message, true);
      return { ok: false, diagnostics: diags, status: b.codeStatus };
    }
    for (const c of res.program.concepts) this.flags.add(`used_${c}`);
    this.flags.add('programmed_building');
    this.flags.add(`programmed_${b.type}`);
    noteCodeAttempt({
      ok: true,
      diagnostics: diags,
      concepts: res.program.concepts,
      kind: 'building',
    });
    const parts: string[] = [];
    if (b.type === 'workshop' && !ordered) {
      b.codeStatus = 'No orders: the Workshop makes nothing. Add "craft repair kit".';
      return { ok: true, diagnostics: diags, status: b.codeStatus };
    }
    if (crafted > 0) parts.push(`made 1 batch (workers keep producing over time)`);
    else if (cooling > 0) parts.push(`next batch in ${cooling} s`);
    if (routedTo) parts.push(`routed output → ${routedTo}`);
    const activeTpl = this.workOrders.getTemplate();
    if (activeTpl && !isCartWorkOrder(activeTpl) && activeTpl.buildingType === b.type) {
      const grade = this.gradeWorkOrder(source);
      if (grade && grade.ok && b.type === 'lamp' && !this.isNightNow()) {
        const locale = this.voiceContext.locale ?? 'en';
        this.voices.emitDirect(this, activeTpl.speaker, 'mutter', activeTpl.waitingForNight[locale], this.voiceContext);
      }
    } else if (b.type === 'lamp') {
      const grade = gradeLampProgram(source);
      if (grade.ok) {
        // If farm-night-light is eligible and this lamp is within 24m of an operational Hydro Farm, solve it even if an optional order was active.
        const farm = this.buildings.find((f) => f.type === 'farm' && f.state === 'operational');
        if (
          farm &&
          !this.workOrders.isSolved('farm-night-light') &&
          this.workOrders.isSolved('lamp-night') &&
          (b.x - farm.x) ** 2 + (b.z - farm.z) ** 2 <= 24 * 24
        ) {
          this.workOrders.offer(this, 'farm-night-light');
          this.gradeWorkOrder(source);
        }
        if (!this.isNightNow()) {
          const tpl = getWorkOrderTemplate('lamp-night');
          const locale = this.voiceContext.locale ?? 'en';
          if (tpl) {
            this.voices.emitDirect(this, 'teo', 'mutter', tpl.waitingForNight[locale], this.voiceContext);
          }
        }
      }
    }
    b.codeStatus =
      parts.length > 0
        ? `Running: ${parts.join(', ')}.`
        : res.program.body.length === 0
          ? 'Nothing to run yet: only comments. Add a command.'
          : 'Code active.';
    return { ok: true, diagnostics: diags, status: b.codeStatus };
  }

  /** What building code reads with "materials", "hub is full" and the like. */
  private buildingSense(e: Parameters<ScriptHost['sense']>[0]): number | boolean {
    if (e.kind === 'cargo') return 0;
    if (e.kind === 'batteryPercent') {
      return this.power.batteryCap > 0
        ? Math.round((this.power.batteryStored / this.power.batteryCap) * 100)
        : 0;
    }
    if (e.kind === 'isNight') {
      return this.clockHours < BALANCE.solarDayStartHour || this.clockHours >= BALANCE.solarDayEndHour;
    }
    if (e.kind === 'isDay') {
      return this.clockHours >= BALANCE.solarDayStartHour && this.clockHours < BALANCE.solarDayEndHour;
    }
    if (e.kind === 'stock') {
      if (!e.place) return this.totalStock(e.resource);
      const p = this.resolvePlace(e.place, { x: 0, z: 0 });
      if (!p) return 0;
      if (p.kind === 'building') return p.b.stock[e.resource];
      if (p.kind === 'node') return p.n.kind === e.resource ? p.n.amount : 0;
      return 0;
    }
    const p = this.resolvePlace(e.place, { x: 0, z: 0 });
    if (p?.kind === 'building') {
      const cap = BUILDING_DEFS[p.b.type].storage;
      const used = RESOURCES.reduce((sum, k) => sum + p.b.stock[k], 0);
      return e.state === 'full' ? cap > 0 && used >= cap : used === 0;
    }
    return false;
  }

  /**
   * A Workshop's code is its standing orders: workers only make a batch when the code,
   * read right now, says "craft". No code or no craft means no Repair Kits.
   */
  workshopHasOrder(b: Building): boolean {
    if (!b.codeSource) return false;
    const res = parseProgram(b.codeSource);
    if (hasErrors(res.diagnostics)) return false;
    const rt = new ScriptRuntime(res.program);
    let wants = false;
    const host: ScriptHost = {
      startAction: (req) => {
        if (req.command === 'craft') wants = true;
        return { ok: true };
      },
      actionStatus: () => 'done',
      sense: (e) => this.buildingSense(e),
      snapshot: () => ({ x: b.x, z: b.z, cargo: 0, cargoKind: null, target: b.outputTarget ?? null }),
    };
    for (let i = 0; i < 40 && !rt.finished && !wants; i++) rt.tick(host);
    return wants && !rt.error;
  }

  /** True when at least one Water Pump is operational and powered (required by Hydro Farms). */
  hasWaterSupply(): boolean {
    return this.buildings.some((b) => b.type === 'water' && b.state === 'operational' && b.powered);
  }

  /** Checks whether a building's required upstream dependency (if any) is operational and powered. */
  dependencyMet(b: Building): boolean {
    const dep = BUILDING_DEFS[b.type].dependsOn;
    if (!dep) return true;
    return this.buildings.some((x) => x.type === dep && x.state === 'operational' && x.powered);
  }

  private settlerSpeed(s: Settler): number {
    return BALANCE.settlerSpeed * (0.7 + s.morale / 200) * (s.hungry ? 0.55 : 1);
  }

  private tickSettlers(dt: number): void {
    // Arrivals
    if (this.arrivalQueue.length > 0) {
      this.arrivalTimer -= dt;
      if (this.arrivalTimer <= 0) {
        this.arrivalTimer = 2.5;
        const a = this.arrivalQueue.shift()!;
        const s = this.addSettler(
          a.name,
          a.role,
          a.model,
          this.spawnPoint.x - 4,
          this.spawnPoint.z + (this.rand() - 0.5) * 4,
          undefined,
          a.profession,
        );
        const hub = this.buildings.find((b) => b.type === 'hub');
        if (hub)
          this.setPath(
            s,
            this.snapWalkable(hub.accessX + (this.rand() - 0.5) * 8, hub.accessZ + 3 + this.rand() * 3),
            true,
          );
        s.task = { kind: 'arrive' };
        s.status = 'Arriving';
        this.emit({ type: 'settler-arrived', settlerId: s.id });
      }
    }
    for (const s of this.settlers) this.tickSettler(s, dt);
  }

  private settlerStuck = new WeakMap<Settler, { x: number; z: number; t: number }>();

  private tickSettler(s: Settler, dt: number): void {
    if (this.scoutTrip && this.scoutTrip.settlerId === s.id) {
      this.tickScoutTrip(s, dt);
      return;
    }
    const speed = this.settlerSpeed(s);
    const arrived = this.moveAlong(s, dt, speed, { radius: 0.4 });
    if (!arrived) {
      const prev = this.settlerStuck.get(s);
      if (prev && Math.hypot(s.x - prev.x, s.z - prev.z) < 0.08) {
        prev.t += dt;
        if (prev.t > 2.5) {
          // Wedged against a building corner: clear waypoint so the settler advances instead of freezing forever.
          s.path.shift();
          prev.t = 0;
        }
      } else {
        this.settlerStuck.set(s, { x: s.x, z: s.z, t: 0 });
      }
      s.clip = s.carrying ? 'Walk_Carry_Loop' : 'Walk_Loop';
      return;
    }
    this.settlerStuck.delete(s);
    const t = s.task;
    switch (t.kind) {
      case 'arrive':
        s.task = { kind: 'none' };
        s.clip = 'Idle_Loop';
        return;
      case 'none':
        this.pickSettlerTask(s);
        return;
      case 'wander':
        s.clip = 'Idle_Talking_Loop';
        t.timer -= dt;
        if (t.timer <= 0) s.task = { kind: 'none' };
        return;
      case 'fetch': {
        const site = this.building(t.siteId);
        if (!site || site.state !== 'construction') {
          if (s.carrying) {
            this.depositAnywhere(s.carrying.kind, s.carrying.amount);
            s.carrying = null;
          }
          s.task = { kind: 'none' };
          return;
        }
        if (t.phase === 'to-store') {
          const store = this.building(t.fromId);
          const take = store
            ? Math.min(BALANCE.settlerCapacity + 1, store.stock.materials, site.required - site.delivered)
            : 0;
          if (!store || take <= 0) {
            s.task = { kind: 'none' };
            return;
          }
          store.stock.materials -= take;
          s.carrying = { kind: 'materials', amount: take };
          t.phase = 'to-site';
          this.setPath(s, { x: site.accessX, z: site.accessZ });
          s.status = `Carrying Materials to the ${BUILDING_DEFS[site.type].label} site`;
          s.clip = 'PickUp_Table';
          return;
        }
        if (s.carrying) {
          const put = this.deliverTo(site, 'materials', s.carrying.amount, s.id);
          if (put > 0) this.dailyStats.hauledByWorkers.materials += put;
          s.carrying.amount -= put;
          if (s.carrying.amount > 0) this.depositAnywhere('materials', s.carrying.amount);
          s.carrying = null;
        }
        // In Ch 5+, workers haul materials while engineers perform the actual build work.
        s.task =
          this.logisticsEnabled() && s.profession === 'worker'
            ? { kind: 'none' }
            : { kind: 'build', siteId: site.id };
        return;
      }
      case 'build': {
        const site = this.building(t.siteId);
        if (!site || site.state !== 'construction') {
          s.task = { kind: 'none' };
          return;
        }
        this.face(s, site, dt);
        const workable = site.delivered / Math.max(1, site.required);
        if (site.progress >= workable - 1e-6) {
          s.task = { kind: 'none' };
          return;
        }
        s.clip = 'Fixing_Kneeling';
        s.status = s.hungry
          ? `Building ${BUILDING_DEFS[site.type].label} (hungry · slow)`
          : `Building the ${BUILDING_DEFS[site.type].label}`;
        this.addBuildWork(site, dt * (0.6 + s.morale / 200) * (s.hungry ? 0.55 : 1));
        return;
      }
      case 'haul': {
        const from = this.building(t.fromId);
        const to = this.building(t.toId);
        if (!from || !to) {
          s.carrying = null;
          s.task = { kind: 'none' };
          return;
        }
        if (t.phase === 'to-from') {
          if (from.stock[t.resource] <= 0) {
            s.task = { kind: 'none' };
            return;
          }
          const take = Math.min(BALANCE.settlerCapacity + 1, from.stock[t.resource]);
          from.stock[t.resource] -= take;
          s.carrying = { kind: t.resource, amount: take };
          t.phase = 'to-to';
          this.setPath(s, { x: to.accessX, z: to.accessZ });
          s.status = `Hauling ${t.resource} to ${to.name}`;
          return;
        }
        if (s.carrying) {
          const put = this.deliverTo(to, s.carrying.kind, s.carrying.amount, s.id);
          if (put > 0) this.dailyStats.hauledByWorkers[s.carrying.kind] += put;
          else from.stock[s.carrying.kind] += s.carrying.amount;
        }
        s.carrying = null;
        s.task = { kind: 'none' };
        return;
      }
      case 'gather': {
        const n = this.node(t.nodeId);
        if (t.phase === 'to-node') {
          if (!n || n.amount <= 0) {
            s.task = { kind: 'none' };
            return;
          }
          t.phase = 'work';
          t.timer = 3.2;
        }
        if (t.phase === 'work') {
          if (n) this.face(s, n, dt);
          s.clip = 'PickUp_Table';
          t.timer -= dt * (0.7 + s.morale / 200) * (s.hungry ? 0.55 : 1);
          if (t.timer > 0) return;
          if (!n || n.amount <= 0) {
            s.task = { kind: 'none' };
            return;
          }
          n.amount -= 1;
          s.carrying = { kind: n.kind, amount: 1 };
          this.emit({ type: 'picked', x: n.x, z: n.z, kind: n.kind, amount: 1, by: s.id });
          const store = this.nearestAccepting(s, n.kind, 'store');
          if (!store) {
            s.status = 'No room to store it';
            s.task = { kind: 'wander', timer: 4 };
            this.depositAnywhere(n.kind, 1);
            s.carrying = null;
            return;
          }
          t.phase = 'to-store';
          t.storeId = store.id;
          this.setPath(s, { x: store.accessX, z: store.accessZ });
          s.status = `Carrying ${n.kind} to the ${store.name}`;
          return;
        }
        const store = t.storeId ? this.building(t.storeId) : null;
        if (store && s.carrying) {
          const put = this.deliverTo(store, s.carrying.kind, s.carrying.amount, s.id);
          if (put < s.carrying.amount) this.depositAnywhere(s.carrying.kind, s.carrying.amount - put);
        }
        s.carrying = null;
        s.task = { kind: 'none' };
        return;
      }
      case 'work': {
        const b = this.building(t.buildingId);
        if (!b || b.state !== 'operational') {
          s.task = { kind: 'none' };
          this.syncWorkers();
          return;
        }
        // In Ch 5+, a Farmer at a Water Pump switches to an unstaffed Hydro Farm (Water Pump works at base rate without a worker).
        // Jobs are fixed: a Farmer never hauls, even when no Worker is around (the camp shows "No Worker" instead).
        if (
          this.logisticsEnabled() &&
          s.profession === 'farmer' &&
          b.type === 'water' &&
          this.buildings.some((x) => x.type === 'farm' && x.state === 'operational' && x.workers.length === 0)
        ) {
          s.task = { kind: 'none' };
          this.syncWorkers();
          return;
        }
        this.face(s, b, dt);
        s.clip = 'Interact';
        s.status = b.powered
          ? `Working at the ${BUILDING_DEFS[b.type].label}`
          : `Waiting for power at the ${BUILDING_DEFS[b.type].label}`;
        s.workTimer += dt;
        if (s.workTimer > 30) {
          // Take a short break now and then so the settlement feels alive.
          s.workTimer = 0;
          s.task = { kind: 'wander', timer: 3 };
          this.syncWorkers();
        }
        return;
      }
    }
  }

  private pickSettlerTask(s: Settler): void {
    const hub = this.buildings.find((b) => b.type === 'hub');
    if (!s.canWork) {
      const home = s.homeId ? this.building(s.homeId) : hub;
      const anchor = home ? { x: home.accessX, z: home.accessZ } : this.spawnPoint;
      this.setPath(
        s,
        this.snapWalkable(anchor.x + (this.rand() - 0.5) * 10, anchor.z + (this.rand() - 0.5) * 6),
      );
      s.task = { kind: 'wander', timer: 6 + this.rand() * 6 };
      s.status = s.hungry ? 'Resident (hungry)' : 'Resident';
      return;
    }
    const buffered = this.logisticsEnabled();
    if (buffered) {
      if (s.profession === 'farmer') {
        const b =
          this.buildings
            .filter((x) => x.type === 'farm' && x.state === 'operational')
            .find((x) => x.workers.length < BUILDING_DEFS[x.type].jobs || x.workers.includes(s.id)) ??
          this.buildings
            .filter((x) => x.type === 'water' && x.state === 'operational')
            .find((x) => x.workers.length < BUILDING_DEFS[x.type].jobs || x.workers.includes(s.id));
        if (b) {
          this.setPath(s, this.snapWalkable(b.accessX + (this.rand() - 0.5) * 3, b.accessZ));
          s.task = { kind: 'work', buildingId: b.id };
          this.syncWorkers();
          if (!b.workers.includes(s.id)) b.workers.push(s.id);
          return;
        }
      } else if (s.profession === 'engineer') {
        const site = this.buildings
          .filter((b) => b.state === 'construction')
          .sort((a, b) => dist(s, a) - dist(s, b))[0];
        if (site && site.progress < site.delivered / Math.max(1, site.required) - 1e-6) {
          this.setPath(s, this.snapWalkable(site.accessX + (this.rand() - 0.5) * 3, site.accessZ));
          s.task = { kind: 'build', siteId: site.id };
          s.status = `Building ${BUILDING_DEFS[site.type].label}`;
          return;
        }
        const ws = this.buildings
          .filter((x) => x.type === 'workshop' && x.state === 'operational')
          .find((x) => x.workers.length < BUILDING_DEFS[x.type].jobs || x.workers.includes(s.id));
        if (ws) {
          this.setPath(s, this.snapWalkable(ws.accessX + (this.rand() - 0.5) * 3, ws.accessZ));
          s.task = { kind: 'work', buildingId: ws.id };
          this.syncWorkers();
          if (!ws.workers.includes(s.id)) ws.workers.push(s.id);
          return;
        }
      } else if (s.profession === 'mechanic') {
        const gar = this.buildings
          .filter((x) => x.type === 'garage' && x.state === 'operational')
          .find((x) => x.workers.length < BUILDING_DEFS[x.type].jobs || x.workers.includes(s.id));
        if (gar) {
          this.setPath(s, this.snapWalkable(gar.accessX + (this.rand() - 0.5) * 3, gar.accessZ));
          s.task = { kind: 'work', buildingId: gar.id };
          this.syncWorkers();
          if (!gar.workers.includes(s.id)) gar.workers.push(s.id);
          return;
        }
      } else if (s.profession === 'worker') {
        const anyoneHaulingFood = this.settlers.some(
          (o) => o.id !== s.id && o.task.kind === 'haul' && o.task.resource === 'supplies',
        );
        const farmWithFood = !anyoneHaulingFood
          ? this.buildings.find(
              (b) =>
                b.type === 'farm' &&
                b.state === 'operational' &&
                (b.stock.supplies >= 3 ||
                  (b.stock.supplies > 0 && this.totalStock('supplies') <= this.settlers.length)),
            )
          : undefined;
        if (farmWithFood) {
          const store = this.nearestAccepting(farmWithFood, 'supplies', 'store');
          if (store) {
            this.setPath(s, { x: farmWithFood.accessX, z: farmWithFood.accessZ });
            s.task = {
              kind: 'haul',
              fromId: farmWithFood.id,
              toId: store.id,
              resource: 'supplies',
              phase: 'to-from',
            };
            s.status = 'Hauling Food from Farm';
            return;
          }
        }
        const wsWithKit = this.buildings.find(
          (b) => b.type === 'workshop' && b.state === 'operational' && b.stock.repairKits > 0,
        );
        if (wsWithKit) {
          const store = this.nearestAccepting(wsWithKit, 'repairKits', 'store');
          if (store) {
            this.setPath(s, { x: wsWithKit.accessX, z: wsWithKit.accessZ });
            s.task = {
              kind: 'haul',
              fromId: wsWithKit.id,
              toId: store.id,
              resource: 'repairKits',
              phase: 'to-from',
            };
            s.status = 'Hauling Repair Kit';
            return;
          }
        }
        const site = this.buildings.find((b) => b.state === 'construction' && b.delivered < b.required);
        if (site) {
          const store = this.buildings
            .filter((b) => BUILDING_DEFS[b.type].storage > 0 && b.stock.materials > 0)
            .sort((a, b) => b.stock.materials - a.stock.materials)[0];
          if (store) {
            this.setPath(s, { x: store.accessX, z: store.accessZ });
            s.task = { kind: 'fetch', fromId: store.id, siteId: site.id, phase: 'to-store' };
            s.status = 'Carrying Materials to site';
            return;
          }
        }
        // Starvation / stalled-site fallback: when food hits 0 (or no engineer is free),
        // workers pitch in to finish building slowly instead of leaving sites stuck forever.
        const buildableSite = this.buildings.find(
          (b) =>
            b.state === 'construction' &&
            b.progress < b.delivered / Math.max(1, b.required) - 1e-6,
        );
        if (
          buildableSite &&
          (this.totalStock('supplies') === 0 ||
            !this.settlers.some(
              (o) => o.profession === 'engineer' && o.task.kind === 'build' && o.task.siteId === buildableSite.id,
            ))
        ) {
          this.setPath(s, this.snapWalkable(buildableSite.accessX + (this.rand() - 0.5) * 3, buildableSite.accessZ));
          s.task = { kind: 'build', siteId: buildableSite.id };
          s.status = s.hungry
            ? `Building ${BUILDING_DEFS[buildableSite.type].label} (hungry · slow)`
            : `Helping build ${BUILDING_DEFS[buildableSite.type].label}`;
          return;
        }
        const wsNeedMat = this.buildings.find(
          (b) => b.type === 'workshop' && b.state === 'operational' && b.stock.materials < 4,
        );
        if (wsNeedMat) {
          const store = this.buildings
            .filter((b) => BUILDING_DEFS[b.type].storage > 0 && b.stock.materials > 0)
            .sort((a, b) => b.stock.materials - a.stock.materials)[0];
          if (store) {
            this.setPath(s, { x: store.accessX, z: store.accessZ });
            s.task = {
              kind: 'haul',
              fromId: store.id,
              toId: wsNeedMat.id,
              resource: 'materials',
              phase: 'to-from',
            };
            s.status = 'Carrying Materials to Workshop';
            return;
          }
        }
        const n = this.nodes
          .filter((x) => x.kind === 'materials' && x.amount > 0)
          .sort((a, b) => dist(s, a) - dist(s, b))[0];
        if (n) {
          this.setPath(s, this.snapWalkable(n.x + (this.rand() - 0.5) * 2, n.z + (this.rand() - 0.5) * 2));
          s.task = { kind: 'gather', nodeId: n.id, phase: 'to-node', timer: 0 };
          s.status = `Gathering ${n.name}`;
          return;
        }
      }
      const home = s.homeId ? this.building(s.homeId) : hub;
      const anchor = home ? { x: home.accessX, z: home.accessZ } : this.spawnPoint;
      this.setPath(
        s,
        this.snapWalkable(anchor.x + (this.rand() - 0.5) * 10, anchor.z + (this.rand() - 0.5) * 6),
      );
      s.task = { kind: 'wander', timer: 5 + this.rand() * 5 };
      s.status = `Waiting (${s.profession})`;
      return;
    }

    const job = s.job === 'idle' ? this.autoJob() : s.job;
    if (job === 'builder') {
      const site = this.buildings
        .filter((b) => b.state === 'construction')
        .sort((a, b) => dist(s, a) - dist(s, b))[0];
      if (site) {
        const workable = site.delivered / Math.max(1, site.required);
        if (site.progress < workable - 1e-6) {
          this.setPath(s, this.snapWalkable(site.accessX + (this.rand() - 0.5) * 3, site.accessZ));
          s.task = { kind: 'build', siteId: site.id };
          s.status = `Going to build the ${BUILDING_DEFS[site.type].label}`;
          return;
        }
        if (site.delivered < site.required) {
          const store = this.buildings
            .filter((b) => BUILDING_DEFS[b.type].storage > 0 && b.stock.materials > 0)
            .sort(
              (a, b) => dist(s, { x: a.accessX, z: a.accessZ }) - dist(s, { x: b.accessX, z: b.accessZ }),
            )[0];
          if (store) {
            this.setPath(s, { x: store.accessX, z: store.accessZ });
            s.task = { kind: 'fetch', fromId: store.id, siteId: site.id, phase: 'to-store' };
            s.status = 'Fetching Materials';
            return;
          }
          s.status = 'Site needs Materials';
        }
      }
    }
    if (job === 'water' || job === 'farm' || job === 'workshop') {
      const b = this.buildings
        .filter((x) => x.type === job && x.state === 'operational')
        .find((x) => x.workers.length < BUILDING_DEFS[x.type].jobs || x.workers.includes(s.id));
      if (b) {
        this.setPath(s, this.snapWalkable(b.accessX + (this.rand() - 0.5) * 3, b.accessZ));
        s.task = { kind: 'work', buildingId: b.id };
        this.syncWorkers();
        if (!b.workers.includes(s.id)) b.workers.push(s.id);
        return;
      }
    }
    if (job === 'gatherer' || job === 'builder') {
      // Hand salvage tops stores up but leaves room for the haulers' deliveries.
      const wantSupplies = this.totalStock('supplies') < this.settlers.length * 3;
      const siteNeed = this.buildings.reduce(
        (n, b) => n + (b.state === 'construction' ? b.required - b.delivered : 0),
        0,
      );
      const wantMaterials = this.totalStock('materials') < Math.max(8, siteNeed);
      const roomy = this.storageUsed() < this.storageCapacity() * 0.7;
      const kinds = [wantSupplies ? 'supplies' : null, wantMaterials ? 'materials' : null].filter(Boolean);
      const pool = this.nodes.filter((n) => n.amount > 0 && kinds.includes(n.kind));
      const n = pool.sort((a, b) => dist(s, a) - dist(s, b))[0];
      if (n && roomy) {
        this.setPath(s, this.snapWalkable(n.x + (this.rand() - 0.5) * 2, n.z + (this.rand() - 0.5) * 2));
        s.task = { kind: 'gather', nodeId: n.id, phase: 'to-node', timer: 0 };
        s.status = `Salvaging at the ${n.name}`;
        return;
      }
    }
    // Idle: chat near the hub or home.
    const home = s.homeId ? this.building(s.homeId) : hub;
    const anchor = home ? { x: home.accessX, z: home.accessZ } : this.spawnPoint;
    this.setPath(
      s,
      this.snapWalkable(anchor.x + (this.rand() - 0.5) * 10, anchor.z + (this.rand() - 0.5) * 6),
    );
    s.task = { kind: 'wander', timer: 5 + this.rand() * 6 };
    s.status = 'Resting';
  }

  /** Settlers set to "auto" help where they're most needed. */
  private autoJob(): SettlerJob {
    if (this.buildings.some((b) => b.state === 'construction')) return 'builder';
    // Keep food coming: staff a powered Hydro Farm first, then a Water Pump.
    const farm = this.buildings.find(
      (b) =>
        b.type === 'farm' &&
        b.state === 'operational' &&
        b.powered &&
        b.workers.length < BUILDING_DEFS.farm.jobs,
    );
    if (farm) return 'farm';
    const pump = this.buildings.find(
      (b) =>
        b.type === 'water' &&
        b.state === 'operational' &&
        b.powered &&
        b.workers.length < BUILDING_DEFS.water.jobs,
    );
    if (pump) return 'water';
    return 'gatherer';
  }

  // ───────────────────────────── Economy ─────────────────────────────

  updatePower(dt = 0): void {
    const h = this.clockHours;
    const isDay = h >= BALANCE.solarDayStartHour && h < BALANCE.solarDayEndHour;
    let rawProduced = 0;
    let demand = 0;
    let banks = 0;
    for (const b of this.buildings) {
      if (b.state !== 'operational') continue;
      if (b.type === 'substation') {
        banks += 1;
        b.powered = true;
        continue;
      }
      const kw = b.switchedOff ? 0 : BUILDING_DEFS[b.type].powerKw;
      if (kw < 0) {
        const factor = b.type === 'solar' && !isDay ? BALANCE.solarNightFactor : 1;
        rawProduced += -kw * factor;
        b.powered = true;
      } else {
        demand += kw;
      }
    }

    // Battery Bank storage: charge daytime surplus, discharge automatically at night/deficit.
    const batteryCap = Math.round(banks * BALANCE.batteryCapacityPerBank * (1 + this.batteryCapBonus));
    const maxRate = banks * BALANCE.batteryRateKwPerBank;
    let batteryStored = Math.min(batteryCap, this.power.batteryStored);
    let batteryFlowKw = 0;
    let effectiveProduced = rawProduced;
    const hoursDt = dt > 0 ? (dt / BALANCE.daySeconds) * 24 : 0;

    if (batteryCap > 0 && rawProduced >= demand) {
      const surplus = rawProduced - demand;
      const chargeKw = Math.min(surplus, maxRate);
      if (chargeKw > 0 && batteryStored < batteryCap) {
        batteryStored = Math.min(batteryCap, batteryStored + chargeKw * hoursDt);
        batteryFlowKw = chargeKw;
      }
      if (batteryStored / batteryCap > 0.3) this.lowBatteryWarned = false;
    } else if (batteryCap > 0 && rawProduced < demand && batteryStored > 0) {
      const needKw = demand - rawProduced;
      const wantKw = Math.min(needKw, maxRate);
      const maxDeliverable = hoursDt > 0 ? batteryStored / hoursDt : wantKw;
      const dischargeKw = Math.min(wantKw, maxDeliverable);
      batteryStored = Math.max(0, batteryStored - dischargeKw * hoursDt);
      effectiveProduced = rawProduced + dischargeKw;
      batteryFlowKw = -dischargeKw;
      if (batteryStored / batteryCap < 0.2 && !this.lowBatteryWarned) {
        this.lowBatteryWarned = true;
        this.addLog(
          'Power Grid',
          'system',
          `Battery low (${Math.round((batteryStored / batteryCap) * 100)}%) — add Solar or Battery Bank!`,
          'warn',
          'world.log.batteryLow',
          { pct: Math.round((batteryStored / batteryCap) * 100) },
        );
      }
    }

    // Smart Load Shedding: power critical survival buildings first (Hub -> Water -> Farm -> Shelter -> Warehouse -> Workshop -> Comms).
    const priority: Record<BuildingType, number> = {
      hub: 0,
      water: 1,
      farm: 2,
      shelter: 3,
      warehouse: 4,
      workshop: 5,
      comms: 6,
      garage: 6,
      lamp: 7,
      generator: 99,
      solar: 99,
      substation: 99,
    };
    let left = effectiveProduced;
    const order = this.buildings
      .filter((b) => b.state === 'operational' && BUILDING_DEFS[b.type].powerKw > 0)
      .sort((a, b) => priority[a.type] - priority[b.type]);
    for (const b of order) {
      if (b.switchedOff) {
        b.powered = false;
        continue;
      }
      const kw = BUILDING_DEFS[b.type].powerKw;
      b.powered = left >= kw;
      if (b.powered) left -= kw;
    }
    this.power = {
      produced: effectiveProduced,
      demand,
      batteryStored,
      batteryCap,
      batteryFlowKw,
      overloaded: this.generatorOverloaded,
    };
    this.updateWater();
  }

  updateWater(): void {
    let produced = 0;
    let demand = this.settlers.length * BALANCE.waterDemandPerSettler;
    for (const b of this.buildings) {
      if (b.state !== 'operational') continue;
      if (b.type === 'water' && b.powered) {
        const workers = this.settlers.filter(
          (s) => s.task.kind === 'work' && s.task.buildingId === b.id && this.dist2(s, b) < 120,
        ).length;
        produced += BALANCE.waterPumpBaseCapacity + (workers > 0 ? BALANCE.waterPumpWorkerBonus : 0);
      } else if (b.type === 'farm') {
        demand += BALANCE.waterDemandPerFarm;
      }
    }
    const pressure = demand <= 0 ? 1 : Math.min(1, produced / demand);
    this.water = { produced, demand, pressure };
  }

  private tickEconomy(dt: number): void {
    this.economyTimer += dt;
    if (this.economyTimer < 1) return;
    const step = this.economyTimer;
    this.economyTimer = 0;
    this.updatePower(step);
    const dayFrac = step / BALANCE.daySeconds;
    const buffered = this.logisticsEnabled();
    // Production
    for (const b of this.buildings) {
      if (b.state !== 'operational' || !b.powered) continue;
      const workers = this.settlers.filter(
        (s) => s.task.kind === 'work' && s.task.buildingId === b.id && this.dist2(s, b) < 120,
      ).length;
      if (workers === 0) continue;
      if (b.type === 'farm' && this.hasWaterSupply()) {
        if (buffered && b.stock.supplies >= BALANCE.bufferCapacity) continue;
        // Hydro Farm produces Food, scaled by water pressure, morale, hunger, and night lighting (50% in dark).
        const lightMult = buffered && !this.isBuildingLit(b) ? 0.5 : 1;
        const workerEff = this.settlers
          .filter((s) => s.task.kind === 'work' && s.task.buildingId === b.id && this.dist2(s, b) < 120)
          .reduce((sum, s) => sum + (0.65 + s.morale / 200) * (s.hungry ? 0.55 : 1), 0);
        b.produce += workerEff * lightMult * this.water.pressure * BALANCE.waterSuppliesPerWorkerPerDay * dayFrac;
        while (b.produce >= 1) {
          if (buffered && b.stock.supplies >= BALANCE.bufferCapacity) {
            b.produce = Math.min(b.produce, 1);
            break;
          }
          b.produce -= 1;
          const put = buffered
            ? (() => {
                b.stock.supplies += 1;
                return 1;
              })()
            : this.depositToPreferred('supplies', 1, b.outputTarget);
          if (put > 0) {
            this.dailyStats.produced.supplies += put;
            this.emit({
              type: 'delivered',
              x: b.accessX,
              z: b.accessZ,
              kind: 'supplies',
              amount: 1,
              by: b.id,
            });
          }
        }
      } else if (b.type === 'workshop') {
        const hasMat = buffered ? b.stock.materials >= 2 : this.totalStock('materials') >= 2;
        if (!hasMat) continue;
        if (buffered && b.stock.repairKits >= BALANCE.bufferCapacity) continue;
        const lightMult = buffered && !this.isBuildingLit(b) ? 0.5 : 1;
        b.produce = Math.min(1, b.produce + workers * lightMult * BALANCE.workshopKitsPerWorkerPerDay * dayFrac);
        while (
          b.produce >= 1 &&
          this.time - (b.lastCraftAt ?? -Infinity) >= BALANCE.craftCooldownSeconds &&
          (buffered ? b.stock.materials >= 2 : this.totalStock('materials') >= 2) &&
          this.workshopHasOrder(b)
        ) {
          if (buffered && b.stock.repairKits >= BALANCE.bufferCapacity) break;
          b.produce -= 1;
          b.lastCraftAt = this.time;
          if (buffered) {
            b.stock.materials -= 2;
            b.stock.repairKits += 1;
          } else {
            this.withdraw('materials', 2);
            this.depositToPreferred('repairKits', 1, b.outputTarget);
          }
          this.dailyStats.produced.repairKits += 1;
          this.dailyStats.consumed.materials += 2;
          this.emit({
            type: 'delivered',
            x: b.accessX,
            z: b.accessZ,
            kind: 'repairKits',
            amount: 1,
            by: b.id,
          });
        }
      }
    }
    // Salvage regrowth. From Chapter 5 the near piles stop growing back: scrap is finite,
    // so the camp has to reach new (far) piles that turn up each morning.
    for (const n of this.nodes) {
      if (n.regenPerDay <= 0 || n.amount >= n.max) continue;
      if (buffered && n.kind === 'materials') continue;
      n.regenAcc += n.regenPerDay * dayFrac;
      while (n.regenAcc >= 1 && n.amount < n.max) {
        n.regenAcc -= 1;
        n.amount += 1;
      }
    }
    // Needs and morale
    const housing = this.housingCapacity();
    const hub = this.buildings.find((b) => b.type === 'hub');
    const eatEvery = BALANCE.daySeconds / BALANCE.supplyPerSettlerPerDay;
    const holdHubFullForDrill =
      this.flags.has('cond_hub_drill') && !this.flags.has('cond_handled_full_hub');
    let housedCount = 0;
    for (const s of this.settlers) {
      if (!holdHubFullForDrill) {
        s.hunger += step;
        if (s.hunger >= eatEvery) {
          if (this.withdraw('supplies', 1) > 0) {
            this.dailyStats.consumed.supplies += 1;
            s.hunger = 0;
            s.hungry = false;
            s.hungryDays = 0;
          } else {
            if (!s.hungry && buffered) {
              this.skipInterrupt = 'Stopped: Food ran out!';
              this.toast('Hungry! Haul Food from Hydro Farm or build another Farm.', 'warn', 'world.toast.hungry');
              this.addLog(
                'Camp',
                'system',
                'Food empty in storage — settlers are hungry!',
                'warn',
                'world.log.foodEmpty',
              );
            }
            s.hungry = true;
            s.hunger = eatEvery;
          }
        }
      }
      const housed = Boolean(s.homeId) && housedCount < housing;
      if (housed) housedCount += 1;
      let target = 50;
      if (housed) target += 15;
      else target -= 5;
      if (!s.hungry) target += 10;
      else target -= 35;
      if (hub?.state === 'operational') target += 8;
      if (this.buildings.some((b) => b.type === 'water' && b.state === 'operational')) target += 5;
      if (this.power.produced >= this.power.demand) target += 5;
      target = Math.max(5, Math.min(100, target));
      s.morale += (target - s.morale) * Math.min(1, step / (s.hungry ? 20 : 40));
    }
    this.updateTier();

    // A radio signal is waiting tonight: say so once (and stop fast-forward so the player can decode it).
    if (this.radioSignalReady() && this.radioAnnounced !== this.nightId()) {
      this.radioAnnounced = this.nightId();
      this.toast(
        '📻 A radio signal is coming in! Open the Comm Tower to decode it.',
        'good',
        'world.toast.radioSignal',
      );
      this.skipInterrupt ??= 'Stopped: a radio signal is coming in.';
    }

    // Morning Day Rollover (06:00 each new day): Daily Summary + Hunger Departure + Distant Scrap Spawn
    const dawnNum = Math.floor(this.time / BALANCE.dayNightSeconds) + 1;
    if (dawnNum > this.lastDayNum) {
      this.lastDayNum = dawnNum;
      if (this.dawnArrivals.length > 0) {
        this.queueArrivals(this.dawnArrivals);
        this.dawnArrivals = [];
      }
      if (buffered) {
        const hungryList = this.settlers.filter((s) => s.hungry);
        for (const s of hungryList) s.hungryDays = (s.hungryDays ?? 0) + 1;
        if (this.settlers.length > 3) {
          const farmers = this.settlers.filter((s) => s.profession === 'farmer').length;
          const engineers = this.settlers.filter((s) => s.profession === 'engineer').length;
          const workers = this.settlers.filter((s) => s.profession === 'worker' && s.canWork).length;
          // Never the last Worker, Farmer or Engineer: the camp can always recover.
          const leaver =
            hungryList.find((s) => (s.hungryDays ?? 0) >= 2 && s.profession === 'worker' && s.canWork && workers > 1) ??
            hungryList.find(
              (s) =>
                (s.hungryDays ?? 0) >= 2 &&
                ((s.profession === 'farmer' && farmers > 1) || (s.profession === 'engineer' && engineers > 1)),
            );
          if (leaver) {
            this.settlers = this.settlers.filter((x) => x.id !== leaver.id);
            this.dailyStats.departed.push({
              name: leaver.name,
              profession: leaver.profession,
              reason: 'Left due to food shortage',
            });
            this.addLog(
              'Camp',
              'system',
              `${leaver.name} (${leaver.profession}) left — no Food!`,
              'warn',
              'world.log.settlerLeftNoFood',
              { name: leaver.name, profession: leaver.profession, professionKey: `profession.${leaver.profession}` },
            );
            this.toast(`${leaver.name} left because Food ran out!`, 'warn', 'world.toast.leftFood', {
              name: leaver.name,
            });
            this.skipInterrupt = `Stopped: ${leaver.name} left the camp.`;
          }
        }
        const scrapNodes = this.nodes.filter((n) => n.kind === 'materials' && n.amount > 0);
        if (scrapNodes.length < 9) {
          const tiers: Array<{ size: 'small' | 'medium' | 'large'; amt: number }> = [
            { size: 'small', amt: 14 },
            { size: 'medium', amt: 26 },
            { size: 'large', amt: 42 },
          ];
          const pick = tiers[Math.floor(this.rand() * tiers.length)];
          const angle = this.rand() * Math.PI * 2;
          const radius = 36 + this.rand() * 26;
          const pos = this.snapWalkable(Math.cos(angle) * radius, Math.sin(angle) * radius);
          const node = this.addNode(`distant scrap ${this.day}`, 'materials', pos.x, pos.z, pick.amt, 0);
          node.size = pick.size;
        }
      }
      this.lastDayReport = {
        ...this.dailyStats,
        produced: { ...this.dailyStats.produced },
        hauledByWorkers: { ...this.dailyStats.hauledByWorkers },
        hauledByMachines: { ...this.dailyStats.hauledByMachines },
        consumed: { ...this.dailyStats.consumed },
        departed: [...this.dailyStats.departed],
      };
      this.addLog(
        'Morning Report',
        'system',
        `Day ${this.day} dawn · Yesterday: +${this.lastDayReport.produced.supplies} Food, ${this.lastDayReport.consumed.supplies} eaten`,
        'info',
        'world.log.morningReport',
        {
          day: this.day,
          produced: this.lastDayReport.produced.supplies,
          consumed: this.lastDayReport.consumed.supplies,
        },
      );
      this.dailyStats = {
        day: this.day,
        produced: emptyStock(),
        hauledByWorkers: emptyStock(),
        hauledByMachines: emptyStock(),
        consumed: emptyStock(),
        departed: [],
      };
    }

    // Auto-evaluate programmed Floodlight controllers so day/night conditions apply live
    const isNight = this.isNightNow();
    for (const b of this.buildings) {
      if (b.type === 'lamp' && b.state === 'operational') {
        if (b.codeSource) {
          let cached = this.lampPrograms.get(b.id);
          if (!cached || cached.source !== b.codeSource) {
            const parsed = parseProgram(b.codeSource);
            const bad = findUnsupportedBuildingCommands('lamp', parsed.program);
            cached = {
              source: b.codeSource,
              program: hasErrors(parsed.diagnostics) || bad.length > 0 ? null : parsed.program,
            };
            this.lampPrograms.set(b.id, cached);
          }
          if (cached.program) {
            const rt = new ScriptRuntime(cached.program);
            const host: ScriptHost = {
              startAction: (req) => {
                if (req.command === 'turnOn') b.switchedOff = false;
                if (req.command === 'turnOff') b.switchedOff = true;
                return { ok: true };
              },
              actionStatus: () => 'done',
              sense: (e) => this.buildingSense(e),
              snapshot: () => ({ x: b.x, z: b.z, cargo: 0, cargoKind: null, target: null }),
            };
            for (let i = 0; i < 20 && !rt.finished; i++) rt.tick(host);
          }
        }
        // Track real daytime waste and last live wrong status for visual feedback.
        const onByDay = !isNight && !b.switchedOff;
        if (onByDay) this.lampWastedDaySeconds += dt;
        b.lastLiveWrong = Boolean(b.codeSource) && onByDay;
        if (this.time - this.lastPowerFloaterAt >= 12) {
          if (onByDay) {
            this.lastPowerFloaterAt = this.time;
            this.emit({ type: 'power-delta', x: b.x, z: b.z, text: '-6 kW', good: false });
          } else if (!isNight && b.switchedOff && b.codeSource) {
            this.lastPowerFloaterAt = this.time;
            this.emit({ type: 'power-delta', x: b.x, z: b.z, text: '+6 kW', good: true });
          }
        }
      }
    }

    // Proactive camp voices and minimal work-order trigger/payoff (no fast-forward).
    const voiceEmission = this.voices.evaluate(this, this.voiceContext);
    if (voiceEmission?.workOrderId) {
      const hadActiveId = this.workOrders.active?.status !== 'completed' ? this.workOrders.active?.id : null;
      const offered = this.workOrders.offer(this, voiceEmission.workOrderId);
      if (offered && offered.id !== hadActiveId) {
        this.emit({
          type: 'work-order-offered',
          orderId: offered.id,
          speaker: voiceEmission.speaker,
          fallbackText: voiceEmission.text,
        });
      }
    }
    const payoff = this.workOrders.checkLivePayoff(this, this.voiceContext.locale ?? 'en');
    if (payoff) {
      const bld = this.building(payoff.buildingId);
      if (bld) {
        this.emit({
          type: 'work-order-completed',
          orderId: payoff.orderId,
          x: bld.x,
          z: bld.z,
          label: BUILDING_DEFS[bld.type].label,
          celebrationText: payoff.celebrationText,
        });
      }
      this.toast(payoff.celebrationText, 'good');
      this.voices.emitDirect(
        this,
        payoff.speaker,
        'talk',
        payoff.celebrationText,
        this.voiceContext,
        'Idle_Talking_Loop',
      );
    }

    // Only Nadia searches the outer valley. The hero walking past just gets a hint.
    const me = this.rover.mounted ? this.rover : this.hero;
    for (const poi of this.explorationSites) {
      if (poi.discovered || this.searchHinted.has(poi.id) || dist(me, poi) > 14) continue;
      this.searchHinted.add(poi.id);
      this.toast(
        this.scout()
          ? `Only Nadia can search here. Order her: nadia.explore("${poi.code}")`
          : 'Something is out here… a scout could search it.',
        'info',
        this.scout() ? 'world.toast.onlyNadia' : 'world.toast.scoutCouldSearch',
        this.scout() ? { code: poi.code } : undefined,
      );
    }
  }


  // ───────────────────────────── Dark fog over unexplored land ─────────────────────────────

  /** Fog grid size (cells per side) over the full world square [-FOG_HALF, FOG_HALF]. */
  static readonly FOG_N = 128;
  static readonly FOG_HALF = 310;
  /** 255 = dark (unexplored), 0 = seen. */
  fog = new Uint8Array(GameWorld.FOG_N * GameWorld.FOG_N).fill(255);
  /** Bumps whenever the fog changes, so the scene re-uploads it. */
  fogVersion = 0;
  private fogTimer = 0;
  private fogStarted = false;

  /** Clears the fog in a soft circle around (x, z). */
  revealAt(x: number, z: number, r: number): void {
    const N = GameWorld.FOG_N;
    const cell = (GameWorld.FOG_HALF * 2) / N;
    const cx = (x + GameWorld.FOG_HALF) / cell;
    const cz = (z + GameWorld.FOG_HALF) / cell;
    const rc = r / cell;
    let changed = false;
    for (let j = Math.max(0, Math.floor(cz - rc - 1)); j <= Math.min(N - 1, Math.ceil(cz + rc + 1)); j++) {
      for (let i = Math.max(0, Math.floor(cx - rc - 1)); i <= Math.min(N - 1, Math.ceil(cx + rc + 1)); i++) {
        const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz);
        if (d > rc + 1) continue;
        // Soft edge: fully clear inside, fading over the last cell.
        const v = Math.round(255 * Math.min(1, Math.max(0, d - rc + 1)));
        const k = j * N + i;
        if (v < this.fog[k]) {
          this.fog[k] = v;
          changed = true;
        }
      }
    }
    if (changed) this.fogVersion += 1;
  }

  /** 0..1 darkness at a point (1 = unexplored). */
  fogAt(x: number, z: number): number {
    const N = GameWorld.FOG_N;
    const cell = (GameWorld.FOG_HALF * 2) / N;
    const i = Math.floor((x + GameWorld.FOG_HALF) / cell);
    const j = Math.floor((z + GameWorld.FOG_HALF) / cell);
    if (i < 0 || j < 0 || i >= N || j >= N) return 1;
    return this.fog[j * N + i] / 255;
  }

  private tickFog(dt: number): void {
    if (!this.fogStarted) {
      this.fogStarted = true;
      // Generous known area around Home Valley camp & approach road; outer valley stays misty until explored.
      this.revealAt(-4, 4, 96);
      this.revealAt(this.spawnPoint.x, this.spawnPoint.z, 42);
    }
    this.fogTimer -= dt;
    if (this.fogTimer > 0) return;
    this.fogTimer = 0.4;
    for (const b of this.buildings) this.revealAt(b.x, b.z, 28);
    for (const n of this.nodes) this.revealAt(n.x, n.z, 22);
    const me = this.rover.mounted ? this.rover : this.hero;
    this.revealAt(me.x, me.z, this.rover.mounted ? 36 : 26);
    for (const m of this.machines) this.revealAt(m.x, m.z, 18);
    const nadia = this.scout();
    // Nadia carries a torch: her path lights up the map.
    if (nadia) this.revealAt(nadia.x, nadia.z, this.scoutVehicle ? 38 : 30);
    for (const p of this.explorationSites) if (p.discovered) this.revealAt(p.x, p.z, 36);
  }

  // ───────────────────────────── Nadia's orders (Chapter 9: Delegation) ─────────────────────────────

  /** The code Nadia follows. She only acts on it after "Run orders". */
  ordersBlockDraft?: { source: string; state: Record<string, unknown> };
  ordersSource = '# Orders for Nadia\n';
  ordersRuntime: ScriptRuntime | null = null;
  /** Lines Nadia's orders said aloud (newest last). */
  ordersSaid: string[] = [];
  private ordersWait = 0;
  private ordersHostCache: ScriptHost | null = null;
  /** Nadia's current trip, if she is out. */
  scoutTrip: {
    settlerId: string;
    siteId: string;
    phase: 'out' | 'search' | 'back';
    timer: number;
    bring: ResourceKind | null;
    carry: number;
    tooFar: boolean;
  } | null = null;
  /** What Nadia brings back from her next trip (set by nadia.bring). */
  scoutBring: ResourceKind | null = null;
  /** What Nadia found on her last finished trip ("nothing" while she is out). */
  scoutFound = 'nothing';
  /** True once the Garage built the Scout Truck: Nadia drives (3x faster, reaches the far valley). */
  scoutVehicle = false;
  private searchHinted = new Set<string>();

  scout(): Settler | undefined {
    return this.settlers.find((s) => s.profession === 'scout');
  }

  /** Saves new orders. Returns diagnostics; Nadia only follows them after runOrders(). */
  setOrders(source: string): Diagnostic[] {
    if (source !== this.ordersSource) this.ordersBlockDraft = undefined;
    this.ordersSource = source;
    return analyzeProgram(source).diagnostics;
  }

  runOrders(): { ok: boolean; diagnostics: Diagnostic[] } {
    const res = analyzeProgram(this.ordersSource);
    if (hasErrors(res.diagnostics)) {
      this.director?.onOrdersRun?.(false, false);
      return { ok: false, diagnostics: res.diagnostics };
    }
    if (!this.scout()) {
      return {
        ok: false,
        diagnostics: [
          { severity: 'error', line: 1, from: 0, to: 1, message: 'Nadia has not joined the camp yet. Decode the radio first.' },
        ],
      };
    }
    this.ordersRuntime = new ScriptRuntime(res.program);
    this.ordersWait = 0;
    this.ordersSaid = [];
    this.flags.add('ran_orders');
    const listenedReturns = /^\s*when\s+nadia\s+returns\s*:/m.test(this.ordersSource);
    if (listenedReturns) this.flags.add('orders_listen_returns');
    if (this.workOrders.getTemplate()?.id === 'nadia-explore') {
      this.gradeWorkOrder(this.ordersSource);
    }
    this.director?.onOrdersRun?.(true, listenedReturns);
    return { ok: true, diagnostics: res.diagnostics };
  }

  private ordersHost(): ScriptHost {
    if (this.ordersHostCache) return this.ordersHostCache;
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object literal reads world state from its own methods
    const world = this;
    this.ordersHostCache = {
      startAction(req: ActionRequest) {
        if (req.command === 'say') {
          const text = req.text ?? '';
          world.ordersSaid.push(text);
          if (world.ordersSaid.length > 8) world.ordersSaid.shift();
          world.toast(`🗣️ ${text}`, 'info', 'world.toast.say', { text });
          world.addLog('Nadia orders', 'system', text, 'info');
          return { ok: true };
        }
        if (req.command === 'wait') {
          world.ordersWait = req.seconds ?? 1;
          return { ok: true };
        }
        return {
          ok: false,
          message: 'Nadia\'s orders use nadia.explore("place"), nadia.bring("scrap"), say and wait.',
        };
      },
      actionStatus(): ActionStatus {
        return world.ordersWait > 0 ? 'running' : 'done';
      },
      sense(e) {
        if (e.kind === 'isNight') return world.isNightNow();
        if (e.kind === 'isDay') return !world.isNightNow();
        if (e.kind === 'stock') return world.totalStock(e.resource);
        return 0;
      },
      snapshot(): ObjectSnapshot {
        const s = world.scout();
        return { x: s?.x ?? 0, z: s?.z ?? 0, cargo: world.scoutTrip?.carry ?? 0, cargoKind: null, target: null };
      },
      order(name: string, args: Value[]) {
        return world.giveOrder(name, args);
      },
    };
    return this.ordersHostCache;
  }

  /** One order to Nadia. explore/bring return at once: she works while the code goes on (delegation). */
  giveOrder(name: string, args: Value[]): { ok: true; value: Value } | { ok: false; message: string } {
    const s = this.scout();
    if (!s) return { ok: false, message: 'Nadia has not joined the camp yet.' };
    if (name === 'nadia.found') return { ok: true, value: this.scoutFound };
    const arg = typeof args[0] === 'string' ? args[0].trim().toLowerCase() : '';
    if (args.length !== 1 || !arg) {
      return { ok: false, message: `"${name}" needs one text in quotes, like ${name}("${name === 'nadia.bring' ? 'scrap' : 'rail yard'}").` };
    }
    if (name === 'nadia.bring') {
      const kind: ResourceKind | null =
        arg === 'scrap' || arg === 'materials' ? 'materials' : arg === 'food' || arg === 'supplies' ? 'supplies' : null;
      if (!kind) return { ok: false, message: `Nadia can bring "scrap" or "food", not "${arg}".` };
      this.scoutBring = kind;
      this.flags.add('used_nadia_bring');
      return { ok: true, value: '' };
    }
    // nadia.explore
    const site = this.explorationSites.find((p) => p.code === arg || p.name.toLowerCase() === arg);
    if (!site) {
      const names = this.explorationSites.map((p) => `"${p.code}"`).join(', ');
      return { ok: false, message: `There's no place called "${arg}" on Nadia's map. Try: ${names}.` };
    }
    if (this.scoutTrip) {
      return { ok: false, message: 'Nadia is already out. Give her the next trip inside "when nadia returns:".' };
    }
    this.flags.add('used_nadia_explore');
    this.scoutFound = 'nothing';
    const tooFar = !!site.needsVehicle && !this.scoutVehicle;
    // On foot she can only get part of the way to a far site, then she turns back.
    const goal = tooFar
      ? this.snapWalkable(s.x + (site.x - s.x) * 0.45, s.z + (site.z - s.z) * 0.45)
      : this.snapWalkable(site.x, site.z);
    if (s.carrying) {
      this.depositAnywhere(s.carrying.kind, s.carrying.amount);
      s.carrying = null;
    }
    this.scoutTrip = { settlerId: s.id, siteId: site.id, phase: 'out', timer: 0, bring: this.scoutBring, carry: 0, tooFar };
    this.scoutBring = null;
    s.task = { kind: 'none' };
    this.setPath(s, goal, true);
    s.status = `Exploring: ${site.name}${this.scoutVehicle ? ' (driving)' : ''}`;
    this.toast(
      this.scoutVehicle
        ? `🚙 Same order: Nadia took the Scout Truck to the ${site.name}.`
        : `🔦 Nadia set off on foot to the ${site.name}.`,
      'info',
      this.scoutVehicle ? 'world.toast.nadiaDriving' : 'world.toast.nadiaFoot',
      { name: site.name },
    );
    return { ok: true, value: '' };
  }

  /** Nadia's walking speed: slow on foot (slower at night), fast in the Scout Truck. */
  scoutSpeed(): number {
    if (this.scoutVehicle) return 4.4;
    return this.isNightNow() ? 0.95 : 1.45;
  }

  private tickScoutTrip(s: Settler, dt: number): void {
    const trip = this.scoutTrip!;
    const site = this.explorationSites.find((p) => p.id === trip.siteId)!;
    const arrived = this.moveAlong(s, dt, this.scoutSpeed(), { radius: 0.4 });
    if (!arrived) {
      s.clip = s.carrying ? 'Walk_Carry_Loop' : 'Walk_Loop';
      return;
    }
    if (trip.phase === 'out') {
      if (trip.tooFar) {
        this.scoutFound = 'too far on foot';
        this.toast(
          '🔦 Nadia: "The far valley is too far to walk. I need a vehicle."',
          'warn',
          'world.toast.nadiaTooFar',
        );
        this.scoutGoHome(s, trip);
        return;
      }
      trip.phase = 'search';
      trip.timer = 4;
      s.clip = 'Interact';
      s.status = `Searching the ${site.name}`;
      return;
    }
    if (trip.phase === 'search') {
      s.clip = 'Interact';
      trip.timer -= dt;
      if (trip.timer > 0) return;
      const fresh = !site.discovered;
      if (fresh) this.discoverSite(site);
      this.scoutFound = fresh ? site.finding : `${site.finding} (seen before)`;
      if (trip.bring) {
        const node = this.nodes.find((n) => n.name === site.name.toLowerCase() && n.kind === trip.bring);
        const want = this.scoutVehicle ? 20 : 8;
        const take = node ? Math.min(want, Math.floor(node.amount)) : 0;
        if (node) node.amount -= take;
        trip.carry = take;
        if (take > 0) s.carrying = { kind: trip.bring, amount: take };
      }
      this.scoutGoHome(s, trip);
      return;
    }
    // back home
    if (trip.bring && trip.carry > 0) {
      this.depositAnywhere(trip.bring, trip.carry);
      this.flags.add('nadia_brought');
      this.toast(
        `🔦 Nadia is back with ${trip.carry} ${trip.bring === 'materials' ? 'Materials' : 'Food'}.`,
        'good',
        'world.toast.nadiaBackCargo',
        {
          carry: trip.carry,
          resource: trip.bring === 'materials' ? 'Materials' : 'Food',
          resourceKey: trip.bring === 'materials' ? 'res.materials' : 'res.food',
        },
      );
    } else {
      this.toast(`🔦 Nadia is back. Found: ${this.scoutFound}.`, 'info', 'world.toast.nadiaBackFound', {
        found: this.scoutFound,
      });
    }
    s.carrying = null;
    this.scoutTrip = null;
    this.flags.add('nadia_trip_done');
    if (site.code === 'rail yard' || site.id === 'poi-scrap-nw') {
      this.flags.add('nadia_explored_rail_yard');
    }
    s.task = { kind: 'none' };
    s.status = 'Back at camp';
    if (this.ordersRuntime?.triggerMessage('nadia returns')) this.flags.add('nadia_when_returns');
  }

  private scoutGoHome(s: Settler, trip: NonNullable<GameWorld['scoutTrip']>): void {
    trip.phase = 'back';
    const hub = this.buildings.find((b) => b.type === 'hub');
    this.setPath(s, this.snapWalkable((hub?.accessX ?? 0) + 2, (hub?.accessZ ?? 0) + 3), true);
    s.status = 'Heading home';
  }

  private tickOrders(dt: number): void {
    if (this.ordersWait > 0) this.ordersWait = Math.max(0, this.ordersWait - dt);
    const rt = this.ordersRuntime;
    if (rt && !rt.finished) rt.tick(this.ordersHost());
  }

  /** Builds the Scout Truck at an operational Garage with its Mechanic. */
  buildScoutVehicle(): { ok: boolean; reason?: string } {
    if (this.scoutVehicle) return { ok: false, reason: 'The Scout Truck is already built.' };
    const gar = this.buildings.find((b) => b.type === 'garage' && b.state === 'operational');
    if (!gar) return { ok: false, reason: 'Build a Garage first.' };
    if (!this.settlers.some((s) => s.profession === 'mechanic')) return { ok: false, reason: 'The Garage needs Mechanic Jules.' };
    const { materials, repairKits } = BALANCE.scoutVehicleCost;
    if (this.totalStock('materials') < materials || this.totalStock('repairKits') < repairKits) {
      return { ok: false, reason: `Needs ${materials} Materials and ${repairKits} Repair Kits in storage.` };
    }
    this.withdraw('materials', materials);
    this.withdraw('repairKits', repairKits);
    this.scoutVehicle = true;
    this.flags.add('scout_vehicle');
    this.toast(
      '🚙 Scout Truck built! Nadia drives now: 3x faster, and she can reach the far valley.',
      'good',
      'world.toast.scoutTruckBuilt',
    );
    return { ok: true };
  }

  /** Marks a site explored and gives its reward. */
  discoverSite(poi: ExplorationSite): void {
    poi.discovered = true;
    this.flags.add(`discovered_${poi.id}`);
    this.flags.add('discovered_any_poi');
    if (poi.reward === 'mechanic') {
      this.flags.add('bp-garage');
      this.flags.add('mechanic_unlocked');
      this.addSettler('Jules', 'settler', 'p3-mechanic-punk', poi.x, poi.z, true, 'mechanic');
      this.addLog(
        'Exploration',
        'system',
        `Discovered ${poi.name}! Mechanic Jules joined & Garage unlocked!`,
        'info',
        'world.log.discoveredGarage',
        { name: poi.name },
      );
      this.toast(
        `Discovered ${poi.name}! Mechanic Jules joined & Garage unlocked!`,
        'good',
        'world.toast.discoveredGarage',
        { name: poi.name },
      );
    } else if (poi.reward === 'scrap-large') {
      const n = this.addNode(poi.name.toLowerCase(), 'materials', poi.x, poi.z, 48, 0);
      n.size = 'large';
      this.addLog(
        'Exploration',
        'system',
        `Discovered ${poi.name}: 48 Materials to haul.`,
        'info',
        'world.log.discoveredMaterials',
        { name: poi.name },
      );
      this.toast(`Discovered ${poi.name} (48 Materials)!`, 'good', 'world.toast.discoveredMaterials', {
        name: poi.name,
      });
    } else {
      const amount = poi.needsVehicle ? 80 : 36;
      this.addNode(poi.name.toLowerCase(), 'supplies', poi.x, poi.z, amount, 0);
      this.addLog(
        'Exploration',
        'system',
        `Discovered ${poi.name}: ${amount} Food to haul.`,
        'info',
        'world.log.discoveredFood',
        { name: poi.name, amount },
      );
      this.toast(`Discovered ${poi.name} (${amount} Food)!`, 'good', 'world.toast.discoveredFood', {
        name: poi.name,
        amount,
      });
    }
  }

  /** Radio signals decoded so far (the first one brings Scout Nadia). */
  radioMessages = 0;
  /** The night (see nightId) whose signal was already decoded: one message per night. */
  private radioNight = -1;
  /** The night whose incoming signal was already announced. */
  private radioAnnounced = -1;
  /** Tonight's signal, made once and kept until it is decoded. */
  private pendingRadio: RadioSignal | null = null;

  /** Identifies a night: the evening of day N and the early hours of day N+1 share id N. */
  nightId(): number {
    return this.clockHours >= BALANCE.solarDayEndHour ? this.day : this.day - 1;
  }

  /** True at night when a powered Comm Tower has a signal that has not been decoded yet. */
  radioSignalReady(): boolean {
    return (
      this.isNightNow() &&
      this.radioNight !== this.nightId() &&
      this.buildings.some((b) => b.type === 'comms' && b.state === 'operational' && b.powered)
    );
  }

  /** True when tonight's signal is already decoded (the next one comes tomorrow night). */
  radioDoneTonight(): boolean {
    return this.isNightNow() && this.radioNight === this.nightId();
  }

  /**
   * Tonight's message. Word 1 is sent as letter numbers (A=1 … Z=26); word 2 is shifted letters and
   * names who is coming. The first message brings the Scout; later ones a random Worker, Farmer or Engineer.
   */
  radioSignal(): RadioSignal {
    if (this.pendingRadio) return this.pendingRadio;
    const profession: Profession =
      this.radioMessages === 0 ? 'scout' : (['worker', 'farmer', 'engineer'] as const)[Math.floor(this.rand() * 3)];
    const first = RADIO_FIRST_WORDS[Math.floor(this.rand() * RADIO_FIRST_WORDS.length)];
    const shift = 1 + Math.floor(this.rand() * 5);
    this.pendingRadio = { first, second: profession.toUpperCase(), shift, profession };
    return this.pendingRadio;
  }

  /**
   * Called when the player decodes tonight's signal at the Comm Tower.
   * The survivor walks in at dawn (the first one is Scout Nadia, who unlocks exploration).
   */
  completeRadioDecode(): { newcomerName: string; profession: Profession; firstTime: boolean } {
    const sig = this.radioSignal();
    this.pendingRadio = null;
    this.radioNight = this.nightId();
    this.radioMessages += 1;
    this.flags.add('radio_decoded');
    const firstTime = sig.profession === 'scout';
    let spec: ArrivalSpec;
    if (firstTime) {
      this.flags.add('scout_unlocked');
      spec = { name: 'Nadia', role: 'settler', model: 'p3-scout-female', profession: 'scout' };
      // Welcome Nadia immediately after decoding so Ch8 finishes as a short beat with no fast-forward (F27).
      this.queueArrivals([spec]);
      this.addLog(
        'Radio Tower',
        'system',
        `Signal decoded: ${spec.name} (${sig.profession}) is arriving at camp.`,
        'info',
        'world.log.radioArrivingNow',
        { name: spec.name, profession: sig.profession, professionKey: `profession.${sig.profession}` },
      );
      this.toast(
        `📻 ${spec.name} the ${sig.profession} heard you and is walking into camp!`,
        'good',
        'world.toast.radioArrivingNow',
        { name: spec.name, profession: sig.profession, professionKey: `profession.${sig.profession}` },
      );
      return { newcomerName: spec.name, profession: sig.profession, firstTime };
    } else {
      const pool = RADIO_NEWCOMERS[sig.profession as 'worker' | 'farmer' | 'engineer'];
      const pick = pool[this.radioMessages % pool.length];
      spec = { name: pick.name, role: 'settler', model: pick.model, profession: sig.profession };
    }
    this.dawnArrivals.push(spec);
    this.addLog(
      'Radio Tower',
      'system',
      `Signal decoded: ${spec.name} (${sig.profession}) walks in at dawn.`,
      'info',
      'world.log.radioArrives',
      { name: spec.name, profession: sig.profession, professionKey: `profession.${sig.profession}` },
    );
    this.toast(
      `📻 ${spec.name} the ${sig.profession} heard you. Arrives at dawn!`,
      'good',
      'world.toast.radioArrives',
      { name: spec.name, profession: sig.profession, professionKey: `profession.${sig.profession}` },
    );
    return { newcomerName: spec.name, profession: sig.profession, firstTime };
  }

  private dist2(a: Vec2, b: Vec2): number {
    return (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
  }

  private updateTier(): void {
    const hubOn = this.buildings.some((b) => b.type === 'hub' && b.state === 'operational');
    let tier: SettlementTier = 'none';
    if (hubOn && this.settlers.length >= 3 && this.housingCapacity() >= 3) tier = 'camp';
    if (
      tier === 'camp' &&
      this.settlers.length >= 8 &&
      this.buildings.some((b) => b.type === 'water' && b.state === 'operational') &&
      this.power.produced >= this.power.demand
    ) {
      tier = 'outpost';
    }
    if (tier !== this.tier && (tier === 'outpost' || (tier === 'camp' && this.tier === 'none'))) {
      this.tier = tier;
      this.emit({ type: 'tier', tier });
    }
  }

  // ───────────────────────────── Tick ─────────────────────────────

  tick(dt: number = TICK_SECONDS): void {
    if (this.paused) return;
    this.time += dt;
    this.tickHero(dt);
    this.tickMachines(dt);
    this.tickSettlers(dt);
    this.tickOrders(dt);
    this.tickFog(dt);
    this.tickEconomy(dt);
    this.tickDialogue(dt);
    this.director?.tick(this, dt);
    if (this.steppingMachineId) {
      const m = this.machine(this.steppingMachineId);
      const rt = m?.runtime;
      if (!rt || rt.heldAtBoundary || rt.finished || m.state !== 'running') {
        this.paused = true;
        this.steppingMachineId = null;
      }
    }
  }

  /** How long a speech line stays up: short lines go fast, nothing lingers. */
  static lineSeconds(line: DialogueLine): number {
    return Math.min(5, Math.max(2.4, 1.2 + line.text.length * 0.045));
  }

  /** Skips the current speech line (explicit close button or Enter). */
  skipLine(): void {
    if (this.dialogue.length === 0) return;
    this.dialogue.shift();
    this.dialogueAge = 0;
  }

  private tickDialogue(dt: number): void {
    const line = this.dialogue[0];
    if (!line) {
      this.dialogueAge = 0;
      return;
    }
    this.dialogueAge += dt;
  }

  // ───────────────────────────── Save / load ─────────────────────────────

  serialize(): SaveData {
    return {
      version: 2,
      time: this.time,
      nextId: this.nextId,
      tier: this.tier,
      hero: { x: this.hero.x, z: this.hero.z, yaw: this.hero.yaw, carrying: this.hero.carrying },
      buildings: this.buildings.map((b) => ({ ...b, workers: [] })),
      nodes: this.nodes.map((n) => ({ ...n })),
      machines: this.machines.map((m) => ({
        id: m.id,
        name: m.name,
        x: m.x,
        z: m.z,
        yaw: m.yaw,
        state: m.state === 'running' || m.state === 'error' ? 'idle' : m.state,
        wasRunning: m.state === 'running',
        cargo: m.cargo,
        cargoKind: m.cargoKind,
        programId: m.programId,
        repairCost: m.repairCost,
        repairKits: m.repairKits,
        stats: { ...m.stats },
      })),
      settlers: this.settlers.map((s) => ({
        id: s.id,
        name: s.name,
        role: s.role,
        profession: s.profession,
        canWork: s.canWork,
        model: s.model,
        x: s.x,
        z: s.z,
        job: s.job,
        homeId: s.homeId,
        morale: s.morale,
        hunger: s.hunger,
      })),
      programs: this.programs.map((p) => ({ ...p, machineIds: [...p.machineIds] })),
      library: [...this.library],
      flags: [...this.flags],
      arrivalQueue: [...this.arrivalQueue],
      dawnArrivals: [...this.dawnArrivals],
      batteryStored: this.power.batteryStored,
      roverUpgrades: { ...this.roverUpgrades },
      radioMessages: this.radioMessages,
      ordersSource: this.ordersSource,
      ordersBlockDraft: this.ordersBlockDraft,
      scoutVehicle: this.scoutVehicle,
      fog: fogToString(this.fog),
      discoveredSites: this.explorationSites.filter((s) => s.discovered).map((s) => s.id),
      rover: {
        x: this.rover.x,
        z: this.rover.z,
        yaw: this.rover.yaw,
        mounted: this.rover.mounted,
        headlights: this.rover.headlights,
      },
      missionDialogueLog: this.missionDialogueLog.map((d) => ({ speaker: d.speaker, text: d.text })),
      workOrders: this.workOrders.serialize(),
      batteryCapBonus: this.batteryCapBonus,
      director: this.director?.serialize() ?? null,
    };
  }

  restore(data: SaveData): void {
    this.time = data.time;
    this.lastDayNum = Math.floor(this.time / BALANCE.dayNightSeconds) + 1;
    this.nextId = data.nextId;
    this.tier = data.tier;
    // Reset dynamic walk blocking from the previous layout.
    for (const b of this.buildings) this.blockFootprint(b, false);
    this.buildings = data.buildings.map((b) => ({ ...b, stock: { ...b.stock }, workers: [] }));
    for (const b of this.buildings) this.blockFootprint(b, true);
    this.nodes = data.nodes.map((n) => ({ ...n }));
    this.hero.x = data.hero.x;
    this.hero.z = data.hero.z;
    this.hero.yaw = data.hero.yaw;
    this.hero.carrying = data.hero.carrying;
    this.hero.path = [];
    this.hero.task = { kind: 'none' };
    this.programs = data.programs.map((p) => ({ ...p, machineIds: [...p.machineIds] }));
    this.machines = [];
    for (const sm of data.machines) {
      const m = this.addMachine(sm.name, sm.x, sm.z, sm.state as Machine['state'],
        sm.repairCost,
        sm.repairKits ?? 0,
      );
      m.id = sm.id;
      m.yaw = sm.yaw;
      m.cargo = sm.cargo;
      m.cargoKind = sm.cargoKind;
      m.programId = sm.programId;
      m.stats = { ...sm.stats };
    }
    this.settlers = [];
    for (const ss of data.settlers) {
      const s = this.addSettler(ss.name, ss.role, ss.model, ss.x, ss.z, ss.canWork ?? true, ss.profession);
      s.id = ss.id;
      s.job = ss.job;
      s.homeId = ss.homeId;
      s.morale = ss.morale;
      s.hunger = ss.hunger;
    }
    this.library = new Set(data.library);
    this.flags = new Set(data.flags);
    this.arrivalQueue = [...data.arrivalQueue];
    this.dawnArrivals = [...(data.dawnArrivals ?? [])];
    this.nextId = data.nextId;
    this.dialogue = [];
    this.missionDialogueLog = (data.missionDialogueLog ?? [])
      .slice(-20)
      .map((d) => ({ speaker: d.speaker, text: d.text }));
    this.events = [];
    this.paused = false;
    this.steppingMachineId = null;
    this.power.batteryStored = data.batteryStored ?? 0;
    this.radioMessages = data.radioMessages ?? 0;
    if (data.ordersSource !== undefined) this.ordersSource = data.ordersSource;
    this.ordersBlockDraft = data.ordersBlockDraft?.source === this.ordersSource ? data.ordersBlockDraft : undefined;
    this.scoutVehicle = data.scoutVehicle ?? false;
    if (data.fog) {
      fogFromString(data.fog, this.fog);
      this.fogStarted = true;
      this.fogVersion += 1;
    }
    if (data.roverUpgrades) {
      this.roverUpgrades = { ...data.roverUpgrades };
    }
    if (data.discoveredSites) {
      const disc = new Set(data.discoveredSites);
      for (const poi of this.explorationSites) poi.discovered = disc.has(poi.id);
    }
    if (data.rover) {
      this.rover.x = data.rover.x;
      this.rover.z = data.rover.z;
      this.rover.yaw = data.rover.yaw;
      this.rover.mounted = data.rover.mounted;
      this.rover.headlights = data.rover.headlights ?? 'auto';
      this.rover.speed = 0;
    }
    if (data.workOrders) this.workOrders.restore(data.workOrders);
    if (typeof data.batteryCapBonus === 'number') this.batteryCapBonus = data.batteryCapBonus;
    if (data.director) this.director?.restore(data.director, data.version ?? 1);
    this.updatePower();
    // Machines that were running restart their programs from line 1 (design §6.4: saves are not per-statement).
    for (const sm of data.machines) {
      if (sm.wasRunning && sm.programId) this.runProgram(sm.programId, { recordLearning: false });
    }
  }
}

export interface SaveData {
  version: 1 | 2;
  time: number;
  nextId: number;
  tier: SettlementTier;
  hero: { x: number; z: number; yaw: number; carrying: Hero['carrying'] };
  buildings: Building[];
  nodes: ResourceNode[];
  machines: Array<{
    id: string;
    name: string;
    x: number;
    z: number;
    yaw: number;
    state: string;
    wasRunning: boolean;
    cargo: number;
    cargoKind: ResourceKind | null;
    programId: string | null;
    repairCost: number;
    repairKits?: number;
    stats: Machine['stats'];
  }>;
  settlers: Array<{
    id: string;
    name: string;
    role: Settler['role'];
    profession?: Profession;
    canWork?: boolean;
    model: string;
    x: number;
    z: number;
    job: SettlerJob;
    homeId: string | null;
    morale: number;
    hunger: number;
  }>;
  programs: Program[];
  library: string[];
  flags: string[];
  arrivalQueue: ArrivalSpec[];
  dawnArrivals?: ArrivalSpec[];
  batteryStored?: number;
  roverUpgrades?: { turbo: boolean; trunk: boolean; lights: boolean };
  radioMessages?: number;
  ordersSource?: string;
  ordersBlockDraft?: GameWorld['ordersBlockDraft'];
  scoutVehicle?: boolean;
  /** Explored cells, run-length encoded. */
  fog?: string;
  discoveredSites?: string[];
  rover?: { x: number; z: number; yaw: number; mounted: boolean; headlights?: Rover['headlights'] };
  missionDialogueLog?: DialogueLine[];
  workOrders?: WorkOrderSaveData;
  batteryCapBonus?: number;
  director: unknown;
}

export { RESOURCES };
