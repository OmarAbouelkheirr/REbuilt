import { describe, expect, it } from 'vitest';
import {
  FARM_ROUTE_ORDER,
  GEN_STARTUP_ORDER,
  LAMP_BATTERY_ORDER,
  LAMP_NIGHT_ORDER,
  NADIA_EXPLORE_ORDER,
  PUMP_POWER_ORDER,
  PUMP_SITE_ORDER,
  SITE_LIST_ORDER,
  TRIP_COUNTER_ORDER,
  TWO_CARTS_ORDER,
  TWO_SITES_ORDER,
  WAREHOUSE_CALL_ORDER,
  WAREHOUSE_FULL_ORDER,
  WORK_ORDER_TEMPLATES,
  getMandatoryOrderForChapter,
  getOrdersForChapter,
} from '../../src/game/content/workOrders';
import { BUILDING_ALLOWED_COMMANDS } from '../../src/game/sim/buildingEval';
import { BUILDING_DEFS } from '../../src/game/sim/defs';
import { GameWorld } from '../../src/game/sim/world';
import { buildTerrainOracle } from '../../src/game/terrain';
import { buildBuildingIntro } from '../../src/game/ui/BuildingIntroCard';

describe('Part 3 work order catalog contract', () => {
  it('assigns exactly one mandatory work order to chapters 2..9 (none for Ch1) with full metadata', () => {
    expect(getMandatoryOrderForChapter('1')).toBeUndefined();
    for (let ch = 2; ch <= 9; ch++) {
      const id = String(ch);
      const mandatory = WORK_ORDER_TEMPLATES.filter((t) => t.chapter === id && t.mandatory);
      expect(mandatory, `Chapter ${id} mandatory count`).toHaveLength(1);
      const tpl = getMandatoryOrderForChapter(id)!;
      expect(tpl.building).toBeTruthy();
      expect(['intro', 'explain']).toContain(tpl.kind);
      expect(tpl.realWorld.ar.length).toBeGreaterThan(0);
      expect(tpl.realWorld.en.length).toBeGreaterThan(0);
      expect(tpl.fallback.kid.ar.length).toBeGreaterThan(0);
      expect(tpl.fallback.kid.en.length).toBeGreaterThan(0);
      expect(tpl.fallback.adult.ar.length).toBeGreaterThan(0);
      expect(tpl.fallback.adult.en.length).toBeGreaterThan(0);
    }
    expect(getOrdersForChapter('3').map((t) => t.id)).toContain('lamp-night');
    expect(getOrdersForChapter('4').map((t) => t.id)).toEqual(
      expect.arrayContaining(['farm-night-light', 'workshop-materials', 'farm-route']),
    );
    expect(getOrdersForChapter('8').map((t) => t.id)).toContain('lamp-battery');
  });

  it('builds 3-tier BuildingIntroCard data from defs.ts for every work order building', () => {
    for (const tpl of WORK_ORDER_TEMPLATES) {
      const info = buildBuildingIntro(tpl.building, tpl.kind);
      expect(info.label).toBe(BUILDING_DEFS[tpl.building].label);
      expect(info.inIcon.length).toBeGreaterThan(0);
      expect(info.outIcon.length).toBeGreaterThan(0);
      expect(info.shortLine.ar.length).toBeGreaterThan(0);
      expect(info.shortLine.en.length).toBeGreaterThan(0);
      expect(info.specsLine.length).toBeGreaterThan(0);
    }
  });
});

