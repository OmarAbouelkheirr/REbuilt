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
  substation: 'power',
  workshop: 'gear',
  comms: 'hub',
  lamp: 'solar',
  garage: 'hauler',
};

export const RESOURCE_ICON = {
  materials: 'materials',
  supplies: 'food',
  repairKits: 'repairKits',
} as const satisfies Record<string, IconName>;

export const PROFESSION_ICON = {
  worker: 'roleWorker',
  engineer: 'roleEngineer',
  farmer: 'roleFarmer',
  scout: 'roleScout',
  mechanic: 'roleMechanic',
} as const satisfies Record<string, IconName>;
