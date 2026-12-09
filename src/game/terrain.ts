import { MAX_BUILDABLE_SLOPE } from '../world/mapGrid';
import {
  PLAYABLE_HALF,
  generateWorldPlacements,
  sampleHighwayDistance,
  sampleTrailDistance,
  sampleWorldSlope,
} from '../world/mapTerrain';
import { buildTerrainWalkGrid } from '../world/walkabilityBuilder';
import type { WalkableGridData } from '../sim/pathfinding';
import type { PropCollider, TerrainOracle } from './sim/world';

const PROP_BUCKET = 16;

/** Immutable static terrain grid (slopes, gorge, rocks, trees) computed once and shared read-only. */
let cachedBaseGrid: WalkableGridData | null = null;
let cachedPropBuckets: Map<string, PropCollider[]> | null = null;

function baseTerrainGrid(): WalkableGridData {
  cachedBaseGrid ??= buildTerrainWalkGrid();
  return cachedBaseGrid;
}

function propBuckets(): Map<string, PropCollider[]> {
  if (cachedPropBuckets) return cachedPropBuckets;
  const map = new Map<string, PropCollider[]>();
  const props = generateWorldPlacements().filter((p) => p.kit !== 'veg' && p.kit !== 'roadside');
  for (const p of props) {
    const r =
      p.kit === 'geoLandmarks'
        ? Math.max(1.8, p.scale * 2.1)
        : p.kit === 'rocks' || p.kit === 'natureRocks'
          ? Math.max(0.75, p.scale * 0.95)
          : Math.max(0.5, p.scale * 0.55);
    const bx = Math.floor(p.x / PROP_BUCKET);
    const bz = Math.floor(p.z / PROP_BUCKET);
    const key = `${bx},${bz}`;
    let list = map.get(key);
    if (!list) {
      list = [];
      map.set(key, list);
    }
    list.push({ x: p.x, z: p.z, r });
  }
  cachedPropBuckets = map;
  return map;
}

/** Terrain queries for the game simulation, with a fresh mutable walk grid per world instance. */
export function buildTerrainOracle(): TerrainOracle {
  const base = baseTerrainGrid();
  const buckets = propBuckets();
  // Clone cells so dynamic building footprints in one session/chapter never leak into another.
  const grid: WalkableGridData = { ...base, cells: new Uint8Array(base.cells) };
  const staticWalkable = (x: number, z: number) => {
    const gx = Math.floor((x - base.originX) / base.cellSize);
    const gz = Math.floor((z - base.originZ) / base.cellSize);
    if (gx < 0 || gz < 0 || gx >= base.cols || gz >= base.rows) return false;
    return base.cells[gz * base.cols + gx] > 0;
  };
  return {
    grid,
    slopeAt: sampleWorldSlope,
    nearbyProps(x: number, z: number, radius: number) {
      const out: PropCollider[] = [];
      const pad = radius + 6;
      const minX = Math.floor((x - pad) / PROP_BUCKET);
      const maxX = Math.floor((x + pad) / PROP_BUCKET);
      const minZ = Math.floor((z - pad) / PROP_BUCKET);
      const maxZ = Math.floor((z + pad) / PROP_BUCKET);
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          const list = buckets.get(`${bx},${bz}`);
          if (list) {
            for (const c of list) out.push(c);
          }
        }
      }
      return out;
    },
    isBuildable(x, z, hw, hd) {
      if (Math.abs(x) + hw > PLAYABLE_HALF - 8 || Math.abs(z) + hd > PLAYABLE_HALF - 8) return false;
      for (let ix = -1; ix <= 1; ix++) {
        for (let iz = -1; iz <= 1; iz++) {
          const px = x + ix * hw;
          const pz = z + iz * hd;
          if (sampleWorldSlope(px, pz) > MAX_BUILDABLE_SLOPE * 1.6) return false;
          if (sampleTrailDistance(px, pz) < 1.6 || sampleHighwayDistance(px, pz) < 4.0) return false;
          if (!staticWalkable(px, pz)) return false;
        }
      }
      return true;
    },
  };
}