describe('Part 3 simulation grading for new templates', () => {
  it('grades Ch1 gen-startup (Mara load ordering)', () => {
    expect(GEN_STARTUP_ORDER.grade('turn on all', 'kid').ok).toBe(false);
    expect(GEN_STARTUP_ORDER.grade('turn on lamp\nturn on hub\nturn on camp', 'kid').ok).toBe(false);
    expect(GEN_STARTUP_ORDER.grade('turn on hub\nturn on lamp\nturn on camp', 'kid').ok).toBe(true);
  });

  it('grades Ch2 pump-site and two-sites', () => {
    expect(PUMP_SITE_ORDER.grade('go to hub\ndrop all', 'blocks').ok).toBe(false);
    expect(
      PUMP_SITE_ORDER.grade('go to scrap pile\npick up materials\ngo to building site\ndrop all', 'blocks').ok,
    ).toBe(true);
    expect(
      PUMP_SITE_ORDER.grade('go to scrap pile\npick up materials\ngo to building site\ndrop all', 'coder').ok,
    ).toBe(false);
    expect(
      PUMP_SITE_ORDER.grade(
        'go to scrap pile\npick up materials\ngo to building site\ndrop all\ngo to hub',
        'coder',
      ).ok,
    ).toBe(true);
    expect(TWO_SITES_ORDER.grade('go to building site\ndrop all', 'blocks').ok).toBe(false);
    expect(
      TWO_SITES_ORDER.grade('go to building site\ndrop all\ngo to building site\ndrop all', 'blocks').ok,
    ).toBe(true);
  });

  it('grades Ch3 trip-counter (rejects hardcoded constant 99)', () => {
    expect(TRIP_COUNTER_ORDER.grade('set trips to 99\nsay 99', 'blocks').ok).toBe(false);
    expect(TRIP_COUNTER_ORDER.grade('set trips to 0\nset trips to trips + 1\nsay trips', 'blocks').ok).toBe(true);
    expect(TRIP_COUNTER_ORDER.grade('set trips to 0\nset trips to trips + 1\nsay trips', 'coder').ok).toBe(false);
    expect(
      TRIP_COUNTER_ORDER.grade('if hub is full:\n    stop\nset trips to 0\nset trips to trips + 1\nsay trips', 'coder')
        .ok,
    ).toBe(true);
  });

  it('grades Ch4 farm-route, Ch5 two-carts & pump-power, Ch6 site-list, Ch7 warehouse-full, Ch8 warehouse-call, Ch9 nadia-explore', () => {
    expect(FARM_ROUTE_ORDER.grade('route output to warehouse', 'blocks').ok).toBe(false);
    expect(
      FARM_ROUTE_ORDER.grade('if supplies in hub < 10:\n    route output to hub\nelse:\n    route output to warehouse', 'blocks').ok,
    ).toBe(true);

    expect(TWO_CARTS_ORDER.grade('go to scrap pile', 'blocks').ok).toBe(false);
    expect(TWO_CARTS_ORDER.grade('function haul():\n    go to scrap pile\nhaul()\nhaul()', 'blocks').ok).toBe(true);
    expect(TWO_CARTS_ORDER.grade('function haul():\n    go to scrap pile\nhaul()\nhaul()', 'coder').ok).toBe(false);
    expect(TWO_CARTS_ORDER.grade('function haul(s, d):\n    go to s\nhaul("a", "b")\nhaul("c", "b")', 'coder').ok).toBe(true);

    expect(PUMP_POWER_ORDER.grade('turn on', 'blocks').ok).toBe(false);
    expect(
      PUMP_POWER_ORDER.grade('if is_day or battery_percent >= 30:\n    turn on\nelse:\n    turn off', 'blocks').ok,
    ).toBe(true);

    expect(SITE_LIST_ORDER.grade('go to hub', 'blocks').ok).toBe(false);
    expect(SITE_LIST_ORDER.grade('set sites to ["shelter", "battery"]\nfor each s in sites:\n    go to s', 'blocks').ok).toBe(true);

    expect(WAREHOUSE_FULL_ORDER.grade('drop all', 'blocks').ok).toBe(false);
    expect(WAREHOUSE_FULL_ORDER.grade('try:\n    drop all\non error:\n    go to hub', 'blocks').ok).toBe(true);

    expect(WAREHOUSE_CALL_ORDER.grade('say "hi"', 'blocks').ok).toBe(false);
    expect(WAREHOUSE_CALL_ORDER.grade('send "low"\nwhen message "low":\n    go to warehouse', 'blocks').ok).toBe(true);

    expect(NADIA_EXPLORE_ORDER.grade('wait 10 seconds', 'blocks').ok).toBe(false);
    expect(NADIA_EXPLORE_ORDER.grade('nadia.explore("far valley")\nwhen nadia returns:\n    say nadia.found', 'blocks').ok).toBe(true);
    expect(LAMP_NIGHT_ORDER.chapter).toBe('3');
    expect(LAMP_BATTERY_ORDER.chapter).toBe('8');
  });
});

describe('Part 3 sim mechanics', () => {
  it('sets generatorOverloaded on start and clears it on stabilizeGenerator', () => {
    const w = new GameWorld(buildTerrainOracle());
    w.addBuilding('generator', 0, 0, 0, 'damaged', { required: 2 });
    expect(w.generatorOverloaded).toBe(false);
    w.completeMinigame('generator');
    expect(w.generatorOverloaded).toBe(true);
    expect(w.power.overloaded).toBe(true);
    w.stabilizeGenerator();
    expect(w.generatorOverloaded).toBe(false);
    expect(w.power.overloaded).toBe(false);
    expect(w.flags.has('generator_stabilized')).toBe(true);
  });

  it('stops power consumption on ANY switched-off building (for ط7)', () => {
    const w = new GameWorld(buildTerrainOracle());
    w.addBuilding('generator', 0, 0, 0, 'operational');
    const pump = w.addBuilding('water', 10, 0, 0, 'operational');
    w.updatePower(0);
    expect(w.power.demand).toBe(BUILDING_DEFS.water.powerKw);
    pump.switchedOff = true;
    w.updatePower(0);
    expect(w.power.demand).toBe(0);
    expect(pump.powered).toBe(false);
  });

  it('marks warehouse programmable with send and say commands (for ط11)', () => {
    expect(BUILDING_DEFS.warehouse.programmable).toBe(true);
    expect(BUILDING_ALLOWED_COMMANDS.warehouse?.has('send')).toBe(true);
    expect(BUILDING_ALLOWED_COMMANDS.warehouse?.has('say')).toBe(true);
  });
});
