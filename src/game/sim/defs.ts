import type { ResourceKind } from '../../script';

/** Model keys resolved to GLB URLs by the render layer (src/game/content/assets.ts). */
export type BuildingModel =
  'hub' | 'generator' | 'warehouse' | 'shelter' | 'water' | 'workshop' | 'solar' | 'substation' | 'comms';

export type BuildingType =
  | 'hub'
  | 'generator'
  | 'warehouse'
  | 'shelter'
  | 'water'
  | 'farm'
  | 'workshop'
  | 'solar'
  | 'substation'
  | 'comms'
  | 'lamp'
  | 'garage';

export interface BuildingDef {
  type: BuildingType;
  label: string;
  /** Script name stem: the first is "warehouse", the next "warehouse 2". */
  scriptName: string;
  model: BuildingModel;
  /** Footprint in metres before rotation. */
  padW: number;
  padD: number;
  /** Materials to construct. */
  cost: number;
  /** Builder-seconds of work at morale 1.0. */
  buildSeconds: number;
  /** Positive = consumes kW, negative = produces kW. */
  powerKw: number;
  /** Total storage capacity across all resources (0 = not a store). */
  storage: number;
  /** Settlers housed. */
  housing: number;
  /** Settler job slots. */
  jobs: number;
  /** Shown in the build menu. */
  buildable: boolean;
  /** Short description for the build menu. */
  blurb: string;
  /** Library entry required before it appears in the build menu. */
  requires?: string;
  /** Operational powered building this building depends on to produce. */
  dependsOn?: BuildingType;
  /** True when the player can write REBOOT Script code for this building. */
  programmable?: boolean;
  /** Clear Input -> Process -> Output -> Route summary shown in Build Menu, Inspector & Terminal. */
  io: {
    inputs: string;
    process: string;
    outputs: string;
    routeTo: string;
  };
}

/**
 * Balancing values follow docs/production/NARRATIVE_AND_CONTENT.md: small / medium / large
 * construction costs of 6 / 12 / 20 Materials; generator 60 kW; Hub 10 kW.
 */
