import type { GameRegionId, ResourceKind } from './types';

export interface RegionMeta {
  id: GameRegionId;
  name: string;
  tagline: string;
  centerX: number;
  centerZ: number;
  modifiers: string[];
}

export const REGION_METADATA: Record<GameRegionId, RegionMeta> = {
  'central-valley': {
    id: 'central-valley',
    name: 'Central Valley',
    tagline: 'Safe Meadow · Base Camp',
    centerX: 8,
    centerZ: 6,
    modifiers: ['Sheltered (-30% storm damage)', 'Flat open grass'],
  },
  'old-city': {
    id: 'old-city',
    name: 'Old Town Ruins',
    tagline: 'Broken City Blocks',
    centerX: -112,
    centerZ: 4,
    modifiers: ['Lots of Electronics', 'Fast paved road'],
  },
  'industrial-basin': {
    id: 'industrial-basin',
    name: 'Factory Yard',
    tagline: 'Old Quarry & Sheds',
    centerX: 108,
    centerZ: 8,
    modifiers: ['+25% Workshop speed', 'Rich metal and rock'],
  },
  'dry-gorge': {
    id: 'dry-gorge',
    name: 'Dry Gorge',
    tagline: 'Deep Trench & River Crossing',
    centerX: -8,
    centerZ: 82,
    modifiers: ['+50% Water near rim', 'Cannot build inside trench'],
  },
  'south-frontier': {
    id: 'south-frontier',
    name: 'South Woods',
    tagline: 'Sunny Pines & Open Fields',
    centerX: 14,
    centerZ: 132,
    modifiers: ['+15% Solar power', 'Fast tree growth'],
  },
  'north-plateau': {
    id: 'north-plateau',
    name: 'North Hilltop',
    tagline: 'High Ridge · Best Signal',
    centerX: -6,
    centerZ: -98,
    modifiers: ['+40% Solar power', 'Only spot for Radio Tower', 'Windier storms'],
  },
  highlands: {
    id: 'highlands',
    name: 'Outer Hills',
    tagline: 'Steep Rocky Edges',
    centerX: 0,
    centerZ: 0,
    modifiers: ['Too steep for buildings'],
  },
};

export interface InitialSalvageSpec {
  id: string;
  name: string;
  kind: ResourceKind;
  x: number;
  z: number;
  rotYDeg: number;
  subnodeName: string;
  amount: number;
  storyNote: string;
}

