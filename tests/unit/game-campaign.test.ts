import { describe, expect, it } from 'vitest';
import {
  CART1_SHUFFLED,
  createCampaignWorld,
  LAYOUT,
  PROLOGUE_HAULER_CODE,
} from '../../src/game/content/scenario';
import { CampaignDirector, LESSON_PROGRAMS } from '../../src/game/content/missions';
import { editorPath, syncAutoPromotion } from '../../src/game/learningPath';
import { buildTerrainOracle } from '../../src/game/terrain';
import { GameWorld, TICK_SECONDS } from '../../src/game/sim/world';
import { cardsToSource, lineToCardIndex, sourceToCards } from '../../src/game/ui/editors/cards';
import { traceProgram } from '../../src/game/ui/panels/replayTrace';
import type { BuildingType } from '../../src/game/sim/defs';

function setup() {
  const w = createCampaignWorld(buildTerrainOracle());
  const d = new CampaignDirector();
  w.director = d;
  return { w, d };
}

/** Advances the world. Speech advances by itself; `skipTalk` clicks through it like an impatient player. */
function run(w: GameWorld, seconds: number, until?: () => boolean, skipTalk = true): boolean {
  const ticks = Math.round(seconds / TICK_SECONDS);
  for (let i = 0; i < ticks; i++) {
    if (skipTalk) w.dialogue = [];
    w.tick();
    if (until?.()) return true;
  }
  return until ? until() : true;
}

/** The chapter being played (null while between chapters). */
const missionId = (d: CampaignDirector) => (d.s.phase === 'active' ? d.mission?.id : undefined);

const SPOTS: Array<[number, number]> = [
  [4, 32],
  [16, 32],
  [28, 32],
  [-8, 30],
  [4, 44],
  [16, 44],
  [28, 44],
  [-8, 42],
  [4, 56],
  [16, 56],
];

function place(w: GameWorld, type: BuildingType) {
  const spot = SPOTS.find(([x, z]) => w.canPlace(type, x, z, 0).ok);
  expect(spot, `room for a ${type}`).toBeDefined();
  return w.placeConstruction(type, spot![0], spot![1], 0)!;
}

describe('Home Valley layout', () => {
  it('places every resource node and building on reachable ground', () => {
    const { w } = setup();
    for (const n of w.nodes) {
      const path = w.pathfinder.findPath(w.hero.x, w.hero.z, n.x, n.z);
      expect(path.length, n.name).toBeGreaterThan(0);
    }
    for (const b of w.buildings) {
      const path = w.pathfinder.findPath(w.hero.x, w.hero.z, b.accessX, b.accessZ);
      expect(path.length, b.name).toBeGreaterThan(0);
    }
  });

  it('allows building on the open ground south of the Hub but not on the Hub', () => {
    const { w } = setup();
    expect(w.canPlace('shelter', LAYOUT.hub.x, LAYOUT.hub.z, 0).ok).toBe(false);
    expect(SPOTS.some(([x, z]) => w.canPlace('shelter', x, z, 0).ok)).toBe(true);
  });

  it('starts alone by the dark Hub with no settlers or stockpile yet', () => {
    const { w } = setup();
    expect(w.settlers).toHaveLength(0);
    expect(w.totalStock('materials')).toBe(0);
    expect(w.totalStock('supplies')).toBe(0);
  });
});

