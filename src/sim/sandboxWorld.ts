import { FixedTimestepRunner } from './fixedTimestep';
import { GridPathfinder, type Vec2, type WalkableGridData } from './pathfinding';

export type CharacterClipName =
  | 'Idle_Loop'
  | 'Walk_Loop'
  | 'Jog_Fwd_Loop'
  | 'PickUp_Table'
  | 'Walk_Carry_Loop'
  | 'Fixing_Kneeling'
  | 'Interact'
  | 'Driving_Loop'
  | 'Sitting_Idle_Loop'
  | 'TreeChopping_Loop'
  | 'Idle_Talking_Loop'
  | 'Idle_FoldArms_Loop';

export type UnitRoutineKind = 'haul' | 'repair' | 'operate' | 'patrol' | 'social' | 'sit' | 'player';

export interface SimUnit {
  id: string;
  name: string;
  role: string;
  assetId: string;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  speed: number;
  maxWalkSpeed: number;
  maxRunSpeed: number;
  isRunning: boolean;
  path: Vec2[];
  clip: CharacterClipName;
  clipPhaseOffset: number;
  carriedItem: string | null;
  heldTool: string | null;
  routine: UnitRoutineKind;
  routineStep: number;
  actionTimer: number;
  waypoints: Vec2[];
  homeBuildingId?: string;
  targetBuildingId?: string;
  interactTargetId?: string;
  interactVerb?: 'toggle' | 'inspect' | 'haul' | 'talk' | 'repair';
  interactPairUnitId?: string;
  statusText: string;
  activeVfx: 'none' | 'sparks' | 'hologram' | 'dust';
}

export interface SimVehicle {
  id: string;
  name: string;
  role: string;
  assetId: 'p3-utility-truck' | 'p3-logistics-forklift' | 'p3-utility-cart';
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  steerAngle: number;
  wheelSpin: number;
  path: Vec2[];
  waypoints: Vec2[];
  waypointIndex: number;
  waitTimer: number;
  cargoLoaded: boolean;
  cargoItem: string;
  forkCyclePhase: number;
  isForkRaising: boolean;
  driverAssetId: string | null;
  statusText: string;
}

export interface SimBuilding {
  id: string;
  name: string;
  category: string;
  assetUrl: string;
  x: number;
  z: number;
  rotYDeg: number;
  padW: number;
  padD: number;
  accessX: number;
  accessZ: number;
  state: 'operational' | 'standby' | 'constructing';
  powerKw: number;
  progress: number;
  hasAnimation: boolean;
  vfxKind: 'none' | 'smoke' | 'sparks' | 'hologram' | 'beacon';
  pulseTimer: number;
  statusText: string;
}

export interface SimPropNode {
  id: string;
  name: string;
  kind: 'terminal' | 'resource' | 'tool';
  assetId: string;
  subnodeName?: string;
  x: number;
  z: number;
  rotYDeg: number;
  active: boolean;
  quantity: number;
  pulseTimer: number;
  statusText: string;
}

export interface SimWorldEvent {
  type:
    | 'unit_arrived'
    | 'building_toggled'
    | 'terminal_activated'
    | 'resource_delivered'
    | 'unit_greeted'
    | 'repair_spark';
  x: number;
  z: number;
  label: string;
  tick: number;
}

export interface BuildingPlacementInput {
  id: string;
  url: string;
  x: number;
  z: number;
  rotYDeg?: number;
  padW: number;
  padD: number;
}

export interface LivingWorldSnapshot {
  tick: number;
  paused: boolean;
  totalPowerProducedKw: number;
  totalPowerConsumedKw: number;
  storedResources: number;
  activeTasks: number;
}

const TWO_PI = Math.PI * 2;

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

function buildingMetaForUrl(url: string): {
  name: string;
  category: string;
  powerKw: number;
  vfxKind: SimBuilding['vfxKind'];
  hasAnimation: boolean;
  initialState: SimBuilding['state'];
} {
  if (url.includes('central-hub')) {
    return {
      name: 'Central Hub (Edge Compute)',
      category: 'Command',
      powerKw: -14,
      vfxKind: 'hologram',
      hasAnimation: true,
      initialState: 'operational',
    };
  }
  if (url.includes('power-generator')) {
    return {
      name: 'Diesel Power Generator',
      category: 'Power',
      powerKw: 25,
      vfxKind: 'smoke',
      hasAnimation: true,
      initialState: 'operational',
    };
  }
  if (url.includes('solar-array-bank')) {
    return {
      name: 'Solar Array Bank',
      category: 'Power',
      powerKw: 10,
      vfxKind: 'none',
      hasAnimation: false,
      initialState: 'operational',
    };
  }
  if (url.includes('electrical-substation')) {
    return {
      name: 'Electrical Substation',
      category: 'Grid',
      powerKw: 0,
      vfxKind: 'sparks',
      hasAnimation: false,
      initialState: 'operational',
    };
  }
  if (url.includes('maintenance-workshop')) {
    return {
      name: 'Maintenance Workshop',
      category: 'Fabrication',
      powerKw: -8,
      vfxKind: 'sparks',
      hasAnimation: true,
      initialState: 'operational',
    };
  }
  if (url.includes('storage-warehouse')) {
    return {
      name: 'Storage Warehouse',
      category: 'Logistics',
      powerKw: -3,
      vfxKind: 'none',
      hasAnimation: true,
      initialState: 'operational',
    };
  }
  if (url.includes('water-supply-station')) {
    return {
      name: 'Water Supply Station',
      category: 'Utility',
      powerKw: -6,
      vfxKind: 'none',
      hasAnimation: true,
      initialState: 'operational',
    };
  }
  if (url.includes('communication-tower')) {
    return {
      name: 'Communication Tower',
      category: 'Comms',
      powerKw: -8,
      vfxKind: 'beacon',
      hasAnimation: true,
      initialState: 'operational',
    };
  }
  if (url.includes('residential-shelter')) {
    return {
      name: 'Residential Shelter',
      category: 'Habitat',
      powerKw: -3,
      vfxKind: 'none',
      hasAnimation: true,
      initialState: 'operational',
    };
  }
  if (url.includes('construction-site-kit')) {
    return {
      name: 'Active Construction Pad',
      category: 'Construction',
      powerKw: -2,
      vfxKind: 'sparks',
      hasAnimation: true,
      initialState: 'constructing',
    };
  }
  if (url.includes('utility-connections-kit')) {
    return {
      name: 'Utility Conduit Yard',
      category: 'Grid',
      powerKw: 0,
      vfxKind: 'none',
      hasAnimation: false,
      initialState: 'operational',
    };
  }
  return {
    name: 'Industrial Staging Yard',
    category: 'Logistics',
    powerKw: 0,
    vfxKind: 'none',
    hasAnimation: false,
    initialState: 'operational',
  };
}

