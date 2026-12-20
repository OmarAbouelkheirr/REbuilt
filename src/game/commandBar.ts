import type { CampaignDirector } from './content/missions';
import { BUILDING_DEFS, type BuildingType } from './sim/defs';
import type { GameWorld } from './sim/world';

/**
 * What the player can use right now: which command-bar buttons show and which buildings the Shop
 * lets them place. The HUD and HUB both read this, so HUB never points at a button the player
 * cannot see yet.
 */
export interface CommandBarAvailability {
  build: boolean;
  programs: boolean;
  library: boolean;
  report: boolean;
  logs: boolean;
  /** Buildable types the player has unlocked, in definition order. */
  unlockedBuildings: BuildingType[];
}

type DirectorLike = Pick<CampaignDirector, 's'> | null | undefined;

function isFreePlay(director: DirectorLike): boolean {
  return director?.s?.phase === 'free';
}

/** The Shop's lock rule for one building type. */
export function isBuildingUnlocked(world: GameWorld, type: BuildingType, freePlay: boolean): boolean {
  const d = BUILDING_DEFS[type];
  return freePlay || !d.requires || world.flags.has(d.requires) || world.library.has(d.requires);
}

export function commandBarAvailability(world: GameWorld, director: DirectorLike): CommandBarAvailability {
  const freePlay = isFreePlay(director);
  const missionIdx = director?.s?.missionIndex ?? 0;
  const buildable = (Object.keys(BUILDING_DEFS) as BuildingType[]).filter((t) => BUILDING_DEFS[t].buildable);
  const unlockedBuildings = buildable.filter((t) => isBuildingUnlocked(world, t, freePlay));
  return {
    build: freePlay || unlockedBuildings.length > 0,
    programs: world.programs.some((p) => !p.readOnly),
    library: world.library.size > 0 || world.flags.has('library_open'),
    report: freePlay || missionIdx >= 3 || world.flags.has('bp-water'),
    logs: freePlay || missionIdx >= 4 || world.flags.has('logs_unlocked'),
    unlockedBuildings,
  };
}
