import { MAX_BUILDABLE_SLOPE } from '../world/mapGrid';
import {
  PLAYABLE_HALF,
  sampleHighwayDistance,
  sampleTrailDistance,
  sampleWorldSlope,
} from '../world/mapTerrain';
import { buildTerrainWalkGrid } from '../world/walkabilityBuilder';
import type { WalkableGridData } from '../sim/pathfinding';
import type { TerrainOracle } from './sim/world';

/** Immutable static terrain grid (slopes, gorge, rocks, trees) computed once and shared read-only. */
let cachedBaseGrid: WalkableGridData | null = null;
function baseTerrainGrid(): WalkableGridData {
  cachedBaseGrid ??= buildTerrainWalkGrid();
  return cachedBaseGrid;
}

/** Terrain queries for the game simulation, with a fresh mutable walk grid per world instance. */
export function buildTerrainOracle(): TerrainOracle {
  const base = baseTerrainGrid();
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