/**
 * Pure-TypeScript deterministic 20 Hz Living World & Interactive Sandbox simulation.
 * Drives 20 units (all 16 distinct character variants), 5 vehicles, 31 buildings, and
 * interactive world props with A* grid pathing, obstacle avoidance, and visible world responses.
 */
export class LivingWorldSim {
  readonly pathfinder: GridPathfinder;
  readonly runner = new FixedTimestepRunner({ stepSeconds: 1 / 20 });
  readonly units: SimUnit[] = [];
  readonly vehicles: SimVehicle[] = [];
  readonly buildings: SimBuilding[] = [];
  readonly props: SimPropNode[] = [];
  readonly pendingEvents: SimWorldEvent[] = [];

  paused = false;
  simSpeed = 1;
  storedResources = 48;

  private readonly unitMap = new Map<string, SimUnit>();
  private readonly buildingMap = new Map<string, SimBuilding>();
  private readonly vehicleMap = new Map<string, SimVehicle>();
  private readonly propMap = new Map<string, SimPropNode>();

  constructor(grid: WalkableGridData, buildingPlacements: BuildingPlacementInput[]) {
    this.pathfinder = new GridPathfinder(grid);
    this.initBuildings(buildingPlacements);
    this.initProps();
    this.initVehicles();
    this.initUnits();
  }

  private snapWalkable(x: number, z: number): Vec2 {
    const raw = this.pathfinder.worldToCell(x, z);
    if (this.pathfinder.isCellWalkable(raw.gx, raw.gz)) return { x, z };
    const near = this.pathfinder.findNearestWalkableCell(raw.gx, raw.gz, 8);
    return near ? this.pathfinder.cellToWorld(near.gx, near.gz) : { x, z };
  }

  private initBuildings(placements: BuildingPlacementInput[]): void {
    for (const p of placements) {
      const meta = buildingMetaForUrl(p.url);
      const rotRad = ((p.rotYDeg ?? 0) * Math.PI) / 180;
      const forwardOffset = p.padD * 0.5 + 2.4;
      const rawAccessX = p.x + Math.sin(rotRad) * forwardOffset;
      const rawAccessZ = p.z + Math.cos(rotRad) * forwardOffset;
      const access = this.snapWalkable(rawAccessX, rawAccessZ);
      const b: SimBuilding = {
        id: p.id,
        name: meta.name,
        category: meta.category,
        assetUrl: p.url,
        x: p.x,
        z: p.z,
        rotYDeg: p.rotYDeg ?? 0,
        padW: p.padW,
        padD: p.padD,
        accessX: access.x,
        accessZ: access.z,
        state: meta.initialState,
        powerKw: meta.powerKw,
        progress: meta.initialState === 'constructing' ? 0.35 : 1.0,
        hasAnimation: meta.hasAnimation,
        vfxKind: meta.vfxKind,
        pulseTimer: 0,
        statusText:
          meta.initialState === 'constructing'
            ? 'Active Assembly (Crane Operating)'
            : meta.powerKw > 0
              ? `Online (+${meta.powerKw} kW)`
              : meta.powerKw < 0
                ? `Operational (${meta.powerKw} kW)`
                : 'Operational',
      };
      this.buildings.push(b);
      this.buildingMap.set(b.id, b);
    }
  }

  private initProps(): void {
    const rawProps: Omit<SimPropNode, 'pulseTimer'>[] = [
      {
        id: 'prop-terminal-hub',
        name: 'Plaza Command Terminal',
        kind: 'terminal',
        assetId: 'p3-portable-terminal',
        x: 11.4,
        z: 10.65,
        rotYDeg: 0,
        active: true,
        quantity: 1,
        statusText: 'Telemetry Link Active',
      },
      {
        id: 'prop-terminal-substation',
        name: 'Substation Grid Console',
        kind: 'terminal',
        assetId: 'p3-portable-terminal',
        x: 33.8,
        z: -13.4,
        rotYDeg: 180,
        active: true,
        quantity: 1,
        statusText: 'Load Balanced (30 kW Max)',
      },
      {
        id: 'prop-terminal-east',
        name: 'East Basin Field Terminal',
        kind: 'terminal',
        assetId: 'p3-portable-terminal',
        x: 96.0,
        z: -11.0,
        rotYDeg: 180,
        active: true,
        quantity: 1,
        statusText: 'Industrial Bus Active',
      },
      {
        id: 'prop-res-scrap',
        name: 'Scrap Metal Pile',
        kind: 'resource',
        assetId: 'p3-resource-props-kit',
        subnodeName: 'res_scrap_metal',
        x: 29.2,
        z: 4.5,
        rotYDeg: 18,
        active: true,
        quantity: 18,
        statusText: '18 units Ready for Haul',
      },
      {
        id: 'prop-res-ingots',
        name: 'Refined Steel Ingots',
        kind: 'resource',
        assetId: 'p3-resource-props-kit',
        subnodeName: 'res_steel_ingots',
        x: 28.0,
        z: 6.2,
        rotYDeg: 5,
        active: true,
        quantity: 14,
        statusText: '14 units Warehouse Staging',
      },
      {
        id: 'prop-res-pcb',
        name: 'Electronics PCB Crate',
        kind: 'resource',
        assetId: 'p3-resource-props-kit',
        subnodeName: 'res_electronics_pcb',
        x: 10.2,
        z: 9.6,
        rotYDeg: -20,
        active: true,
        quantity: 6,
        statusText: '6 Diagnostic Modules',
      },
      {
        id: 'prop-res-timber',
        name: 'Timber Framing Bundle',
        kind: 'resource',
        assetId: 'p3-resource-props-kit',
        subnodeName: 'res_timber_bundle',
        x: -8.6,
        z: -13.0,
        rotYDeg: 32,
        active: true,
        quantity: 12,
        statusText: '12 Timber Beams',
      },
      {
        id: 'prop-res-fuel',
        name: 'Fuel Reserve Canisters',
        kind: 'resource',
        assetId: 'p3-resource-props-kit',
        subnodeName: 'res_fuel_canister',
        x: 22.8,
        z: -14.2,
        rotYDeg: 12,
        active: true,
        quantity: 9,
        statusText: '9 Fuel Cells',
      },
      {
        id: 'prop-res-repair',
        name: 'Maintenance Repair Kits',
        kind: 'resource',
        assetId: 'p3-resource-props-kit',
        subnodeName: 'res_repair_kit',
        x: -11.0,
        z: 3.4,
        rotYDeg: -10,
        active: true,
        quantity: 8,
        statusText: '8 Repair Kits',
      },
      {
        id: 'prop-tool-flood-1',
        name: 'Construction Work Floodlight',
        kind: 'tool',
        assetId: 'p3-tools-equipment-kit',
        subnodeName: 'tool_floodlight',
        x: -8.2,
        z: -14.8,
        rotYDeg: -130,
        active: true,
        quantity: 1,
        statusText: 'Floodlight ON',
      },
      {
        id: 'prop-tool-flood-2',
        name: 'Hub Plaza Worklight',
        kind: 'tool',
        assetId: 'p3-tools-equipment-kit',
        subnodeName: 'tool_floodlight',
        x: 1.5,
        z: 9.8,
        rotYDeg: 35,
        active: true,
        quantity: 1,
        statusText: 'Floodlight ON',
      },
      {
        id: 'prop-tool-shovel',
        name: 'Excavation Shovel',
        kind: 'tool',
        assetId: 'p3-tools-equipment-kit',
        subnodeName: 'tool_shovel',
        x: -11.4,
        z: -14.0,
        rotYDeg: 15,
        active: true,
        quantity: 1,
        statusText: 'Site Tool',
      },
      {
        id: 'prop-tool-welder',
        name: 'Arc Welder Torch',
        kind: 'tool',
        assetId: 'p3-tools-equipment-kit',
        subnodeName: 'tool_welder_torch',
        x: -14.2,
        z: 3.8,
        rotYDeg: 40,
        active: true,
        quantity: 1,
        statusText: 'Workshop Welder Ready',
      },
    ];
    for (const rp of rawProps) {
      const node: SimPropNode = { ...rp, pulseTimer: 0 };
      this.props.push(node);
      this.propMap.set(node.id, node);
    }
  }

