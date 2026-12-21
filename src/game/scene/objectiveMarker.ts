import type { BuildingType } from '../sim/defs';
import type { EntityRef } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { sampleWorldHeight } from '../../world/mapTerrain';
import { projectToScreen } from './labelProjection';

/** Measured height of each building model, filled in as the models load. */
export const buildingTops = new Map<BuildingType, number>();

/** Name cards and alert pins shown over buildings: where each one is anchored and how tall it is on screen. */
export const buildingLabels = new Map<string, { height: number; px: number }>();

/** Arrow height over things that are not buildings (piles, machines, people). */
const LOW_TARGET = 3.6;
/** Keeps the arrow tip clear of the roof and its beacon light, also at the bottom of its bob. */
const ROOF_GAP = 2.2;
/** Keeps the arrow tip clear of a label below it. */
const LABEL_GAP = 1.4;

/** Height above the ground of the objective arrow: always over the roof, whatever the building. */
export function objectiveArrowHeight(world: GameWorld, ref: EntityRef): number {
  const b = ref.kind === 'building' ? world.building(ref.id) : undefined;
  if (!b) return LOW_TARGET;
  const top = buildingTops.get(b.type) ?? 6.5;
  // A building under construction only stands as high as it has been built.
  const built = b.state === 'construction' ? top * b.progress : top;
  return Math.max(LOW_TARGET, built + ROOF_GAP, labelTop(b.id, b.x, b.z) + LABEL_GAP);
}

/** World height of the top edge of a building's label at the current zoom (labels keep a fixed screen size). */
function labelTop(id: string, x: number, z: number): number {
  const label = buildingLabels.get(id);
  if (!label) return 0;
  const ground = sampleWorldHeight(x, z);
  const low = projectToScreen(x, ground + label.height, z);
  const high = projectToScreen(x, ground + label.height + 1, z);
  const pxPerUnit = low && high ? low.y - high.y : 0;
  return pxPerUnit > 1 ? label.height + label.px / pxPerUnit : label.height;
}

/** The "!" badge sits right above the arrow, over the middle of the building (not over its door). */
export const BADGE_ABOVE_ARROW = 1.7;

export function objectiveBadgePosition(world: GameWorld, ref: EntityRef): { x: number; z: number } | null {
  const b = ref.kind === 'building' ? world.building(ref.id) : undefined;
  return b ? { x: b.x, z: b.z } : world.entityPosition(ref);
}