describe('Opening chapters', () => {
  it('requires carrying scrap to the Hub before booting it', () => {
    const { w } = setup();
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    expect(w.fixBlocker(hub)).toMatch(/carry 3 materials/i);
  });

  it('plays Chapters 1–5 to free play: solo gather, mini-games, cards, loops, variables, conditions', () => {
    const { w, d } = setup();
    run(w, 0.2);
    expect(missionId(d)).toBe('1');

    // Chapter 1: player starts alone, gathers scrap by hand, delivers to Hub, solves Hub Boot mini-game.
    const scrap = w.nodes.find((n) => n.name === 'scrap pile')!;
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    const gen = w.buildings.find((b) => b.type === 'generator')!;
    w.heroInteract({ kind: 'node', id: scrap.id });
    expect(run(w, 40, () => Boolean(w.hero.carrying))).toBe(true);
    w.heroInteract({ kind: 'building', id: hub.id });
    expect(run(w, 40, () => hub.delivered >= hub.required)).toBe(true);
    expect(w.fixBlocker(hub)).toBeNull();
    expect(w.completeMinigame('hub')).toBe(true);
    expect(run(w, 2, () => d.s.objectiveIndex >= 2)).toBe(true);
    expect(missionId(d)).toBe('1');
    expect(w.flags.has('hub_powered')).toBe(true);
    expect(w.settlers).toHaveLength(0);

    // Chapter 1 (second half): Generator — shorter gather + guided mini-game.
    w.heroInteract({ kind: 'node', id: scrap.id });
    expect(run(w, 40, () => Boolean(w.hero.carrying))).toBe(true);
    w.heroInteract({ kind: 'building', id: gen.id });
    expect(run(w, 40, () => gen.delivered >= gen.required)).toBe(true);
    expect(w.completeMinigame('generator')).toBe(true);
    // Chapter 1 completes cleanly after booting the Hub and starting the Generator (Cart-1 in Ch2 is the first programming mission).
    expect(run(w, 2, () => d.s.phase === 'offer')).toBe(true);
    expect(w.flags.has('generator_stabilized')).toBe(true);
    expect(w.workOrders.active).toBeNull();
    d.accept(w);
    expect(missionId(d)).toBe('2');
    expect(w.settlers.map((s) => s.name)).toEqual(['Mara', 'Teo', 'Ruth']);
    expect(w.settlers.map((s) => s.canWork)).toEqual([true, true, false]);
    expect(w.library.has('construction')).toBe(true);

    // Chapter 3: stop runaway hauler, repair it, teach Sequence with Cards.
    const hauler = w.machines.find((m) => m.name === 'Hauler')!;
    w.heroShutDown(hauler.id);
    expect(run(w, 90, () => hauler.state === 'broken')).toBe(true);
    w.heroInteract({ kind: 'machine', id: hauler.id });
    expect(run(w, 60, () => hauler.name === 'Cart-1')).toBe(true);
    expect(w.library.has('sequence') && w.library.has('commands')).toBe(true);

    const prog = w.program(hauler.programId!)!;
    expect(prog.source).toBe(CART1_SHUFFLED);
    const cards = sourceToCards(prog.source)!;
    expect(cards.steps.map((s) => s.verb)).toEqual(['drop', 'go', 'pick', 'go']);
    const ordered = { ...cards, steps: [cards.steps[3], cards.steps[2], cards.steps[1], cards.steps[0]] };
    expect(w.setProgramSource(prog.id, cardsToSource(ordered))).toEqual([]);
    expect(w.runProgram(prog.id).ok).toBe(true);
    expect(run(w, 120, () => d.s.objectiveIndex >= 3)).toBe(true);
    // Chapter 2 cannot complete until Ruth's mandatory Water Pump site request is solved.
    expect(missionId(d)).toBe('2');
    expect(run(w, 10, () => w.workOrders.active?.id === 'pump-site')).toBe(true);
    expect(w.gradeWorkOrder('go to hub\ndrop all')?.ok).toBe(false);
    expect(missionId(d)).toBe('2');
    expect(
      w.gradeWorkOrder('go to scrap pile\npick up materials\ngo to building site\ndrop all')?.ok,
    ).toBe(true);
    expect(run(w, 10, () => d.s.phase === 'offer')).toBe(true);
    d.accept(w);
    expect(missionId(d)).toBe('3');
    const child = { age_band: 'under_10', experience: 'first_time', name: null } as const;
    // After 1 completed objective ('order'), not yet 2-in-a-row -> stays in Cards with no offer.
    expect(editorPath(child, 'loop', d.s.learningPath)).toMatchObject({ start: 'Cards', offer: undefined });
    expect(w.library.has('loops')).toBe(true);

    // Chapter 4: Loops (cards) -> Real Code + Variables -> Conditions.
    const looped = cardsToSource({ ...ordered, repeat: 'times', times: 4 });
    expect(w.setProgramSource(prog.id, looped)).toEqual([]);
    expect(w.runProgram(prog.id).ok).toBe(true);
    expect(run(w, 400, () => d.s.objectiveIndex >= 1)).toBe(true);
    expect(w.flags.has('text_editing')).toBe(true);
    // 2 consecutive >= 85 ('order', 'loop') below soft ceiling -> auto-promotes to Blocks (level 1).
    expect(editorPath(child, 'variables', d.s.learningPath)).toMatchObject({
      level: 1,
      start: 'Blocks',
      preview: false,
      promoted: { level: 1, label: 'Blocks', mode: 'Blocks' },
    });
    syncAutoPromotion(d.s.learningPath, child, 'variables');
    expect(w.library.has('variables')).toBe(true);

    // Lessons never overwrite the player's own code: Cart-1 keeps the program they wrote.
    const cart = () => hauler.programId!;
    const ownSource = w.program(cart())!.source;
    expect(run(w, 90, () => !d.s.pendingLesson)).toBe(true);
    expect(w.program(cart())!.source).toBe(ownSource);
    expect(w.program(cart())!.source).not.toBe(LESSON_PROGRAMS.variables);
    expect(w.runProgram(cart()).ok).toBe(true);
    expect(run(w, 200, () => !!hauler.runtime?.finished)).toBe(true);
    expect(hauler.runtime?.error).toBeFalsy();

    w.flags.add('typed_program');
    const withVar =
      'set trips to 0\nrepeat 2 times:\n    go to east scrap pile\n    pick up materials\n    go to hub\n    drop all\n    set trips to trips + 1\n    say trips';
    expect(w.setProgramSource(cart(), withVar)).toEqual([]);
    expect(w.runProgram(cart()).ok).toBe(true);
    expect(run(w, 200, () => d.s.objectiveIndex >= 2)).toBe(true);
    expect(w.flags.has('machine_said_number')).toBe(true);
    // Blocks was accepted one objective ago. Only scores earned on Blocks count toward the next
    // rung, and at the soft ceiling that takes three, so no Preview offer yet.
    expect(editorPath(child, 'conditions', d.s.learningPath)).toMatchObject({
      available: ['Blocks'],
      preview: false,
      offer: undefined,
    });
    expect(w.library.has('conditionals')).toBe(true);
    // The Hub is nearly full, so the plain route crashes on its first drop.
    expect(run(w, 90, () => !d.s.pendingLesson)).toBe(true);
    expect(w.program(cart())!.source).toBe(withVar);
    expect(w.runProgram(cart()).ok).toBe(true);
    expect(run(w, 120, () => hauler.state === 'error')).toBe(true);
    expect(hauler.runtime?.error?.message).toMatch(/full/);

    const withCond =
      'repeat 2 times:\n    if hub is full:\n        wait 2 seconds\n    else:\n        go to scrap pile\n        pick up materials\n        go to hub\n        drop all';
    expect(w.setProgramSource(cart(), withCond)).toEqual([]);
    expect(w.runProgram(cart()).ok).toBe(true);
    expect(run(w, 10, () => d.s.objectiveIndex >= 3)).toBe(true);
    // Chapter 3 cannot complete until Teo's mandatory Floodlight request (ط1) is solved (player builds Floodlight first).
    expect(missionId(d)).toBe('3');
    expect(w.buildings.some((b) => b.type === 'lamp')).toBe(false);
    expect(run(w, 10, () => w.workOrders.active?.id === 'lamp-night')).toBe(true);
    const ch3Lamp = w.addBuilding('lamp', -4, 8, 0, 'operational');
    expect(w.runBuildingCode(ch3Lamp.id, 'turn on').ok).toBe(true);
    expect(w.workOrders.isSolved('lamp-night')).toBe(false);
    expect(missionId(d)).toBe('3');
    expect(w.runBuildingCode(ch3Lamp.id, 'if is_night:\n    turn on\nelse:\n    turn off').ok).toBe(true);
    expect(w.workOrders.isSolved('lamp-night')).toBe(true);
    expect(run(w, 10, () => d.s.phase === 'offer')).toBe(true);

    // Chapter 4: problem-first progressive unlocks (Water -> Farm -> Warehouse -> Shelter -> Solar -> Workshop -> Floodlight).
    d.accept(w);
    expect(missionId(d)).toBe('4');
    expect(w.flags.has('bp-water')).toBe(true);
    expect(w.flags.has('bp-farm')).toBe(false);
    const forever = w.addProgram(
      'Materials loop',
      'repeat forever:\n    if hub is full:\n        wait 2 seconds\n    else:\n        go to scrap pile\n        pick up materials\n        go to hub\n        drop all',
      [hauler.id],
    );
    expect(w.runProgram(forever.id).ok).toBe(true);
    place(w, 'water');
    expect(run(w, 600, () => w.buildings.some((b) => b.type === 'water' && b.state === 'operational'))).toBe(true);
    const waterB = w.buildings.find((b) => b.type === 'water' && b.state === 'operational')!;
    expect(w.runBuildingCode(waterB.id, 'pump water').ok).toBe(true);
    expect(run(w, 10, () => w.flags.has('bp-farm'))).toBe(true);
    place(w, 'farm');
    expect(run(w, 600, () => w.buildings.some((b) => b.type === 'farm' && b.state === 'operational'))).toBe(true);
    const farmB = w.buildings.find((b) => b.type === 'farm' && b.state === 'operational')!;
    expect(w.runBuildingCode(farmB.id, 'route output to hub').ok).toBe(true);
    expect(run(w, 10, () => w.flags.has('bp-warehouse'))).toBe(true);
    expect(w.library.has('dependency')).toBe(true);
    place(w, 'warehouse');
    expect(run(w, 900, () => w.buildings.some((b) => b.type === 'warehouse' && b.state === 'operational'))).toBe(true);
    const whB = w.buildings.find((b) => b.type === 'warehouse' && b.state === 'operational')!;
    expect(w.runBuildingCode(whB.id, 'say "Warehouse ready"').ok).toBe(true);
    expect(run(w, 10, () => w.flags.has('bp-shelter'))).toBe(true);
    // Once Warehouse is built, haul to Warehouse so Cart-1 never gets blocked by a full Hub.
    expect(
      w.setProgramSource(
        forever.id,
        'repeat forever:\n    go to scrap pile\n    pick up materials\n    go to warehouse\n    drop all',
      ),
    ).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    place(w, 'shelter');
    expect(run(w, 900, () => w.flags.has('bp-solar'))).toBe(true);
    place(w, 'solar');
    // Chapter 4 test focuses on the build chain + Floodlight flow; keep crew fed only after checking starvation isn't deadlocked.
    expect(run(w, 1200, () => w.flags.has('bp-workshop'))).toBe(true);
    place(w, 'workshop');
    expect(run(w, 1200, () => w.buildings.some((b) => b.type === 'workshop' && b.state === 'operational'))).toBe(true);
    // Chapter 5 final condition problem: build & program a Floodlight near the Hydro Farm for night lighting
    const nearOffsets: Array<[number, number]> = [
      [8, 0],
      [-8, 0],
      [0, 8],
      [0, -8],
      [10, 10],
      [-10, 10],
      [10, -10],
      [-10, -10],
      [14, 0],
      [-14, 0],
      [0, 14],
    ];
    const lampSpot = nearOffsets
      .map(([dx, dz]) => [farmB.x + dx, farmB.z + dz] as [number, number])
      .find(([x, z]) => w.canPlace('lamp', x, z, 0).ok);
    const placedLamp = lampSpot ? w.placeConstruction('lamp', lampSpot[0], lampSpot[1], 0)! : place(w, 'lamp');
    expect(run(w, 600, () => placedLamp.state === 'operational')).toBe(true);
    const lamp = placedLamp;
    expect(w.runBuildingCode(lamp.id, 'if is_night:\n    turn on\nelse:\n    turn off').ok).toBe(true);
    if (d.s.phase === 'active' && missionId(d) === '4') {
      expect(run(w, 10, () => d.s.objectiveIndex >= 7 || d.s.phase === 'offer')).toBe(true);
      if (d.s.phase === 'active') {
        // Chapter 4 cannot complete until Ruth's mandatory Farm lighting request (ط3) is solved.
        expect(run(w, 15, () => w.workOrders.active?.id === 'farm-night-light')).toBe(true);
        expect(w.runBuildingCode(lamp.id, 'if is_night:\n    turn on\nelse:\n    turn off').ok).toBe(true);
      }
    }
    expect(w.workOrders.isSolved('farm-night-light')).toBe(true);
    expect(run(w, 15, () => d.s.phase === 'offer')).toBe(true);
    d.accept(w);
    expect(missionId(d)).toBe('5');

    // Chapter 6: Building Code (Workshop I/O + actual crafted kit) -> Function Define/Call -> Parameters (both piles) -> Return.
    const workshop = w.buildings.find((b) => b.type === 'workshop')!;
    // A Workshop with no orders makes nothing, however long it stands.
    expect(w.workshopHasOrder(workshop)).toBe(false);
    const kitsAtWsStart = w.totalStock('repairKits');
    expect(run(w, 60, () => w.totalStock('materials') >= 4)).toBe(true);
    expect(w.totalStock('repairKits')).toBe(kitsAtWsStart);
    const bRes = w.runBuildingCode(
      workshop.id,
      'route output to warehouse\nif materials >= 4:\n    craft repair kit',
    );
    expect(bRes.ok).toBe(true);
    expect(workshop.outputTarget).toBe('warehouse');
    expect(w.totalStock('repairKits')).toBeGreaterThanOrEqual(kitsAtWsStart + 1);
    // Building code can't mint goods: a loop of crafts makes nothing extra during the cooldown.
    const kits = w.totalStock('repairKits');
    w.runBuildingCode(workshop.id, 'repeat 30 times:\n    craft repair kit');
    expect(w.totalStock('repairKits')).toBe(kits);
    expect(run(w, 5, () => d.s.objectiveIndex >= 1)).toBe(true);
    // The kit is what fixes Cart-2.
    const cart2 = w.machines.find((m) => m.name === 'Cart-2')!;
    expect(cart2.state).toBe('broken');
    const kitsBefore = w.totalStock('repairKits');
    w.heroInteract({ kind: 'machine', id: cart2.id });
    expect(run(w, 120, () => cart2.state !== 'broken')).toBe(true);
    expect(w.totalStock('repairKits')).toBe(kitsBefore - 1);
    expect(run(w, 5, () => d.s.objectiveIndex >= 2)).toBe(true);
    expect(w.library.has('functions')).toBe(true);
    // Player's own Cart-1 script is NEVER overwritten when Functions unlocks!
    expect(hauler.programId).toBe(forever.id);

    // 6.2: Function define & call — must actually drive & deliver.
    expect(
      w.setProgramSource(
        forever.id,
        'function bring_scrap():\n    go to scrap pile\n    pick up materials\n    go to warehouse\n    drop all\nbring_scrap()',
      ),
    ).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    expect(run(w, 120, () => d.s.objectiveIndex >= 3)).toBe(true);
    expect(w.library.has('parameters')).toBe(true);
    // Player's own Cart-1 script is NEVER overwritten when Parameters unlocks!
    expect(hauler.programId).toBe(forever.id);

    // 6.3: Parameters — must actually pick up from BOTH scrap pile AND east scrap pile.
    expect(
      w.setProgramSource(
        forever.id,
        'function haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\nhaul("scrap pile", "warehouse")\nhaul("east scrap pile", "warehouse")',
      ),
    ).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    expect(run(w, 240, () => d.s.objectiveIndex >= 4)).toBe(true);
    expect(w.library.has('return-values')).toBe(true);

    // 6.4: Return value — must return a place and complete a real delivery with it.
    expect(
      w.setProgramSource(
        forever.id,
        'function pick_store():\n    if hub is full:\n        return "warehouse"\n    else:\n        return "hub"\nfunction haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\nset target to pick_store()\nhaul("scrap pile", target)',
      ),
    ).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    expect(run(w, 120, () => d.s.objectiveIndex >= 5)).toBe(true);
    // Chapter 5 (merged logs objectives): open Camp Report, log from Cart-1, log from Workshop.
    w.flags.add('opened_report');
    expect(run(w, 2, () => d.s.objectiveIndex >= 6)).toBe(true);
    expect(w.setProgramSource(forever.id, 'say "Haul done"')).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    w.flags.add('opened_console');
    expect(run(w, 5, () => d.s.objectiveIndex >= 7)).toBe(true);
    expect(w.logs.some((l) => l.sourceKind === 'machine' && l.message === 'Haul done')).toBe(true);

    const logBRes = w.runBuildingCode(workshop.id, 'route output to warehouse\nsay "Kit ready"');
    expect(logBRes.ok).toBe(true);
    expect(w.logs.some((l) => l.sourceKind === 'building' && l.message === 'Kit ready')).toBe(true);
    expect(run(w, 5, () => d.s.objectiveIndex >= 8)).toBe(true);
    // Chapter 5 cannot complete until Mara's mandatory two-carts shared function request (ط8) is solved.
    expect(missionId(d)).toBe('5');
    expect(run(w, 15, () => w.workOrders.active?.id === 'two-carts')).toBe(true);
    expect(
      w.gradeWorkOrder('function haul():\n    go to scrap pile\nhaul()\nhaul()')?.ok,
    ).toBe(true);
    expect(run(w, 10, () => d.s.phase === 'offer')).toBe(true);
    d.accept(w);
    expect(missionId(d)).toBe('6');

    // Chapter 7: Lists & for each — must actually visit and deliver from 2+ scrap piles.
    expect(w.library.has('lists')).toBe(true);
    // The camp spent its stock on building; leave room in the Warehouse for the new loads.
    for (const b of w.buildings) if (b.type === 'warehouse') b.stock.materials = Math.min(b.stock.materials, 20);
    expect(
      w.setProgramSource(
        forever.id,
        'set piles to ["scrap pile", "east scrap pile"]\nfor each pile in piles:\n    go to pile\n    pick up materials\n    go to warehouse\n    drop all',
      ),
    ).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    // Problem 1 solved: two piles in one loop. The main pile is nearly empty from the start of the chapter.
    expect(run(w, 240, () => d.s.done.includes('use-lists'))).toBe(true);
    const mainPile = w.nodes.find((n) => n.name === 'scrap pile')!;
    expect(mainPile.regenPerDay).toBe(0);
    expect(mainPile.amount).toBeGreaterThanOrEqual(20);
    // Problem 2: only the list grows; the loop stays the same.
    expect(
      w.setProgramSource(
        forever.id,
        'set piles to ["scrap pile", "east scrap pile", "north scrap pile"]\nfor each pile in piles:\n    go to pile\n    pick up materials\n    go to warehouse\n    drop all',
      ),
    ).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    expect(run(w, 360, () => d.s.done.includes('grow-list'))).toBe(true);
    // Problem 3: two building sites wait for Materials, fed from a second list.
    const siteA = w.addBuilding('solar', 34, 26, 0, 'construction');
    const siteB = w.addBuilding('solar', 40, 26, 0, 'construction');
    expect(
      w.setProgramSource(
        forever.id,
        `set sites to ["${siteA.name} site", "${siteB.name} site"]
for each site in sites:
    go to north scrap pile
    pick up materials
    go to site
    drop all`,
      ),
    ).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    expect(run(w, 360, () => d.s.done.includes('list-sites'))).toBe(true);
    // Chapter 6 cannot complete until Mara's mandatory site-list request (ط9) is solved.
    expect(missionId(d)).toBe('6');
    expect(run(w, 15, () => w.workOrders.active?.id === 'site-list')).toBe(true);
    expect(
      w.gradeWorkOrder('set sites to ["shelter site", "battery bank site"]\nfor each site in sites:\n    go to site')?.ok,
    ).toBe(true);
    expect(run(w, 10, () => d.s.phase === 'offer')).toBe(true);
    d.accept(w);
    expect(missionId(d)).toBe('7');

    // Chapter 8: Keep player's own script (no overwrite!), add empty roadside scrap to piles list, wrap haul in try/on error!
    expect(w.library.has('errors')).toBe(true);
    const roadside = w.nodes.find((n) => n.name === 'roadside scrap')!;
    expect(roadside.amount).toBe(0);
    expect(hauler.programId).toBe(forever.id);

    expect(
      w.setProgramSource(
        forever.id,
        'function pick_dest():\n    if hub is full:\n        return "warehouse"\n    else:\n        return "warehouse"\n\nfunction haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\nset piles to ["roadside scrap", "east scrap pile"]\nfor each pile in piles:\n    try:\n        set dest to pick_dest()\n        haul(pile, dest)\n    on error:\n        say "Pile empty, skipping!"',
      ),
    ).toEqual([]);
    expect(w.runProgram(forever.id).ok).toBe(true);
    expect(run(w, 240, () => d.s.done.includes('catch-error'))).toBe(true);
    expect(w.flags.has('caught_runtime_error')).toBe(true);
    expect(w.flags.has('recovered_delivery')).toBe(true);
    // Chapter 7 cannot complete until Teo's mandatory warehouse-full request (ط10) is solved.
    expect(missionId(d)).toBe('7');
    expect(run(w, 15, () => w.workOrders.active?.id === 'warehouse-full')).toBe(true);
    expect(
      w.gradeWorkOrder('try:\n    drop all\non error:\n    go to hub')?.ok,
    ).toBe(true);
    expect(run(w, 10, () => d.s.phase === 'offer')).toBe(true);

    // Chapter 8: Radio Tower (Encoding) -> build powered Comm Tower + decode night signal -> Scout Nadia
    d.accept(w);
    expect(missionId(d)).toBe('8');
    w.addBuilding('comms', -16, -12, 0, 'operational');
    w.addBuilding('substation', 26, -4, 0, 'operational');
    w.power.batteryStored = 80;
    w.setClockTo(21);
    w.updatePower();
    expect(w.radioSignalReady()).toBe(true);
    w.completeRadioDecode();
    // Nadia walks in at dawn.
    w.setClockTo(6.1);
    expect(run(w, 60, () => d.s.done.includes('nadia-dawn'))).toBe(true);
    expect(w.flags.has('scout_unlocked')).toBe(true);
    // Chapter 8 cannot complete until Teo's mandatory battery-guard request (ط2) is solved.
    expect(missionId(d)).toBe('8');
    expect(run(w, 15, () => w.workOrders.active?.id === 'lamp-battery')).toBe(true);
    expect(
      w.runBuildingCode(lamp.id, 'if is_night and battery_percent >= 20:\n    turn on\nelse:\n    turn off').ok,
    ).toBe(true);
    expect(run(w, 10, () => d.s.phase === 'offer')).toBe(true);

    // Chapter 11: Outer Valley (Delegation) -> orders for Nadia -> Mechanic -> Scout Truck -> far valley
    d.accept(w);
    expect(missionId(d)).toBe('9');
    w.setClockTo(8);
    const orders = (src: string) => {
      expect(w.setOrders(src).filter((x) => x.severity === 'error')).toEqual([]);
      expect(w.runOrders().ok).toBe(true);
    };
    orders('nadia.explore("rail yard")');
    expect(run(w, 400, () => d.s.done.includes('order-explore') && !w.scoutTrip)).toBe(true);
    orders('nadia.bring("scrap")\nnadia.explore("rail yard")');
    expect(run(w, 400, () => d.s.done.includes('order-bring') && !w.scoutTrip)).toBe(true);
    orders('nadia.explore("depot")\n\nwhen nadia returns:\n    say nadia.found');
    expect(run(w, 400, () => d.s.done.includes('order-when') && !w.scoutTrip)).toBe(true);
    orders('nadia.explore("garage")');
    expect(run(w, 400, () => d.s.done.includes('find-mechanic') && !w.scoutTrip)).toBe(true);
    expect(w.flags.has('bp-garage')).toBe(true);
    w.addBuilding('garage', 30, 20, 0, 'operational');
    hub.stock.materials = Math.max(hub.stock.materials, 40);
    hub.stock.repairKits = Math.max(hub.stock.repairKits, 6);
    expect(w.buildScoutVehicle().ok).toBe(true);
    orders('nadia.explore("far valley")');
    expect(run(w, 400, () => d.s.done.includes('far-valley'))).toBe(true);
    if (d.s.phase === 'active' && missionId(d) === '9') {
      // Chapter 9 cannot complete until Nadia's mandatory exploration request is solved.
      expect(run(w, 15, () => w.workOrders.active?.id === 'nadia-explore')).toBe(true);
      orders('nadia.explore("far valley")\nwhen nadia returns:\n    say nadia.found');
    }
    expect(w.workOrders.isSolved('nadia-explore')).toBe(true);
    const done = run(w, 40, () => d.s.phase === 'free');
    expect(done, JSON.stringify({ view: d.view(w).objectives, flags: [...w.flags] })).toBe(true);
  }, 60_000);

  it('supports relocating player-built buildings while preserving stock and blocking landmarks', () => {
    const { w } = setup();
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    expect(w.moveBuilding(hub.id, 10, 30, 0).ok).toBe(false);

    const wh = w.addBuilding('warehouse', 4, 32, 0, 'operational');
    wh.stock.materials = 25;
    // Nudge by 2m overlapping its own previous footprint — must succeed!
    const res = w.moveBuilding(wh.id, 6, 34, 90);
    expect(res.ok, res.reason).toBe(true);
    expect(wh.x).toBe(6);
    expect(wh.z).toBe(34);
    expect(wh.rotDeg).toBe(90);
    expect(wh.stock.materials).toBe(25);

    // Open grass between Hub (8,0) and Generator (26,-18), and right beside Generator, must be buildable.
    expect(w.canPlace('solar', 22, -9, 0).ok, w.canPlace('solar', 22, -9, 0).reason).toBe(true);
    expect(w.canPlace('solar', 26, -11, 0).ok, w.canPlace('solar', 26, -11, 0).reason).toBe(true);
    const solar = w.addBuilding('solar', 26, 4, 0, 'operational');
    expect(w.canPlace('solar', 26, 4, 0, solar.id).ok, w.canPlace('solar', 26, 4, 0, solar.id).reason).toBe(
      true,
    );
  });

  it('enforces the Water -> Hydro Farm dependency and slows hungry settlers', () => {
    const { w } = setup();
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    const gen = w.buildings.find((b) => b.type === 'generator')!;
    hub.state = 'operational';
    gen.state = 'operational';
    w.updatePower();
    const s = w.addSettler('Mara', 'mara', 'p3-worker-builder-female', 4, 28);
    const farm = w.addBuilding('farm', 4, 32, 0, 'operational');
    w.updatePower();
    // Without a Water Pump, Hydro Farm dependency is unmet and produces 0 Food.
    expect(w.dependencyMet(farm)).toBe(false);
    s.job = 'farm';
    run(w, 30);
    expect(w.totalStock('supplies')).toBe(0);
    // Settler runs out of food -> gets hungry and loses morale.
    const moraleBefore = s.morale;
    run(w, 120);
    expect(s.hungry).toBe(true);
    expect(s.morale).toBeLessThan(moraleBefore);
    // Once a powered Water Pump is operational, Hydro Farm dependency is met and produces Food.
    w.addBuilding('water', 16, 32, 0, 'operational');
    w.updatePower();
    expect(w.dependencyMet(farm)).toBe(true);
    run(w, 300);
    expect(w.totalStock('supplies')).toBeGreaterThan(0);
  });

  it('keeps speech open until explicitly dismissed without blocking goals', () => {
    const { w, d } = setup();
    run(w, 0.2, undefined, false);
    expect(w.dialogue.length).toBe(1);
    const scrap = w.nodes.find((n) => n.name === 'scrap pile')!;
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    w.heroInteract({ kind: 'node', id: scrap.id });
    expect(run(w, 40, () => Boolean(w.hero.carrying), false)).toBe(true);
    w.heroInteract({ kind: 'building', id: hub.id });
    expect(run(w, 40, () => d.s.objectiveIndex >= 1, false)).toBe(true);
    run(w, 8, undefined, false);
    expect(w.dialogue).toHaveLength(1);
    w.skipLine();
    expect(w.dialogue).toHaveLength(0);
  });

  it('exposes chapter briefs and full checklist states in DirectorView', () => {
    const { w, d } = setup();
    run(w, 0.2);
    const v = d.view(w);
    expect(v.mission?.brief.problem).toBeTruthy();
    expect(v.mission?.brief.goal).toBeTruthy();
    expect(v.mission?.brief.learn).toBeTruthy();
    expect(v.objectives).toHaveLength(4);
    expect(v.objectives.map((o) => [o.done, o.current])).toEqual([
      [false, true],
      [false, false],
      [false, false],
      [false, false],
    ]);
  });

  it('saves and restores a game', () => {
    const { w } = setup();
    run(w, 2);
    const data = JSON.parse(JSON.stringify(w.serialize()));
    const { w: w2, d: d2 } = setup();
    w2.restore(data);
    expect(w2.buildings.length).toBe(w.buildings.length);
    expect(w2.machines.map((m) => m.name)).toEqual(w.machines.map((m) => m.name));
    expect(d2.mission?.id).toBe('1');
  });
});

