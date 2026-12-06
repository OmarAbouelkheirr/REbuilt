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

export const GRID_TILE_SIZE = 4; // Authoritative REBOOT 4m x 4m RTS build tile (src/style/tokens.json)
export const MAX_WALKABLE_SLOPE = 0.34;
export const MAX_BUILDABLE_SLOPE = 0.095;

export type RegionId =
  | 'central-valley'
  | 'industrial-basin'
  | 'north-plateau'
  | 'old-city'
  | 'south-frontier'
  | 'dry-gorge'
  | 'highlands';

export type TileBlocker =
  | 'none'
  | 'out-of-bounds'
  | 'slope'
  | 'highway'
  | 'dirt-road'
  | 'gorge'
  | 'prop';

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
  category: 'hero-hub' | 'power' | 'solar' | 'storage' | 'workshop' | 'residential' | 'comms' | 'construction' | 'ruin';
  x: number;
  z: number;
  width: number;  // meters (multiples of 4m)
  depth: number;  // meters (multiples of 4m)
  height: number; // meters
  rotY?: number;
}

export const GRAYBOX_SETTLEMENT_LAYOUT: GrayboxBuildingSpec[] = [
  // === 1. CENTRAL SETTLEMENT VALLEY (Prime Starting Hub, Logistics, Residential & Starter Production) ===
  { id: 'gb-central-hub', label: 'Central Hub (12×12m)', district: 'central-settlement', category: 'hero-hub', x: 8, z: 0, width: 12, depth: 12, height: 9.5 },
  { id: 'gb-workshop-1', label: 'Starter Workshop (8×8m)', district: 'central-settlement', category: 'workshop', x: -12, z: -2, width: 8, depth: 8, height: 6.2 },
  { id: 'gb-storage-1', label: 'Central Warehouse (8×8m)', district: 'central-settlement', category: 'storage', x: 26, z: -2, width: 8, depth: 8, height: 5.8 },
  { id: 'gb-power-1', label: 'Starter Power Gen (8×8m)', district: 'central-settlement', category: 'power', x: 26, z: -18, width: 8, depth: 8, height: 7.4 },
  { id: 'gb-solar-1', label: 'Solar Array A (12×8m)', district: 'central-settlement', category: 'solar', x: 8, z: -20, width: 12, depth: 8, height: 2.6 },
  { id: 'gb-construct-1', label: 'Construction Site (8×8m)', district: 'central-settlement', category: 'construction', x: -12, z: -18, width: 8, depth: 8, height: 4.4 },

  // Residential District south of Central Hub (clean 6m–8m vehicle lanes between every row!)
  { id: 'gb-res-1', label: 'Residential Pod 1 (8×4m)', district: 'residential', category: 'residential', x: 4, z: 32, width: 8, depth: 4, height: 3.8 },
  { id: 'gb-res-2', label: 'Residential Pod 2 (8×4m)', district: 'residential', category: 'residential', x: 18, z: 32, width: 8, depth: 4, height: 3.8 },
  { id: 'gb-res-3', label: 'Residential Pod 3 (8×4m)', district: 'residential', category: 'residential', x: 32, z: 32, width: 8, depth: 4, height: 3.8 },
  { id: 'gb-res-4', label: 'Residential Pod 4 (8×4m)', district: 'residential', category: 'residential', x: 4, z: 42, width: 8, depth: 4, height: 3.8 },
  { id: 'gb-res-5', label: 'Residential Pod 5 (8×4m)', district: 'residential', category: 'residential', x: 18, z: 42, width: 8, depth: 4, height: 3.8 },
  { id: 'gb-res-6', label: 'Residential Pod 6 (8×4m)', district: 'residential', category: 'residential', x: 32, z: 42, width: 8, depth: 4, height: 3.8 },

  // === 2. EASTERN INDUSTRIAL BASIN (Heavy Factories, Power Grid, Bulk Warehouses & Solar Farm) ===
  { id: 'gb-ind-factory-1', label: 'Repair Factory A (12×8m)', district: 'industrial', category: 'workshop', x: 96, z: -6, width: 12, depth: 8, height: 7.2 },
  { id: 'gb-ind-factory-2', label: 'Repair Factory B (12×8m)', district: 'industrial', category: 'workshop', x: 118, z: -6, width: 12, depth: 8, height: 7.2 },
  { id: 'gb-ind-power-1', label: 'Heavy Power Plant A (8×8m)', district: 'industrial', category: 'power', x: 96, z: -24, width: 8, depth: 8, height: 8.6 },
  { id: 'gb-ind-power-2', label: 'Heavy Power Plant B (8×8m)', district: 'industrial', category: 'power', x: 112, z: -24, width: 8, depth: 8, height: 8.6 },
  { id: 'gb-ind-solar-1', label: 'Solar Farm Block A (16×12m)', district: 'industrial', category: 'solar', x: 96, z: 32, width: 16, depth: 12, height: 2.6 },
  { id: 'gb-ind-storage-1', label: 'Bulk Warehouse A (12×8m)', district: 'industrial', category: 'storage', x: 122, z: 28, width: 12, depth: 8, height: 6.4 },
  { id: 'gb-ind-storage-2', label: 'Bulk Warehouse B (12×8m)', district: 'industrial', category: 'storage', x: 122, z: 42, width: 12, depth: 8, height: 6.4 },

  // === 3. NORTHERN HIGHLAND PLATEAU (Comms Relay Outpost & Elevated Expansion Reserve) ===
  { id: 'gb-north-comms', label: 'Comms Relay Tower (8×8m)', district: 'highland-outpost', category: 'comms', x: -8, z: -98, width: 8, depth: 8, height: 13.5 },
  { id: 'gb-north-solar', label: 'Plateau Solar Array (12×8m)', district: 'highland-outpost', category: 'solar', x: 10, z: -102, width: 12, depth: 8, height: 2.6 },
  { id: 'gb-north-depot', label: 'Outpost Supply Depot (8×8m)', district: 'highland-outpost', category: 'storage', x: -24, z: -102, width: 8, depth: 8, height: 5.5 },

  // === 4. WESTERN OLD CITY TERRACE (Reserved Phase 4 Post-Collapse Urban Ruins Grid) ===
  { id: 'gb-ruin-1', label: 'Old City Block A (12×8m)', district: 'old-city', category: 'ruin', x: -104, z: -14, width: 12, depth: 8, height: 8.2 },
  { id: 'gb-ruin-2', label: 'Old City Block B (12×8m)', district: 'old-city', category: 'ruin', x: -124, z: -14, width: 12, depth: 8, height: 10.4 },
  { id: 'gb-ruin-3', label: 'Industrial Shed Ruin (8×8m)', district: 'old-city', category: 'ruin', x: -104, z: 20, width: 8, depth: 8, height: 5.6 },
  { id: 'gb-ruin-4', label: 'Old City Block C (12×8m)', district: 'old-city', category: 'ruin', x: -124, z: 20, width: 12, depth: 8, height: 7.4 },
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
    const cx = Math.floor(p.x / cellSize);
    const cz = Math.floor(p.z / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const key = `${cx + dx},${cz + dz}`;
        let b = buckets.get(key);
        if (!b) {
          b = [];
          buckets.set(key, b);
        }
        b.push({ x: p.x, z: p.z, r });
      }
    }
  }

  const hitsProp = (x: number, z: number, pad = 0.8): boolean => {
    const key = `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;
    const list = buckets.get(key);
    if (!list) return false;
    for (const item of list) {
      const d = item.r + pad;
      const dx = x - item.x;
      const dz = z - item.z;
      if (dx * dx + dz * dz < d * d) return true;
    }
    return false;
  };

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
      const dHwy = sampleHighwayDistance(x, z);
      const dTrail = sampleTrailDistance(x, z);
      const region = classifyRegion(x, z);
      const blockedByProp = hitsProp(x, z, 0.5);

      const walkable = slope <= MAX_WALKABLE_SLOPE && !blockedByProp;
      const buildable =
        walkable &&
        slope <= MAX_BUILDABLE_SLOPE &&
        dHwy > HIGHWAY_WIDTH * 0.5 + 3.0 &&
        dTrail > 3.2 &&
        region !== 'dry-gorge';

      if (walkable) walkableTiles++;
      if (buildable) {
        buildableTiles++;
        buildableByRegionSqM[region] += tileArea;
      }
    }
  }

  // Validate every provisional developed-settlement graybox building
  let grayboxFootprintSqM = 0;
  const buildingChecks: BuildingValidationResult[] = GRAYBOX_SETTLEMENT_LAYOUT.map((b) => {
    grayboxFootprintSqM += b.width * b.depth;
    const issues: string[] = [];
    let minH = Infinity;
    let maxH = -Infinity;
    let maxSlope = 0;

    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    for (let sx = -hw; sx <= hw; sx += 2) {
      for (let sz = -hd; sz <= hd; sz += 2) {
        const px = b.x + sx;
        const pz = b.z + sz;
        const h = sampleWorldHeight(px, pz);
        const s = sampleWorldSlope(px, pz);
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
        if (s > maxSlope) maxSlope = s;
        if (sampleHighwayDistance(px, pz) < HIGHWAY_WIDTH * 0.5 + 1.5) {
          if (!issues.includes('Overlaps Asphalt Highway')) issues.push('Overlaps Asphalt Highway');
        }
        if (hitsProp(px, pz, 0.2)) {
          if (!issues.includes('Overlaps Rock/Tree Prop')) issues.push('Overlaps Rock/Tree Prop');
        }
      }
    }
    const spread = +(maxH - minH).toFixed(2);
    if (maxSlope > 0.12) issues.push(`Slope too steep (${maxSlope.toFixed(2)})`);
    if (spread > 1.2) issues.push(`Elevation spread too high (${spread}m)`);

    // Check building-to-building clearance (>= 4m vehicle/pedestrian corridor)
    for (const other of GRAYBOX_SETTLEMENT_LAYOUT) {
      if (other.id === b.id) continue;
      const dx = Math.abs(b.x - other.x) - (b.width + other.width) * 0.5;
      const dz = Math.abs(b.z - other.z) - (b.depth + other.depth) * 0.5;
      if (dx < 2.0 && dz < 2.0) {
        issues.push(`Too close to ${other.id}`);
      }
    }

    return {
      id: b.id,
      label: b.label,
      valid: issues.length === 0,
      maxSlope: +maxSlope.toFixed(3),
      elevationSpread: spread,
      issues,
    };
  });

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
    allBuildingsValid: buildingChecks.every((c) => c.valid),
  };
}