  private initVehicles(): void {
    const rawVehicles: SimVehicle[] = [
      {
        id: 'veh-truck-central',
        name: 'Utility Truck #1 (Haulage)',
        role: 'Settlement <-> East Basin Supply Convoy',
        assetId: 'p3-utility-truck',
        x: 19.8,
        z: 14.5,
        yaw: -1.1,
        speed: 0,
        maxSpeed: 5.2,
        steerAngle: 0,
        wheelSpin: 0,
        path: [],
        waypoints: [
          { x: 25.0, z: 7.5 },
          { x: 16.0, z: 16.5 },
          { x: 54.0, z: 11.5 },
          { x: 96.0, z: 12.0 },
          { x: 112.0, z: 18.0 },
          { x: 96.0, z: 12.0 },
          { x: 54.0, z: 11.5 },
          { x: 12.0, z: 17.5 },
          { x: -16.0, z: 16.0 },
          { x: 14.0, z: 15.5 },
        ],
        waypointIndex: 0,
        waitTimer: 1.5,
        cargoLoaded: true,
        cargoItem: 'res_supply_crate',
        forkCyclePhase: 0,
        isForkRaising: false,
        driverAssetId: 'p3-logistics-driver',
        statusText: 'Supply Convoy Loop',
      },
      {
        id: 'veh-forklift-central',
        name: 'Warehouse Forklift #1',
        role: 'Central Warehouse Loading Shuttle',
        assetId: 'p3-logistics-forklift',
        x: 24.5,
        z: 4.5,
        yaw: -2.4,
        speed: 0,
        maxSpeed: 2.6,
        steerAngle: 0,
        wheelSpin: 0,
        path: [],
        waypoints: [
          { x: 25.5, z: 4.5 },
          { x: 20.5, z: 8.8 },
        ],
        waypointIndex: 1,
        waitTimer: 2.0,
        cargoLoaded: true,
        cargoItem: 'res_supply_crate',
        forkCyclePhase: 0.25,
        isForkRaising: true,
        driverAssetId: 'p3-worker-builder',
        statusText: 'Loading Warehouse Pallets',
      },
      {
        id: 'veh-truck-east',
        name: 'Industrial Utility Truck #2',
        role: 'East Basin Quarry <-> Warehouse',
        assetId: 'p3-utility-truck',
        x: 106.0,
        z: 14.0,
        yaw: -0.4,
        speed: 0,
        maxSpeed: 4.6,
        steerAngle: 0,
        wheelSpin: 0,
        path: [],
        waypoints: [
          { x: 106.0, z: 14.0 },
          { x: 86.0, z: 12.0 },
          { x: 88.0, z: -12.0 },
          { x: 108.0, z: 8.0 },
        ],
        waypointIndex: 1,
        waitTimer: 2.5,
        cargoLoaded: true,
        cargoItem: 'res_steel_ingots',
        forkCyclePhase: 0,
        isForkRaising: false,
        driverAssetId: 'p3-worker-technician',
        statusText: 'Basin Yard Shuttle',
      },
      {
        id: 'veh-forklift-east',
        name: 'East Basin Forklift #2',
        role: 'East Storage Yard',
        assetId: 'p3-logistics-forklift',
        x: 112.5,
        z: 27.5,
        yaw: 1.57,
        speed: 0,
        maxSpeed: 2.4,
        steerAngle: 0,
        wheelSpin: 0,
        path: [],
        waypoints: [
          { x: 112.5, z: 27.5 },
          { x: 112.5, z: 38.5 },
        ],
        waypointIndex: 1,
        waitTimer: 1.8,
        cargoLoaded: true,
        cargoItem: 'res_supply_crate',
        forkCyclePhase: 0.6,
        isForkRaising: true,
        driverAssetId: 'p3-worker-builder-female',
        statusText: 'Stacking Bulk Storage',
      },
      {
        id: 'veh-cart-plaza',
        name: 'Plaza Utility Cargo Cart',
        role: 'Staging Cargo Cart',
        assetId: 'p3-utility-cart',
        x: 14.8,
        z: 9.8,
        yaw: -0.6,
        speed: 0,
        maxSpeed: 2.0,
        steerAngle: 0,
        wheelSpin: 0,
        path: [],
        waypoints: [],
        waypointIndex: 0,
        waitTimer: 0,
        cargoLoaded: true,
        cargoItem: 'res_timber_bundle',
        forkCyclePhase: 0,
        isForkRaising: false,
        driverAssetId: null,
        statusText: 'Staged at Hub Plaza',
      },
    ];
    for (const v of rawVehicles) {
      const snapped = this.snapWalkable(v.x, v.z);
      v.x = snapped.x;
      v.z = snapped.z;
      this.vehicles.push(v);
      this.vehicleMap.set(v.id, v);
    }
  }

