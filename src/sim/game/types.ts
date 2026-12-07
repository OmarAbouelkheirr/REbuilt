import type { CharacterClipName } from '../sandboxWorld';

export type GameRegionId =
  | 'central-valley'
  | 'industrial-basin'
  | 'north-plateau'
  | 'old-city'
  | 'south-frontier'
  | 'dry-gorge'
  | 'highlands';

export type ResourceKind = 'scrap' | 'timber' | 'stone' | 'electronics' | 'food';

export interface ResourcePool {
  scrap: number;
  timber: number;
  stone: number;
  electronics: number;
  food: number;
}

export type BuildingBlueprintId =
  | 'central-hub'
  | 'power-generator'
  | 'solar-array'
  | 'substation'
  | 'water-station'
  | 'storage-warehouse'
  | 'maintenance-workshop'
  | 'residential-shelter'
  | 'farm'
  | 'granary'
  | 'communication-tower';

export type BuildingRuntimeState =
  | 'dormant'
  | 'constructing'
  | 'operational'
  | 'unpowered'
  | 'damaged';

export type GamePhase = 1 | 2 | 3 | 4; // 4 = Victory / Broadcast Active

export interface WorldQueryAdapter {
  sampleHeight: (x: number, z: number) => number;
  sampleSlope: (x: number, z: number) => number;
  classifyRegion: (x: number, z: number) => GameRegionId;
  sampleHighwayDistance: (x: number, z: number) => number;
  sampleTrailDistance: (x: number, z: number) => number;
  sampleGorgeDistance: (x: number, z: number) => number;
  isPropBlocked: (x: number, z: number) => boolean;
  playableHalf: number;
}

export interface BuildingBlueprint {
  id: BuildingBlueprintId;
  name: string;
  shortName: string;
  role: string;
  csConcept: string;
  description: string;
  unlockedAtPhase: 1 | 2 | 3;
  buildableByPlayer: boolean;
  width: number; // meters (multiple of 4m)
  depth: number; // meters (multiple of 4m)
  cost: ResourcePool;
  buildWorkSeconds: number;
  powerKw: number; // positive = generates, negative = consumes
  powerRadius: number;
  waterSupply: number; // positive = produces, negative = consumes
  waterRadius: number;
  storageBonus: number;
  foodStorageBonus?: number;
  housingSlots: number;
  modelUrl: string;
  constructionUrl: string;
  requiresPlateau?: boolean;
}

export interface PlacementValidation {
  valid: boolean;
  connectedToGrid: boolean;
  connectedToWater: boolean;
  region: GameRegionId;
  elevation: number;
  slope: number;
  reasons: string[];
  terrainBonuses: string[];
  blockingHarvestIds?: string[];
}

export type FarmStage = 'planted' | 'growing' | 'ready';

export interface GameBuilding {
  id: string;
  blueprintId: BuildingBlueprintId;
  name: string;
  x: number;
  z: number;
  rotYDeg: number;
  padW: number;
  padD: number;
  accessX: number;
  accessZ: number;
  region: GameRegionId;
  elevation: number;
  state: BuildingRuntimeState;
  buildProgress: number; // 0..1
  integrity: number; // 0..100
  powered: boolean;
  watered: boolean;
  effectivePowerKw: number;
  effectiveWater: number;
  synergyTags: string[];
  statusReason: string;
  pulseTimer: number;
  farmStage?: FarmStage;
  farmProgress?: number; // 0..1
}

export type SalvageNodeCategory = 'cache' | 'tree' | 'rock' | 'scrap-pile';

export type TreeGrowthStage = 'stump' | 'sapling' | 'young' | 'mature' | 'cleared';

export interface WorldNatureSeed {
  id: string;
  placementKey: string;
  category: 'tree' | 'rock';
  kit: 'natureTrees' | 'natureRocks' | 'rocks';
  part: string;
  x: number;
  z: number;
  rotYDeg: number;
  scale: number;
}