describe('Program cards', () => {
  it('round-trips cards and code', () => {
    const src = 'repeat 4 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all';
    const cards = sourceToCards(src)!;
    expect(cards.repeat).toBe('times');
    expect(cards.times).toBe(4);
    expect(cardsToSource(cards)).toBe(src);
    expect(lineToCardIndex(cards, 3)).toBe(1);
  });

  it('leaves code the cards cannot show to the text editor', () => {
    expect(sourceToCards('if hub is full:\n    stop')).toBeNull();
    expect(sourceToCards('go to hub\n    drop all')).toBeNull();
    expect(sourceToCards('repeat 2 times:\n    repeat 2 times:\n        drop all')).toBeNull();
  });

  it('writes Food as code the parser accepts', () => {
    const { w } = setup();
    const src = cardsToSource({
      repeat: 'off',
      times: 1,
      steps: [
        { verb: 'go', place: 'supply cache' },
        { verb: 'pick', resource: 'supplies' },
        { verb: 'drop' },
      ],
    });
    expect(src).toContain('pick up food');
    expect(w.analyze(src).filter((x) => x.severity === 'error')).toEqual([]);
  });
});

describe('Library replay', () => {
  it('traces the runaway hauler loop line by line', () => {
    const steps = traceProgram(PROLOGUE_HAULER_CODE, 9);
    expect(steps.map((s) => s.line)).toEqual([3, 4, 5, 3, 4, 5, 3, 4, 5]);
    expect(steps[3].loopBack).toBe(true);
    expect(steps[1].place).toBe('road east');
  });
});

