import { GRID_TILE_SIZE, MAX_WALKABLE_SLOPE, classifyRegion } from './mapGrid';
import {
  PLAYABLE_HALF,
  generateWorldPlacements,
  sampleHighwayDistance,
  sampleTrailDistance,
  sampleWorldSlope,
} from './mapTerrain';
import { PHASE2_WORLD_PREVIEW_PLACEMENTS } from './phase2Placements';
import type { WalkableGridData } from '../sim/pathfinding';

/**
 * Builds the deterministic 4m walkability + road-preference grid from mapTerrain,
 * static cliff/rock/tree props, and Phase 2 building footprints.
 * Executed once during scene initialization so `src/sim/` remains 100% isolated from Three.js.
 */
export function buildLivingWorldWalkGrid(): WalkableGridData {
  const grid = buildTerrainWalkGrid();
  blockPlacementPads(grid);
  return grid;
}

/**
 * Terrain-only walkability (slopes, gorge, rocks, trees) with no buildings.
 * The game blocks building footprints dynamically as the player builds.
 */
export function buildTerrainWalkGrid(): WalkableGridData {
  const minG = Math.ceil(-PLAYABLE_HALF / GRID_TILE_SIZE);
  const maxG = Math.floor(PLAYABLE_HALF / GRID_TILE_SIZE);
  const cols = maxG - minG;
  const rows = maxG - minG;
  const cells = new Uint8Array(cols * rows);
  cells.fill(1);

  const props = generateWorldPlacements().filter((p) => p.kit !== 'veg' && p.kit !== 'roadside');

  // 1. Mark steep slopes & impassable natural obstacles
  for (let gz = 0; gz < rows; gz++) {
    const wz = (minG + gz + 0.5) * GRID_TILE_SIZE;
    for (let gx = 0; gx < cols; gx++) {
      const wx = (minG + gx + 0.5) * GRID_TILE_SIZE;
      const slope = sampleWorldSlope(wx, wz);
      const region = classifyRegion(wx, wz);
      if (slope > MAX_WALKABLE_SLOPE || (region === 'dry-gorge' && sampleTrailDistance(wx, wz) > 6.5)) {
        cells[gz * cols + gx] = 0;
        continue;
      }
      const onRoad = sampleTrailDistance(wx, wz) < 3.6 || sampleHighwayDistance(wx, wz) < 4.5;
      if (onRoad) {
        cells[gz * cols + gx] = 2;
      }
    }
  }

  // 2. Mark large natural rocks & trees impassable
  for (const p of props) {
    const r =
      p.kit === 'geoLandmarks'
        ? p.scale * 2.4
        : p.kit === 'rocks' || p.kit === 'natureRocks'
          ? p.scale * 1.1
          : p.scale * 0.9;
    const minCX = Math.max(0, Math.floor((p.x - r - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE));
    const maxCX = Math.min(cols - 1, Math.floor((p.x + r - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE));
    const minCZ = Math.max(0, Math.floor((p.z - r - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE));
    const maxCZ = Math.min(rows - 1, Math.floor((p.z + r - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE));
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        cells[cz * cols + cx] = 0;
      }
    }
  }

  return {
    cols,
    rows,
    cellSize: GRID_TILE_SIZE,
    originX: minG * GRID_TILE_SIZE,
    originZ: minG * GRID_TILE_SIZE,
    cells,
  };
}

/** 3. Block Phase 2 building plinth pads (leaving front access aprons clear). */
function blockPlacementPads(grid: WalkableGridData): void {
  const { cols, rows, cells } = grid;
  const minG = grid.originX / GRID_TILE_SIZE;
  for (const b of PHASE2_WORLD_PREVIEW_PLACEMENTS) {
    const quarterTurn = (b.rotYDeg ?? 0) % 180 === 90;
    const hw = (quarterTurn ? b.padD : b.padW) * 0.5 - 0.6;
    const hd = (quarterTurn ? b.padW : b.padD) * 0.5 - 0.6;
    const minCX = Math.max(0, Math.floor((b.x - hw - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE));
    const maxCX = Math.min(cols - 1, Math.floor((b.x + hw - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE));
    const minCZ = Math.max(0, Math.floor((b.z - hd - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE));
    const maxCZ = Math.min(rows - 1, Math.floor((b.z + hd - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE));
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        cells[cz * cols + cx] = 0;
      }
    }
  }
}
