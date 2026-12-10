import { sampleWorldHeight } from '../../world/mapTerrain';

/**
 * The opening film's city is a set far north of the valley map, out of sight of every gameplay
 * camera (the film camera's far plane is 1500 m). Its ground is flat at y = 0.
 */
export const CITY_ORIGIN = { x: 0, z: -2400 } as const;

/** True for points on the city set (anything far north of the 560 m valley map). */
export function onCitySet(z: number): boolean {
  return z < -1200;
}

/** Ground height for film cameras and actors: flat on the city set, the valley terrain elsewhere. */
export function filmGroundHeight(x: number, z: number): number {
  return onCitySet(z) ? 0 : sampleWorldHeight(x, z);
}
