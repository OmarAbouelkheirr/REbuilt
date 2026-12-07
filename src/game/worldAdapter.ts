import type { WalkableGridData } from '../sim/pathfinding';
import type { WorldNatureSeed, WorldQueryAdapter } from '../sim/game/types';
import { classifyRegion, GRID_TILE_SIZE, MAX_WALKABLE_SLOPE } from '../world/mapGrid';
import {
  generateWorldPlacements,
  getWorldPlacementKey,
  gorgeCenterZ,
  isHarvestableTreePart,
  PLAYABLE_HALF,
  sampleHighwayDistance,
  sampleTrailDistance,
  sampleWorldHeight,
  sampleWorldSlope,
  type WorldPlacement,
} from '../world/mapTerrain';

export interface GameWorldContext {
  walkGrid: WalkableGridData;
  query: WorldQueryAdapter;
  initialNatureNodes: WorldNatureSeed[];
  excludedPlacementKeys: Set<string>;
}

/**
 * Builds the deterministic 4m walkability grid, spatial query adapter, and initial
 * dynamic harvestable tree/rock seeds from REBOOT's 560x560m terrain while keeping
 * `src/sim/game/` 100% isolated from Three.js.
 */
export function buildGameWorldContext(): GameWorldContext {
  const minG = Math.ceil(-PLAYABLE_HALF / GRID_TILE_SIZE);
  const maxG = Math.floor(PLAYABLE_HALF / GRID_TILE_SIZE);
  const cols = maxG - minG;
  const rows = maxG - minG;
  const cells = new Uint8Array(cols * rows);
  cells.fill(1);

  for (let gz = 0; gz < rows; gz++) {
    const wz = (minG + gz + 0.5) * GRID_TILE_SIZE;
    for (let gx = 0; gx < cols; gx++) {
      const wx = (minG + gx + 0.5) * GRID_TILE_SIZE;
      const slope = sampleWorldSlope(wx, wz);
      const region = classifyRegion(wx, wz);
      const onRoad = sampleTrailDistance(wx, wz) < 3.8 || sampleHighwayDistance(wx, wz) < 4.5;
      if (onRoad && slope <= 0.78) {
        cells[gz * cols + gx] = 2;
        continue;
      }
      if (slope > MAX_WALKABLE_SLOPE || region === 'dry-gorge') {
        cells[gz * cols + gx] = 0;
      }
    }
  }

  // Reserve Central Hub apron footprint (12x12m at 8,0)
  for (let cz = 0; cz < rows; cz++) {
    const wz = (minG + cz + 0.5) * GRID_TILE_SIZE;
    for (let cx = 0; cx < cols; cx++) {
      const wx = (minG + cx + 0.5) * GRID_TILE_SIZE;
      if (Math.abs(wx - 8) < 5.5 && Math.abs(wz - 0) < 5.5) {
        cells[cz * cols + cx] = 0;
      }
    }
  }

  // BFS flood-fill from Central Hub doorway (10, 10) over base passable terrain + roads
  const reachable = new Uint8Array(cols * rows);
  const startGX = Math.max(0, Math.min(cols - 1, Math.floor((10 - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE)));
  const startGZ = Math.max(0, Math.min(rows - 1, Math.floor((10 - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE)));
  const startIdx = startGZ * cols + startGX;
  const queue = new Int32Array(cols * rows);
  let head = 0;
  let tail = 0;
  if (cells[startIdx] > 0) {
    reachable[startIdx] = 1;
    queue[tail++] = startIdx;
  }
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % cols;
    const cz = (cur / cols) | 0;
    for (let d = 0; d < dirs.length; d++) {
      const nx = cx + dirs[d][0];
      const nz = cz + dirs[d][1];
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
      const nIdx = nz * cols + nx;
      if (reachable[nIdx] === 1 || cells[nIdx] === 0) continue;
      reachable[nIdx] = 1;
      queue[tail++] = nIdx;
    }
  }

  const hasReachableNeighbor = (wx: number, wz: number, radiusTiles = 2): boolean => {
    const gx = Math.floor((wx - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE);
    const gz = Math.floor((wz - minG * GRID_TILE_SIZE) / GRID_TILE_SIZE);
    for (let dz = -radiusTiles; dz <= radiusTiles; dz++) {
      for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        if (reachable[nz * cols + nx] === 1) return true;
      }
    }
    return false;
  };

  const allProps = generateWorldPlacements().filter((p) => p.kit !== 'veg');
  const staticProps: WorldPlacement[] = [];
  const staticBlockingProps: WorldPlacement[] = [];
  const initialNatureNodes: WorldNatureSeed[] = [];
  const excludedPlacementKeys = new Set<string>();

  let treeIdx = 0;
  let rockIdx = 0;

  for (const p of allProps) {
    const isTree = p.kit === 'natureTrees' && isHarvestableTreePart(p.part);
    const isUnderstoryAccent = p.kit === 'natureTrees' && !isTree;
    const isRock = p.kit === 'rocks' || p.kit === 'natureRocks';
    const inInnerBounds = Math.abs(p.x) <= PLAYABLE_HALF - 4 && Math.abs(p.z) <= PLAYABLE_HALF - 4;
    const gentleEnough = sampleWorldSlope(p.x, p.z) <= 0.36;

    if (
      (isTree || isRock) &&
      inInnerBounds &&
      gentleEnough &&
      hasReachableNeighbor(p.x, p.z, 2)
    ) {
      const placementKey = getWorldPlacementKey(p);
      excludedPlacementKeys.add(placementKey);
      const id = isTree ? `nat-tree-${++treeIdx}` : `nat-rock-${++rockIdx}`;
      initialNatureNodes.push({
        id,
        placementKey,
        category: isTree ? 'tree' : 'rock',
        kit: p.kit as 'natureTrees' | 'natureRocks' | 'rocks',
        part: p.part,
        x: p.x,
        z: p.z,
        rotYDeg: (p.rotY * 180) / Math.PI,
        scale: p.scale,
      });
      continue;
    }

    // Small decorative forest bushes/ferns stay static visual cover without blocking placement pads
    if (isUnderstoryAccent) continue;

    staticProps.push(p);
    if (p.kit !== 'roadside') {
      staticBlockingProps.push(p);
    }
  }

  // Spatial hash ONLY for permanent static props (landmarks, roadside, outer cliff boulders)
  const cellSize = 12;
  const buckets = new Map<string, Array<{ x: number; z: number; r: number }>>();
  for (const p of staticProps) {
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
        let list = buckets.get(key);
        if (!list) {
          list = [];
          buckets.set(key, list);
        }
        list.push({ x: p.x, z: p.z, r });
      }
    }
  }

  const isPropBlocked = (x: number, z: number): boolean => {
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

  for (const p of staticBlockingProps) {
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
        if (cells[cz * cols + cx] !== 2) {
          cells[cz * cols + cx] = 0;
        }
      }
    }
  }

  const walkGrid: WalkableGridData = {
    cols,
    rows,
    cellSize: GRID_TILE_SIZE,
    originX: minG * GRID_TILE_SIZE,
    originZ: minG * GRID_TILE_SIZE,
    cells,
  };

  const query: WorldQueryAdapter = {
    sampleHeight: sampleWorldHeight,
    sampleSlope: sampleWorldSlope,
    classifyRegion,
    sampleHighwayDistance,
    sampleTrailDistance,
    sampleGorgeDistance: (x, z) => Math.abs(z - gorgeCenterZ(x)),
    isPropBlocked,
    playableHalf: PLAYABLE_HALF,
  };

  return { walkGrid, query, initialNatureNodes, excludedPlacementKeys };
}
