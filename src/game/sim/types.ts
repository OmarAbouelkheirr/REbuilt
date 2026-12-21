import type { ResourceKind, ScriptRuntime } from '../../script';
import type { BuildingType } from './defs';

export interface Vec2 {
  x: number;
  z: number;
}

export type CharacterClip =
  | 'Idle_Loop'
  | 'Walk_Loop'
  | 'Jog_Fwd_Loop'
  | 'PickUp_Table'
  | 'Walk_Carry_Loop'
  | 'Fixing_Kneeling'
  | 'Interact'
  | 'Idle_Talking_Loop'
  | 'Idle_FoldArms_Loop'
  | 'Sitting_Idle_Loop';

export type Stock = Record<ResourceKind, number>;

export interface Mover {
  x: number;
  z: number;
  yaw: number;
  path: Vec2[];
  speed: number;
}

export interface Building {
  id: string;
  type: BuildingType;
  /** Script name, unique ("warehouse", "warehouse 2"). */
  name: string;
  x: number;
  z: number;
  rotDeg: number;
  accessX: number;
  accessZ: number;
  state: 'construction' | 'damaged' | 'operational';
  /** Construction or repair work done, 0..1. */
  progress: number;
  /** Materials delivered toward construction or repair. */
  delivered: number;
  /** Materials required for construction or repair. */
  required: number;
  stock: Stock;
  powered: boolean;
  /** Settler ids working here. */
  workers: string[];
  /** Fractional production accumulator. */
  produce: number;
  /** For the Hub: whether the boot sequence has run. */
  booted: boolean;
  /** Optional REBOOT Script code controlling this building's production & output routing. */
  codeSource?: string;
  /** Edited in the terminal but not Run yet: the building ignores it. */
  codeDraft?: string;
  /** Preferred store name for this building's output (e.g. "warehouse" or "hub"). */
  outputTarget?: string;
  /** Last status message from running this building's code. */
  codeStatus?: string;
  /** World time of the last batch crafted by building code (one batch per run, with a cooldown). */
  lastCraftAt?: number;
  /** True when a programmable building (e.g. Floodlight) is switched off by code (`turn off`). */
  switchedOff?: boolean;
  /** True when the building's last live rule outcome was wrong (e.g. lamp ON during daytime). */
  lastLiveWrong?: boolean;
}

export interface ResourceNode {
  id: string;
  name: string;
  kind: ResourceKind;
  x: number;
  z: number;
  amount: number;
  max: number;
  /** Regrowth per in-game day (salvage keeps turning up). */
  regenPerDay: number;
  regenAcc: number;
  /** Visual & capacity tier for scrap heaps (small ~14, medium ~26, large ~42). */
  size?: 'small' | 'medium' | 'large';
}

export type MachineState = 'malfunction' | 'broken' | 'idle' | 'running' | 'error';

export type MachineAction =
  | { kind: 'move'; place: string }
  | { kind: 'pickUp'; remaining: number; sourceId: string; resource?: ResourceKind; amount?: number }
  | { kind: 'drop'; remaining: number; targetId: string; resource?: ResourceKind; amount?: number }
  | { kind: 'wait'; remaining: number }
  | { kind: 'say'; remaining: number };

export interface Machine extends Mover {
  id: string;
  name: string;
  /** Lower-case name used in scripts and labels ("cart-1"). */
  kind: 'hauler';
  state: MachineState;
  cargo: number;
  cargoKind: ResourceKind | null;
  capacity: number;
  programId: string | null;
  runtime: ScriptRuntime | null;
  action: MachineAction | null;
  actionResult: 'running' | 'done' | { failed: string };
  bubble: { text: string; until: number } | null;
  /** Materials needed to repair when broken. */
  repairCost: number;
  /** Repair Kits needed to repair when broken (made by a Workshop). */
  repairKits: number;
  /** Current destination name for labels and the watch panel. */
  target: string | null;
  stats: { trips: number; delivered: number; idleSeconds: number };
  /** Distance travelled, for wheel animation. */
  odometer: number;
}

export type Profession = 'worker' | 'engineer' | 'farmer' | 'scout' | 'mechanic';

export type SettlerJob = 'builder' | 'gatherer' | 'water' | 'farm' | 'workshop' | 'idle';

export type SettlerTask =
  | { kind: 'none' }
  | { kind: 'wander'; timer: number }
  | { kind: 'fetch'; fromId: string; siteId: string; phase: 'to-store' | 'to-site' }
  | { kind: 'haul'; fromId: string; toId: string; resource: ResourceKind; phase: 'to-from' | 'to-to' }
  | { kind: 'build'; siteId: string }
  | {
      kind: 'gather';
      nodeId: string;
      phase: 'to-node' | 'work' | 'to-store';
      timer: number;
      storeId?: string;
    }
  | { kind: 'work'; buildingId: string }
  | { kind: 'arrive' };

