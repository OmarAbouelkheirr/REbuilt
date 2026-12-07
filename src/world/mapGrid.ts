import { STYLE_TOKENS } from '../style/tokens';
import { PHASE2_WORLD_PREVIEW_PLACEMENTS } from './phase2Placements';
import {
  generateWorldPlacements,
  HIGHWAY_WIDTH,
  PLAYABLE_HALF,
  sampleHighwayDistance,
  sampleRegions,
  sampleTrailDistance,
  sampleWorldHeight,
  sampleWorldSlope,
  WORLD_SIZE,
  type WorldPlacement,
} from './mapTerrain';

export const GRID_TILE_SIZE = STYLE_TOKENS.scale['grid-tile'];
export const MAX_WALKABLE_SLOPE = 0.34;
export const MAX_BUILDABLE_SLOPE = 0.095;
const HIGHWAY_CLEARANCE = HIGHWAY_WIDTH * 0.5 + 3;
const TRAIL_CLEARANCE = 3.2;
const PAD_CLEARANCE = 2;

export type RegionId =
  | 'central-valley'
  | 'industrial-basin'
  | 'north-plateau'
  | 'old-city'
  | 'south-frontier'
  | 'dry-gorge'
  | 'highlands';

export type TileBlocker = 'none' | 'out-of-bounds' | 'slope' | 'highway' | 'dirt-road' | 'gorge' | 'prop';

export interface TileInfo {
  gx: number;
  gz: number;
  x: number;
  z: number;
  elevation: number;
  slope: number;
  region: RegionId;
  walkable: boolean;
  buildable: boolean;
  blockedBy: TileBlocker;
}

/**
 * Provisional developed-settlement graybox specification using exact REBOOT
 * PRODUCTION_PHASES.md / STYLE_GUIDE.md tile footprints (1 tile = 4x4 m).
 * Used strictly for scale, spacing, logistics, and expansion layout validation!
 */
export interface GrayboxBuildingSpec {
  id: string;
  label: string;
  district: 'central-settlement' | 'residential' | 'industrial' | 'highland-outpost' | 'old-city';
  category:
    | 'hero-hub'
    | 'power'
    | 'solar'
    | 'storage'
    | 'workshop'
    | 'residential'
    | 'comms'
    | 'construction'
    | 'ruin';
  x: number;
  z: number;
  width: number; // meters (multiples of 4m)
  depth: number; // meters (multiples of 4m)
  height: number; // meters
  rotY?: number;
}