export const BUILDING_DEFS: Record<BuildingType, BuildingDef> = {
  hub: {
    type: 'hub',
    label: 'Central Hub',
    scriptName: 'hub',
    model: 'hub',
    padW: 16,
    padD: 16,
    cost: 0,
    buildSeconds: 0,
    powerKw: 10,
    storage: 80,
    housing: 0,
    jobs: 0,
    buildable: false,
    blurb: 'The settlement core. Stores resources and runs HUB.',
    io: {
      inputs: '10 kW Power · Resources',
      process: 'Store & coordinate',
      outputs: '80 Storage · HUB AI',
      routeTo: 'Builders & Haulers',
    },
  },
  generator: {
    type: 'generator',
    label: 'Generator',
    scriptName: 'generator',
    model: 'generator',
    padW: 8,
    padD: 8,
    cost: 20,
    buildSeconds: 60,
    powerKw: -60,
    storage: 0,
    housing: 0,
    jobs: 0,
    buildable: false,
    blurb: 'Heavy main power plant (60 kW). Only one exists in the valley — expand power with Solar Arrays.',
    io: {
      inputs: 'Logic Startup',
      process: 'Main generation',
      outputs: '60 kW Power',
      routeTo: 'Camp Power Grid',
    },
  },
  shelter: {
    type: 'shelter',
    label: 'Shelter',
    scriptName: 'shelter',
    model: 'shelter',
    padW: 8,
    padD: 4,
    cost: 14,
    buildSeconds: 26,
    powerKw: 8,
    storage: 0,
    housing: 3,
    jobs: 0,
    buildable: true,
    blurb: 'Houses 3 newcomers (+Food & 8 kW power use). Some newcomers are workers, others are residents.',
    requires: 'bp-shelter',
    io: {
      inputs: '8 kW Power · Food',
      process: 'Housing',
      outputs: '+3 Beds (60% Workers)',
      routeTo: 'Camp Workforce',
    },
  },
  warehouse: {
    type: 'warehouse',
    label: 'Warehouse',
    scriptName: 'warehouse',
    model: 'warehouse',
    padW: 12,
    padD: 8,
    cost: 24,
    buildSeconds: 42,
    powerKw: 6,
    storage: 240,
    housing: 0,
    jobs: 0,
    buildable: true,
    programmable: true,
    blurb: 'Adds 240 storage when the Central Hub fills up. A high-capacity drop-off point for haulers.',
    requires: 'bp-warehouse',
    io: {
      inputs: '6 kW Power · Cargo',
      process: 'Bulk storage',
      outputs: '+240 Storage Buffer',
      routeTo: 'Builders & Haulers',
    },
  },
  water: {
    type: 'water',
    label: 'Water Pump',
    scriptName: 'water pump',
    model: 'water',
    padW: 8,
    padD: 8,
    cost: 18,
    buildSeconds: 24,
    powerKw: 8,
    storage: 0,
    housing: 0,
    jobs: 1,
    buildable: true,
    programmable: true,
    blurb: 'Pumps clean water across the camp. Required by Hydro Farms to grow Food.',
    requires: 'bp-water',
    io: {
      inputs: '8 kW Power · 1 Worker',
      process: 'Pump water',
      outputs: 'Clean Water Supply',
      routeTo: 'Hydro Farms',
    },
  },
  farm: {
    type: 'farm',
    label: 'Hydro Farm',
    scriptName: 'farm',
    model: 'shelter',
    padW: 8,
    padD: 6,
    cost: 16,
    buildSeconds: 24,
    powerKw: 8,
    storage: 0,
    housing: 0,
    jobs: 2,
    buildable: true,
    programmable: true,
    blurb: 'Greenhouse that grows Food for settlers. Depends on a powered Water Pump (Power → Water → Food).',
    requires: 'bp-farm',
    dependsOn: 'water',
    io: {
      inputs: '8 kW · Water · Workers',
      process: 'Grow crops',
      outputs: 'Food (≈30 per worker per day)',
      routeTo: 'Hub / Warehouse',
    },
  },
  solar: {
    type: 'solar',
    label: 'Solar Array',
    scriptName: 'solar array',
    model: 'solar',
    padW: 8,
    padD: 4,
    cost: 20,
    buildSeconds: 32,
    powerKw: -25,
    storage: 0,
    housing: 0,
    jobs: 0,
    buildable: true,
    blurb: 'Daytime expansion power (+25 kW, 0 kW at night). Pair with a Battery Bank to store daytime surplus.',
    requires: 'bp-solar',
    io: { inputs: 'Sunlight (06:00–18:00)', process: 'Photovoltaic', outputs: '+25 kW Day Power', routeTo: 'Grid & Batteries' },
  },
  substation: {
    type: 'substation',
    label: 'Battery Bank',
    scriptName: 'battery bank',
    model: 'substation',
    padW: 8,
    padD: 8,
    cost: 22,
    buildSeconds: 32,
    powerKw: 0,
    storage: 0,
    housing: 0,
    jobs: 0,
    buildable: true,
    blurb: 'Stores 200 kWh of daytime solar surplus and discharges up to 30 kW automatically at night.',
    requires: 'bp-solar',
    io: { inputs: 'Daytime Surplus kW', process: 'Store energy', outputs: '200 kWh · 30 kW Night', routeTo: 'Camp Power Grid' },
  },
  workshop: {
    type: 'workshop',
    label: 'Workshop',
    scriptName: 'workshop',
    model: 'workshop',
    padW: 10,
    padD: 8,
    cost: 28,
    buildSeconds: 50,
    powerKw: 15,
    storage: 0,
    housing: 0,
    jobs: 2,
    buildable: true,
    programmable: true,
    blurb: 'Crafts Repair Kits from Materials (2 Materials → 1 Repair Kit). Needed for machine repairs.',
    requires: 'bp-workshop',
    io: {
      inputs: '15 kW · 2 Materials · Workers',
      process: 'Craft kits',
      outputs: '1 Repair Kit',
      routeTo: 'Hub / Warehouse',
    },
  },
  comms: {
    type: 'comms',
    label: 'Comm Tower',
    scriptName: 'comm tower',
    model: 'comms',
    padW: 4,
    padD: 4,
    cost: 24,
    buildSeconds: 38,
    powerKw: 12,
    storage: 0,
    housing: 0,
    jobs: 0,
    buildable: true,
    blurb: 'Broadcasts radio messages between machines ("send" and "when message").',
    requires: 'bp-comms',
    io: {
      inputs: '12 kW Power',
      process: 'Radio relay',
      outputs: 'Machine Messages',
      routeTo: 'All Haulers',
    },
  },
  lamp: {
    type: 'lamp',
    label: 'Floodlight',
    scriptName: 'floodlight',
    model: 'comms',
    padW: 3,
    padD: 3,
    cost: 6,
    buildSeconds: 10,
    powerKw: 6,
    storage: 0,
    housing: 0,
    jobs: 0,
    buildable: true,
    programmable: true,
    blurb: 'Tall industrial floodlight tower. Lights nearby buildings at night so workers keep full speed (program with turn on / turn off).',
    io: {
      inputs: '6 kW Power (when ON)',
      process: 'Night lighting',
      outputs: 'Full Night Work Speed',
      routeTo: 'Nearby Buildings (22m)',
    },
  },
  garage: {
    type: 'garage',
    label: 'Garage',
    scriptName: 'garage',
    model: 'workshop',
    padW: 10,
    padD: 8,
    cost: 28,
    buildSeconds: 36,
    powerKw: 12,
    storage: 0,
    housing: 0,
    jobs: 1,
    buildable: true,
    blurb: 'Staffed by a Mechanic to upgrade your Scout Buggy (Turbo Engine, Expanded Trunk, Long-Range Scanner).',
    requires: 'bp-garage',
    io: {
      inputs: '12 kW Power · 1 Mechanic',
      process: 'Vehicle Tuning',
      outputs: 'Scout Buggy Upgrades',
      routeTo: 'Scout Buggy',
    },
  },
};

