import { parseProgram, ScriptRuntime } from '../../script';
import { GameWorld, type TerrainOracle } from '../sim/world';

/** Legacy MERIDIAN code running on the runaway hauler in the Prologue (read-only). */
export const PROLOGUE_HAULER_CODE = `# MERIDIAN LOGISTICS 4.2 | route R-7
# auto-patched 3 weeks ago
repeat forever:
    go to road east
    go to road west`;

/** Cart-1's first job, handed out as shuffled command cards: the player puts them in order. */
export const CART1_SHUFFLED = `drop all
go to hub
pick up materials
go to scrap pile`;

/** Cart-1's old supply route: the same four lines written out three times (mission 1.2). */
export const MERIDIAN_SUPPLY_ROUTE = `# MERIDIAN SUPPLY ROUTE 2.0 | written for a 3-trip shift
go to supply cache
pick up supplies
go to hub
drop all
go to supply cache
pick up supplies
go to hub
drop all
go to supply cache
pick up supplies
go to hub
drop all`;

/** Starting layout of the Home Valley (central settlement area of the existing 560 m map). */
export const LAYOUT = {
  hub: { x: 8, z: 0 },
  generator: { x: 26, z: -18, rot: 180 },
  roadEast: { x: -27, z: 18 },
  roadWest: { x: -46, z: 15 },
  roadsideScrap: { x: -38, z: 8 },
  scrapPile: { x: -12, z: 6 },
  eastScrap: { x: 38, z: 8 },
  northScrap: { x: -6, z: -16 },
  southScrap: { x: 18, z: 24 },
  westScrap: { x: -22, z: 20 },
  northeastScrap: { x: 34, z: -26 },
  supplyCache: { x: -24, z: -8 },
  cart2: { x: 42, z: 0 },
} as const;

/** Builds the starting world for a new campaign: the hero starts alone in the dark camp. */
export function createCampaignWorld(terrain: TerrainOracle): GameWorld {
  const w = new GameWorld(terrain);
  const hub = w.addBuilding('hub', LAYOUT.hub.x, LAYOUT.hub.z, 0, 'damaged', { required: 3 });
  hub.name = 'hub';
  w.addBuilding('generator', LAYOUT.generator.x, LAYOUT.generator.z, LAYOUT.generator.rot, 'damaged', {
    required: 3,
  });

  w.addNode('roadside scrap', 'materials', LAYOUT.roadsideScrap.x, LAYOUT.roadsideScrap.z, 6, 0);
  w.addNode('scrap pile', 'materials', LAYOUT.scrapPile.x, LAYOUT.scrapPile.z, 360, 14);
  // Side piles are small and finite (no regrowth from Chapter 5): scrap runs out and the camp must look further.
  w.addNode('east scrap pile', 'materials', LAYOUT.eastScrap.x, LAYOUT.eastScrap.z, 90, 14);
  w.addNode('north scrap pile', 'materials', LAYOUT.northScrap.x, LAYOUT.northScrap.z, 70, 12);
  w.addNode('south scrap pile', 'materials', LAYOUT.southScrap.x, LAYOUT.southScrap.z, 70, 12);
  w.addNode('west scrap pile', 'materials', LAYOUT.westScrap.x, LAYOUT.westScrap.z, 60, 12);
  w.addNode('northeast scrap pile', 'materials', LAYOUT.northeastScrap.x, LAYOUT.northeastScrap.z, 80, 14);
  w.addNode('supply cache', 'supplies', LAYOUT.supplyCache.x, LAYOUT.supplyCache.z, 180, 10);

  w.markers.push({ name: 'road east', ...LAYOUT.roadEast }, { name: 'road west', ...LAYOUT.roadWest });

  const hauler = w.addMachine('Hauler', LAYOUT.roadWest.x, LAYOUT.roadWest.z, 'malfunction', 2);
  const legacy = w.addProgram('MERIDIAN route R-7', PROLOGUE_HAULER_CODE, [hauler.id], true);
  hauler.programId = legacy.id;
  hauler.runtime = new ScriptRuntime(parseProgram(PROLOGUE_HAULER_CODE).program);

  w.addMachine('Cart-2', LAYOUT.cart2.x, LAYOUT.cart2.z, 'broken', 0, 1);

  // You start alone by the dark Hub. Carry scrap by hand to repair the Hub and Generator first.
  w.hero.x = 4;
  w.hero.z = 16;
  w.hero.yaw = Math.PI;
  return w;
}