  private initUnits(): void {
    const seedUnits: Array<{
      id: string;
      name: string;
      role: string;
      assetId: string;
      x: number;
      z: number;
      yaw: number;
      routine: UnitRoutineKind;
      clip: CharacterClipName;
      heldTool?: string;
      carriedItem?: string;
      waypoints: Vec2[];
      homeBuildingId?: string;
      targetBuildingId?: string;
      statusText: string;
    }> = [
      {
        id: 'hero-1',
        name: 'Programmer Hero',
        role: 'Systems Lead & Commander',
        assetId: 'p3-programmer-hero',
        x: 11.4,
        z: 9.8,
        yaw: 0.1,
        routine: 'operate',
        clip: 'Interact',
        waypoints: [
          { x: 11.4, z: 9.8 },
          { x: 6.2, z: 9.8 },
          { x: 11.4, z: 9.8 },
        ],
        targetBuildingId: 'w-central-hub',
        statusText: 'Monitoring Hub Diagnostics',
      },
      {
        id: 'crew-builder-1',
        name: 'Marcus (Lead Builder)',
        role: 'Site Builder',
        assetId: 'p3-worker-builder',
        x: 24.5,
        z: 4.0,
        yaw: -1.4,
        routine: 'haul',
        clip: 'Walk_Carry_Loop',
        carriedItem: 'res_supply_crate',
        waypoints: [
          { x: 25.5, z: 3.5 },
          { x: -10.5, z: -13.0 },
        ],
        homeBuildingId: 'w-storage-1',
        targetBuildingId: 'w-construct-1',
        statusText: 'Hauling Materials to Construction Site',
      },
      {
        id: 'crew-builder-f',
        name: 'Elena (Crew Foreman)',
        role: 'Construction Supervisor',
        assetId: 'p3-worker-builder-female',
        x: -10.2,
        z: -13.2,
        yaw: -2.4,
        routine: 'repair',
        clip: 'Fixing_Kneeling',
        heldTool: 'tool_heavy_wrench',
        waypoints: [
          { x: -10.2, z: -13.2 },
          { x: -15.5, z: -14.2 },
        ],
        targetBuildingId: 'w-construct-1',
        statusText: 'Assembling Steel Framing',
      },
      {
        id: 'crew-tech-1',
        name: 'Devon (Field Tech)',
        role: 'Workshop Technician',
        assetId: 'p3-worker-technician',
        x: -12.6,
        z: 3.4,
        yaw: 3.1,
        routine: 'repair',
        clip: 'TreeChopping_Loop',
        heldTool: 'tool_heavy_wrench',
        waypoints: [
          { x: -12.6, z: 3.4 },
          { x: -16.2, z: 3.8 },
        ],
        targetBuildingId: 'w-workshop-1',
        statusText: 'Servicing Workshop Gantry',
      },
      {
        id: 'crew-chief-1',
        name: 'Arthur (Senior Grid Engineer)',
        role: 'Grid & Substation Lead',
        assetId: 'p3-engineer-chief',
        x: 33.8,
        z: -14.2,
        yaw: 0,
        routine: 'operate',
        clip: 'Interact',
        waypoints: [
          { x: 33.8, z: -14.2 },
          { x: 26.0, z: -13.0 },
        ],
        targetBuildingId: 'w-substation-1',
        statusText: 'Calibrating Substation Bus',
      },
      {
        id: 'crew-robo-f',
        name: 'Nadia (Compute Engineer)',
        role: 'Central Hub AI Tech',
        assetId: 'p3-engineer-female',
        x: 6.4,
        z: 9.2,
        yaw: 3.0,
        routine: 'operate',
        clip: 'Interact',
        waypoints: [
          { x: 6.4, z: 9.2 },
          { x: 2.0, z: 10.0 },
        ],
        targetBuildingId: 'w-central-hub',
        statusText: 'Checking Hub Cooling Fans',
      },
      {
        id: 'crew-mech-1',
        name: 'Rico (Salvage Mechanic)',
        role: 'Garage & Welder Tech',
        assetId: 'p3-mechanic-punk',
        x: -14.8,
        z: 3.6,
        yaw: 2.8,
        routine: 'repair',
        clip: 'Fixing_Kneeling',
        heldTool: 'tool_welder_torch',
        waypoints: [
          { x: -14.8, z: 3.6 },
          { x: -19.5, z: 19.5 },
        ],
        targetBuildingId: 'w-workshop-1',
        statusText: 'Welding Conduit Brackets',
      },
      {
        id: 'crew-medic-f',
        name: 'Claire (Settlement Medic)',
        role: 'Crew Welfare Coordinator',
        assetId: 'p3-medic-female',
        x: 11.5,
        z: 27.6,
        yaw: -0.9,
        routine: 'social',
        clip: 'Idle_Talking_Loop',
        waypoints: [
          { x: 11.5, z: 27.6 },
          { x: 4.5, z: 27.6 },
          { x: 21.5, z: 27.6 },
        ],
        statusText: 'Checking Residential Crew',
      },
      {
        id: 'crew-warden-1',
        name: 'Vance (Convoy Warden)',
        role: 'Highway Security Patrol',
        assetId: 'p3-security-warden',
        x: -44.0,
        z: 14.5,
        yaw: 1.5,
        routine: 'patrol',
        clip: 'Walk_Loop',
        waypoints: [
          { x: -50.0, z: 12.5 },
          { x: -24.0, z: 16.5 },
          { x: 2.0, z: 16.0 },
        ],
        statusText: 'Patrolling Highway Junction',
      },
      {
        id: 'crew-scout-f',
        name: 'Kira (Pathfinder Scout)',
        role: 'Frontier Recon',
        assetId: 'p3-scout-female',
        x: -22.0,
        z: 18.0,
        yaw: -1.6,
        routine: 'patrol',
        clip: 'Jog_Fwd_Loop',
        waypoints: [
          { x: -22.0, z: 18.0 },
          { x: -58.0, z: 12.0 },
          { x: -34.0, z: -2.0 },
        ],
        statusText: 'Scouting Western Highway Spur',
      },
      {
        id: 'crew-op-f',
        name: 'Tessa (Relay Operator)',
        role: 'Plateau Comms Tech',
        assetId: 'p3-operator-female',
        x: -6.0,
        z: -88.5,
        yaw: 3.1,
        routine: 'operate',
        clip: 'Interact',
        waypoints: [
          { x: -6.0, z: -88.5 },
          { x: -16.0, z: -88.0 },
        ],
        targetBuildingId: 'w-north-comms',
        statusText: 'Aligning Plateau Relay Dish',
      },
      {
        id: 'crew-drv-1',
        name: 'Cole (Convoy Driver)',
        role: 'Vehicle Staging Lead',
        assetId: 'p3-logistics-driver',
        x: 21.8,
        z: 8.6,
        yaw: -0.4,
        routine: 'patrol',
        clip: 'Idle_FoldArms_Loop',
        waypoints: [
          { x: 21.8, z: 8.6 },
          { x: 26.5, z: 6.2 },
        ],
        targetBuildingId: 'w-storage-1',
        statusText: 'Coordinating Loading Apron',
      },
      {
        id: 'crew-surv-m',
        name: 'Sam (Civilian Hauler)',
        role: 'Residential Crew',
        assetId: 'p3-survivor-male',
        x: 4.5,
        z: 27.6,
        yaw: 2.8,
        routine: 'sit',
        clip: 'Sitting_Idle_Loop',
        waypoints: [
          { x: 4.5, z: 27.6 },
          { x: 16.0, z: 27.5 },
        ],
        statusText: 'Resting at Shelter Terrace',
      },
      {
        id: 'crew-surv-f',
        name: 'Maya (Systems Apprentice)',
        role: 'Junior Engineer',
        assetId: 'p3-survivor-female',
        x: 3.5,
        z: 21.0,
        yaw: 0.4,
        routine: 'patrol',
        clip: 'Walk_Loop',
        waypoints: [
          { x: 3.5, z: 21.0 },
          { x: 19.5, z: 20.5 },
          { x: 12.0, z: 13.5 },
        ],
        statusText: 'Inspecting Solar Feeders',
      },
      {
        id: 'crew-surv-elder',
        name: 'Walter (Elder Archivist)',
        role: 'Settlement Records',
        assetId: 'p3-survivor-elder',
        x: 16.0,
        z: 27.5,
        yaw: -1.5,
        routine: 'social',
        clip: 'Idle_Talking_Loop',
        waypoints: [
          { x: 16.0, z: 27.5 },
          { x: 24.0, z: 27.5 },
        ],
        statusText: 'Conversing on Terrace',
      },
      {
        id: 'crew-surv-punk-f',
        name: 'Juno (Scrapper)',
        role: 'Resource Runner',
        assetId: 'p3-survivor-punk-female',
        x: 17.5,
        z: 11.2,
        yaw: 1.1,
        routine: 'haul',
        clip: 'Walk_Carry_Loop',
        carriedItem: 'res_timber_bundle',
        waypoints: [
          { x: 26.0, z: 4.5 },
          { x: -14.0, z: 21.5 },
        ],
        homeBuildingId: 'w-storage-1',
        targetBuildingId: 'w-utils-1',
        statusText: 'Hauling Conduit Spares',
      },
      // Eastern Industrial Basin crew
      {
        id: 'east-builder-1',
        name: 'Gabe (East Site Builder)',
        role: 'Industrial Builder',
        assetId: 'p3-worker-builder',
        x: 101.5,
        z: 3.5,
        yaw: -1.0,
        routine: 'haul',
        clip: 'Walk_Carry_Loop',
        carriedItem: 'res_supply_crate',
        waypoints: [
          { x: 114.0, z: 22.0 },
          { x: 96.0, z: 10.5 },
        ],
        targetBuildingId: 'w-ind-construct-1',
        statusText: 'Hauling Industrial Steel',
      },
      {
        id: 'east-tech-1',
        name: 'Omar (Basin Tech)',
        role: 'Grid Operator',
        assetId: 'p3-worker-technician',
        x: 96.0,
        z: -11.8,
        yaw: 0,
        routine: 'operate',
        clip: 'Interact',
        waypoints: [
          { x: 96.0, z: -11.8 },
          { x: 82.0, z: -18.0 },
        ],
        targetBuildingId: 'w-ind-ws-1',
        statusText: 'Running East Grid Diagnostics',
      },
      {
        id: 'east-mech-1',
        name: 'Rex (Basin Welder)',
        role: 'Heavy Maintenance',
        assetId: 'p3-mechanic-punk',
        x: 114.0,
        z: -0.5,
        yaw: 0,
        routine: 'repair',
        clip: 'Fixing_Kneeling',
        heldTool: 'tool_welder_torch',
        waypoints: [
          { x: 114.0, z: -0.5 },
          { x: 96.0, z: -18.5 },
        ],
        targetBuildingId: 'w-ind-ws-2',
        statusText: 'Welding Turbine Piping',
      },
      {
        id: 'east-warden-1',
        name: 'Sora (Basin Escort)',
        role: 'Logistics Watch',
        assetId: 'p3-scout-female',
        x: 88.0,
        z: 10.5,
        yaw: 1.5,
        routine: 'patrol',
        clip: 'Walk_Loop',
        waypoints: [
          { x: 84.0, z: 12.0 },
          { x: 120.0, z: 12.0 },
        ],
        statusText: 'Escorting East Supply Road',
      },
    ];

    seedUnits.forEach((su, idx) => {
      const snapped = this.snapWalkable(su.x, su.z);
      const u: SimUnit = {
        id: su.id,
        name: su.name,
        role: su.role,
        assetId: su.assetId,
        x: snapped.x,
        z: snapped.z,
        yaw: su.yaw,
        vx: 0,
        vz: 0,
        speed: 0,
        maxWalkSpeed: 1.65,
        maxRunSpeed: 3.7,
        isRunning: false,
        path: [],
        clip: su.clip,
        clipPhaseOffset: (idx * 0.43) % 2.4,
        carriedItem: su.carriedItem ?? null,
        heldTool: su.heldTool ?? null,
        routine: su.routine,
        routineStep: 0,
        actionTimer: 0.8 + (idx % 5) * 0.7,
        waypoints: su.waypoints.map((w) => this.snapWalkable(w.x, w.z)),
        homeBuildingId: su.homeBuildingId,
        targetBuildingId: su.targetBuildingId,
        statusText: su.statusText,
        activeVfx: 'none',
      };
      this.units.push(u);
      this.unitMap.set(u.id, u);
    });
  }

