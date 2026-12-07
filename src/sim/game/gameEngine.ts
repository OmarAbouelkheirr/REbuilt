import { FixedTimestepRunner } from '../fixedTimestep';
import { GridPathfinder, type Vec2, type WalkableGridData } from '../pathfinding';
import { BALANCE_CONFIG } from './balanceConfig';
import { BUILDING_CATALOG } from './buildingCatalog';
import { findDeterministicSpawnLocation } from './spawner';
import type {
  ArchitectureMetrics,
  BuildingBlueprintId,
  GameBuilding,
  GamePhase,
  GameRegionId,
  GameSnapshot,
  GameToast,
  GameUnit,
  GameVehicle,
  NetworkLink,
  PhaseObjectiveItem,
  PlacementValidation,
  ResourceKind,
  ResourcePool,
  SalvageNode,
  ScrapPileSize,
  WorldNatureSeed,
  WorldQueryAdapter,
} from './types';
import { INITIAL_SALVAGE_NODES } from './worldBlueprint';

const TWO_PI = Math.PI * 2;
const GRID_TILE = 4;
const PAD_CLEARANCE = 2;
const MAX_BUILDABLE_SLOPE = 0.095;
const HIGHWAY_CLEARANCE = 6.7;
const TRAIL_CLEARANCE = 3.2;
const NODE_BUCKET_SIZE = 12;

export type SimSoundEvent = 'chop' | 'mine' | 'harvest';

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= TWO_PI;
  while (out < -Math.PI) out += TWO_PI;
  return out;
}

function approachAngle(current: number, target: number, maxStep: number): number {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) <= maxStep) return normalizeAngle(target);
  return normalizeAngle(current + Math.sign(diff) * maxStep);
}

export class RebootGameSim {
  readonly pathfinder: GridPathfinder;
  readonly world: WorldQueryAdapter;
  readonly runner = new FixedTimestepRunner({ stepSeconds: BALANCE_CONFIG.tickSeconds });
  readonly excludedWorldPlacementKeys: Set<string>;

  readonly buildings: GameBuilding[] = [];
  readonly salvageNodes: SalvageNode[] = [];
  readonly units: GameUnit[] = [];
  readonly vehicles: GameVehicle[] = [];
  readonly networkLinks: NetworkLink[] = [];
  readonly toasts: GameToast[] = [];

  paused = false;
  simSpeed: 1 | 2 | 3 = 1;
  phase: GamePhase = 1;
  elapsedSeconds = 0;
  natureVisualVersion = 1;

  resources: ResourcePool = {
    scrap: 34,
    timber: 28,
    stone: 18,
    electronics: 4,
    food: BALANCE_CONFIG.food.startingFood,
  };
  morale = 78;
  isHungry = false;
  foodWasted = 0;
  starvationWorkersLeft = 0;
  surgeState: 'calm' | 'warning' | 'active' = 'calm';
  surgeTimer = 50;
  surgesSurvived = 0;
  blackoutCount = 0;
  broadcastTriggered = false;

  private rngState: number;
  private readonly baseWalkCells: Uint8Array;
  private readonly nodeById = new Map<string, SalvageNode>();
  private readonly nodeBuckets = new Map<string, SalvageNode[]>();
  private readonly activeNodeFx = new Set<string>();
  private readonly treeRegrowState = new Map<string, { remainingTicks: number; stageTicks: number }>();
  private readonly pendingSounds: SimSoundEvent[] = [];
  private readonly initialNatureNodes: WorldNatureSeed[];

  private rockSpawnTickCounter = 0;
  private scrapSpawnTickCounter = 0;
  private foodEatTickCounter = 0;
  private starvationTicks = 0;
  private readonly farmGrowTicks = new Map<string, number>();
  private rockCap = 210;

  private seqId = 1;
  private fabTimers = new Map<string, number>();
  private cacheTripsLocal = 0;
  private cacheTripsTotal = 0;
  private hadBlackoutDuringSurge = false;
  private phase1Rewarded = false;
  private phase2Rewarded = false;

  constructor(
    grid: WalkableGridData,
    world: WorldQueryAdapter,
    initialNatureNodes: WorldNatureSeed[] = [],
    seed = 1337,
  ) {
    this.baseWalkCells = new Uint8Array(grid.cells);
    this.pathfinder = new GridPathfinder({ ...grid, cells: new Uint8Array(grid.cells) });
    this.world = world;
    this.rngState = seed >>> 0 || 1;
    this.initialNatureNodes = initialNatureNodes;
    this.excludedWorldPlacementKeys = new Set(initialNatureNodes.map((n) => n.placementKey));
    this.initStartingWorld();
    this.recomputeNetworks();
  }