export const INITIAL_SALVAGE_NODES: InitialSalvageSpec[] = [
  // === CENTRAL VALLEY (Immediate Cold-Start Caches) ===
  {
    id: 'node-central-scrap-1',
    name: 'Plaza Scrap Heap',
    kind: 'scrap',
    x: 24,
    z: 6,
    rotYDeg: 18,
    subnodeName: 'res_scrap_metal',
    amount: 34,
    storyNote: 'Collapsed depot plating beside the Hub apron.',
  },
  {
    id: 'node-central-timber-1',
    name: 'Stacked Wood Beams',
    kind: 'timber',
    x: -12,
    z: 14,
    rotYDeg: -24,
    subnodeName: 'res_timber_bundle',
    amount: 30,
    storyNote: 'Cut wood stacked cleanly beside the camp road.',
  },
  {
    id: 'node-central-elec-1',
    name: 'Hub Parts Box',
    kind: 'electronics',
    x: 22,
    z: -12,
    rotYDeg: 35,
    subnodeName: 'res_electronics_pcb',
    amount: 8,
    storyNote: 'Sealed circuit boards left near the Main Hub.',
  },
  {
    id: 'node-central-timber-2',
    name: 'North Woods Lumber',
    kind: 'timber',
    x: -26,
    z: -16,
    rotYDeg: 52,
    subnodeName: 'res_timber_bundle',
    amount: 26,
    storyNote: 'Fallen logs gathered along the northern edge of the field.',
  },
  {
    id: 'node-central-scrap-2',
    name: 'Roadside Flatbed Wreck',
    kind: 'scrap',
    x: -44,
    z: 14,
    rotYDeg: -14,
    subnodeName: 'res_steel_ingots',
    amount: 32,
    storyNote: 'Old truck metal near the main road turnoff.',
  },

  // === WESTERN OLD TOWN RUINS ===
  {
    id: 'node-oldcity-elec-1',
    name: 'Old Office Circuits',
    kind: 'electronics',
    x: -96,
    z: 8,
    rotYDeg: 12,
    subnodeName: 'res_electronics_pcb',
    amount: 18,
    storyNote: 'Working circuit boards inside a ruined office.',
  },
  {
    id: 'node-oldcity-elec-2',
    name: 'Repair Shop Parts',
    kind: 'electronics',
    x: -118,
    z: -6,
    rotYDeg: -40,
    subnodeName: 'res_electronics_pcb',
    amount: 20,
    storyNote: 'Boxes of spare wires and chips in an old shop.',
  },
  {
    id: 'node-oldcity-scrap-1',
    name: 'Suburb Rebar Pile',
    kind: 'scrap',
    x: -112,
    z: 18,
    rotYDeg: 75,
    subnodeName: 'res_scrap_metal',
    amount: 40,
    storyNote: 'Structural steel beams along the Old City spur.',
  },

  // === EASTERN INDUSTRIAL BASIN (Heavy Scrap & Quarry Reserves) ===
  {
    id: 'node-east-scrap-1',
    name: 'Basin Steel Stockpile',
    kind: 'scrap',
    x: 84,
    z: 8,
    rotYDeg: 22,
    subnodeName: 'res_steel_ingots',
    amount: 46,
    storyNote: 'Heavy alloy ingots beside the eastern logistics road.',
  },
  {
    id: 'node-east-scrap-2',
    name: 'Quarry Bluff Ore Rig',
    kind: 'scrap',
    x: 120,
    z: -10,
    rotYDeg: -60,
    subnodeName: 'res_scrap_metal',
    amount: 54,
    storyNote: 'Recovered crane girders beneath the terraced quarry wall.',
  },
  {
    id: 'node-east-timber-1',
    name: 'Industrial Pallet Yard',
    kind: 'timber',
    x: 108,
    z: 24,
    rotYDeg: 8,
    subnodeName: 'res_timber_bundle',
    amount: 32,
    storyNote: 'Heavy shipping crates staged in the south industrial yard.',
  },
  {
    id: 'node-east-elec-1',
    name: 'Switchgear Reserve',
    kind: 'electronics',
    x: 124,
    z: 12,
    rotYDeg: -18,
    subnodeName: 'res_repair_kit',
    amount: 12,
    storyNote: 'Sealed breaker modules left in the eastern depot.',
  },

  // === SOUTHERN GORGE & SOUTH FRONTIER (Water Rim + Timber Expansion) ===
  {
    id: 'node-gorge-scrap-1',
    name: 'Ford Crossing Barrier Rig',
    kind: 'scrap',
    x: -18,
    z: 62,
    rotYDeg: 40,
    subnodeName: 'res_scrap_metal',
    amount: 28,
    storyNote: 'Salvageable pump casing near the Dry Gorge aquifer rim.',
  },
  {
    id: 'node-south-timber-1',
    name: 'Frontier Pine Mill Stack',
    kind: 'timber',
    x: 6,
    z: 126,
    rotYDeg: -15,
    subnodeName: 'res_timber_bundle',
    amount: 44,
    storyNote: 'Seasoned lumber beyond the southern gorge crossing.',
  },
  {
    id: 'node-south-elec-1',
    name: 'Outpost Relay Crate',
    kind: 'electronics',
    x: 24,
    z: 134,
    rotYDeg: 28,
    subnodeName: 'res_electronics_pcb',
    amount: 14,
    storyNote: 'Weatherproof solar telemetry kit on the South Frontier shelf.',
  },

  // === NORTHERN HIGHLAND PLATEAU (Summit Expedition Cache) ===
  {
    id: 'node-north-scrap-1',
    name: 'Pass Guardrail Cache',
    kind: 'scrap',
    x: 26,
    z: -84,
    rotYDeg: -35,
    subnodeName: 'res_steel_ingots',
    amount: 30,
    storyNote: 'Heavy structural plates staged at the top of North Plateau Pass.',
  },
  {
    id: 'node-north-elec-1',
    name: 'Summit Beacon Hardware',
    kind: 'electronics',
    x: -20,
    z: -94,
    rotYDeg: 14,
    subnodeName: 'res_electronics_pcb',
    amount: 14,
    storyNote: 'High-gain microwave transceiver awaiting tower installation.',
  },
];