export interface Settler extends Mover {
  id: string;
  name: string;
  /** Story role or generic settler. */
  role: 'mara' | 'teo' | 'ruth' | 'settler';
  /** Fixed lifetime profession (ECONOMY_PLAN): determines what work this settler can do. */
  profession: Profession;
  /** True if this settler can work (build/gather/staff); false for non-working residents. */
  canWork: boolean;
  /** Catalog asset id of the character model. */
  model: string;
  job: SettlerJob;
  homeId: string | null;
  /** 0..100. */
  morale: number;
  /** Seconds since last meal. */
  hunger: number;
  hungry: boolean;
  /** Consecutive hungry days (used for grace period before departure in Ch 5+). */
  hungryDays?: number;
  task: SettlerTask;
  clip: CharacterClip;
  carrying: { kind: ResourceKind; amount: number } | null;
  status: string;
  workTimer: number;
  /** Optional proactive speech bubble displayed above the settler in WorldLabels. */
  bubble?: { text: string; until: number; tier: 'mutter' | 'talk' | 'debate' };
}

export interface DailyFlowStats {
  day: number;
  produced: Stock;
  hauledByWorkers: Stock;
  hauledByMachines: Stock;
  consumed: Stock;
  departed: Array<{ name: string; profession: Profession; reason: string }>;
}

export interface ExplorationSite {
  id: string;
  name: string;
  /** Name used in Nadia's orders: nadia.explore("rail yard"). */
  code: string;
  /** What Nadia reports (nadia.found). */
  finding: string;
  /** Too far to walk: Nadia needs the Scout Truck. */
  needsVehicle?: boolean;
  x: number;
  z: number;
  discovered: boolean;
  reward: 'mechanic' | 'scrap-large' | 'supplies';
}

export type HeroTask =
  | { kind: 'none' }
  | { kind: 'move' }
  | { kind: 'mountRover' }
  | { kind: 'gather'; nodeId: string; phase: 'to-node' | 'work'; timer: number }
  | { kind: 'deliver'; buildingId: string }
  | { kind: 'build'; buildingId: string; phase: 'to' | 'work' }
  | { kind: 'repairMachine'; machineId: string; phase: 'to' | 'work'; timer: number }
  | { kind: 'fix'; buildingId: string; phase: 'to' | 'work'; timer: number }
  | { kind: 'interact'; target: EntityRef; phase: 'to' | 'act'; timer: number; then?: 'shutdown' };

export interface Rover {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  odometer: number;
  mounted: boolean;
  headlights: 'auto' | 'on' | 'off';
  /** World time when the last field scanner radar pulse fired. */
  scanAt: number;
}

export interface Hero extends Mover {
  carrying: { kind: ResourceKind; amount: number } | null;
  task: HeroTask;
  clip: CharacterClip;
  status: string;
}

export type EntityRef =
  | { kind: 'building'; id: string }
  | { kind: 'node'; id: string }
  | { kind: 'machine'; id: string }
  | { kind: 'settler'; id: string }
  | { kind: 'rover'; id: 'rover' }
  | { kind: 'hero'; id: 'hero' };

export interface Program {
  /** Keeps loose pieces and layout with this particular revision of the script. */
  blockDraft?: { source: string; incomplete: boolean; state: Record<string, unknown> };
  id: string;
  name: string;
  source: string;
  /** Machines that run this program (group program when more than one). */
  machineIds: string[];
  /** Read-only legacy MERIDIAN code (Prologue). */
  readOnly?: boolean;
  scope?: 'machine' | 'building';
  updatedAt?: number;
  description?: string;
  pinned?: boolean;
  isTemplate?: boolean;
}

export type GameEvent =
  | { type: 'delivered'; x: number; z: number; kind: ResourceKind; amount: number; by: string }
  | { type: 'picked'; x: number; z: number; kind: ResourceKind; amount: number; by: string }
  | { type: 'construction-started'; buildingId: string }
  | { type: 'construction-done'; buildingId: string }
  | { type: 'repaired'; x: number; z: number; label: string }
  | { type: 'machine-error'; machineId: string; line: number; message: string }
  | { type: 'machine-done'; machineId: string }
  | { type: 'settler-arrived'; settlerId: string }
  | { type: 'hero-reached'; target: EntityRef }
  | { type: 'hero-blocked'; message: string }
  | { type: 'unlock'; entryId: string }
  | { type: 'objective-done'; text: string }
  | { type: 'mission-started'; missionId: string }
  | { type: 'mission-done'; missionId: string }
  | { type: 'tier'; tier: SettlementTier }
  | { type: 'hub-boot' }
  | { type: 'minigame-ready'; buildingId: string; kind: 'hub' | 'generator' | 'radio' }
  | { type: 'toast'; text: string; tone: 'info' | 'good' | 'warn'; key?: string; vars?: I18nVars }
  | { type: 'say'; machineId: string; text: string }
  | { type: 'impact'; x: number; z: number; strength: number }
  | { type: 'work-order-offered'; orderId: string; speaker: 'teo' | 'ruth' | 'mara' | 'nadia'; fallbackText: string }
  | { type: 'work-order-completed'; orderId: string; x: number; z: number; label: string; celebrationText: string }
  | { type: 'power-delta'; x: number; z: number; text: string; good: boolean };

export type SettlementTier = 'none' | 'camp' | 'outpost';

export type I18nVars = Record<string, string | number | boolean | null | undefined>;

export interface DialogueLine {
  speaker: 'hub' | 'hero' | 'mara' | 'teo' | 'ruth' | 'settler';
  text: string;
  key?: string;
  vars?: I18nVars;
}

export interface LogEntry {
  id: number;
  day: number;
  clock: string;
  source: string;
  sourceKind: 'machine' | 'building' | 'system';
  level: 'info' | 'warn' | 'error';
  message: string;
  key?: string;
  vars?: I18nVars;
}