describe('Smart targets (scraps & building site)', () => {
  it('exposes and validates scraps and building site smart targets', () => {
    const { w } = setup();
    expect(w.placeNames()).toContain('scraps');
    expect(w.placeNames()).toContain('building site');
    for (const target of ['scraps', 'scrap', 'nearest scrap', 'building site', 'construction site']) {
      expect(w.analyze(`go to ${target}`).filter((d) => d.severity === 'error')).toEqual([]);
    }
  });

  it('resolves scraps to the nearest non-empty materials pile', () => {
    const { w } = setup();
    const scrap = w.nodes.find((n) => n.name === 'scrap pile')!;
    const east = w.nodes.find((n) => n.name === 'east scrap pile')!;
    const nearHub = w.resolvePlace('scraps', { x: LAYOUT.hub.x, z: LAYOUT.hub.z });
    expect(nearHub?.kind === 'node' && nearHub.n.name).toBe('scrap pile');
    const nearEast = w.resolvePlace('scraps', { x: LAYOUT.eastScrap.x - 2, z: LAYOUT.eastScrap.z });
    expect(nearEast?.kind === 'node' && nearEast.n.name).toBe('east scrap pile');
    // When the nearest pile runs empty, scraps automatically skips it for the next closest pile.
    scrap.amount = 0;
    const afterEmpty = w.resolvePlace('scraps', { x: scrap.x, z: scrap.z });
    expect(afterEmpty?.kind === 'node' && afterEmpty.n.name).not.toBe('scrap pile');
    expect(afterEmpty?.kind === 'node' && afterEmpty.n.amount).toBeGreaterThan(0);
    expect(east.amount).toBeGreaterThan(0);
  });

  it('hauls from scraps to building site without crashing on partial final drop and falls back to store when done', () => {
    const { w } = setup();
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    hub.state = 'operational';
    const cart = w.machines.find((m) => m.name === 'Hauler')!;
    cart.name = 'Cart-1';
    cart.state = 'idle';
    cart.x = LAYOUT.hub.x;
    cart.z = LAYOUT.hub.z + 2;

    const water = place(w, 'water');
    expect(water.delivered).toBe(0);
    const p = w.addProgram(
      'Auto build',
      'repeat 6 times:\n    go to scraps\n    pick up materials\n    go to building site\n    drop all',
      [cart.id],
    );
    w.assignProgram(cart.id, p.id);
    expect(w.runProgram(p.id).ok).toBe(true);
    expect(run(w, 360, () => cart.state === 'idle')).toBe(true);
    expect(cart.runtime?.error).toBeFalsy();
    expect(water.delivered).toBe(water.required);
    // Remaining cargo from the partial drop + later trips should land safely in the Hub.
    expect(hub.stock.materials).toBeGreaterThan(0);
  });
});

