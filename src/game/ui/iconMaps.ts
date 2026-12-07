import type { IconName } from './Icons';

/** Icon for each building type, used by the build menu, inspector and goal card. */
export const BUILDING_ICON: Record<string, IconName> = {
  hub: 'hub',
  generator: 'generator',
  shelter: 'home',
  warehouse: 'storage',
  water: 'water',
  farm: 'food',
  solar: 'solar',
  workshop: 'gear',
  comms: 'hub',
};

export const RESOURCE_ICON = {
  materials: 'materials',
  supplies: 'food',
  repairKits: 'repairKits',
} as const satisfies Record<string, IconName>;
