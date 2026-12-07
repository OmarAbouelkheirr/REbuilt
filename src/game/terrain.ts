import { MAX_BUILDABLE_SLOPE } from '../world/mapGrid';
import {
  PLAYABLE_HALF,
  sampleHighwayDistance,
  sampleTrailDistance,
  sampleWorldSlope,
} from '../world/mapTerrain';
import { buildTerrainWalkGrid } from '../world/walkabilityBuilder';
import type { TerrainOracle } from './sim/world';

/** Terrain queries for the game simulation, built from the existing procedural Home Valley map. */
export function buildTerrainOracle(): TerrainOracle {
  const grid = buildTerrainWalkGrid();
  const walkable = (x: number, z: number) => {
    const gx = Math.floor((x - grid.originX) / grid.cellSize);
    const gz = Math.floor((z - grid.originZ) / grid.cellSize);
    if (gx < 0 || gz < 0 || gx >= grid.cols || gz >= grid.rows) return false;
    return grid.cells[gz * grid.cols + gx] > 0;
  };
  return {
    grid,
    isBuildable(x, z, hw, hd) {
      if (Math.abs(x) + hw > PLAYABLE_HALF - 8 || Math.abs(z) + hd > PLAYABLE_HALF - 8) return false;
      for (let ix = -1; ix <= 1; ix++) {
        for (let iz = -1; iz <= 1; iz++) {
          const px = x + ix * hw;
          const pz = z + iz * hd;
          if (sampleWorldSlope(px, pz) > MAX_BUILDABLE_SLOPE * 1.6) return false;
          if (sampleTrailDistance(px, pz) < 3.0 || sampleHighwayDistance(px, pz) < 5.5) return false;
          if (!walkable(px, pz)) return false;
        }
      }
      return true;
    },
  };
}