export const GRAYBOX_SETTLEMENT_LAYOUT: GrayboxBuildingSpec[] = [
  // === 1. CENTRAL SETTLEMENT VALLEY (Prime Starting Hub, Logistics, Residential & Starter Production) ===
  {
    id: 'gb-central-hub',
    label: 'Central Hub (12×12m)',
    district: 'central-settlement',
    category: 'hero-hub',
    x: 8,
    z: 0,
    width: 12,
    depth: 12,
    height: 9.5,
  },
  {
    id: 'gb-workshop-1',
    label: 'Starter Workshop (8×8m)',
    district: 'central-settlement',
    category: 'workshop',
    x: -12,
    z: -2,
    width: 8,
    depth: 8,
    height: 6.2,
  },
  {
    id: 'gb-storage-1',
    label: 'Central Warehouse (8×8m)',
    district: 'central-settlement',
    category: 'storage',
    x: 26,
    z: -2,
    width: 8,
    depth: 8,
    height: 5.8,
  },
  {
    id: 'gb-power-1',
    label: 'Starter Power Gen (8×8m)',
    district: 'central-settlement',
    category: 'power',
    x: 26,
    z: -18,
    width: 8,
    depth: 8,
    height: 7.4,
  },
  {
    id: 'gb-solar-1',
    label: 'Solar Array A (12×8m)',
    district: 'central-settlement',
    category: 'solar',
    x: 8,
    z: -20,
    width: 12,
    depth: 8,
    height: 2.6,
  },
  {
    id: 'gb-construct-1',
    label: 'Construction Site (8×8m)',
    district: 'central-settlement',
    category: 'construction',
    x: -12,
    z: -18,
    width: 8,
    depth: 8,
    height: 4.4,
  },

  // Residential District south of Central Hub (clean 6m–8m vehicle lanes between every row!)
  {
    id: 'gb-res-1',
    label: 'Residential Pod 1 (8×4m)',
    district: 'residential',
    category: 'residential',
    x: 4,
    z: 32,
    width: 8,
    depth: 4,
    height: 3.8,
  },
  {
    id: 'gb-res-2',
    label: 'Residential Pod 2 (8×4m)',
    district: 'residential',
    category: 'residential',
    x: 18,
    z: 32,
    width: 8,
    depth: 4,
    height: 3.8,
  },
  {
    id: 'gb-res-3',
    label: 'Residential Pod 3 (8×4m)',
    district: 'residential',
    category: 'residential',
    x: 32,
    z: 32,
    width: 8,
    depth: 4,
    height: 3.8,
  },
  {
    id: 'gb-res-4',
    label: 'Residential Pod 4 (8×4m)',
    district: 'residential',
    category: 'residential',
    x: 4,
    z: 42,
    width: 8,
    depth: 4,
    height: 3.8,
  },
  {
    id: 'gb-res-5',
    label: 'Residential Pod 5 (8×4m)',
    district: 'residential',
    category: 'residential',
    x: 18,
    z: 42,
    width: 8,
    depth: 4,
    height: 3.8,
  },
  {
    id: 'gb-res-6',
    label: 'Residential Pod 6 (8×4m)',
    district: 'residential',
    category: 'residential',
    x: 32,
    z: 42,
    width: 8,
    depth: 4,
    height: 3.8,
  },

  // === 2. EASTERN INDUSTRIAL BASIN (Heavy Factories, Power Grid, Bulk Warehouses & Solar Farm) ===
  {
    id: 'gb-ind-factory-1',
    label: 'Repair Factory A (12×8m)',
    district: 'industrial',
    category: 'workshop',
    x: 96,
    z: -6,
    width: 12,
    depth: 8,
    height: 7.2,
  },
  {
    id: 'gb-ind-factory-2',
    label: 'Repair Factory B (12×8m)',
    district: 'industrial',
    category: 'workshop',
    x: 118,
    z: -6,
    width: 12,
    depth: 8,
    height: 7.2,
  },
  {
    id: 'gb-ind-power-1',
    label: 'Heavy Power Plant A (8×8m)',
    district: 'industrial',
    category: 'power',
    x: 96,
    z: -24,
    width: 8,
    depth: 8,
    height: 8.6,
  },
  {
    id: 'gb-ind-power-2',
    label: 'Heavy Power Plant B (8×8m)',
    district: 'industrial',
    category: 'power',
    x: 112,
    z: -24,
    width: 8,
    depth: 8,
    height: 8.6,
  },
  {
    id: 'gb-ind-solar-1',
    label: 'Solar Farm Block A (16×12m)',
    district: 'industrial',
    category: 'solar',
    x: 96,
    z: 32,
    width: 16,
    depth: 12,
    height: 2.6,
  },
  {
    id: 'gb-ind-storage-1',
    label: 'Bulk Warehouse A (12×8m)',
    district: 'industrial',
    category: 'storage',
    x: 122,
    z: 28,
    width: 12,
    depth: 8,
    height: 6.4,
  },
  {
    id: 'gb-ind-storage-2',
    label: 'Bulk Warehouse B (12×8m)',
    district: 'industrial',
    category: 'storage',
    x: 122,
    z: 42,
    width: 12,
    depth: 8,
    height: 6.4,
  },

  // === 3. NORTHERN HIGHLAND PLATEAU (Comms Relay Outpost & Elevated Expansion Reserve) ===
  {
    id: 'gb-north-comms',
    label: 'Comms Relay Tower (8×8m)',
    district: 'highland-outpost',
    category: 'comms',
    x: -8,
    z: -92,
    width: 8,
    depth: 8,
    height: 13.5,
  },
  {
    id: 'gb-north-solar',
    label: 'Plateau Solar Array (12×8m)',
    district: 'highland-outpost',
    category: 'solar',
    x: 12,
    z: -104,
    width: 12,
    depth: 8,
    height: 2.6,
  },
  {
    id: 'gb-north-depot',
    label: 'Outpost Supply Depot (8×8m)',
    district: 'highland-outpost',
    category: 'storage',
    x: -21,
    z: -109,
    width: 8,
    depth: 8,
    height: 5.5,
  },

  // === 4. WESTERN OLD CITY TERRACE (Reserved Phase 4 Post-Collapse Urban Ruins Grid) ===
  {
    id: 'gb-ruin-1',
    label: 'Old City Block A (12×8m)',
    district: 'old-city',
    category: 'ruin',
    x: -104,
    z: -14,
    width: 12,
    depth: 8,
    height: 8.2,
  },
  {
    id: 'gb-ruin-2',
    label: 'Old City Block B (12×8m)',
    district: 'old-city',
    category: 'ruin',
    x: -124,
    z: -14,
    width: 12,
    depth: 8,
    height: 10.4,
  },
  {
    id: 'gb-ruin-3',
    label: 'Industrial Shed Ruin (8×8m)',
    district: 'old-city',
    category: 'ruin',
    x: -104,
    z: 20,
    width: 8,
    depth: 8,
    height: 5.6,
  },
  {
    id: 'gb-ruin-4',
    label: 'Old City Block C (12×8m)',
    district: 'old-city',
    category: 'ruin',
    x: -124,
    z: 20,
    width: 12,
    depth: 8,
    height: 7.4,
  },
];

