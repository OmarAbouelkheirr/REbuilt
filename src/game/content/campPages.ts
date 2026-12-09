/**
 * One plain description per building, shared by the Building Card and the Field Manual's
 * Camp pages, so the game always explains a building the same way.
 */
import { BUILDING_DEFS, type BuildingType } from '../sim/defs';

export const BUILDING_DOES: Record<BuildingType, string> = {
  hub: 'The heart of the camp. It stores what you gather and lets you see and program the machines.',
  generator: 'Makes 60 kW of power for every building in the camp. There is only one.',
  shelter: 'A home for 3 people. New settlers only come when there is a free bed.',
  warehouse: 'Extra storage for when the Hub fills up. Haulers can drop their cargo here.',
  water: 'Pumps clean water. Hydro Farms can’t grow anything without it.',
  farm: 'Grows Food for your settlers. It needs power, water and someone working in it.',
  solar: 'Adds 25 kW of daytime power (0 kW at night). Pair with a Battery Bank to store surplus for night.',
  substation: 'Stores 200 kWh of daytime solar surplus and discharges up to 30 kW automatically at night.',
  workshop: 'Turns 2 Materials into 1 Repair Kit. Kits fix broken machines.',
  comms: 'Carries radio messages between machines (“send” and “when message”).',
  lamp: 'Lights up nearby buildings at night so workers keep full speed. Program with turn on / turn off.',
  garage: 'Staffed by a Mechanic to upgrade your Scout Buggy (Turbo, Expanded Trunk, Floodlights).',
};

/** What breaks if this building stops: the reason it matters. */
export const BUILDING_IF_STOPPED: Record<BuildingType, string> = {
  hub: 'Everything stops: storage, settlers and machines all rely on the Hub.',
  generator: 'Every powered building switches off.',
  shelter: 'Fewer beds, so no newcomers.',
  warehouse: 'Less storage. Haulers get stuck when every store is full.',
  water: 'Hydro Farms stop growing Food.',
  farm: 'No new Food. Settlers get hungry and slow down.',
  solar: 'Less daytime power. Batteries charge slower.',
  substation: 'No stored night power — buildings relying on Solar switch off after sunset.',
  workshop: 'No new Repair Kits.',
  comms: 'Machines can’t send or hear messages.',
  lamp: 'Nearby buildings work at half speed in the dark at night.',
  garage: 'Scout Buggy upgrades pause until a Mechanic and Power are available.',
};

/** When to build one: the decision, in one line. */
export const BUILDING_WHEN: Record<BuildingType, string> = {
  hub: 'You start with it. Keep it powered and don’t let it fill up.',
  generator: 'You start with it. When the camp wants more than 60 kW, add Solar Arrays.',
  shelter: 'When every bed is taken and you want more workers.',
  warehouse: 'When the Hub is nearly full and haulers start waiting.',
  water: 'Before your first Hydro Farm: farms need water to grow.',
  farm: 'When Food lasts less than a day or two. One farm with 2 workers feeds about 10 people.',
  solar: 'When daytime power demand is close to 60 kW, or to charge Battery Banks faster.',
  substation: 'Whenever you rely on Solar Arrays and want full power to keep running all night.',
  workshop: 'When you need Repair Kits to fix machines.',
  comms: 'When you want night radio messages (Ch 10) or machine-to-machine radio.',
  lamp: 'Next to Farms & Workshops so workers stay at 100% speed at night.',
  garage: 'After discovering the Mechanic in Exploration (Ch 11) to upgrade your Scout Buggy.',
};

export const CAMP_PAGE_PREFIX = 'camp-';
export const campPageId = (t: BuildingType) => `${CAMP_PAGE_PREFIX}${t}`;

export function campPageType(id: string): BuildingType | null {
  if (!id.startsWith(CAMP_PAGE_PREFIX)) return null;
  const t = id.slice(CAMP_PAGE_PREFIX.length) as BuildingType;
  return t in BUILDING_DEFS ? t : null;
}
