import type { GridPathfinder } from '../pathfinding';
import type { GameBuilding, GameRegionId, SalvageNode, WorldQueryAdapter } from './types';

export interface SpawnRegionBox {
  region: GameRegionId;
  weight: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const WORLD_SPAWN_REGION_BOXES: Record<Exclude<GameRegionId, 'highlands' | 'dry-gorge'>, Omit<SpawnRegionBox, 'weight'>> = {
  'central-valley': { region: 'central-valley', minX: -54, maxX: 54, minZ: -36, maxZ: 48 },
  'old-city': { region: 'old-city', minX: -146, maxX: -76, minZ: -32, maxZ: 44 },
  'industrial-basin': { region: 'industrial-basin', minX: 72, maxX: 146, minZ: -32, maxZ: 48 },
  'south-frontier': { region: 'south-frontier', minX: -36, maxX: 66, minZ: 108, maxZ: 152 },
  'north-plateau': { region: 'north-plateau', minX: -46, maxX: 46, minZ: -136, maxZ: -74 },
};

export interface SpawnCandidateOptions {
  nextRandom: () => number;
  world: WorldQueryAdapter;
  pathfinder: GridPathfinder;
  buildings: readonly GameBuilding[];
  getNodesNear: (x: number, z: number, radius: number) => SalvageNode[];
  hubAccess: { x: number; z: number };
  hubPos: { x: number; z: number };
  regionWeights: Partial<Record<GameRegionId, number>>;
  minHubClearance: number;
  minBuildingClearance: number;
  minNodeSpacing: number;
  maxSlope?: number;
  maxAttempts?: number;
  requireRegionMatch?: boolean;
}

export interface ValidSpawnPoint {
  x: number;
  z: number;
  region: GameRegionId;
}

function pickWeightedRegion(
  weights: Partial<Record<GameRegionId, number>>,
  nextRandom: () => number,
): Omit<SpawnRegionBox, 'weight'> | null {
  const entries: Array<{ box: Omit<SpawnRegionBox, 'weight'>; weight: number }> = [];
  let total = 0;
  for (const [id, box] of Object.entries(WORLD_SPAWN_REGION_BOXES)) {
    const w = weights[id as GameRegionId] ?? 0;
    if (w > 0) {
      entries.push({ box, weight: w });
      total += w;
    }
  }
  if (total <= 0 || entries.length === 0) return null;

  let roll = nextRandom() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry.box;
  }
  return entries[entries.length - 1].box;
}

/**
 * Shared deterministic spatial spawner used for both random rock spawns and
 * ruin scrap piles. Checks terrain slope, roads, gorge, hub/building clearance,
 * node spacing, and path reachability from the Hub.
 */
export function findDeterministicSpawnLocation(opts: SpawnCandidateOptions): ValidSpawnPoint | null {
  const maxSlope = opts.maxSlope ?? 0.16;
  const maxAttempts = opts.maxAttempts ?? 28;
  const bound = opts.world.playableHalf - 8;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const box = pickWeightedRegion(opts.regionWeights, opts.nextRandom);
    if (!box) return null;

    const rawX = box.minX + opts.nextRandom() * (box.maxX - box.minX);
    const rawZ = box.minZ + opts.nextRandom() * (box.maxZ - box.minZ);
    const x = Math.round(rawX * 2) / 2;
    const z = Math.round(rawZ * 2) / 2;

    if (Math.abs(x) > bound || Math.abs(z) > bound) continue;
    const region = opts.world.classifyRegion(x, z);
    if (region === 'dry-gorge' || region === 'highlands') continue;
    if (opts.requireRegionMatch && region !== box.region) continue;

    if (opts.world.sampleSlope(x, z) > maxSlope) continue;
    if (opts.world.sampleHighwayDistance(x, z) <= 7.5) continue;
    if (opts.world.sampleTrailDistance(x, z) <= 4.6) continue;
    if (opts.world.isPropBlocked(x, z)) continue;

    if (Math.hypot(x - opts.hubPos.x, z - opts.hubPos.z) < opts.minHubClearance) continue;

    let tooCloseBuilding = false;
    for (const b of opts.buildings) {
      if (
        Math.abs(x - b.x) < b.padW * 0.5 + opts.minBuildingClearance &&
        Math.abs(z - b.z) < b.padD * 0.5 + opts.minBuildingClearance
      ) {
        tooCloseBuilding = true;
        break;
      }
    }
    if (tooCloseBuilding) continue;

    const nearby = opts.getNodesNear(x, z, opts.minNodeSpacing + 2);
    let tooCloseNode = false;
    for (const n of nearby) {
      if (n.amount <= 0 && n.growthStage !== 'stump' && n.growthStage !== 'sapling') continue;
      if (Math.hypot(x - n.x, z - n.z) < opts.minNodeSpacing) {
        tooCloseNode = true;
        break;
      }
    }
    if (tooCloseNode) continue;

    const cell = opts.pathfinder.worldToCell(x, z);
    if (!opts.pathfinder.isCellWalkable(cell.gx, cell.gz)) continue;

    const path = opts.pathfinder.findPath(opts.hubAccess.x, opts.hubAccess.z, x, z, false);
    if (path.length === 0) continue;

    return { x, z, region };
  }

  return null;
}