  getUnit(id: string): SimUnit | undefined {
    return this.unitMap.get(id);
  }
  getBuilding(id: string): SimBuilding | undefined {
    return this.buildingMap.get(id);
  }
  getVehicle(id: string): SimVehicle | undefined {
    return this.vehicleMap.get(id);
  }
  getProp(id: string): SimPropNode | undefined {
    return this.propMap.get(id);
  }

  /** Player Command: Move selected character or vehicle cleanly along A* path. */
  commandMove(entityId: string, goalX: number, goalZ: number, run = false): boolean {
    const unit = this.unitMap.get(entityId);
    if (unit) {
      const path = this.pathfinder.findPath(unit.x, unit.z, goalX, goalZ, false);
      if (path.length === 0) return false;
      unit.path = path;
      unit.routine = 'player';
      unit.isRunning = run || Math.hypot(goalX - unit.x, goalZ - unit.z) > 16;
      unit.interactTargetId = undefined;
      unit.interactVerb = undefined;
      unit.interactPairUnitId = undefined;
      unit.activeVfx = 'none';
      unit.statusText = unit.isRunning ? 'Running to waypoint' : 'Moving to waypoint';
      return true;
    }

    const veh = this.vehicleMap.get(entityId);
    if (veh) {
      const path = this.pathfinder.findPath(veh.x, veh.z, goalX, goalZ, true);
      if (path.length === 0) return false;
      veh.path = path;
      veh.waitTimer = 0;
      veh.statusText = 'Driving to waypoint';
      return true;
    }
    return false;
  }