  /** Deterministic Mulberry32 PRNG in [0, 1) — never uses Math.random(). */
  nextRandom(): number {
    this.rngState = (this.rngState + 0x6d2b79f5) | 0;
    let t = this.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  consumeSoundEvents(): SimSoundEvent[] {
    if (this.pendingSounds.length === 0) return [];
    const copy = this.pendingSounds.slice();
    this.pendingSounds.length = 0;
    return copy;
  }

  private nextId(prefix: string): string {
    this.seqId += 1;
    return `${prefix}-${this.seqId}`;
  }

  private pushToast(tone: GameToast['tone'], title: string, detail: string): void {
    const existingIdx = this.toasts.findIndex((t) => t.title === title);
    if (existingIdx !== -1) {
      if (this.runner.currentTick - this.toasts[existingIdx].tick < 400) return;
      this.toasts.splice(existingIdx, 1);
    }
    this.toasts.unshift({
      id: this.nextId('toast'),
      tick: this.runner.currentTick,
      tone,
      title,
      detail,
    });
    if (this.toasts.length > 6) this.toasts.length = 6;
  }

  private snapWalkable(x: number, z: number): Vec2 {
    const cell = this.pathfinder.worldToCell(x, z);
    if (this.pathfinder.isCellWalkable(cell.gx, cell.gz)) return { x, z };
    const near = this.pathfinder.findNearestWalkableCell(cell.gx, cell.gz, 8);
    return near ? this.pathfinder.cellToWorld(near.gx, near.gz) : { x, z };
  }

  private initStartingWorld(): void {
    // 1. Dormant Central Hub at the center of Central Valley (cold-start landmark)
    const hubBp = BUILDING_CATALOG['central-hub'];
    const hubX = 8;
    const hubZ = 0;
    const hubAccess = this.snapWalkable(hubX + 2, hubZ + hubBp.depth * 0.5 + 3.2);
    this.buildings.push({
      id: 'bld-hub',
      blueprintId: 'central-hub',
      name: hubBp.name,
      x: hubX,
      z: hubZ,
      rotYDeg: 0,
      padW: hubBp.width,
      padD: hubBp.depth,
      accessX: hubAccess.x,
      accessZ: hubAccess.z,
      region: this.world.classifyRegion(hubX, hubZ),
      elevation: this.world.sampleHeight(hubX, hubZ),
      state: 'dormant',
      buildProgress: 1,
      integrity: 100,
      powered: false,
      watered: false,
      effectivePowerKw: 0,
      effectiveWater: 0,
      synergyTags: ['Main Camp', 'Starter Storage (80)'],
      statusReason: 'Sleeping — Send Hero or click Start Hub',
      pulseTimer: 0,
    });
    this.blockBuildingFootprint(this.buildings[0]);

    // 2. Supply Caches across all 5 areas
    for (const spec of INITIAL_SALVAGE_NODES) {
      const snapped = this.snapWalkable(spec.x, spec.z);
      this.registerSalvageNode({
        id: spec.id,
        name: spec.name,
        kind: spec.kind,
        nodeCategory: 'cache',
        region: this.world.classifyRegion(snapped.x, snapped.z),
        x: snapped.x,
        z: snapped.z,
        rotYDeg: spec.rotYDeg,
        subnodeName: spec.subnodeName,
        modelKit: 'resource',
        footprintRadius: 1.5,
        amount: spec.amount,
        maxAmount: spec.amount,
        storyNote: spec.storyNote,
        pulseTimer: 0,
        harvestProgress: 0,
        hitPulse: 0,
      });
    }

    // 2b. Harvestable Trees & Rocks seeded from map terrain
    let initialRocks = 0;
    for (const seedNode of this.initialNatureNodes) {
      if (seedNode.category === 'tree') {
        const timberAmount =
          seedNode.scale >= BALANCE_CONFIG.harvest.treeYieldByScale.largeThreshold
            ? BALANCE_CONFIG.harvest.treeYieldByScale.largeTimber
            : BALANCE_CONFIG.harvest.treeYieldByScale.regularTimber;
        this.registerSalvageNode({
          id: seedNode.id,
          name: 'Wild Tree',
          kind: 'timber',
          nodeCategory: 'tree',
          region: this.world.classifyRegion(seedNode.x, seedNode.z),
          x: seedNode.x,
          z: seedNode.z,
          rotYDeg: seedNode.rotYDeg,
          subnodeName: seedNode.part,
          modelKit: seedNode.kit,
          scale: seedNode.scale,
          footprintRadius: Math.max(1.1, seedNode.scale * 0.95),
          placementKey: seedNode.placementKey,
          amount: timberAmount,
          maxAmount: timberAmount,
          storyNote: 'Chop for Timber. Clears ground for building.',
          pulseTimer: 0,
          harvestProgress: 0,
          hitPulse: 0,
          growthStage: 'mature',
        });
      } else {
        initialRocks += 1;
        const stoneAmount =
          seedNode.part === 'rock_large_stratified_outcrop'
            ? BALANCE_CONFIG.harvest.rockYieldByPart.largeOutcrop
            : seedNode.part === 'rock_small_cluster'
              ? BALANCE_CONFIG.harvest.rockYieldByPart.smallCluster
              : BALANCE_CONFIG.harvest.rockYieldByPart.mediumBoulder;
        this.registerSalvageNode({
          id: seedNode.id,
          name: seedNode.part === 'rock_large_stratified_outcrop' ? 'Large Rock Outcrop' : 'Field Boulder',
          kind: 'stone',
          nodeCategory: 'rock',
          region: this.world.classifyRegion(seedNode.x, seedNode.z),
          x: seedNode.x,
          z: seedNode.z,
          rotYDeg: seedNode.rotYDeg,
          subnodeName: seedNode.part,
          modelKit: seedNode.kit,
          scale: seedNode.scale,
          footprintRadius: Math.max(1.2, seedNode.scale * (seedNode.kit === 'rocks' ? 1.15 : 1.0)),
          placementKey: seedNode.placementKey,
          amount: stoneAmount,
          maxAmount: stoneAmount,
          storyNote: 'Mine for Stone. Clears ground for building.',
          pulseTimer: 0,
          harvestProgress: 0,
          hitPulse: 0,
        });
      }
    }
    this.rockCap = Math.max(BALANCE_CONFIG.spawners.rock.maxGlobalActiveRocks, initialRocks + 24);

    // 2c. Initial Scrap Piles scattered in Old Town Ruins & Factory Yard
    for (let i = 0; i < BALANCE_CONFIG.spawners.scrapPile.initialCountOldCity; i++) {
      this.spawnScrapPileInRegions({ 'old-city': 1 }, false);
    }
    for (let i = 0; i < BALANCE_CONFIG.spawners.scrapPile.initialCountIndustrial; i++) {
      this.spawnScrapPileInRegions({ 'industrial-basin': 1 }, false);
    }

    // 3. Starting Crew (Hero + 2 Workers)
    this.spawnUnit({
      id: 'hero-1',
      name: 'Camp Hero',
      role: 'Town Leader',
      assetId: 'p3-programmer-hero',
      isHero: true,
      x: 11.4,
      z: 11.2,
      maxSpeed: 4.4,
      autoAssign: false,
      statusText: 'Ready — Start the Main Hub',
    });
    this.spawnUnit({
      id: 'crew-builder-1',
      name: 'Marcus (Builder)',
      role: 'Builder & Hauler',
      assetId: 'p3-worker-builder',
      isHero: false,
      x: 15.2,
      z: 9.2,
      maxSpeed: 3.1,
      heldTool: 'tool_heavy_wrench',
      autoAssign: true,
      statusText: 'Looking for building or supply work',
    });
    this.spawnUnit({
      id: 'crew-tech-1',
      name: 'Devon (Tech)',
      role: 'Power & Repairs',
      assetId: 'p3-worker-technician',
      isHero: false,
      x: 3.5,
      z: 10.6,
      maxSpeed: 3.2,
      heldTool: 'tool_welder_torch',
      autoAssign: true,
      statusText: 'Ready to check power and supplies',
    });

    this.pushToast(
      'info',
      'Stage 1 — Wake Up Camp',
      'Click Start Hub to send your Hero and turn on the Main Hub.',
    );
  }

  private spawnUnit(opts: {
    id: string;
    name: string;
    role: string;
    assetId: string;
    isHero: boolean;
    x: number;
    z: number;
    maxSpeed: number;
    heldTool?: string;
    autoAssign: boolean;
    statusText: string;
  }): void {
    const pos = this.snapWalkable(opts.x, opts.z);
    this.units.push({
      id: opts.id,
      name: opts.name,
      role: opts.role,
      assetId: opts.assetId,
      isHero: opts.isHero,
      x: pos.x,
      z: pos.z,
      yaw: 0.2,
      speed: 0,
      maxSpeed: opts.maxSpeed,
      isRunning: false,
      path: [],
      clip: 'Idle_Loop',
      clipPhaseOffset: (this.units.length * 0.7) % 2.4,
      carriedKind: null,
      carriedAmount: 0,
      heldTool: opts.heldTool ?? null,
      task: 'idle',
      targetBuildingId: null,
      targetNodeId: null,
      actionTimer: 0,
      actionTicks: 0,
      autoAssign: opts.autoAssign,
      statusText: opts.statusText,
    });
  }

  private registerSalvageNode(node: SalvageNode): void {
    this.salvageNodes.push(node);
    this.nodeById.set(node.id, node);
    const r = (node.footprintRadius ?? 1.5) + 0.6;
    const minBX = Math.floor((node.x - r) / NODE_BUCKET_SIZE);
    const maxBX = Math.floor((node.x + r) / NODE_BUCKET_SIZE);
    const minBZ = Math.floor((node.z - r) / NODE_BUCKET_SIZE);
    const maxBZ = Math.floor((node.z + r) / NODE_BUCKET_SIZE);
    for (let bx = minBX; bx <= maxBX; bx++) {
      for (let bz = minBZ; bz <= maxBZ; bz++) {
        const key = `${bx},${bz}`;
        let list = this.nodeBuckets.get(key);
        if (!list) {
          list = [];
          this.nodeBuckets.set(key, list);
        }
        list.push(node);
      }
    }
    if (node.amount > 0 && node.nodeCategory !== 'cache' && node.growthStage !== 'stump') {
      this.setNodeFootprintBlocked(node);
    }
  }

  private getNodesInArea(minX: number, minZ: number, maxX: number, maxZ: number): SalvageNode[] {
    const out: SalvageNode[] = [];
    const seen = new Set<string>();
    const minBX = Math.floor(minX / NODE_BUCKET_SIZE);
    const maxBX = Math.floor(maxX / NODE_BUCKET_SIZE);
    const minBZ = Math.floor(minZ / NODE_BUCKET_SIZE);
    const maxBZ = Math.floor(maxZ / NODE_BUCKET_SIZE);
    for (let bx = minBX; bx <= maxBX; bx++) {
      for (let bz = minBZ; bz <= maxBZ; bz++) {
        const list = this.nodeBuckets.get(`${bx},${bz}`);
        if (!list) continue;
        for (const n of list) {
          if (seen.has(n.id)) continue;
          seen.add(n.id);
          out.push(n);
        }
      }
    }
    return out;
  }

  private setNodeFootprintBlocked(node: SalvageNode): void {
    const grid = this.pathfinder.grid;
    const r = node.footprintRadius ?? 1.2;
    const minCX = Math.max(0, Math.floor((node.x - r - grid.originX) / grid.cellSize));
    const maxCX = Math.min(grid.cols - 1, Math.floor((node.x + r - grid.originX) / grid.cellSize));
    const minCZ = Math.max(0, Math.floor((node.z - r - grid.originZ) / grid.cellSize));
    const maxCZ = Math.min(grid.rows - 1, Math.floor((node.z + r - grid.originZ) / grid.cellSize));
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const idx = cz * grid.cols + cx;
        if (grid.cells[idx] !== 2) {
          grid.cells[idx] = 0;
        }
      }
    }
  }

  private reconcileNodeFootprintWalkability(node: SalvageNode): void {
    const grid = this.pathfinder.grid;
    const r = (node.footprintRadius ?? 1.2) + 2;
    const minCX = Math.max(0, Math.floor((node.x - r - grid.originX) / grid.cellSize));
    const maxCX = Math.min(grid.cols - 1, Math.floor((node.x + r - grid.originX) / grid.cellSize));
    const minCZ = Math.max(0, Math.floor((node.z - r - grid.originZ) / grid.cellSize));
    const maxCZ = Math.min(grid.rows - 1, Math.floor((node.z + r - grid.originZ) / grid.cellSize));
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      const wz = grid.originZ + (cz + 0.5) * grid.cellSize;
      for (let cx = minCX; cx <= maxCX; cx++) {
        const wx = grid.originX + (cx + 0.5) * grid.cellSize;
        const idx = cz * grid.cols + cx;
        const base = this.baseWalkCells[idx];
        if (base === 0) {
          grid.cells[idx] = 0;
          continue;
        }
        let blocked = false;
        for (const b of this.buildings) {
          const hw = b.padW * 0.5 - 0.5;
          const hd = b.padD * 0.5 - 0.5;
          if (Math.abs(wx - b.x) <= hw + 1 && Math.abs(wz - b.z) <= hd + 1) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          const nearby = this.getNodesInArea(wx - 4, wz - 4, wx + 4, wz + 4);
          for (const other of nearby) {
            if (other.amount <= 0 || other.growthStage === 'stump' || other.nodeCategory === 'cache') continue;
            const or = other.footprintRadius ?? 1.2;
            const ominCX = Math.max(0, Math.floor((other.x - or - grid.originX) / grid.cellSize));
            const omaxCX = Math.min(grid.cols - 1, Math.floor((other.x + or - grid.originX) / grid.cellSize));
            const ominCZ = Math.max(0, Math.floor((other.z - or - grid.originZ) / grid.cellSize));
            const omaxCZ = Math.min(grid.rows - 1, Math.floor((other.z + or - grid.originZ) / grid.cellSize));
            if (cx >= ominCX && cx <= omaxCX && cz >= ominCZ && cz <= omaxCZ) {
              blocked = true;
              break;
            }
          }
        }
        grid.cells[idx] = blocked ? (base === 2 ? 2 : 0) : base;
      }
    }
  }

  getUnit(id: string): GameUnit | undefined {
    return this.units.find((u) => u.id === id);
  }

  getBuilding(id: string): GameBuilding | undefined {
    return this.buildings.find((b) => b.id === id);
  }

  getSalvageNode(id: string): SalvageNode | undefined {
    return this.nodeById.get(id);
  }

  getStorageCapacity(): number {
    let cap = 15; // emergency backpack buffer even while Hub is off
    for (const b of this.buildings) {
      if (b.state === 'constructing' || b.state === 'dormant' || b.state === 'damaged') continue;
      cap += BUILDING_CATALOG[b.blueprintId].storageBonus;
    }
    return cap;
  }

  getFoodCapacity(): number {
    const hub = this.getBuilding('bld-hub');
    const hubActive = Boolean(hub && hub.state !== 'dormant' && hub.state !== 'damaged');
    let cap = hubActive ? BALANCE_CONFIG.food.hubFoodCapacity : 28;
    for (const b of this.buildings) {
      if (b.state === 'constructing' || b.state === 'dormant' || b.state === 'damaged') continue;
      if (b.blueprintId === 'central-hub') continue;
      cap += BUILDING_CATALOG[b.blueprintId].foodStorageBonus ?? 0;
    }
    return cap;
  }

  getTotalStored(): number {
    return (
      this.resources.scrap +
      this.resources.timber +
      this.resources.stone +
      this.resources.electronics
    );
  }

  canAfford(cost: ResourcePool): boolean {
    return (
      this.resources.scrap >= cost.scrap &&
      this.resources.timber >= cost.timber &&
      this.resources.stone >= cost.stone &&
      this.resources.electronics >= cost.electronics &&
      this.resources.food >= cost.food
    );
  }

  private spendCost(cost: ResourcePool): void {
    this.resources.scrap -= cost.scrap;
    this.resources.timber -= cost.timber;
    this.resources.stone -= cost.stone;
    this.resources.electronics -= cost.electronics;
    this.resources.food -= cost.food;
  }

  private addResource(kind: ResourceKind, amount: number): number {
    if (kind === 'food') {
      const cap = this.getFoodCapacity();
      const room = Math.max(0, cap - this.resources.food);
      const added = Math.min(amount, room);
      const wasted = Math.max(0, amount - added);
      this.resources.food += added;
      if (wasted > 0) {
        this.foodWasted += wasted;
        this.pushToast('warn', 'Food Spoiled', 'Food storage is full! Build a Granary for extra room.');
      }
      return added;
    }
    const cap = this.getStorageCapacity();
    const room = Math.max(0, cap - this.getTotalStored());
    const added = Math.min(amount, room);
    this.resources[kind] += added;
    return added;
  }

  snapToGrid(rawX: number, rawZ: number): { x: number; z: number } {
    return {
      x: Math.round(rawX / GRID_TILE) * GRID_TILE,
      z: Math.round(rawZ / GRID_TILE) * GRID_TILE,
    };
  }

  validatePlacement(blueprintId: BuildingBlueprintId, rawX: number, rawZ: number): PlacementValidation {
    const bp = BUILDING_CATALOG[blueprintId];
    const { x, z } = this.snapToGrid(rawX, rawZ);
    const region = this.world.classifyRegion(x, z);
    const elevation = this.world.sampleHeight(x, z);
    const reasons: string[] = [];
    const terrainBonuses: string[] = [];

    if (!bp.buildableByPlayer) reasons.push('Main Hub is already built.');
    if (bp.unlockedAtPhase > this.phase) reasons.push(`Unlocks in Stage ${bp.unlockedAtPhase}. Reach earlier goals first.`);

    const hw = bp.width * 0.5;
    const hd = bp.depth * 0.5;
    let minH = Infinity;
    let maxH = -Infinity;
    let maxS = 0;

    const cols = Math.max(2, Math.ceil(bp.width / 2));
    const rows = Math.max(2, Math.ceil(bp.depth / 2));
    for (let cx = 0; cx <= cols; cx++) {
      for (let cz = 0; cz <= rows; cz++) {
        const sx = x - hw + (cx / cols) * bp.width;
        const sz = z - hd + (cz / rows) * bp.depth;
        if (Math.abs(sx) > this.world.playableHalf || Math.abs(sz) > this.world.playableHalf) {
          if (!reasons.includes('Outside camp edge. Move closer to town.')) {
            reasons.push('Outside camp edge. Move closer to town.');
          }
        }
        const sh = this.world.sampleHeight(sx, sz);
        const ss = this.world.sampleSlope(sx, sz);
        minH = Math.min(minH, sh);
        maxH = Math.max(maxH, sh);
        maxS = Math.max(maxS, ss);
        if (ss > MAX_BUILDABLE_SLOPE && !reasons.includes('Too steep. Pick flatter ground.')) {
          reasons.push('Too steep. Pick flatter ground.');
        }
        if (this.world.classifyRegion(sx, sz) === 'dry-gorge' && !reasons.includes('Inside Dry Gorge. Pick higher ground.')) {
          reasons.push('Inside Dry Gorge. Pick higher ground.');
        }
        if (this.world.sampleHighwayDistance(sx, sz) <= HIGHWAY_CLEARANCE && !reasons.includes('On highway. Build beside the road.')) {
          reasons.push('On highway. Build beside the road.');
        }
        if (this.world.sampleTrailDistance(sx, sz) <= TRAIL_CLEARANCE && !reasons.includes('On road. Build beside the path.')) {
          reasons.push('On road. Build beside the path.');
        }
        if (this.world.isPropBlocked(sx, sz) && !reasons.includes('Trees or rocks in the way. Gather them first.')) {
          reasons.push('Trees or rocks in the way. Gather them first.');
        }
      }
    }

    if (maxH - minH > 1.25) reasons.push('Bumpy ground. Pick a flatter spot.');

    for (const b of this.buildings) {
      const gapX = Math.abs(x - b.x) - (bp.width + b.padW) * 0.5;
      const gapZ = Math.abs(z - b.z) - (bp.depth + b.padD) * 0.5;
      if (gapX < PAD_CLEARANCE && gapZ < PAD_CLEARANCE) {
        reasons.push(`Too close to ${b.name}. Leave space.`);
        break;
      }
    }

    const blockingHarvestIds: string[] = [];
    let hasTreeBlock = false;
    let hasRockBlock = false;
    let hasSupplyBlock = false;
    const nearbyNodes = this.getNodesInArea(x - hw - 3, z - hd - 3, x + hw + 3, z + hd + 3);
    for (const n of nearbyNodes) {
      if (n.amount <= 0 || n.growthStage === 'stump' || n.growthStage === 'sapling' || n.growthStage === 'cleared') continue;
      const nr = n.footprintRadius ?? 1.5;
      if (Math.abs(x - n.x) < hw + nr && Math.abs(z - n.z) < hd + nr) {
        blockingHarvestIds.push(n.id);
        if (n.nodeCategory === 'tree') hasTreeBlock = true;
        else if (n.nodeCategory === 'rock') hasRockBlock = true;
        else hasSupplyBlock = true;
      }
    }
    if (hasTreeBlock) reasons.push('Trees in the way. Chop them to clear land.');
    if (hasRockBlock) reasons.push('Rocks in the way. Mine them to clear land.');
    if (hasSupplyBlock && !hasTreeBlock && !hasRockBlock) reasons.push('Supplies in the way. Gather them first.');

    if (bp.requiresPlateau && (region !== 'north-plateau' || elevation < 8.5)) {
      reasons.push('Too low. Build high up on North Hilltop.');
    }

    if (!this.canAfford(bp.cost)) {
      reasons.push('Not enough supplies. Gather more first.');
    }

    // Terrain bonuses & network preview
    if (blueprintId === 'solar-array') {
      if (region === 'north-plateau' && elevation >= 8.5) terrainBonuses.push('Hilltop Sun +40% Power');
      else if (region === 'south-frontier') terrainBonuses.push('Sunny Meadow +15% Power');
    }
    if (blueprintId === 'water-station' && this.world.sampleGorgeDistance(x, z) <= 34) {
      terrainBonuses.push('Deep Spring +50% Water');
    }
    if (blueprintId === 'maintenance-workshop' && region === 'industrial-basin') {
      terrainBonuses.push('Factory Bonus +25% Speed');
    }
    if (blueprintId === 'farm') {
      if (region === 'central-valley') terrainBonuses.push('Fertile Valley +35% Food');
      else if (region === 'south-frontier') terrainBonuses.push('Good Soil +15% Food');
      else if (region === 'north-plateau' || region === 'highlands') {
        terrainBonuses.push('Cold Hilltop -30% Food');
      }
    }
    if (region === 'central-valley') {
      terrainBonuses.push('Safe Valley (-30% storm damage)');
    } else if (region === 'north-plateau') {
      terrainBonuses.push('High Wind (+35% storm damage)');
    }

    let connectedToGrid = bp.powerKw > 0 || blueprintId === 'central-hub';
    let connectedToWater = bp.waterSupply >= 0;

    for (const b of this.buildings) {
      if (b.state === 'dormant' || b.state === 'constructing' || b.state === 'damaged') continue;
      const obp = BUILDING_CATALOG[b.blueprintId];
      const d = dist2D(x, z, b.x, b.z);
      if (b.powered && obp.powerRadius > 0 && d <= obp.powerRadius + bp.width * 0.4) {
        connectedToGrid = true;
      }
      if (b.powered && obp.waterRadius > 0 && d <= obp.waterRadius + bp.width * 0.4) {
        connectedToWater = true;
      }
    }

    if (bp.powerKw < 0 && !connectedToGrid) {
      terrainBonuses.push('Tip: Needs a Power source or Relay nearby.');
    }
    if (bp.waterSupply < 0 && !connectedToWater) {
      terrainBonuses.push('Tip: Needs a Water Pump nearby.');
    }

    return {
      valid: reasons.length === 0,
      connectedToGrid,
      connectedToWater,
      region,
      elevation: Number(elevation.toFixed(2)),
      slope: Number(maxS.toFixed(3)),
      reasons,
      terrainBonuses,
      blockingHarvestIds,
    };
  }

  placeBuilding(blueprintId: BuildingBlueprintId, rawX: number, rawZ: number): GameBuilding | null {
    const check = this.validatePlacement(blueprintId, rawX, rawZ);
    if (!check.valid) return null;

    const bp = BUILDING_CATALOG[blueprintId];
    const { x, z } = this.snapToGrid(rawX, rawZ);
    this.spendCost(bp.cost);

    const access = this.snapWalkable(x, z + bp.depth * 0.5 + 2.4);
    const bld: GameBuilding = {
      id: this.nextId('bld'),
      blueprintId,
      name: bp.name,
      x,
      z,
      rotYDeg: 0,
      padW: bp.width,
      padD: bp.depth,
      accessX: access.x,
      accessZ: access.z,
      region: check.region,
      elevation: check.elevation,
      state: 'constructing',
      buildProgress: 0.05,
      integrity: 100,
      powered: false,
      watered: false,
      effectivePowerKw: 0,
      effectiveWater: 0,
      synergyTags: check.terrainBonuses.filter((t) => !t.startsWith('Tip:')),
      statusReason: 'Building (5%)',
      pulseTimer: 1.0,
    };
    this.buildings.push(bld);
    this.blockBuildingFootprint(bld);
    // Any cut stump or tiny sapling overlapped by this building is cleared permanently
    for (const n of this.getNodesInArea(x - bp.width * 0.6, z - bp.depth * 0.6, x + bp.width * 0.6, z + bp.depth * 0.6)) {
      if (n.nodeCategory === 'tree' && (n.growthStage === 'stump' || n.growthStage === 'sapling')) {
        if (Math.abs(n.x - x) <= bp.width * 0.5 + 1.5 && Math.abs(n.z - z) <= bp.depth * 0.5 + 1.5) {
          n.growthStage = 'cleared';
          n.amount = 0;
          n.regrowProgress = undefined;
          this.treeRegrowState.delete(n.id);
          this.natureVisualVersion += 1;
        }
      }
    }
    this.recomputeNetworks();

    // Immediately dispatch idle builder/hero if available for snappy responsiveness!
    const idleBuilder =
      this.units.find((u) => !u.isHero && u.task === 'idle') ??
      this.units.find((u) => !u.isHero && (u.task === 'salvage' || u.task === 'return-cargo'));
    if (idleBuilder) {
      this.commandInteractBuilding(idleBuilder.id, bld.id);
    }

    this.pushToast('info', `${bp.shortName} Started`, 'A worker is heading over to build it.');
    return bld;
  }

  private blockBuildingFootprint(b: GameBuilding): void {
    const grid = this.pathfinder.grid;
    const hw = b.padW * 0.5 - 0.5;
    const hd = b.padD * 0.5 - 0.5;
    const minCX = Math.max(0, Math.floor((b.x - hw - grid.originX) / grid.cellSize));
    const maxCX = Math.min(grid.cols - 1, Math.floor((b.x + hw - grid.originX) / grid.cellSize));
    const minCZ = Math.max(0, Math.floor((b.z - hd - grid.originZ) / grid.cellSize));
    const maxCZ = Math.min(grid.rows - 1, Math.floor((b.z + hd - grid.originZ) / grid.cellSize));
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        grid.cells[cz * grid.cols + cx] = 0;
      }
    }
  }

  bootCentralHubInstantOrCommand(useHero = true): boolean {
    const hub = this.getBuilding('bld-hub');
    if (!hub || hub.state !== 'dormant') return false;
    if (useHero) {
      return this.commandInteractBuilding('hero-1', hub.id);
    }
    this.completeHubBoot(hub);
    return true;
  }

  private completeHubBoot(hub: GameBuilding): void {
    if (hub.state !== 'dormant') return;
    hub.state = 'operational';
    hub.pulseTimer = 1.6;
    hub.statusReason = 'Running (+6 power, 80 storage)';
    this.recomputeNetworks();
    this.pushToast(
      'success',
      'Main Hub On!',
      'Power is on. Build a Power Plant, Water Pump, and 2 Houses next.',
    );
  }

  triggerRebootBroadcast(): boolean {
    const snap = this.getSnapshot();
    if (!snap.broadcastReady || this.phase !== 3) return false;
    this.broadcastTriggered = true;
    this.phase = 4;
    for (const b of this.buildings) b.pulseTimer = 2.0;
    this.pushToast(
      'success',
      'SIGNAL SENT!',
      'Every valley town is linked again. Great work rebuilding the city!',
    );
    return true;
  }

  commandMove(unitId: string, x: number, z: number, run = false): boolean {
    const u = this.getUnit(unitId);
    if (!u) return false;
    const path = this.pathfinder.findPath(u.x, u.z, x, z, false);
    if (path.length === 0) return false;
    this.clearUnitHarvestProgress(u);
    u.path = path;
    u.isRunning = run;
    u.task = 'move';
    u.targetBuildingId = null;
    u.targetNodeId = null;
    u.actionTimer = 0;
    u.actionTicks = 0;
    u.statusText = run ? 'Running there' : 'Walking there';
    return true;
  }

  private clearUnitHarvestProgress(u: GameUnit): void {
    if (u.task === 'salvage' && u.targetNodeId) {
      const prev = this.getSalvageNode(u.targetNodeId);
      if (prev) prev.harvestProgress = 0;
    }
  }

  commandSalvage(unitId: string, nodeId: string): boolean {
    const u = this.getUnit(unitId);
    const node = this.getSalvageNode(nodeId);
    if (!u || !node || node.amount <= 0 || node.growthStage === 'stump') return false;
    const path = this.pathfinder.findPath(u.x, u.z, node.x, node.z, false);
    if (path.length === 0) return false;
    this.clearUnitHarvestProgress(u);
    u.path = path;
    u.isRunning = u.isHero;
    u.task = 'salvage';
    u.targetNodeId = node.id;
    u.targetBuildingId = null;
    u.actionTimer = 0;
    u.actionTicks = 0;
    node.pulseTimer = 1.0;
    this.activeNodeFx.add(node.id);
    u.statusText = `Going to ${node.name}`;
    return true;
  }

  commandInteractBuilding(unitId: string, buildingId: string): boolean {
    const u = this.getUnit(unitId);
    const b = this.getBuilding(buildingId);
    if (!u || !b) return false;
    const path = this.pathfinder.findPath(u.x, u.z, b.accessX, b.accessZ, false);
    if (path.length === 0) return false;

    this.clearUnitHarvestProgress(u);
    u.path = path;
    u.isRunning = u.isHero;
    u.targetBuildingId = b.id;
    u.targetNodeId = null;
    u.actionTimer = 0;
    u.actionTicks = 0;
    b.pulseTimer = 1.0;

    if (b.state === 'dormant' && b.blueprintId === 'central-hub') {
      u.task = 'boot-hub';
      u.statusText = 'Walking to start Main Hub';
    } else if (b.state === 'constructing') {
      u.task = 'construct';
      u.statusText = `Going to build ${b.name}`;
    } else if (b.state === 'damaged' || b.integrity < 95) {
      u.task = 'repair';
      u.statusText = `Going to fix ${b.name}`;
    } else if (b.blueprintId === 'farm' && b.state === 'operational' && b.farmStage === 'ready') {
      u.task = 'harvest-farm';
      u.statusText = 'Going to harvest crops';
    } else {
      u.task = 'move';
      u.statusText = `Checking ${b.name}`;
    }
    return true;
  }

  assignIdleToHarvestFarm(): number {
    let dispatched = 0;
    const readyFarms = this.buildings.filter(
      (b) => b.blueprintId === 'farm' && b.state === 'operational' && b.farmStage === 'ready',
    );
    if (readyFarms.length === 0) return 0;
    for (const u of this.units) {
      if (u.isHero || u.task !== 'idle') continue;
      const farm = readyFarms[dispatched % readyFarms.length];
      if (this.commandInteractBuilding(u.id, farm.id)) dispatched += 1;
    }
    if (dispatched === 0) {
      const salvager = this.units.find((u) => !u.isHero && u.task === 'salvage');
      if (salvager && this.commandInteractBuilding(salvager.id, readyFarms[0].id)) {
        dispatched += 1;
      }
    }
    return dispatched;
  }

  private isRepairRole(u: GameUnit): boolean {
    return u.isHero || u.role.includes('Repairs') || u.role.includes('Power') || u.role.includes('Tech');
  }

  repairAllWithCrew(): number {
    const damaged = this.buildings.filter((b) => b.state === 'damaged' || b.integrity < 90);
    if (damaged.length === 0) return 0;
    let dispatched = 0;
    const candidates = this.units.filter((u) => this.isRepairRole(u) || u.task === 'idle');
    damaged.forEach((b, i) => {
      const u = candidates[i % candidates.length];
      if (u && this.commandInteractBuilding(u.id, b.id)) dispatched += 1;
    });
    return dispatched;
  }

  assignIdleToSalvage(preferredKind?: ResourceKind): number {
    let dispatched = 0;
    for (const u of this.units) {
      if (u.isHero || u.task !== 'idle') continue;
      const node = this.pickBestSalvageNode(u.x, u.z, preferredKind);
      if (node && this.commandSalvage(u.id, node.id)) dispatched += 1;
    }
    return dispatched;
  }

  private pickBestSalvageNode(fromX: number, fromZ: number, preferredKind?: ResourceKind): SalvageNode | null {
    const needKind: ResourceKind | undefined =
      preferredKind ??
      (this.resources.scrap < 22
        ? 'scrap'
        : this.resources.timber < 20
          ? 'timber'
          : this.resources.stone < 14
            ? 'stone'
            : this.resources.electronics < 8
              ? 'electronics'
              : undefined);

    const scored: Array<{ node: SalvageNode; score: number }> = [];
    for (const n of this.salvageNodes) {
      if (n.amount <= 0 || n.growthStage === 'stump' || n.growthStage === 'sapling' || n.growthStage === 'cleared') continue;
      const d = dist2D(fromX, fromZ, n.x, n.z);
      const kindWeight = needKind && n.kind === needKind ? 0.52 : 1.0;
      const cacheBias = n.nodeCategory === 'cache' ? 0.85 : 1.0;
      const youngPenalty = n.growthStage === 'young' ? 1.55 : 1.0;
      scored.push({ node: n, score: d * kindWeight * cacheBias * youngPenalty });
    }
    scored.sort((a, b) => a.score - b.score);

    const limit = Math.min(scored.length, 6);
    for (let i = 0; i < limit; i++) {
      const candidate = scored[i].node;
      const path = this.pathfinder.findPath(fromX, fromZ, candidate.x, candidate.z, false);
      if (path.length > 0) return candidate;
    }
    return null;
  }

  private pickNearestDropoff(
    fromX: number,
    fromZ: number,
    kind?: ResourceKind,
  ): { building: GameBuilding; isL2Cache: boolean } | null {
    let best: GameBuilding | null = null;
    let bestDist = Infinity;
    for (const b of this.buildings) {
      if (b.state === 'constructing' || b.state === 'dormant' || b.state === 'damaged') continue;
      const validDrop =
        kind === 'food'
          ? b.blueprintId === 'central-hub' || b.blueprintId === 'granary'
          : b.blueprintId === 'central-hub' || b.blueprintId === 'storage-warehouse';
      if (!validDrop) continue;
      const d = dist2D(fromX, fromZ, b.accessX, b.accessZ);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    if (!best) return null;
    return {
      building: best,
      isL2Cache: best.blueprintId === 'storage-warehouse' || best.blueprintId === 'granary',
    };
  }

  recomputeNetworks(): void {
    this.networkLinks.length = 0;
    const hub = this.getBuilding('bld-hub');
    const hubActive = Boolean(hub && hub.state !== 'dormant' && hub.state !== 'damaged');

    // Reset flags
    for (const b of this.buildings) {
      b.powered = false;
      b.watered = false;
      b.effectivePowerKw = 0;
      b.effectiveWater = 0;
    }

    if (!hubActive || !hub) {
      for (const b of this.buildings) {
        if (b.state === 'dormant') b.statusReason = 'Off — Start Main Hub first';
        else if (b.state === 'constructing') b.statusReason = `Building (${Math.round(b.buildProgress * 100)}%)`;
        else if (b.state === 'damaged') b.statusReason = `Broken (${Math.round(b.integrity)}%) — Needs Fix`;
        else {
          b.state = 'unpowered';
          b.statusReason = 'Waiting for Main Hub';
        }
      }
      return;
    }

    // 1. Identify active power roots (Hub + operational/unpowered-ready generators & solar)
    // and compute per-connected-component electrical microgrids ("Modularity & Networking")!
    const activeNodes = this.buildings.filter(
      (b) => b.state !== 'constructing' && b.state !== 'dormant' && b.state !== 'damaged',
    );
    const roots = activeNodes.filter((b) => BUILDING_CATALOG[b.blueprintId].powerKw > 0);
    for (const b of roots) {
      const bp = BUILDING_CATALOG[b.blueprintId];
      let kw = bp.powerKw;
      if (b.blueprintId === 'solar-array') {
        if (b.region === 'north-plateau' && b.elevation >= 8.5) kw = Math.round(kw * 1.4);
        else if (b.region === 'south-frontier') kw = Math.round(kw * 1.15);
        if (this.surgeState === 'active') kw = Math.max(4, Math.round(kw * 0.65));
      } else if (b.blueprintId === 'power-generator') {
        const nearSub = activeNodes.some(
          (s) => s.blueprintId === 'substation' && dist2D(s.x, s.z, b.x, b.z) <= 28,
        );
        if (nearSub) kw += 3; // Modular Power Bus bonus
      }
      b.effectivePowerKw = kw;
      b.powered = true;
    }

    // Build undirected adjacency among nodes capable of transmitting power (roots + substations)
    const emitters = activeNodes.filter((b) => BUILDING_CATALOG[b.blueprintId].powerRadius > 0);
    const visitedIsland = new Set<string>();
    const overloadedIds = new Set<string>();
    const islandSummary = new Map<string, { produced: number; consumed: number }>();

    for (const seed of roots) {
      if (visitedIsland.has(seed.id)) continue;
      const islandMembers = new Set<string>();
      const bfs: GameBuilding[] = [seed];
      visitedIsland.add(seed.id);
      islandMembers.add(seed.id);

      while (bfs.length > 0) {
        const cur = bfs.shift()!;
        const curBp = BUILDING_CATALOG[cur.blueprintId];
        for (const other of activeNodes) {
          if (other.id === cur.id) continue;
          const otherBp = BUILDING_CATALOG[other.blueprintId];
          const maxReach = Math.max(
            curBp.powerRadius > 0 ? curBp.powerRadius + otherBp.width * 0.4 : 0,
            otherBp.powerRadius > 0 ? otherBp.powerRadius + curBp.width * 0.4 : 0,
          );
          if (maxReach <= 0) continue;
          if (dist2D(cur.x, cur.z, other.x, other.z) <= maxReach) {
            if (!islandMembers.has(other.id)) {
              islandMembers.add(other.id);
              other.powered = true;
              const isLinkEmitter = curBp.powerRadius > 0;
              const fromNode = isLinkEmitter ? cur : other;
              const toNode = isLinkEmitter ? other : cur;
              this.networkLinks.push({
                id: `pwr-${fromNode.id}-${toNode.id}`,
                kind: 'power',
                fromId: fromNode.id,
                fromX: fromNode.x,
                fromZ: fromNode.z,
                toId: toNode.id,
                toX: toNode.x,
                toZ: toNode.z,
                active: true,
                overloaded: false,
              });
              if (emitters.includes(other) && !visitedIsland.has(other.id)) {
                visitedIsland.add(other.id);
                bfs.push(other);
              }
            }
          }
        }
      }

      let islandProduced = 0;
      let islandConsumed = 0;
      for (const id of islandMembers) {
        const node = this.getBuilding(id)!;
        const bp = BUILDING_CATALOG[node.blueprintId];
        if (node.effectivePowerKw > 0) islandProduced += node.effectivePowerKw;
        if (bp.powerKw < 0) islandConsumed += Math.abs(bp.powerKw);
      }
      const overloaded = islandConsumed > islandProduced;
      for (const id of islandMembers) {
        islandSummary.set(id, { produced: islandProduced, consumed: islandConsumed });
        if (overloaded) overloadedIds.add(id);
      }
    }

    for (const link of this.networkLinks) {
      if (link.kind === 'power' && (overloadedIds.has(link.fromId) || overloadedIds.has(link.toId))) {
        link.overloaded = true;
      }
    }

    // 4. Water Stations (must be powered and on a non-overloaded electrical island)
    const waterSources: GameBuilding[] = [];
    for (const b of activeNodes) {
      if (b.blueprintId !== 'water-station') continue;
      if (!b.powered || overloadedIds.has(b.id)) continue;
      const baseWater = BUILDING_CATALOG['water-station'].waterSupply;
      const gorgeBonus = this.world.sampleGorgeDistance(b.x, b.z) <= 34 ? 1.5 : 1.0;
      b.effectiveWater = Math.round(baseWater * gorgeBonus);
      b.watered = true;
      waterSources.push(b);
    }

    // Propagate Water Links within Water Station radius, respecting station throughput!
    for (const ws of waterSources) {
      const wsRadius = BUILDING_CATALOG['water-station'].waterRadius;
      let remainingWater = ws.effectiveWater;
      for (const target of activeNodes) {
        if (target.id === ws.id || target.watered) continue;
        const tBp = BUILDING_CATALOG[target.blueprintId];
        const demand = Math.abs(tBp.waterSupply);
        if (
          tBp.waterSupply < 0 &&
          remainingWater >= demand &&
          dist2D(ws.x, ws.z, target.x, target.z) <= wsRadius + tBp.width * 0.4
        ) {
          remainingWater -= demand;
          target.watered = true;
          this.networkLinks.push({
            id: `wat-${ws.id}-${target.id}`,
            kind: 'water',
            fromId: ws.id,
            toId: target.id,
            fromX: ws.x,
            fromZ: ws.z,
            toX: target.x,
            toZ: target.z,
            active: true,
            overloaded: false,
          });
        }
      }
    }

    // 5. Final operational status & synergy tags for each building
    for (const b of this.buildings) {
      const bp = BUILDING_CATALOG[b.blueprintId];
      if (b.state === 'dormant') {
        b.statusReason = 'Off — Start Main Hub';
        continue;
      }
      if (b.state === 'constructing') {
        b.statusReason = `Building (${Math.round(b.buildProgress * 100)}%)`;
        continue;
      }
      if (b.state === 'damaged') {
        b.statusReason = `Broken (${Math.round(b.integrity)}%) — Needs Fix`;
        continue;
      }

      const tags: string[] = [];
      if (b.blueprintId === 'solar-array' && b.region === 'north-plateau' && b.elevation >= 8.5) {
        tags.push('Hilltop Sun +40%');
      } else if (b.blueprintId === 'solar-array' && b.region === 'south-frontier') {
        tags.push('Sunny Meadow +15%');
      }
      if (b.blueprintId === 'water-station' && this.world.sampleGorgeDistance(b.x, b.z) <= 34) {
        tags.push('Deep Spring +50%');
      }
      if (b.blueprintId === 'maintenance-workshop' && b.region === 'industrial-basin') {
        tags.push('Factory Speed +25%');
      }
      if (
        b.blueprintId === 'maintenance-workshop' &&
        this.buildings.some(
          (w) =>
            w.blueprintId === 'storage-warehouse' &&
            w.state === 'operational' &&
            dist2D(w.x, w.z, b.x, b.z) <= 28,
        )
      ) {
        tags.push('Near Warehouse +20%');
      }
      if (b.blueprintId === 'farm') {
        if (b.region === 'central-valley') tags.push('Fertile Valley +35% Food');
        else if (b.region === 'south-frontier') tags.push('Good Soil +15% Food');
        else if (b.region === 'north-plateau' || b.region === 'highlands') {
          tags.push('Cold Hilltop -30% Food');
        }
      }
      b.synergyTags = tags;

      const needsPower = bp.powerKw < 0;
      const needsWater = bp.waterSupply < 0;
      const islandOverloaded = overloadedIds.has(b.id);
      const islandStats = islandSummary.get(b.id);

      if (needsPower && !b.powered) {
        b.state = 'unpowered';
        b.statusReason = 'No Power! Add Power Plant or Relay nearby.';
      } else if (needsPower && islandOverloaded) {
        b.state = 'unpowered';
        b.statusReason = `Low Power (${islandStats?.produced ?? 0}/${islandStats?.consumed ?? 0})`;
      } else if (needsWater && !b.watered) {
        b.state = 'unpowered';
        b.statusReason = 'No Water! Build a Water Pump nearby.';
      } else {
        b.state = 'operational';
        if (b.effectivePowerKw > 0) b.statusReason = `Running (+${b.effectivePowerKw} power)`;
        else if (b.effectiveWater > 0) b.statusReason = `Pumping (+${b.effectiveWater} water)`;
        else if (bp.housingSlots > 0) b.statusReason = `Open (+${bp.housingSlots} Homes)`;
        else if (b.blueprintId === 'communication-tower') {
          this.networkLinks.push({
            id: `comms-${b.id}-hub`,
            kind: 'comms',
            fromId: b.id,
            toId: hub.id,
            fromX: b.x,
            fromZ: b.z,
            toX: hub.x,
            toZ: hub.z,
            active: true,
            overloaded: false,
          });
          b.statusReason = 'Ready to Send Signal!';
        } else if (b.blueprintId === 'farm') {
          const st = b.farmStage ?? 'planted';
          b.statusReason =
            st === 'ready'
              ? 'Crops Ready to Harvest!'
              : st === 'growing'
                ? 'Growing Crops'
                : 'Planting Seeds';
        } else if ((bp.foodStorageBonus ?? 0) > 0) {
          b.statusReason = `Storing Food (+${bp.foodStorageBonus} cap)`;
        } else {
          b.statusReason = 'Working';
        }
      }
    }
  }

  private computeMetrics(): ArchitectureMetrics {
    const regions = new Set<GameRegionId>();
    const activeSources: GameBuilding[] = [];
    let districts = 0;

    for (const b of this.buildings) {
      if (b.state === 'operational') {
        regions.add(b.region);
        if (b.blueprintId === 'power-generator' || b.blueprintId === 'solar-array') {
          activeSources.push(b);
        }
      }
    }

    // Check functional districts (clusters of >=2 distinct buildings within 28m)
    const seenCluster = new Set<string>();
    for (const a of this.buildings) {
      if (a.state !== 'operational' || seenCluster.has(a.id)) continue;
      const neighbors = this.buildings.filter(
        (b) => b.id !== a.id && b.state === 'operational' && dist2D(a.x, a.z, b.x, b.z) <= 28,
      );
      if (neighbors.length >= 1) {
        districts += 1;
        seenCluster.add(a.id);
        for (const n of neighbors) seenCluster.add(n.id);
      }
    }

    const totalProduced = activeSources.reduce((s, b) => s + b.effectivePowerKw, 0) + (this.getBuilding('bld-hub')?.effectivePowerKw ?? 0);
    const totalConsumed = this.buildings.reduce((s, b) => {
      if (b.state !== 'operational') return s;
      const kw = BUILDING_CATALOG[b.blueprintId].powerKw;
      return kw < 0 ? s + Math.abs(kw) : s;
    }, 0);

    let redundancyState: ArchitectureMetrics['redundancyState'] = 'none';
    if (activeSources.length === 1) {
      redundancyState = 'spof';
    } else if (activeSources.length >= 2) {
      const maxSingle = Math.max(...activeSources.map((b) => b.effectivePowerKw));
      const survivingKw = totalProduced - maxSingle;
      redundancyState = survivingKw >= Math.max(8, totalConsumed * 0.7) ? 'redundant' : 'spof';
    }

    const cacheHitRatio =
      this.cacheTripsTotal > 0 ? Math.round((this.cacheTripsLocal / this.cacheTripsTotal) * 100) : 0;

    const modularityScore = Math.min(
      100,
      regions.size * 18 + districts * 14 + (redundancyState === 'redundant' ? 24 : 0) + Math.round(cacheHitRatio * 0.2),
    );

    return {
      modularityScore,
      redundancyState,
      activePowerSources: activeSources.length,
      cacheHitRatio,
      regionsConnected: [...regions],
      districtCount: districts,
    };
  }

  private getRoadSpeedMult(x: number, z: number): number {
    if (this.world.sampleHighwayDistance(x, z) <= 5.2) return 1.8;
    if (this.world.sampleTrailDistance(x, z) <= 4.0) return 1.45;
    if (this.world.classifyRegion(x, z) === 'dry-gorge') return 0.65;
    if (this.world.sampleSlope(x, z) > 0.22) return 0.72;
    return 1.0;
  }

  advanceFrame(deltaSeconds: number): number {
    if (this.paused) return 0;
    const scaled = Math.min(deltaSeconds, 0.1) * this.simSpeed;
    return this.runner.advance(scaled, () => this.stepTick());
  }

  private stepTick(): void {
    const dt = BALANCE_CONFIG.tickSeconds;
    this.elapsedSeconds += dt;

    for (const b of this.buildings) {
      if (b.pulseTimer > 0) b.pulseTimer = Math.max(0, b.pulseTimer - dt);
    }
    for (const id of this.activeNodeFx) {
      const n = this.nodeById.get(id);
      if (!n) {
        this.activeNodeFx.delete(id);
        continue;
      }
      if (n.pulseTimer > 0) n.pulseTimer = Math.max(0, n.pulseTimer - dt);
      if (n.hitPulse > 0) n.hitPulse = Math.max(0, n.hitPulse - dt * 2.8);
      if (n.spawnPopProgress !== undefined && n.spawnPopProgress < 1) {
        n.spawnPopProgress = Math.min(1, n.spawnPopProgress + dt * 2.4);
      }
      if (
        n.pulseTimer <= 0 &&
        n.hitPulse <= 0 &&
        n.harvestProgress <= 0 &&
        (n.spawnPopProgress === undefined || n.spawnPopProgress >= 1)
      ) {
        this.activeNodeFx.delete(id);
      }
    }

    this.updateUnits(dt);
    this.updateVehicles(dt);
    this.updateWorkshops(dt);
    this.updateFarms();
    this.updateFoodAndHunger();
    this.updateTreeRegrowth();
    this.updateDynamicSpawners();
    this.updateSurgesAndMorale(dt);
    this.evaluatePhaseProgression();
  }

  private getFarmFoodYield(farm: GameBuilding): number {
    const cfg = BALANCE_CONFIG.food.farmReadyFoodYield;
    const mult =
      farm.region === 'central-valley'
        ? cfg.centralValleyBonus
        : farm.region === 'south-frontier'
          ? cfg.southFrontierBonus
          : farm.region === 'north-plateau' || farm.region === 'highlands'
            ? cfg.northPlateauPenalty
            : 1.0;
    return Math.max(4, Math.round(cfg.base * mult));
  }

  private updateFarms(): void {
    const { plantedToGrowing, growingToReady } = BALANCE_CONFIG.food.farmGrowTicks;
    for (const b of this.buildings) {
      if (b.blueprintId !== 'farm' || b.state !== 'operational') continue;
      if (!b.farmStage) {
        b.farmStage = 'planted';
        b.farmProgress = 0;
        this.farmGrowTicks.set(b.id, 0);
      }
      if (b.farmStage === 'ready') {
        b.farmProgress = 1;
        b.statusReason = 'Crops Ready to Harvest!';
        continue;
      }
      const ticks = (this.farmGrowTicks.get(b.id) ?? 0) + 1;
      this.farmGrowTicks.set(b.id, ticks);

      if (b.farmStage === 'planted') {
        b.farmProgress = Math.min(1, ticks / plantedToGrowing);
        b.statusReason = `Planting Seeds (${Math.round(b.farmProgress * 100)}%)`;
        if (ticks >= plantedToGrowing) {
          b.farmStage = 'growing';
          b.farmProgress = 0;
          this.farmGrowTicks.set(b.id, 0);
        }
      } else if (b.farmStage === 'growing') {
        b.farmProgress = Math.min(1, ticks / growingToReady);
        b.statusReason = `Growing Crops (${Math.round(b.farmProgress * 100)}%)`;
        if (ticks >= growingToReady) {
          b.farmStage = 'ready';
          b.farmProgress = 1;
          b.pulseTimer = 1.0;
          b.statusReason = 'Crops Ready to Harvest!';
          this.farmGrowTicks.set(b.id, 0);
        }
      }
    }
  }

  private updateFoodAndHunger(): void {
    const hub = this.getBuilding('bld-hub');
    if (!hub || hub.state === 'dormant') return;

    this.foodEatTickCounter += 1;
    if (this.foodEatTickCounter >= BALANCE_CONFIG.food.eatIntervalTicks) {
      this.foodEatTickCounter = 0;
      const needed = this.units.length * BALANCE_CONFIG.food.foodPerPersonPerMeal;
      if (this.resources.food >= needed) {
        this.resources.food -= needed;
        this.isHungry = false;
        this.starvationTicks = 0;
        this.morale = Math.min(100, this.morale + 1.5);
      } else {
        this.resources.food = 0;
        this.isHungry = true;
        this.morale = Math.max(15, this.morale - 6);
        this.pushToast(
          'danger',
          'Hungry! Build farms.',
          'Food ran out! Build a Farm near water and gather crops.',
        );
      }
    }

    if (this.isHungry && this.resources.food <= 0) {
      this.starvationTicks += 1;
      if (this.starvationTicks >= BALANCE_CONFIG.food.starvationGraceTicks) {
        this.starvationTicks = 0;
        if (this.units.length > BALANCE_CONFIG.food.minimumCrewCount) {
          let leaveIdx = -1;
          for (let i = this.units.length - 1; i >= 0; i--) {
            if (!this.units[i].isHero) {
              leaveIdx = i;
              break;
            }
          }
          if (leaveIdx !== -1) {
            const [departed] = this.units.splice(leaveIdx, 1);
            this.starvationWorkersLeft += 1;
            this.pushToast(
              'warn',
              `${departed.name} left town`,
              'Hungry! Build farms near water so workers stay.',
            );
          }
        }
      }
    } else if (this.resources.food > 0) {
      this.isHungry = false;
      this.starvationTicks = 0;
    }
  }

  private countActiveByCategory(category: SalvageNode['nodeCategory']): number {
    let count = 0;
    for (const n of this.salvageNodes) {
      if (n.nodeCategory === category && n.amount > 0) count += 1;
    }
    return count;
  }

  private spawnRandomRock(): SalvageNode | null {
    const hub = this.getBuilding('bld-hub');
    const cfg = BALANCE_CONFIG.spawners.rock;
    const spot = findDeterministicSpawnLocation({
      nextRandom: () => this.nextRandom(),
      world: this.world,
      pathfinder: this.pathfinder,
      buildings: this.buildings,
      getNodesNear: (x, z, r) => this.getNodesInArea(x - r, z - r, x + r, z + r),
      hubAccess: { x: hub?.accessX ?? 10, z: hub?.accessZ ?? 10 },
      hubPos: { x: hub?.x ?? 8, z: hub?.z ?? 0 },
      regionWeights: cfg.regionWeights,
      minHubClearance: cfg.hubClearance,
      minBuildingClearance: cfg.buildingClearance,
      minNodeSpacing: cfg.minRockSpacing,
      maxSlope: 0.14,
      requireRegionMatch: true,
    });
    if (!spot) return null;

    const variants: Array<{
      kit: 'natureRocks' | 'rocks';
      part: string;
      amount: number;
      scale: number;
      name: string;
    }> = [
      {
        kit: 'natureRocks',
        part: 'Rock_Medium_1',
        amount: BALANCE_CONFIG.harvest.rockYieldByPart.mediumBoulder,
        scale: 1.15,
        name: 'Fresh Boulder',
      },
      {
        kit: 'natureRocks',
        part: 'Rock_Medium_2',
        amount: BALANCE_CONFIG.harvest.rockYieldByPart.mediumBoulder,
        scale: 1.2,
        name: 'Field Boulder',
      },
      {
        kit: 'natureRocks',
        part: 'Rock_Medium_3',
        amount: BALANCE_CONFIG.harvest.rockYieldByPart.mediumBoulder,
        scale: 1.1,
        name: 'Quarry Rock',
      },
      {
        kit: 'rocks',
        part: 'rock_medium_field_boulder',
        amount: BALANCE_CONFIG.harvest.rockYieldByPart.mediumBoulder,
        scale: 1.25,
        name: 'Field Stone',
      },
      {
        kit: 'rocks',
        part: 'rock_small_cluster',
        amount: BALANCE_CONFIG.harvest.rockYieldByPart.smallCluster,
        scale: 1.25,
        name: 'Stone Cluster',
      },
    ];
    const pick = variants[Math.floor(this.nextRandom() * variants.length) % variants.length];
    const node: SalvageNode = {
      id: this.nextId('dyn-rock'),
      name: pick.name,
      kind: 'stone',
      nodeCategory: 'rock',
      region: spot.region,
      x: spot.x,
      z: spot.z,
      rotYDeg: Math.round(this.nextRandom() * 360),
      subnodeName: pick.part,
      modelKit: pick.kit,
      scale: pick.scale,
      footprintRadius: 1.35,
      amount: pick.amount,
      maxAmount: pick.amount,
      storyNote: 'Newly uncovered stone deposit ready to mine.',
      pulseTimer: 1.1,
      harvestProgress: 0,
      hitPulse: 0,
      spawnPopProgress: 0.05,
    };
    this.registerSalvageNode(node);
    this.activeNodeFx.add(node.id);
    this.natureVisualVersion += 1;
    this.pushToast('info', 'New rock spotted', 'Workers found fresh stone on the hillside.');
    return node;
  }

  private removeDepletedScrapPile(node: SalvageNode): void {
    this.nodeById.delete(node.id);
    this.activeNodeFx.delete(node.id);
    const idx = this.salvageNodes.indexOf(node);
    if (idx !== -1) this.salvageNodes.splice(idx, 1);
    const r = (node.footprintRadius ?? 1.5) + 0.6;
    const minBX = Math.floor((node.x - r) / NODE_BUCKET_SIZE);
    const maxBX = Math.floor((node.x + r) / NODE_BUCKET_SIZE);
    const minBZ = Math.floor((node.z - r) / NODE_BUCKET_SIZE);
    const maxBZ = Math.floor((node.z + r) / NODE_BUCKET_SIZE);
    for (let bx = minBX; bx <= maxBX; bx++) {
      for (let bz = minBZ; bz <= maxBZ; bz++) {
        const list = this.nodeBuckets.get(`${bx},${bz}`);
        if (!list) continue;
        const nIdx = list.indexOf(node);
        if (nIdx !== -1) list.splice(nIdx, 1);
      }
    }
  }

  private spawnScrapPileInRegions(
    regionWeights: Partial<Record<GameRegionId, number>>,
    animatePop: boolean,
  ): SalvageNode | null {
    const hub = this.getBuilding('bld-hub');
    const cfg = BALANCE_CONFIG.spawners.scrapPile;
    const spot = findDeterministicSpawnLocation({
      nextRandom: () => this.nextRandom(),
      world: this.world,
      pathfinder: this.pathfinder,
      buildings: this.buildings,
      getNodesNear: (x, z, r) => this.getNodesInArea(x - r, z - r, x + r, z + r),
      hubAccess: { x: hub?.accessX ?? 10, z: hub?.accessZ ?? 10 },
      hubPos: { x: hub?.x ?? 8, z: hub?.z ?? 0 },
      regionWeights,
      minHubClearance: cfg.hubClearance,
      minBuildingClearance: cfg.buildingClearance,
      minNodeSpacing: cfg.minSpacing,
      maxSlope: 0.14,
      requireRegionMatch: true,
    });
    if (!spot) return null;

    const sizeRoll = this.nextRandom();
    const size: ScrapPileSize = sizeRoll < 0.42 ? 'small' : sizeRoll < 0.8 ? 'medium' : 'large';
    const amount = BALANCE_CONFIG.harvest.scrapPileYieldBySize[size].scrap;
    const scale = size === 'small' ? 0.85 : size === 'medium' ? 1.15 : 1.48;
    const subnodeName = size === 'medium' ? 'res_steel_ingots' : 'res_scrap_metal';
    const labelPrefix = size === 'small' ? 'Small' : size === 'medium' ? 'Medium' : 'Large';

    const node: SalvageNode = {
      id: this.nextId('scrap-pile'),
      name: `${labelPrefix} Scrap Pile`,
      kind: 'scrap',
      nodeCategory: 'scrap-pile',
      scrapSize: size,
      region: spot.region,
      x: spot.x,
      z: spot.z,
      rotYDeg: Math.round(this.nextRandom() * 360),
      subnodeName,
      modelKit: 'resource',
      scale,
      footprintRadius: size === 'large' ? 1.9 : size === 'medium' ? 1.6 : 1.35,
      amount,
      maxAmount: amount,
      storyNote: `${labelPrefix} scrap heap in ruins. Gives Scrap and a small chance for Electronics.`,
      pulseTimer: animatePop ? 1.0 : 0,
      harvestProgress: 0,
      hitPulse: 0,
      spawnPopProgress: animatePop ? 0.05 : 1,
    };
    this.registerSalvageNode(node);
    if (animatePop) this.activeNodeFx.add(node.id);
    return node;
  }

  private updateDynamicSpawners(): void {
    const hub = this.getBuilding('bld-hub');
    if (!hub || hub.state === 'dormant') return;

    this.rockSpawnTickCounter += 1;
    const rockCfg = BALANCE_CONFIG.spawners.rock;
    if (this.rockSpawnTickCounter >= rockCfg.intervalTicks) {
      this.rockSpawnTickCounter = 0;
      if (
        this.countActiveByCategory('rock') < this.rockCap &&
        this.nextRandom() <= rockCfg.spawnChancePerCheck
      ) {
        this.spawnRandomRock();
      }
    }

    this.scrapSpawnTickCounter += 1;
    const scrapCfg = BALANCE_CONFIG.spawners.scrapPile;
    if (this.scrapSpawnTickCounter >= scrapCfg.intervalTicks) {
      this.scrapSpawnTickCounter = 0;
      if (
        this.countActiveByCategory('scrap-pile') < scrapCfg.maxGlobalActiveScrapPiles &&
        this.nextRandom() <= scrapCfg.spawnChancePerCheck
      ) {
        this.spawnScrapPileInRegions(scrapCfg.regionWeights, true);
      }
    }
  }

  private scheduleNextTreeStage(node: SalvageNode, baseTicks: number): void {
    const mult = BALANCE_CONFIG.regrowth.regionSpeedMultiplier[node.region] ?? 1;
    const jitter = 1 + (this.nextRandom() * 2 - 1) * BALANCE_CONFIG.regrowth.jitterFraction;
    const stageTicks = Math.max(20, Math.round((baseTicks * jitter) / mult));
    this.treeRegrowState.set(node.id, { remainingTicks: stageTicks, stageTicks });
    node.regrowProgress = 0;
  }

  private isTreeTileFreeForRegrowth(node: SalvageNode): { free: boolean; permanentBlock: boolean } {
    if (
      this.world.sampleHighwayDistance(node.x, node.z) <= HIGHWAY_CLEARANCE ||
      this.world.sampleTrailDistance(node.x, node.z) <= TRAIL_CLEARANCE
    ) {
      return { free: false, permanentBlock: true };
    }
    const clearance = BALANCE_CONFIG.regrowth.buildingClearanceRadius;
    for (const b of this.buildings) {
      const insidePad =
        Math.abs(node.x - b.x) <= b.padW * 0.5 + 1.2 &&
        Math.abs(node.z - b.z) <= b.padD * 0.5 + 1.2;
      if (insidePad) return { free: false, permanentBlock: true };
      const tooClose =
        Math.abs(node.x - b.x) < b.padW * 0.5 + clearance &&
        Math.abs(node.z - b.z) < b.padD * 0.5 + clearance;
      if (tooClose) return { free: false, permanentBlock: false };
    }
    for (const u of this.units) {
      if (dist2D(node.x, node.z, u.x, u.z) < 2.1) return { free: false, permanentBlock: false };
    }
    return { free: true, permanentBlock: false };
  }

  private updateTreeRegrowth(): void {
    for (const [id, entry] of this.treeRegrowState.entries()) {
      const node = this.nodeById.get(id);
      if (!node || node.nodeCategory !== 'tree' || node.growthStage === 'cleared' || node.growthStage === 'mature') {
        this.treeRegrowState.delete(id);
        continue;
      }
      const check = this.isTreeTileFreeForRegrowth(node);
      if (!check.free) {
        if (check.permanentBlock) {
          node.growthStage = 'cleared';
          node.regrowProgress = undefined;
          this.treeRegrowState.delete(id);
          this.natureVisualVersion += 1;
        }
        continue;
      }

      entry.remainingTicks -= 1;
      node.regrowProgress = Math.max(0, Math.min(1, 1 - entry.remainingTicks / entry.stageTicks));
      if (entry.remainingTicks > 0) continue;

      if (node.growthStage === 'stump') {
        node.growthStage = 'sapling';
        node.amount = 0;
        node.storyNote = 'Tiny sapling. Let it grow into timber.';
        node.spawnPopProgress = 0.25;
        this.activeNodeFx.add(node.id);
        this.scheduleNextTreeStage(node, BALANCE_CONFIG.regrowth.saplingToYoungTicks);
      } else if (node.growthStage === 'sapling') {
        node.growthStage = 'young';
        node.amount = Math.max(3, Math.round(node.maxAmount * 0.4));
        node.storyNote = 'Young tree (gives partial Timber). Let grow for full Timber.';
        node.spawnPopProgress = 0.65;
        this.activeNodeFx.add(node.id);
        this.setNodeFootprintBlocked(node);
        this.scheduleNextTreeStage(node, BALANCE_CONFIG.regrowth.youngToMatureTicks);
      } else if (node.growthStage === 'young') {
        node.growthStage = 'mature';
        node.amount = node.maxAmount;
        node.storyNote = 'Mature tree. Chop for full Timber.';
        node.regrowProgress = undefined;
        node.spawnPopProgress = 0.78;
        this.activeNodeFx.add(node.id);
        this.setNodeFootprintBlocked(node);
        this.treeRegrowState.delete(id);
      }
      this.natureVisualVersion += 1;
    }
  }

  private updateUnits(dt: number): void {
    for (const u of this.units) {
      // Auto-assign idle workers to useful work ("No idle bloat / Time is money")
      if (u.task === 'idle' && u.autoAssign) {
        const damaged = this.buildings.find((b) => b.state === 'damaged' || b.integrity < 90);
        if (damaged && this.isRepairRole(u)) {
          this.commandInteractBuilding(u.id, damaged.id);
        } else {
          const buildingSite = this.buildings.find((b) => b.state === 'constructing');
          if (buildingSite) {
            this.commandInteractBuilding(u.id, buildingSite.id);
          } else {
            const readyFarm = this.buildings.find(
              (b) => b.blueprintId === 'farm' && b.state === 'operational' && b.farmStage === 'ready',
            );
            if (readyFarm) {
              this.commandInteractBuilding(u.id, readyFarm.id);
            } else {
              const node = this.pickBestSalvageNode(u.x, u.z);
              if (node) this.commandSalvage(u.id, node.id);
            }
          }
        }
      }

      const moodWorkMult = this.isHungry ? 0.68 : this.morale >= 85 ? 1.12 : 1.0;

      if (u.path.length > 0) {
        const wp = u.path[0];
        const dx = wp.x - u.x;
        const dz = wp.z - u.z;
        const d = Math.hypot(dx, dz);
        const speedMult = this.getRoadSpeedMult(u.x, u.z) * moodWorkMult;
        const base = u.isRunning ? u.maxSpeed * 1.45 : u.maxSpeed;
        const targetSpeed = base * speedMult;

        if (d <= 0.38) {
          u.x = wp.x;
          u.z = wp.z;
          u.path.shift();
          u.speed = targetSpeed * 0.4;
        } else {
          const step = Math.min(d, targetSpeed * dt);
          u.x += (dx / d) * step;
          u.z += (dz / d) * step;
          u.yaw = approachAngle(u.yaw, Math.atan2(dx, dz), dt * 10);
          u.speed = targetSpeed;
        }

        u.clip = u.carriedKind
          ? 'Walk_Carry_Loop'
          : u.isRunning
            ? 'Jog_Fwd_Loop'
            : 'Walk_Loop';
        continue;
      }

      // Reached destination — execute task action
      u.speed = 0;

      if (u.task === 'move') {
        u.task = 'idle';
        u.clip = 'Idle_Loop';
        u.statusText = 'Ready';
      } else if (u.task === 'boot-hub') {
        const hub = this.getBuilding('bld-hub');
        if (!hub || hub.state !== 'dormant') {
          u.task = 'idle';
          continue;
        }
        u.yaw = approachAngle(u.yaw, Math.atan2(hub.x - u.x, hub.z - u.z), dt * 8);
        u.clip = 'Interact';
        u.actionTimer += dt;
        u.statusText = `Starting Hub (${Math.min(100, Math.round((u.actionTimer / 2.2) * 100))}%)`;
        if (u.actionTimer >= 2.2) {
          this.completeHubBoot(hub);
          u.task = 'idle';
          u.actionTimer = 0;
          u.statusText = 'Main Hub On';
        }
      } else if (u.task === 'construct') {
        const b = u.targetBuildingId ? this.getBuilding(u.targetBuildingId) : undefined;
        if (!b || b.state !== 'constructing') {
          u.task = 'idle';
          u.targetBuildingId = null;
          continue;
        }
        u.yaw = approachAngle(u.yaw, Math.atan2(b.x - u.x, b.z - u.z), dt * 8);
        u.clip = 'Fixing_Kneeling';
        const bp = BUILDING_CATALOG[b.blueprintId];
        const workRate = (u.isHero ? 1.8 : 1.0) / Math.max(2, bp.buildWorkSeconds);
        b.buildProgress = Math.min(1, b.buildProgress + dt * workRate);
        b.statusReason = `Building (${Math.round(b.buildProgress * 100)}%)`;
        u.statusText = `Building ${bp.shortName} (${Math.round(b.buildProgress * 100)}%)`;

        if (b.buildProgress >= 1) {
          b.state = 'operational';
          b.pulseTimer = 1.6;
          this.recomputeNetworks();
          this.pushToast('success', `${bp.shortName} Ready`, b.statusReason);
          u.task = 'idle';
          u.targetBuildingId = null;
          u.statusText = 'Finished building';
        }
      } else if (u.task === 'repair') {
        const b = u.targetBuildingId ? this.getBuilding(u.targetBuildingId) : undefined;
        if (!b || (b.state !== 'damaged' && b.integrity >= 100)) {
          u.task = 'idle';
          u.targetBuildingId = null;
          continue;
        }
        u.yaw = approachAngle(u.yaw, Math.atan2(b.x - u.x, b.z - u.z), dt * 8);
        u.clip = 'Fixing_Kneeling';
        const rate = u.isHero ? 38 : 24;
        b.integrity = Math.min(100, b.integrity + dt * rate);
        b.statusReason = `Fixing (${Math.round(b.integrity)}%)`;
        u.statusText = `Fixing ${b.name} (${Math.round(b.integrity)}%)`;
        if (b.integrity >= 100) {
          b.state = 'operational';
          b.pulseTimer = 1.4;
          this.recomputeNetworks();
          this.pushToast('success', `${b.name} Fixed`, 'All damage repaired.');
          u.task = 'idle';
          u.targetBuildingId = null;
        }
      } else if (u.task === 'salvage') {
        const node = u.targetNodeId ? this.getSalvageNode(u.targetNodeId) : undefined;
        if (!node || node.amount <= 0 || node.growthStage === 'stump') {
          if (node) node.harvestProgress = 0;
          u.task = 'idle';
          u.targetNodeId = null;
          u.actionTicks = 0;
          continue;
        }
        u.yaw = approachAngle(u.yaw, Math.atan2(node.x - u.x, node.z - u.z), dt * 8);
        u.clip = 'TreeChopping_Loop';
        u.actionTimer += dt;
        u.actionTicks += 1;

        const tickTable = u.isHero ? BALANCE_CONFIG.harvest.heroTicks : BALANCE_CONFIG.harvest.workerTicks;
        const requiredTicks =
          node.nodeCategory === 'tree'
            ? tickTable.tree
            : node.nodeCategory === 'rock'
              ? tickTable.rock
              : node.nodeCategory === 'scrap-pile'
                ? tickTable.scrapPile
                : tickTable.cache;

        node.harvestProgress = Math.min(1, u.actionTicks / requiredTicks);
        this.activeNodeFx.add(node.id);

        if (u.actionTicks % BALANCE_CONFIG.harvest.chopHitPulseIntervalTicks === 4) {
          node.hitPulse = 1.0;
          this.pendingSounds.push(
            node.nodeCategory === 'rock' || node.nodeCategory === 'scrap-pile' ? 'mine' : 'chop',
          );
        }

        const pct = Math.min(100, Math.round(node.harvestProgress * 100));
        u.statusText =
          node.nodeCategory === 'tree'
            ? `Chopping wood (${pct}%)`
            : node.nodeCategory === 'rock'
              ? `Mining stone (${pct}%)`
              : `Gathering ${node.kind} (${pct}%)`;

        if (u.actionTicks >= requiredTicks) {
          const take = Math.min(node.amount, BALANCE_CONFIG.harvest.carryPerTrip[node.kind]);
          node.amount -= take;
          node.harvestProgress = 0;
          node.hitPulse = 1.0;
          node.pulseTimer = 0.8;
          this.activeNodeFx.add(node.id);
          this.natureVisualVersion += 1;
          this.pendingSounds.push(
            node.nodeCategory === 'rock' || node.nodeCategory === 'scrap-pile' ? 'mine' : 'chop',
          );

          if (node.nodeCategory === 'scrap-pile') {
            const size = node.scrapSize ?? 'small';
            const pileCfg = BALANCE_CONFIG.harvest.scrapPileYieldBySize[size];
            if (this.nextRandom() < pileCfg.electronicsChance) {
              u.bonusCarriedKind = 'electronics';
              u.bonusCarriedAmount = pileCfg.electronicsAmount;
            }
          }

          if (node.amount <= 0) {
            node.amount = 0;
            if (node.nodeCategory === 'tree') {
              node.growthStage = 'stump';
              node.storyNote = 'Cut tree stump. Will regrow if space stays clear.';
              this.scheduleNextTreeStage(node, BALANCE_CONFIG.regrowth.stumpToSaplingTicks);
            } else if (node.nodeCategory === 'scrap-pile') {
              this.removeDepletedScrapPile(node);
            }
            this.reconcileNodeFootprintWalkability(node);
          }

          u.carriedKind = node.kind;
          u.carriedAmount = take;
          u.actionTimer = 0;
          u.actionTicks = 0;

          const drop = this.pickNearestDropoff(u.x, u.z, node.kind);
          if (drop) {
            this.cacheTripsTotal += 1;
            if (drop.isL2Cache) this.cacheTripsLocal += 1;
            const path = this.pathfinder.findPath(u.x, u.z, drop.building.accessX, drop.building.accessZ, false);
            u.path = path;
            u.task = 'return-cargo';
            u.targetBuildingId = drop.building.id;
            u.statusText = drop.isL2Cache
              ? `Carrying to ${drop.building.name}`
              : 'Carrying to Main Hub';
          } else {
            this.addResource(u.carriedKind, u.carriedAmount);
            if (u.bonusCarriedKind && u.bonusCarriedAmount) {
              this.addResource(u.bonusCarriedKind, u.bonusCarriedAmount);
            }
            u.carriedKind = null;
            u.carriedAmount = 0;
            u.bonusCarriedKind = null;
            u.bonusCarriedAmount = 0;
            u.task = 'idle';
          }
        }
      } else if (u.task === 'harvest-farm') {
        const farm = u.targetBuildingId ? this.getBuilding(u.targetBuildingId) : undefined;
        if (!farm || farm.blueprintId !== 'farm' || farm.state !== 'operational' || farm.farmStage !== 'ready') {
          u.task = 'idle';
          u.targetBuildingId = null;
          u.actionTicks = 0;
          continue;
        }
        u.yaw = approachAngle(u.yaw, Math.atan2(farm.x - u.x, farm.z - u.z), dt * 8);
        u.clip = 'Interact';
        u.actionTicks += 1;
        const requiredTicks = u.isHero
          ? BALANCE_CONFIG.harvest.heroTicks.farm
          : BALANCE_CONFIG.harvest.workerTicks.farm;
        u.statusText = `Harvesting food (${Math.min(100, Math.round((u.actionTicks / requiredTicks) * 100))}%)`;
        if (u.actionTicks >= requiredTicks) {
          const harvestAmount = this.getFarmFoodYield(farm);
          farm.farmStage = 'planted';
          farm.farmProgress = 0;
          this.farmGrowTicks.set(farm.id, 0);
          farm.pulseTimer = 0.8;
          this.pendingSounds.push('harvest');

          u.carriedKind = 'food';
          u.carriedAmount = harvestAmount;
          u.actionTicks = 0;
          u.actionTimer = 0;
          const drop = this.pickNearestDropoff(u.x, u.z, 'food');
          if (drop) {
            this.cacheTripsTotal += 1;
            if (drop.isL2Cache) this.cacheTripsLocal += 1;
            u.path = this.pathfinder.findPath(u.x, u.z, drop.building.accessX, drop.building.accessZ, false);
            u.task = 'return-cargo';
            u.targetBuildingId = drop.building.id;
            u.statusText = `Carrying food to ${drop.building.name}`;
          } else {
            this.addResource('food', harvestAmount);
            u.carriedKind = null;
            u.carriedAmount = 0;
            u.task = 'idle';
          }
        }
      } else if (u.task === 'return-cargo') {
        if (u.carriedKind && u.carriedAmount > 0) {
          const added = this.addResource(u.carriedKind, u.carriedAmount);
          if (added < u.carriedAmount) {
            this.pushToast('warn', 'Storage Full', 'Build a Warehouse to hold more supplies.');
          }
          if (u.bonusCarriedKind && u.bonusCarriedAmount) {
            const addedBonus = this.addResource(u.bonusCarriedKind, u.bonusCarriedAmount);
            if (addedBonus > 0) {
              this.pushToast(
                'success',
                `Found +${addedBonus} Electronics!`,
                'Workers pulled working parts from a scrap pile.',
              );
            }
          }
          const b = u.targetBuildingId ? this.getBuilding(u.targetBuildingId) : undefined;
          if (b) b.pulseTimer = 0.7;
          u.carriedKind = null;
          u.carriedAmount = 0;
          u.bonusCarriedKind = null;
          u.bonusCarriedAmount = 0;
        }
        // Loop back to the same node if still stocked
        const prevNode = u.targetNodeId ? this.getSalvageNode(u.targetNodeId) : undefined;
        if (prevNode && prevNode.amount > 0 && u.autoAssign) {
          this.commandSalvage(u.id, prevNode.id);
        } else {
          u.task = 'idle';
          u.clip = 'Idle_Loop';
          u.statusText = 'Dropped off supplies';
        }
      }
    }
  }

  private updateVehicles(dt: number): void {
    const warehouses = this.buildings.filter(
      (b) => b.blueprintId === 'storage-warehouse' && b.state === 'operational',
    );
    const hub = this.getBuilding('bld-hub');
    if (!hub || hub.state === 'dormant') return;

    for (const v of this.vehicles) {
      if (v.path.length > 0) {
        const wp = v.path[0];
        const dx = wp.x - v.x;
        const dz = wp.z - v.z;
        const d = Math.hypot(dx, dz);
        const speedMult = this.getRoadSpeedMult(v.x, v.z);
        const targetSpeed = v.maxSpeed * speedMult;
        if (d <= 0.85) {
          v.x = wp.x;
          v.z = wp.z;
          v.path.shift();
          if (v.path.length === 0) {
            v.speed = 0;
            v.waitTimer = 1.6;
            v.cargoLoaded = !v.cargoLoaded;
            // Automated regional truck route delivers small salvage dividend
            if (!v.cargoLoaded) {
              this.addResource('scrap', 2);
            }
          }
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          const diff = normalizeAngle(desiredYaw - v.yaw);
          v.steerAngle = Math.max(-0.42, Math.min(0.42, diff * 1.4));
          v.yaw = approachAngle(v.yaw, desiredYaw, dt * 3.8);
          const step = Math.min(d, targetSpeed * dt);
          v.x += (dx / d) * step;
          v.z += (dz / d) * step;
          v.speed = targetSpeed;
          v.wheelSpin += (step / 0.42) * (v.speed > 0 ? 1 : 0);
        }
        continue;
      }

      v.waitTimer -= dt;
      if (v.waitTimer <= 0 && warehouses.length > 0) {
        const dest =
          v.toBuildingId === hub.id ? warehouses[0] : hub;
        const nextPath = this.pathfinder.findPath(v.x, v.z, dest.accessX, dest.accessZ, true);
        if (nextPath.length > 0) {
          v.fromBuildingId = v.toBuildingId;
          v.toBuildingId = dest.id;
          v.path = nextPath;
          v.statusText = `Truck → ${dest.name}`;
        } else {
          v.waitTimer = 2.0;
        }
      }
    }
  }

  private updateWorkshops(dt: number): void {
    for (const b of this.buildings) {
      if (b.blueprintId !== 'maintenance-workshop' || b.state !== 'operational') continue;
      const prev = this.fabTimers.get(b.id) ?? 0;
      const speedBonus =
        (b.region === 'industrial-basin' ? 1.25 : 1.0) *
        (b.synergyTags.includes('Near Warehouse +20%') ? 1.2 : 1.0);
      const next = prev + dt * speedBonus;
      if (next >= 9.0) {
        if (this.resources.scrap >= 3 && this.resources.timber >= 2 && this.getTotalStored() < this.getStorageCapacity()) {
          this.resources.scrap -= 3;
          this.resources.timber -= 2;
          this.addResource('electronics', 2);
          b.pulseTimer = 0.8;
          this.fabTimers.set(b.id, 0);
        } else {
          this.fabTimers.set(b.id, 9.0);
        }
      } else {
        this.fabTimers.set(b.id, next);
      }
    }
  }

  private updateSurgesAndMorale(dt: number): void {
    // Survival morale adjusts based on housing, power, water
    const poweredShelters = this.buildings.filter(
      (b) => b.blueprintId === 'residential-shelter' && b.state === 'operational',
    ).length;
    const hub = this.getBuilding('bld-hub');
    const hubOk = hub && hub.state === 'operational';
    const hasWater = this.buildings.some((b) => b.blueprintId === 'water-station' && b.state === 'operational');

    if (hubOk && hasWater && poweredShelters >= 1) {
      this.morale = Math.min(100, this.morale + dt * 0.65);
    } else if (this.phase >= 2) {
      this.morale = Math.max(25, this.morale - dt * 1.1);
    }

    if (this.phase < 2 || this.phase === 4) {
      this.surgeState = 'calm';
      return;
    }

    this.surgeTimer -= dt;
    if (this.surgeState === 'calm' && this.surgeTimer <= 0) {
      this.surgeState = 'warning';
      this.surgeTimer = 14;
      const m = this.computeMetrics();
      this.pushToast(
        m.redundancyState === 'redundant' ? 'info' : 'warn',
        'Power Storm Coming (14s)',
        m.redundancyState === 'redundant'
          ? 'Backup ready — your extra power will keep lights on.'
          : 'One power source only! Add a second power source or Power Relay.',
      );
    } else if (this.surgeState === 'warning' && this.surgeTimer <= 0) {
      this.triggerGridSurgeImpact();
    } else if (this.surgeState === 'active' && this.surgeTimer <= 0) {
      this.surgeState = 'calm';
      this.surgeTimer = 50;
      if (!this.hadBlackoutDuringSurge) {
        this.surgesSurvived += 1;
        this.morale = Math.min(100, this.morale + 10);
        this.pushToast(
          'success',
          'Storm Passed — Lights Stayed On!',
          'Backup power kept the town running smoothly. Everyone feels great!',
        );
      }
      this.recomputeNetworks();
    }
  }

  triggerGridSurgeImpact(): void {
    this.surgeState = 'active';
    this.surgeTimer = 8;
    const metrics = this.computeMetrics();
    this.hadBlackoutDuringSurge = false;

    const generators = this.buildings.filter(
      (b) =>
        (b.blueprintId === 'power-generator' || b.blueprintId === 'solar-array') &&
        b.state === 'operational',
    );
    if (generators.length > 0) {
      // Target the most exposed generator (plateau first, or primary diesel generator)
      const target =
        generators.find((g) => g.region === 'north-plateau') ??
        generators.find((g) => g.blueprintId === 'power-generator') ??
        generators[0];
      const hasSubBuffer = this.buildings.some(
        (s) =>
          s.blueprintId === 'substation' &&
          s.state === 'operational' &&
          dist2D(s.x, s.z, target.x, target.z) <= 44,
      );
      const dmg = hasSubBuffer ? 24 : 58;
      target.integrity = Math.max(0, target.integrity - dmg);
      target.pulseTimer = 1.6;

      if (target.integrity <= 45 || metrics.redundancyState === 'spof') {
        target.state = 'damaged';
        target.integrity = Math.min(target.integrity, 40);
      }
    }

    this.recomputeNetworks();

    const hub = this.getBuilding('bld-hub');
    const anyConsumerTripped = this.buildings.some((b) => b.state === 'unpowered');
    if (!hub || hub.state !== 'operational' || anyConsumerTripped) {
      this.hadBlackoutDuringSurge = true;
      this.blackoutCount += 1;
      this.morale = Math.max(20, this.morale - 14);
      this.pushToast(
        'danger',
        'POWER OUTAGE!',
        'One power source only! Fix the broken generator and build backup power.',
      );
    } else {
      this.pushToast(
        'info',
        'Backup Held Strong',
        'Backup power kept your lights on while one unit took storm damage.',
      );
    }
  }

  private evaluatePhaseProgression(): void {
    const snap = this.getSnapshot();

    if (this.phase === 1 && !this.phase1Rewarded && snap.objectives.every((o) => o.done)) {
      this.phase1Rewarded = true;
      this.phase = 2;
      this.surgeState = 'calm';
      this.surgeTimer = 36;
      // Reward emotional stability & new mechanics!
      this.spawnUnit({
        id: 'crew-foreman-1',
        name: 'Elena (Builder)',
        role: 'Heavy Builder',
        assetId: 'p3-worker-builder-female',
        isHero: false,
        x: 16,
        z: 14,
        maxSpeed: 3.3,
        heldTool: 'tool_heavy_wrench',
        autoAssign: true,
        statusText: 'Ready for Stage 2 building',
      });
      this.spawnUnit({
        id: 'crew-compute-1',
        name: 'Nadia (Tech)',
        role: 'Power & Workshop',
        assetId: 'p3-engineer-female',
        isHero: false,
        x: 5,
        z: 14,
        maxSpeed: 3.3,
        heldTool: 'tool_welder_torch',
        autoAssign: true,
        statusText: 'Ready to run Workshop',
      });
      this.vehicles.push({
        id: 'veh-truck-1',
        name: 'Supply Truck #1',
        assetId: 'p3-utility-truck',
        x: 20,
        z: 16,
        yaw: 1.4,
        speed: 0,
        maxSpeed: 5.5,
        steerAngle: 0,
        wheelSpin: 0,
        path: [],
        fromBuildingId: 'bld-hub',
        toBuildingId: 'bld-hub',
        cargoLoaded: true,
        waitTimer: 1.0,
        statusText: 'Waiting for a Warehouse',
      });
      this.addResource('scrap', 14);
      this.addResource('electronics', 4);
      this.pushToast(
        'success',
        'Stage 1 Done — Town Safe!',
        'Unlocked Workshop, Supply Truck, and +2 people. Now grow your town and add backup power!',
      );
    } else if (this.phase === 2 && !this.phase2Rewarded && snap.objectives.every((o) => o.done)) {
      this.phase2Rewarded = true;
      this.phase = 3;
      this.spawnUnit({
        id: 'crew-scout-1',
        name: 'Kira (Scout)',
        role: 'Scout & Relay Helper',
        assetId: 'p3-scout-female',
        isHero: false,
        x: 28,
        z: -6,
        maxSpeed: 3.8,
        autoAssign: true,
        statusText: 'Scouting North Hilltop path',
      });
      this.addResource('electronics', 6);
      this.pushToast(
        'success',
        'Stage 2 Done — Backup Ready!',
        'Unlocked Radio Tower! Build it on high North Hilltop to send the final signal.',
      );
    }
  }

  getSnapshot(): GameSnapshot {
    const hub = this.getBuilding('bld-hub');
    const hubBooted = Boolean(hub && hub.state !== 'dormant');

    let powerProducedKw = 0;
    let powerConsumedKw = 0;
    let waterProduced = 0;
    let waterConsumed = 0;
    let housingCapacity = 0;

    for (const b of this.buildings) {
      const bp = BUILDING_CATALOG[b.blueprintId];
      if (b.state === 'operational') {
        powerProducedKw += b.effectivePowerKw;
        waterProduced += b.effectiveWater;
        housingCapacity += bp.housingSlots;
      }
      if (b.state !== 'constructing' && b.state !== 'dormant' && b.state !== 'damaged') {
        if (bp.powerKw < 0) powerConsumedKw += Math.abs(bp.powerKw);
        if (bp.waterSupply < 0) waterConsumed += Math.abs(bp.waterSupply);
      }
    }

    const sheltersOnline = this.buildings.filter(
      (b) => b.blueprintId === 'residential-shelter' && b.state === 'operational',
    ).length;
    const farmsOnline = this.buildings.filter(
      (b) => b.blueprintId === 'farm' && b.state === 'operational',
    ).length;
    const granariesOnline = this.buildings.filter(
      (b) => b.blueprintId === 'granary' && b.state === 'operational',
    ).length;
    const warehousesOnline = this.buildings.filter(
      (b) => b.blueprintId === 'storage-warehouse' && b.state === 'operational',
    ).length;
    const workshopsOnline = this.buildings.filter(
      (b) => b.blueprintId === 'maintenance-workshop' && b.state === 'operational',
    ).length;
    const commsOnline = this.buildings.some(
      (b) =>
        b.blueprintId === 'communication-tower' &&
        b.state === 'operational' &&
        b.region === 'north-plateau',
    );

    const cycleSec =
      (BALANCE_CONFIG.food.farmGrowTicks.plantedToGrowing +
        BALANCE_CONFIG.food.farmGrowTicks.growingToReady) /
      BALANCE_CONFIG.tickHz;
    let foodProducedPerMin = 0;
    for (const b of this.buildings) {
      if (b.blueprintId === 'farm' && b.state === 'operational') {
        foodProducedPerMin += (this.getFarmFoodYield(b) * 60) / cycleSec;
      }
    }
    const eatIntervalSec = BALANCE_CONFIG.food.eatIntervalTicks / BALANCE_CONFIG.tickHz;
    const foodConsumedPerMin =
      (this.units.length * BALANCE_CONFIG.food.foodPerPersonPerMeal * 60) / eatIntervalSec;

    const metrics = this.computeMetrics();

    let phaseTitle = 'Stage 1: Build Base Camp';
    let phaseSubtitle = 'Start your Main Hub, set up power, water, a Farm, and 2 houses.';
    let objectives: PhaseObjectiveItem[];

    if (this.phase === 1) {
      const sheltersReady = farmsOnline >= 1 ? sheltersOnline : 0;
      objectives = [
        {
          id: 'obj-hub',
          label: 'Start the Main Hub',
          done: hubBooted,
          progressText: hubBooted ? 'Done' : 'Off',
        },
        {
          id: 'obj-power-water',
          label: 'Make 18 power and 12 water',
          done: powerProducedKw >= 18 && waterProduced >= 12,
          progressText: `${powerProducedKw}/18 P · ${waterProduced}/12 W`,
        },
        {
          id: 'obj-farm',
          label: 'Build 1 watered Farm for food',
          done: farmsOnline >= 1,
          progressText: `${farmsOnline}/1`,
        },
        {
          id: 'obj-shelters',
          label: 'Power and water 2 Houses (needs Farm)',
          done: farmsOnline >= 1 && sheltersOnline >= 2,
          progressText: farmsOnline >= 1 ? `${sheltersReady}/2` : 'Need Farm',
        },
      ];
    } else if (this.phase === 2) {
      phaseTitle = 'Stage 2: Grow the Town';
      phaseSubtitle =
        'Build Warehouse, Workshop, store food, grow into 2 areas, and add backup power.';
      objectives = [
        {
          id: 'obj-industry',
          label: 'Build and power Warehouse + Workshop',
          done: warehousesOnline >= 1 && workshopsOnline >= 1,
          progressText: `WH ${warehousesOnline}/1 · WS ${workshopsOnline}/1`,
        },
        {
          id: 'obj-food-store',
          label: 'Build Granary or keep 20+ Food',
          done: granariesOnline >= 1 || this.resources.food >= 20,
          progressText: granariesOnline >= 1 ? 'Granary Ready' : `${this.resources.food}/20 Food`,
        },
        {
          id: 'obj-regions',
          label: 'Build working sites in 2+ areas',
          done: metrics.regionsConnected.length >= 2,
          progressText: `${metrics.regionsConnected.length}/2 areas`,
        },
        {
          id: 'obj-redundancy',
          label: 'Have backup power & pass 1 storm',
          done: metrics.redundancyState === 'redundant' && this.surgesSurvived >= 1,
          progressText:
            metrics.redundancyState === 'redundant'
              ? `Ready · Storms ${this.surgesSurvived}/1`
              : 'One Source!',
        },
      ];
    } else if (this.phase === 3) {
      phaseTitle = 'Stage 3: North Hill Signal';
      phaseSubtitle =
        'Bring power up North Hill, keep camp fed, build Radio Tower, and send the signal.';
      objectives = [
        {
          id: 'obj-comms',
          label: 'Power a Radio Tower on North Hill',
          done: commsOnline,
          progressText: commsOnline ? 'Ready' : 'Off',
        },
        {
          id: 'obj-margin',
          label: 'Make 32+ power & keep camp fed',
          done: powerProducedKw >= 32 && powerProducedKw >= powerConsumedKw && !this.isHungry,
          progressText: this.isHungry ? 'Hungry!' : `${powerProducedKw}/32 P`,
        },
        {
          id: 'obj-broadcast',
          label: 'Send the final radio signal',
          done: this.broadcastTriggered,
          progressText: this.broadcastTriggered ? 'Sent' : commsOnline ? 'Ready!' : 'Locked',
        },
      ];
    } else {
      phaseTitle = 'Town Saved — Valley Connected';
      phaseSubtitle = 'All buildings have steady power, water, food, and close supply storage.';
      objectives = [
        { id: 'obj-done', label: 'Valley Signal Active', done: true, progressText: 'Done' },
      ];
    }

    const broadcastReady =
      this.phase === 3 &&
      commsOnline &&
      powerProducedKw >= 32 &&
      powerProducedKw >= powerConsumedKw &&
      !this.isHungry;

    return {
      tick: this.runner.currentTick,
      elapsedSeconds: Number(this.elapsedSeconds.toFixed(1)),
      paused: this.paused,
      simSpeed: this.simSpeed,
      phase: this.phase,
      phaseTitle,
      phaseSubtitle,
      objectives,
      resources: { ...this.resources },
      storageCapacity: this.getStorageCapacity(),
      totalStored: this.getTotalStored(),
      foodCapacity: this.getFoodCapacity(),
      foodProducedPerMin: Math.round(foodProducedPerMin),
      foodConsumedPerMin: Math.round(foodConsumedPerMin),
      foodWasted: this.foodWasted,
      isHungry: this.isHungry,
      starvationWorkersLeft: this.starvationWorkersLeft,
      powerProducedKw,
      powerConsumedKw,
      waterProduced,
      waterConsumed,
      crewCount: this.units.length,
      housingCapacity,
      morale: Math.round(this.morale),
      surgeState: this.surgeState,
      surgeCountdownSeconds: Math.max(0, Math.ceil(this.surgeTimer)),
      surgesSurvived: this.surgesSurvived,
      blackoutCount: this.blackoutCount,
      metrics,
      broadcastReady,
    };
  }
}