export function classifyRegion(x: number, z: number): RegionId {
  const r = sampleRegions(x, z);
  if (r.dryGorge > 0.5) return 'dry-gorge';
  if (r.centralValley > 0.45) return 'central-valley';
  if (r.industrialBasin > 0.45) return 'industrial-basin';
  if (r.oldCityTerrace > 0.45) return 'old-city';
  if (r.northPlateau > 0.45) return 'north-plateau';
  if (r.southFrontier > 0.45) return 'south-frontier';
  return 'highlands';
}

export interface BuildingValidationResult {
  id: string;
  label: string;
  valid: boolean;
  maxSlope: number;
  elevationSpread: number;
  issues: string[];
}

export interface MapValidationReport {
  totalMapSizeM: number;
  totalMapAreaSqM: number;
  playableSizeM: number;
  playableAreaSqM: number;
  tileSizeM: number;
  totalPlayableTiles: number;
  walkableTiles: number;
  walkableAreaSqM: number;
  buildableTiles: number;
  buildableAreaSqM: number;
  buildableByRegionSqM: Record<RegionId, number>;
  grayboxFootprintSqM: number;
  expansionHeadroomRatio: number;
  buildingChecks: BuildingValidationResult[];
  allBuildingsValid: boolean;
  phase2BuildingChecks: BuildingValidationResult[];
}

/**
 * Computes full deterministic RTS terrain grid (walkability, buildability, region area)
 * and validates every provisional graybox building footprint for slope, flatness, road clearance, and prop clearance.
 */