  /** Player Command: Send unit to interact with a building (toggle operational, repair, inspect). */
  commandInteractBuilding(unitId: string, buildingId: string): boolean {
    const unit = this.unitMap.get(unitId);
    const b = this.buildingMap.get(buildingId);
    if (!unit || !b) return false;
    const path = this.pathfinder.findPath(unit.x, unit.z, b.accessX, b.accessZ, false);
    unit.path = path.length > 0 ? path : [{ x: b.accessX, z: b.accessZ }];
    unit.routine = 'player';
    unit.isRunning = Math.hypot(b.accessX - unit.x, b.accessZ - unit.z) > 16;
    unit.interactTargetId = b.id;
    unit.interactVerb = b.state === 'constructing' ? 'repair' : 'toggle';
    unit.interactPairUnitId = undefined;
    unit.statusText = `Heading to ${b.name}`;
    return true;
  }

  /** Player Command: Send unit to activate a terminal, gather resource, or toggle field light. */
  commandInteractProp(unitId: string, propId: string): boolean {
    const unit = this.unitMap.get(unitId);
    const prop = this.propMap.get(propId);
    if (!unit || !prop) return false;
    const dest = this.snapWalkable(prop.x, prop.z);
    const path = this.pathfinder.findPath(unit.x, unit.z, dest.x, dest.z, false);
    unit.path = path.length > 0 ? path : [dest];
    unit.routine = 'player';
    unit.isRunning = false;
    unit.interactTargetId = prop.id;
    unit.interactVerb = prop.kind === 'resource' ? 'haul' : 'inspect';
    unit.interactPairUnitId = undefined;
    unit.statusText = prop.kind === 'resource' ? `Collecting ${prop.name}` : `Heading to ${prop.name}`;
    return true;
  }

  /** Player Command: Walk over to greet/converse with another settlement character. */
  commandTalkToUnit(unitId: string, targetUnitId: string): boolean {
    const unit = this.unitMap.get(unitId);
    const other = this.unitMap.get(targetUnitId);
    if (!unit || !other || unit.id === other.id) return false;
    const dest = this.snapWalkable(other.x + 1.1, other.z + 1.1);
    const path = this.pathfinder.findPath(unit.x, unit.z, dest.x, dest.z, false);
    unit.path = path.length > 0 ? path : [dest];
    unit.routine = 'player';
    unit.isRunning = false;
    unit.interactPairUnitId = other.id;
    unit.interactTargetId = undefined;
    unit.interactVerb = 'talk';
    unit.statusText = `Walking to ${other.name}`;
    return true;
  }

  /** Direct Building/Prop Toggle (also callable from UI Inspector). */
  toggleBuildingState(buildingId: string): boolean {
    const b = this.buildingMap.get(buildingId);
    if (!b) return false;
    if (b.state === 'constructing') {
      b.progress = Math.min(1, b.progress + 0.35);
      b.pulseTimer = 2.2;
      b.statusText = b.progress >= 1 ? 'Construction Complete!' : `Assembly ${Math.round(b.progress * 100)}%`;
      if (b.progress >= 1) b.state = 'operational';
    } else {
      b.state = b.state === 'operational' ? 'standby' : 'operational';
      b.pulseTimer = 2.0;
      b.statusText =
        b.state === 'operational'
          ? b.powerKw > 0
            ? `Online (+${b.powerKw} kW)`
            : 'Operational'
          : 'Standby (Paused)';
    }
    this.pendingEvents.push({
      type: 'building_toggled',
      x: b.x,
      z: b.z,
      label: `${b.name}: ${b.statusText}`,
      tick: this.runner.currentTick,
    });
    return true;
  }

  togglePropActive(propId: string): boolean {
    const prop = this.propMap.get(propId);
    if (!prop) return false;
    prop.active = !prop.active;
    prop.pulseTimer = 2.0;
    if (prop.kind === 'tool') {
      prop.statusText = prop.active ? 'Worklight ON' : 'Worklight OFF';
    } else if (prop.kind === 'terminal') {
      prop.statusText = prop.active ? 'Terminal Pulse Triggered' : 'Terminal Low-Power';
    }
    this.pendingEvents.push({
      type: 'terminal_activated',
      x: prop.x,
      z: prop.z,
      label: `${prop.name}: ${prop.statusText}`,
      tick: this.runner.currentTick,
    });
    return true;
  }