export const PROFESSION_META = {
  worker: { label: 'Worker', emoji: '👷', roleDesc: 'Carries goods between buildings & gathers scrap' },
  engineer: { label: 'Engineer', emoji: '🔧', roleDesc: 'Builds sites, crafts in Workshop & repairs' },
  farmer: { label: 'Farmer', emoji: '🌾', roleDesc: 'Operates Hydro Farm & Water Pump' },
  scout: { label: 'Scout', emoji: '🧭', roleDesc: 'Explores the dark valley when you give orders' },
  mechanic: { label: 'Mechanic', emoji: '🔩', roleDesc: 'Runs Garage & Rover upgrades (Ch 11+)' },
} as const;

/** Tool part (from the tools kit) each profession holds, so the job reads at a glance. */
export const PROFESSION_TOOL: Record<keyof typeof PROFESSION_META, string | null> = {
  worker: null,
  engineer: 'tool_heavy_wrench',
  farmer: 'tool_shovel',
  scout: 'tool_floodlight',
  mechanic: 'tool_welder_torch',
};

export const BUILDING_PROFESSION: Partial<Record<BuildingType, 'engineer' | 'farmer' | 'mechanic'>> = {
  water: 'farmer',
  farm: 'farmer',
  workshop: 'engineer',
  garage: 'mechanic',
};

export const RESOURCE_LABEL: Record<ResourceKind, string> = {
  materials: 'Materials',
  supplies: 'Food',
  repairKits: 'Repair Kits',
};

/** One emoji per resource, for labels over people and buildings. */
export const RESOURCE_EMOJI: Record<ResourceKind, string> = {
  materials: '🧱',
  supplies: '🍲',
  repairKits: '🧰',
};

export const RESOURCES: ResourceKind[] = ['materials', 'supplies', 'repairKits'];

export const BALANCE = {
  /** Real seconds per economy production/consumption cycle (keeps food/crafting responsive). */
  daySeconds: 480,
  /** Real seconds per full Day/Night clock & lighting cycle (30 min at 1x = 15 min day + 15 min night). */
  dayNightSeconds: 1800,
  haulerCapacity: 4,
  haulerSpeed: 5.5,
  heroSpeed: 4.6,
  heroCapacity: 3,
  /** Personal Scout SUV driving speed & trunk capacity (faster exploration, smaller than automated haulers). */
  roverSpeed: 11.2,
  roverCapacity: 6,
  settlerSpeed: 2.4,
  settlerCapacity: 1,
  pickUpSeconds: 0.8,
  dropSeconds: 0.6,
  heroGatherSeconds: 1.6,
  /** From Chapter 5 the hero salvages slower than a Worker (a full load of 3 takes this long), so the crew matters. */
  heroGatherSecondsLate: 12,
  scoutVehicleCost: { materials: 30, repairKits: 4 },
  /** Seconds the hero works to fix a damaged building. */
  fixSeconds: 3,
  /** Units a settler eats per day. */
  supplyPerSettlerPerDay: 6,
  /** Food produced per worker per day at a Hydro Farm (lowered from 30 -> 13 for realistic multi-farm scaling). */
  waterSuppliesPerWorkerPerDay: 13,
  workshopKitsPerWorkerPerDay: 2,
  /** Water capacity network (L): pump base (unmanned) + bonus when staffed, and demand per farm/settler. */
  waterPumpBaseCapacity: 8,
  waterPumpWorkerBonus: 12,
  waterDemandPerFarm: 8,
  waterDemandPerSettler: 1,
  /** Solar day/night cycle: 100% output 06:00-18:00, 0% at night (covered by Generator & Battery Banks). */
  solarDayStartHour: 6,
  solarDayEndHour: 18,
  solarNightFactor: 0,
  /** Battery Bank (substation) energy storage & charge/discharge rate. */
  batteryCapacityPerBank: 200,
  batteryRateKwPerBank: 30,
  /** Input/output buffer capacity on Farms & Workshops (enabled from Chapter 5+). */
  bufferCapacity: 14,
  logisticsFromChapter: 4,
  /** Building code can start one extra batch, then waits this long. */
  craftCooldownSeconds: 20,
  /** Interaction reach (m) from an object's access point. */
  reach: 4.5,
} as const;