describe('Mandatory settler request gating (Ch 2..9)', () => {
  const wrongSolutions: ReadonlyArray<{ chapter: string; orderId: string; wrong: string; good: string }> = [
    {
      chapter: '2',
      orderId: 'pump-site',
      wrong: 'go to hub\ndrop all',
      good: 'go to scrap pile\npick up materials\ngo to building site\ndrop all',
    },
    {
      chapter: '3',
      orderId: 'lamp-night',
      wrong: 'turn on',
      good: 'if is_night:\n    turn on\nelse:\n    turn off',
    },
    {
      chapter: '4',
      orderId: 'farm-night-light',
      wrong: 'turn off',
      good: 'if is_night:\n    turn on\nelse:\n    turn off',
    },
    {
      chapter: '5',
      orderId: 'two-carts',
      wrong: 'go to scrap pile',
      good: 'function haul():\n    go to scrap pile\nhaul()\nhaul()',
    },
    {
      chapter: '6',
      orderId: 'site-list',
      wrong: 'go to hub',
      good: 'set sites to ["shelter site", "battery bank site"]\nfor each s in sites:\n    go to s',
    },
    {
      chapter: '7',
      orderId: 'warehouse-full',
      wrong: 'drop all',
      good: 'try:\n    drop all\non error:\n    go to hub',
    },
    {
      chapter: '8',
      orderId: 'lamp-battery',
      wrong: 'if is_night:\n    turn on\nelse:\n    turn off',
      good: 'if is_night and battery_percent >= 20:\n    turn on\nelse:\n    turn off',
    },
    {
      chapter: '9',
      orderId: 'nadia-explore',
      wrong: 'wait 10 seconds',
      good: 'nadia.explore("far valley")\nwhen nadia returns:\n    say nadia.found',
    },
  ];

  for (const row of wrongSolutions) {
    it(`does not complete Chapter ${row.chapter} (${row.orderId}) with a wrong solution`, () => {
      const { w, d } = setup();
      const idx = Number(row.chapter) - 1;
      d.s.missionIndex = idx;
      d.s.phase = 'active';
      const mission = d.mission!;
      const lastObj = mission.objectives[mission.objectives.length - 1];
      d.s.objectiveIndex = mission.objectives.length - 1;
      d.s.done = mission.objectives.slice(0, -1).map((o) => o.id);

      // Prepare minimal eligibility flags/entities so the mandatory order can activate.
      w.addBuilding('generator', 26, -18, 0, 'operational');
      w.addBuilding('lamp', -4, 8, 0, 'operational');
      w.addBuilding('farm', 4, 32, 0, 'operational');
      if (row.orderId === 'farm-night-light') {
        w.addBuilding('lamp', 4, 20, 0, 'operational');
      }
      w.addBuilding('warehouse', 16, 32, 0, 'operational');
      w.addBuilding('water', 4, 24, 0, 'construction');
      w.addBuilding('substation', 26, -4, 0, 'construction');
      w.addBuilding('garage', 30, 20, 0, 'operational');
      w.machines.push({
        id: 'cart2-test',
        name: 'Cart-2',
        kind: 'hauler',
        x: 0,
        z: 0,
        rot: 0,
        state: 'idle',
        cargo: 0,
        cargoKind: null,
        capacity: 4,
        speed: 4,
        path: [],
        action: null,
        actionResult: 'done',
        programId: null,
        runtime: null,
        stats: { trips: 0, delivered: 0 },
      } as (typeof w.machines)[number]);
      w.flags.add('machine_delivered_hub');
      w.flags.add('used_conditionals');
      w.flags.add('used_functions');
      w.flags.add('used_lists');
      w.flags.add('done_night-lamp');
      w.flags.add('done_far-valley');
      w.flags.add('done_nadia-dawn');
      w.flags.add('scout_unlocked');
      if (row.chapter !== '3') {
        w.workOrders.restore({
          active: null,
          cooldowns: {},
          solvedIds: ['lamp-night'],
          completedIds: [],
        });
      }

      const offered = w.workOrders.offer(w, row.orderId, 'blocks');
      expect(offered?.id, `offer ${row.orderId}`).toBe(row.orderId);

      // Wrong solution fails grading and leaves chapter open.
      const bad = w.gradeWorkOrder(row.wrong);
      expect(bad?.ok).toBe(false);
      expect(w.workOrders.isSolved(row.orderId)).toBe(false);
      expect(lastObj.done(w, d.s.counters)).toBe(false);
      d.tick(w, 0.1);
      expect(d.s.phase).toBe('active');
      expect(d.s.missionIndex).toBe(idx);

      // Valid solution passes isolated preview (no wait for real night) and completes the chapter.
      const ok = w.gradeWorkOrder(row.good);
      expect(ok?.ok).toBe(true);
      expect(w.workOrders.isSolved(row.orderId)).toBe(true);
      expect(lastObj.done(w, d.s.counters)).toBe(true);
      d.tick(w, 0.1);
      expect(d.s.missionIndex).toBe(idx + 1);
    });
  }
});
