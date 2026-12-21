/**
 * Every building as a picture: what goes in → the building → what comes out, plus a 2-word
 * purpose. Players skip text, so this strip is the first thing they see in the build menu,
 * while placing, on the Building Card and in building code.
 */
import { BUILDING_DEFS, type BuildingType } from '../../sim/defs';
import type { IconName } from '../Icons';

export interface RecipeItem {
  icon: IconName;
  /** Big number or short value on the chip ("2", "60 kW"). */
  n?: string;
  label: string;
}

export interface Recipe {
  /** Why you build it, in 2 or 3 words. */
  tag: string;
  inputs: RecipeItem[];
  outputs: RecipeItem[];
}

const RECIPES: Record<BuildingType, Recipe> = {
  hub: {
    tag: 'Camp storage',
    inputs: [{ icon: 'materials', label: 'What you gather' }],
    outputs: [{ icon: 'storage', n: '80', label: 'Storage' }],
  },
  generator: {
    tag: 'Main power',
    inputs: [],
    outputs: [{ icon: 'power', n: '60 kW', label: 'Power' }],
  },
  shelter: {
    tag: 'Beds for newcomers',
    inputs: [],
    outputs: [{ icon: 'home', n: '3', label: 'Beds' }],
  },
  warehouse: {
    tag: 'More storage',
    inputs: [],
    outputs: [{ icon: 'storage', n: '+240', label: 'Storage' }],
  },
  water: {
    tag: 'Water for farms',
    inputs: [],
    outputs: [{ icon: 'water', label: 'Water' }],
  },
  farm: {
    tag: 'Feeds people',
    inputs: [{ icon: 'water', label: 'Water' }],
    outputs: [{ icon: 'food', label: 'Food' }],
  },
  solar: {
    tag: 'Daytime power',
    inputs: [],
    outputs: [{ icon: 'power', n: '+25 kW', label: 'Day Power' }],
  },
  substation: {
    tag: 'Night battery',
    inputs: [{ icon: 'power', label: 'Day Surplus' }],
    outputs: [{ icon: 'power', n: '200 kWh', label: 'Night Power' }],
  },
  workshop: {
    tag: 'Fixes machines',
    inputs: [
      { icon: 'materials', n: '2', label: 'Materials' },
      { icon: 'text', label: 'Your order' },
    ],
    outputs: [{ icon: 'repairKits', n: '1', label: 'Repair Kit' }],
  },
  comms: {
    tag: 'Machines talk',
    inputs: [],
    outputs: [{ icon: 'say', label: 'Messages' }],
  },
  lamp: {
    tag: 'Night lighting',
    inputs: [],
    outputs: [{ icon: 'solar', label: 'Warm Light' }],
  },
  garage: {
    tag: 'Buggy upgrades',
    inputs: [{ icon: 'materials', label: 'Materials' }],
    outputs: [{ icon: 'hauler', label: 'Upgrades' }],
  },
};

/** The full recipe, with power and workers taken from the building's own numbers. */
export function recipeFor(type: BuildingType): Recipe {
  const def = BUILDING_DEFS[type];
  const r = RECIPES[type];
  const inputs: RecipeItem[] = [...r.inputs];
  if (def.jobs > 0) inputs.push({ icon: 'people', n: String(def.jobs), label: 'Workers' });
  if (def.powerKw > 0) inputs.push({ icon: 'power', n: `${def.powerKw} kW`, label: 'Power' });
  return { tag: r.tag, inputs, outputs: r.outputs };
}