export type ScrapPileSize = 'small' | 'medium' | 'large';

export interface SalvageNode {
  id: string;
  name: string;
  kind: ResourceKind;
  nodeCategory: SalvageNodeCategory;
  scrapSize?: ScrapPileSize;
  region: GameRegionId;
  x: number;
  z: number;
  rotYDeg: number;
  subnodeName: string;
  modelKit?: 'resource' | 'natureTrees' | 'natureRocks' | 'rocks';
  scale?: number;
  footprintRadius?: number;
  placementKey?: string;
  amount: number;
  maxAmount: number;
  storyNote: string;
  pulseTimer: number;
  harvestProgress: number; // 0..1 while being harvested
  hitPulse: number; // 0..1 shake pulse when chopped/mined
  growthStage?: TreeGrowthStage;
  regrowProgress?: number; // 0..1 within current tree stage
  spawnPopProgress?: number; // 0..1 pop-in animation
}

export type GameUnitTask =
  | 'idle'
  | 'move'
  | 'boot-hub'
  | 'construct'
  | 'repair'
  | 'salvage'
  | 'harvest-farm'
  | 'return-cargo'
  | 'fabricate';

export interface GameUnit {
  id: string;
  name: string;
  role: string;
  assetId: string;
  isHero: boolean;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  isRunning: boolean;
  path: Array<{ x: number; z: number }>;
  clip: CharacterClipName;
  clipPhaseOffset: number;
  carriedKind: ResourceKind | null;
  carriedAmount: number;
  bonusCarriedKind?: ResourceKind | null;
  bonusCarriedAmount?: number;
  heldTool: string | null;
  task: GameUnitTask;
  targetBuildingId: string | null;
  targetNodeId: string | null;
  actionTimer: number;
  actionTicks: number;
  autoAssign: boolean;
  statusText: string;
}

export interface GameVehicle {
  id: string;
  name: string;
  assetId: 'p3-utility-truck' | 'p3-logistics-forklift';
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  steerAngle: number;
  wheelSpin: number;
  path: Array<{ x: number; z: number }>;
  fromBuildingId: string;
  toBuildingId: string;
  cargoLoaded: boolean;
  waitTimer: number;
  statusText: string;
}

export interface NetworkLink {
  id: string;
  kind: 'power' | 'water' | 'comms';
  fromId: string;
  toId: string;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  active: boolean;
  overloaded: boolean;
}

export interface PhaseObjectiveItem {
  id: string;
  label: string;
  done: boolean;
  progressText: string;
}

export interface GameToast {
  id: string;
  tick: number;
  tone: 'info' | 'success' | 'warn' | 'danger';
  title: string;
  detail: string;
}

export interface ArchitectureMetrics {
  modularityScore: number; // 0..100
  redundancyState: 'none' | 'spof' | 'redundant';
  activePowerSources: number;
  cacheHitRatio: number; // 0..100
  regionsConnected: GameRegionId[];
  districtCount: number;
}

export interface GameSnapshot {
  tick: number;
  elapsedSeconds: number;
  paused: boolean;
  simSpeed: 1 | 2 | 3;
  phase: GamePhase;
  phaseTitle: string;
  phaseSubtitle: string;
  objectives: PhaseObjectiveItem[];
  resources: ResourcePool;
  storageCapacity: number;
  totalStored: number;
  foodCapacity: number;
  foodProducedPerMin: number;
  foodConsumedPerMin: number;
  foodWasted: number;
  isHungry: boolean;
  starvationWorkersLeft: number;
  powerProducedKw: number;
  powerConsumedKw: number;
  waterProduced: number;
  waterConsumed: number;
  crewCount: number;
  housingCapacity: number;
  morale: number; // 0..100
  surgeState: 'calm' | 'warning' | 'active';
  surgeCountdownSeconds: number;
  surgesSurvived: number;
  blackoutCount: number;
  metrics: ArchitectureMetrics;
  broadcastReady: boolean;
}