export function computeMapValidationReport(placements?: WorldPlacement[]): MapValidationReport {
  const props = (placements ?? generateWorldPlacements()).filter((p) => p.kit !== 'veg');
  const halfPlay = PLAYABLE_HALF;
  const minG = Math.ceil(-halfPlay / GRID_TILE_SIZE);
  const maxG = Math.floor(halfPlay / GRID_TILE_SIZE);

  // Coarse spatial hash for fast prop clearance checks
  const cellSize = 12;
  const buckets = new Map<string, Array<{ x: number; z: number; r: number }>>();
  for (const p of props) {
    const r =
      p.kit === 'geoLandmarks'
        ? p.scale * 3.0
        : p.kit === 'rocks' || p.kit === 'natureRocks'
          ? p.scale * 1.4
          : p.kit === 'roadside'
            ? 1.4
            : p.scale * 1.8;
    const range = r + 0.5;
    for (let gx = Math.floor((p.x - range) / cellSize); gx <= Math.floor((p.x + range) / cellSize); gx++) {
      for (let gz = Math.floor((p.z - range) / cellSize); gz <= Math.floor((p.z + range) / cellSize); gz++) {
        const key = `${gx},${gz}`;
        let b = buckets.get(key);
        if (!b) {
          b = [];
          buckets.set(key, b);
        }
        b.push({ x: p.x, z: p.z, r });
      }
    }
  }

  const hitsProp = (x: number, z: number): boolean => {
    const key = `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;
    const list = buckets.get(key);
    if (!list) return false;
    for (const item of list) {
      const d = item.r + 0.5;
      const dx = x - item.x;
      const dz = z - item.z;
      if (dx * dx + dz * dz < d * d) return true;
    }
    return false;
  };

  function constructionBlockers(
    x: number,
    z: number,
    slope: number,
    region: RegionId,
    blockedByProp: boolean,
  ) {
    const issues: string[] = [];
    if (Math.abs(x) > PLAYABLE_HALF || Math.abs(z) > PLAYABLE_HALF) issues.push('Outside playable area');
    if (slope > MAX_BUILDABLE_SLOPE) issues.push('Slope too steep');
    if (sampleHighwayDistance(x, z) <= HIGHWAY_CLEARANCE) issues.push('Inside highway clearance');
    if (sampleTrailDistance(x, z) <= TRAIL_CLEARANCE) issues.push('Inside dirt road clearance');
    if (region === 'dry-gorge') issues.push('Inside dry gorge');
    if (blockedByProp) issues.push('Overlaps blocking prop');
    return issues;
  }

  let totalPlayableTiles = 0;
  let walkableTiles = 0;
  let buildableTiles = 0;
  const buildableByRegionSqM: Record<RegionId, number> = {
    'central-valley': 0,
    'industrial-basin': 0,
    'north-plateau': 0,
    'old-city': 0,
    'south-frontier': 0,
    'dry-gorge': 0,
    highlands: 0,
  };

  const tileArea = GRID_TILE_SIZE * GRID_TILE_SIZE;

  for (let gz = minG; gz < maxG; gz++) {
    for (let gx = minG; gx < maxG; gx++) {
      totalPlayableTiles++;
      const x = (gx + 0.5) * GRID_TILE_SIZE;
      const z = (gz + 0.5) * GRID_TILE_SIZE;
      const slope = sampleWorldSlope(x, z);
      const region = classifyRegion(x, z);
      const blockedByProp = hitsProp(x, z);

      const walkable = slope <= MAX_WALKABLE_SLOPE && !blockedByProp;
      const buildable = constructionBlockers(x, z, slope, region, blockedByProp).length === 0;

      if (walkable) walkableTiles++;
      if (buildable) {
        buildableTiles++;
        buildableByRegionSqM[region] += tileArea;
      }
    }
  }

  type Footprint = Pick<GrayboxBuildingSpec, 'id' | 'label' | 'x' | 'z' | 'width' | 'depth'>;
  function validateLayout(layout: Footprint[]): BuildingValidationResult[] {
    return layout.map((building) => {
      const issues = new Set<string>();
      let minHeight = Infinity;
      let maxHeight = -Infinity;
      let maxSlope = 0;
      const halfWidth = building.width / 2;
      const halfDepth = building.depth / 2;
      const columns = Math.ceil(building.width);
      const rows = Math.ceil(building.depth);
      for (let column = 0; column <= columns; column++) {
        for (let row = 0; row <= rows; row++) {
          const x = building.x - halfWidth + (column / columns) * building.width;
          const z = building.z - halfDepth + (row / rows) * building.depth;
          const height = sampleWorldHeight(x, z);
          const slope = sampleWorldSlope(x, z);
          minHeight = Math.min(minHeight, height);
          maxHeight = Math.max(maxHeight, height);
          maxSlope = Math.max(maxSlope, slope);
          for (const issue of constructionBlockers(x, z, slope, classifyRegion(x, z), hitsProp(x, z))) {
            issues.add(issue);
          }
        }
      }
      const spread = maxHeight - minHeight;
      if (spread > 1.2) issues.add('Elevation spread exceeds 1.2m');

      for (const other of layout) {
        if (other === building) continue;
        const gapX = Math.abs(building.x - other.x) - (building.width + other.width) / 2;
        const gapZ = Math.abs(building.z - other.z) - (building.depth + other.depth) / 2;
        if (gapX < PAD_CLEARANCE && gapZ < PAD_CLEARANCE) issues.add(`Too close to ${other.id}`);
      }

      return {
        id: building.id,
        label: building.label,
        valid: issues.size === 0,
        maxSlope: +maxSlope.toFixed(3),
        elevationSpread: +spread.toFixed(2),
        issues: [...issues],
      };
    });
  }

  const grayboxFootprintSqM = GRAYBOX_SETTLEMENT_LAYOUT.reduce(
    (area, building) => area + building.width * building.depth,
    0,
  );
  const buildingChecks = validateLayout(GRAYBOX_SETTLEMENT_LAYOUT);
  const phase2BuildingChecks = validateLayout(
    PHASE2_WORLD_PREVIEW_PLACEMENTS.map((building) => {
      const quarterTurn = (building.rotYDeg ?? 0) % 180 === 90;
      return {
        ...building,
        label: building.id,
        width: quarterTurn ? building.padD : building.padW,
        depth: quarterTurn ? building.padW : building.padD,
      };
    }),
  );

  const playableSizeM = PLAYABLE_HALF * 2;
  const buildableAreaSqM = buildableTiles * tileArea;

  return {
    totalMapSizeM: WORLD_SIZE,
    totalMapAreaSqM: WORLD_SIZE * WORLD_SIZE,
    playableSizeM,
    playableAreaSqM: playableSizeM * playableSizeM,
    tileSizeM: GRID_TILE_SIZE,
    totalPlayableTiles,
    walkableTiles,
    walkableAreaSqM: walkableTiles * tileArea,
    buildableTiles,
    buildableAreaSqM,
    buildableByRegionSqM,
    grayboxFootprintSqM,
    expansionHeadroomRatio: +(buildableAreaSqM / Math.max(1, grayboxFootprintSqM)).toFixed(1),
    buildingChecks,
    phase2BuildingChecks,
    allBuildingsValid: buildingChecks.every((c) => c.valid),
  };
}