  setUnitRoutineMode(unitId: string, routine: UnitRoutineKind): void {
    const u = this.unitMap.get(unitId);
    if (!u) return;
    u.routine = routine;
    u.actionTimer = 0.2;
    u.interactTargetId = undefined;
    u.interactPairUnitId = undefined;
  }

  advanceFrame(frameDeltaSeconds: number): void {
    if (this.paused) return;
    this.runner.advance(frameDeltaSeconds * this.simSpeed, (tick, dt) => {
      this.stepTick(tick, dt);
    });
  }

  private stepTick(tick: number, dt: number): void {
    for (const b of this.buildings) {
      if (b.pulseTimer > 0) b.pulseTimer = Math.max(0, b.pulseTimer - dt);
    }
    for (const p of this.props) {
      if (p.pulseTimer > 0) p.pulseTimer = Math.max(0, p.pulseTimer - dt);
    }
    this.stepVehicles(tick, dt);
    this.stepUnits(tick, dt);
  }

  private stepVehicles(tick: number, dt: number): void {
    for (const v of this.vehicles) {
      if (v.assetId === 'p3-logistics-forklift') {
        v.forkCyclePhase = (v.forkCyclePhase + dt * (v.isForkRaising ? 0.35 : -0.35) + 1) % 1;
      }

      if (v.path.length === 0) {
        v.speed = Math.max(0, v.speed - 4.0 * dt);
        v.steerAngle *= 0.85;
        if (v.waypoints.length > 0) {
          if (v.waitTimer > 0) {
            v.waitTimer -= dt;
            continue;
          }
          // Toggle cargo at first/middle stop cleanly for believable load/unload
          if (v.assetId !== 'p3-utility-cart') {
            v.cargoLoaded = v.waypointIndex % 2 === 0;
            v.isForkRaising = v.cargoLoaded;
            if (v.cargoLoaded) {
              v.statusText = 'Loaded — En Route';
            } else {
              v.statusText = 'Delivered Cargo — Returning';
              this.storedResources += 1;
            }
          }
          v.waypointIndex = (v.waypointIndex + 1) % v.waypoints.length;
          const nextWp = v.waypoints[v.waypointIndex];
          const path = this.pathfinder.findPath(v.x, v.z, nextWp.x, nextWp.z, true);
          v.path = path.length > 0 ? path : [nextWp];
        }
        continue;
      }

      const target = v.path[0];
      const dx = target.x - v.x;
      const dz = target.z - v.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.7) {
        v.path.shift();
        if (v.path.length === 0) {
          v.waitTimer = 2.6;
          if (v.waypoints.length === 0) {
            this.pendingEvents.push({
              type: 'unit_arrived',
              x: v.x,
              z: v.z,
              label: `${v.name} arrived`,
              tick,
            });
          }
        }
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz);
      const yawErr = normalizeAngle(desiredYaw - v.yaw);
      v.steerAngle = Math.max(-0.52, Math.min(0.52, yawErr));
      const maxTurn = (v.assetId === 'p3-utility-truck' ? 2.1 : 2.6) * dt;
      v.yaw = approachAngle(v.yaw, desiredYaw, maxTurn);

      const turnSlowdown = Math.max(0.4, 1 - Math.abs(yawErr) * 0.45);
      const desiredSpeed = v.maxSpeed * turnSlowdown;
      v.speed = v.speed + (desiredSpeed - v.speed) * Math.min(1, dt * 3.5);
      v.x += Math.sin(v.yaw) * v.speed * dt;
      v.z += Math.cos(v.yaw) * v.speed * dt;
      v.wheelSpin += (v.speed * dt) / 0.42;
    }
  }

  private stepUnits(tick: number, dt: number): void {
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.actionTimer > 0) u.actionTimer = Math.max(0, u.actionTimer - dt);

      if (u.path.length > 0) {
        const target = u.path[0];
        let dx = target.x - u.x;
        let dz = target.z - u.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.45) {
          u.path.shift();
          if (u.path.length === 0) {
            this.onUnitReachedDestination(u, tick);
          }
          continue;
        }

        // Local soft separation from nearby units so agents steer naturally past one another
        let sepX = 0;
        let sepZ = 0;
        for (let j = 0; j < this.units.length; j++) {
          if (i === j) continue;
          const other = this.units[j];
          const ox = u.x - other.x;
          const oz = u.z - other.z;
          const d2 = ox * ox + oz * oz;
          if (d2 > 0.001 && d2 < 1.15 * 1.15) {
            const d = Math.sqrt(d2);
            const push = (1.15 - d) * 0.7;
            sepX += (ox / d) * push;
            sepZ += (oz / d) * push;
          }
        }

        dx = dx / dist + sepX;
        dz = dz / dist + sepZ;
        const desiredYaw = Math.atan2(dx, dz);
        const yawDiff = Math.abs(normalizeAngle(desiredYaw - u.yaw));
        u.yaw = approachAngle(u.yaw, desiredYaw, 4.6 * dt);

        const targetMax = u.isRunning ? u.maxRunSpeed : u.maxWalkSpeed;
        const turnFactor = yawDiff > 1.2 ? 0.45 : 1.0;
        const desiredSpeed = targetMax * turnFactor;
        u.speed = u.speed + (desiredSpeed - u.speed) * Math.min(1, dt * 8.0);
        u.vx = Math.sin(u.yaw) * u.speed;
        u.vz = Math.cos(u.yaw) * u.speed;
        u.x += u.vx * dt;
        u.z += u.vz * dt;

        u.clip = u.carriedItem ? 'Walk_Carry_Loop' : u.isRunning ? 'Jog_Fwd_Loop' : 'Walk_Loop';
        u.activeVfx = 'dust';
        continue;
      }

      // Stationary behavior / autonomous loop scheduling
      u.speed = Math.max(0, u.speed - 6.0 * dt);
      u.vx = 0;
      u.vz = 0;
      u.activeVfx = 'none';

      if (u.routine === 'player') {
        if (u.actionTimer <= 0) {
          u.clip = u.id === 'hero-1' ? 'Idle_FoldArms_Loop' : 'Idle_Loop';
          u.statusText = 'Standing Ready';
        }
        continue;
      }

      if (u.actionTimer > 0) {
        if (u.clip === 'Fixing_Kneeling' || u.clip === 'TreeChopping_Loop') {
          u.activeVfx = 'sparks';
        } else if (u.clip === 'Interact') {
          u.activeVfx = 'hologram';
        }
        continue;
      }

      this.advanceAutonomousRoutine(u, tick);
    }
  }

  private onUnitReachedDestination(u: SimUnit, tick: number): void {
    u.speed = 0;
    u.vx = 0;
    u.vz = 0;
    u.activeVfx = 'none';

    if (u.interactPairUnitId) {
      const other = this.unitMap.get(u.interactPairUnitId);
      if (other) {
        u.yaw = Math.atan2(other.x - u.x, other.z - u.z);
        other.yaw = Math.atan2(u.x - other.x, u.z - other.z);
        u.clip = 'Idle_Talking_Loop';
        other.clip = 'Idle_Talking_Loop';
        u.actionTimer = 4.0;
        other.actionTimer = 4.0;
        u.statusText = `Talking with ${other.name}`;
        other.statusText = `Talking with ${u.name}`;
        this.pendingEvents.push({
          type: 'unit_greeted',
          x: u.x,
          z: u.z,
          label: `${u.name} ↔ ${other.name}`,
          tick,
        });
      }
      u.interactPairUnitId = undefined;
      return;
    }

    if (u.interactTargetId) {
      const b = this.buildingMap.get(u.interactTargetId);
      if (b) {
        u.yaw = Math.atan2(b.x - u.x, b.z - u.z);
        u.clip = u.interactVerb === 'repair' ? 'Fixing_Kneeling' : 'Interact';
        u.actionTimer = 2.6;
        u.activeVfx = u.interactVerb === 'repair' ? 'sparks' : 'hologram';
        this.toggleBuildingState(b.id);
        u.statusText = `${b.name}: ${b.statusText}`;
        u.interactTargetId = undefined;
        return;
      }

      const prop = this.propMap.get(u.interactTargetId);
      if (prop) {
        u.yaw = Math.atan2(prop.x - u.x, prop.z - u.z);
        if (prop.kind === 'resource') {
          u.clip = 'PickUp_Table';
          u.actionTimer = 1.2;
          u.carriedItem = prop.subnodeName ?? 'res_supply_crate';
          if (prop.quantity > 1) prop.quantity -= 1;
          prop.pulseTimer = 1.6;
          u.statusText = `Carrying ${prop.name}`;
        } else {
          u.clip = 'Interact';
          u.actionTimer = 2.2;
          u.activeVfx = 'hologram';
          this.togglePropActive(prop.id);
          u.statusText = `Operating ${prop.name}`;
        }
        u.interactTargetId = undefined;
        return;
      }
    }

    if (u.routine === 'player') {
      u.clip = 'Idle_Loop';
      u.actionTimer = 2.5;
      u.statusText = 'At Waypoint';
      this.pendingEvents.push({
        type: 'unit_arrived',
        x: u.x,
        z: u.z,
        label: `${u.name} reached destination`,
        tick,
      });
    } else {
      // Autonomous arrival: play contextual station clip cleanly!
      if (u.routine === 'haul') {
        if (!u.carriedItem) {
          u.clip = 'PickUp_Table';
          u.actionTimer = 1.0;
          u.carriedItem = 'res_supply_crate';
        } else {
          u.clip = 'PickUp_Table';
          u.actionTimer = 1.1;
          u.carriedItem = null;
          this.storedResources += 1;
          this.pendingEvents.push({
            type: 'resource_delivered',
            x: u.x,
            z: u.z,
            label: `${u.name} delivered supplies`,
            tick,
          });
        }
      } else if (u.routine === 'repair') {
        u.clip = u.heldTool === 'tool_heavy_wrench' ? 'TreeChopping_Loop' : 'Fixing_Kneeling';
        u.actionTimer = 5.0;
        u.activeVfx = 'sparks';
      } else if (u.routine === 'operate') {
        u.clip = 'Interact';
        u.actionTimer = 4.5;
        u.activeVfx = 'hologram';
      } else if (u.routine === 'sit') {
        u.clip = 'Sitting_Idle_Loop';
        u.actionTimer = 6.5;
      } else if (u.routine === 'social') {
        u.clip = 'Idle_Talking_Loop';
        u.actionTimer = 4.5;
      } else {
        u.clip = u.routineStep % 2 === 0 ? 'Idle_FoldArms_Loop' : 'Idle_Loop';
        u.actionTimer = 3.0;
      }
    }
  }

  private advanceAutonomousRoutine(u: SimUnit, tick: number): void {
    void tick;
    if (u.waypoints.length === 0) {
      u.clip = u.routine === 'sit' ? 'Sitting_Idle_Loop' : 'Idle_Loop';
      u.actionTimer = 3.0;
      return;
    }
    u.routineStep = (u.routineStep + 1) % u.waypoints.length;
    const next = u.waypoints[u.routineStep];
    const dist = Math.hypot(next.x - u.x, next.z - u.z);
    if (dist < 0.7) {
      u.actionTimer = 4.0;
      u.clip =
        u.routine === 'repair'
          ? 'Fixing_Kneeling'
          : u.routine === 'operate'
            ? 'Interact'
            : 'Idle_FoldArms_Loop';
      return;
    }
    const path = this.pathfinder.findPath(u.x, u.z, next.x, next.z, false);
    u.path = path.length > 0 ? path : [next];
    u.isRunning = u.routine === 'patrol' && dist > 22;
  }

  drainEvents(): SimWorldEvent[] {
    if (this.pendingEvents.length === 0) return [];
    const out = [...this.pendingEvents];
    this.pendingEvents.length = 0;
    return out;
  }

  getSnapshot(): LivingWorldSnapshot {
    let totalPowerProducedKw = 0;
    let totalPowerConsumedKw = 0;
    for (const b of this.buildings) {
      if (b.state !== 'operational') continue;
      if (b.powerKw > 0) totalPowerProducedKw += b.powerKw;
      else if (b.powerKw < 0) totalPowerConsumedKw += Math.abs(b.powerKw);
    }
    let activeTasks = 0;
    for (const u of this.units) {
      if (u.path.length > 0 || u.clip !== 'Idle_Loop') activeTasks += 1;
    }
    return {
      tick: this.runner.currentTick,
      paused: this.paused,
      totalPowerProducedKw,
      totalPowerConsumedKw,
      storedResources: this.storedResources,
      activeTasks,
    };
  }
}
