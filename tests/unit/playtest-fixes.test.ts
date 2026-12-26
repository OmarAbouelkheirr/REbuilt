import { afterEach, describe, expect, it } from 'vitest';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { setLocale, t } from '../../src/game/i18n';
import {
  displayProgramName,
  displaySettlerName,
  translateSettlerStatus,
} from '../../src/game/i18n/content';
import { jumpToChapter, saveInfo } from '../../src/game/session';
import { BALANCE } from '../../src/game/sim/defs';
import { dayFromTime, TICK_SECONDS } from '../../src/game/sim/world';
import { useGame } from '../../src/game/store';
import { buildTerrainOracle } from '../../src/game/terrain';
import { selectActiveLearnedConcept } from '../../src/game/ui/concepts/ConceptCard';
import { doneFlag, seenFlag } from '../../src/game/ui/concepts/lessons';
import { describeBuilding } from '../../src/game/ui/terminals/buildingInfo';

afterEach(() => {
  setLocale('en');
});

describe('Playtest P1: Chapter 3 conditions deterministic full-hub scenario', () => {
  function enterConditionsLesson() {
    jumpToChapter('3');
    const { world: w, director: dir } = useGame.getState();
    const hub = w!.buildings.find((b) => b.type === 'hub')!;
    const cart = w!.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1')!;
    cart.state = 'idle';
    // Complete variables so variables.onDone queues fillHub for conditions.
    dir!.s.objectiveIndex = 1;
    w!.flags.add('used_variables');
    w!.flags.add('machine_counted_deliveries');
    dir!.tick(w!, 0.1);
    dir!.tick(w!, 0.1);
    return { w: w!, dir: dir!, hub, cart };
  }

  it('keeps Hub full despite settler hunger ticks and passes textbook repeat 3 if-hub-full script', () => {
    const { w, dir, hub, cart } = enterConditionsLesson();
    expect(w.flags.has('cond_hub_drill')).toBe(true);
    expect(w.freeSpace(hub)).toBe(0);

    // Simulate player thinking time (90s) where settlers would previously eat food and shrink Hub space.
    for (let elapsed = 0; elapsed < 90; elapsed += TICK_SECONDS) {
      w.tick(TICK_SECONDS);
      dir.tick(w, TICK_SECONDS);
    }
    expect(w.freeSpace(hub)).toBe(0);

    const p = w.addProgram(
      'textbook',
      [
        'repeat 3 times:',
        '    go to scrap pile',
        '    pick up materials',
        '    go to hub',
        '    if hub is full:',
        '        say "Hub full"',
        '    else:',
        '        drop all',
      ].join('\n'),
      [cart.id],
    );
    expect(w.runProgram(p.id).ok).toBe(true);
    for (let elapsed = 0; elapsed < 180; elapsed += TICK_SECONDS) {
      w.tick(TICK_SECONDS);
      dir.tick(w, TICK_SECONDS);
      if (w.flags.has('cond_handled_full_hub')) break;
    }
    expect(cart.runtime?.error).toBeFalsy();
    expect(w.flags.has('used_conditionals')).toBe(true);
    expect(w.flags.has('cond_handled_full_hub')).toBe(true);
    expect(w.flags.has('cond_hub_drill')).toBe(false);
  });

  it('accepts alternate "if hub is not full: drop all" solution', () => {
    const { w, dir, cart } = enterConditionsLesson();
    const p = w.addProgram(
      'alt-not-full',
      [
        'repeat 3 times:',
        '    go to scrap pile',
        '    pick up materials',
        '    go to hub',
        '    if hub is not full:',
        '        drop all',
      ].join('\n'),
      [cart.id],
    );
    expect(w.runProgram(p.id).ok).toBe(true);
    for (let elapsed = 0; elapsed < 180; elapsed += TICK_SECONDS) {
      w.tick(TICK_SECONDS);
      dir.tick(w, TICK_SECONDS);
      if (w.flags.has('cond_handled_full_hub')) break;
    }
    expect(cart.runtime?.error).toBeFalsy();
    expect(w.flags.has('cond_handled_full_hub')).toBe(true);
  });

  it('rejects wrong solutions (unguarded drop, wrong branch, and checking empty instead of full)', () => {
    // 1. Unguarded drop
    {
      const { w, dir, cart } = enterConditionsLesson();
      const p = w.addProgram(
        'unguarded',
        'repeat 3 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
        [cart.id],
      );
      w.runProgram(p.id);
      for (let elapsed = 0; elapsed < 60; elapsed += TICK_SECONDS) {
        w.tick(TICK_SECONDS);
        dir.tick(w, TICK_SECONDS);
      }
      expect(cart.state).toBe('error');
      expect(w.flags.has('cond_handled_full_hub')).toBe(false);
    }

    // 2. Checks `hub is empty` instead of `hub is full`
    {
      const { w, dir, cart } = enterConditionsLesson();
      const p = w.addProgram(
        'checks-empty',
        'go to scrap pile\npick up materials\ngo to hub\nif hub is empty:\n    drop all',
        [cart.id],
      );
      w.runProgram(p.id);
      for (let elapsed = 0; elapsed < 60; elapsed += TICK_SECONDS) {
        w.tick(TICK_SECONDS);
        dir.tick(w, TICK_SECONDS);
      }
      expect(w.flags.has('cond_handled_full_hub')).toBe(false);
    }
  });

  it('allows partial drop when Hub is 79/80 without crashing, then catches full 80/80 on next iteration', () => {
    const w = createCampaignWorld(buildTerrainOracle());
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    const cart = w.machines.find((m) => m.name === 'Hauler')!;
    hub.state = 'operational';
    cart.state = 'idle';
    // Leave exactly 1 free slot (79/80).
    hub.stock.supplies = 0;
    hub.stock.repairKits = 0;
    hub.stock.materials = 79;
    expect(w.freeSpace(hub)).toBe(1);

    const p = w.addProgram(
      'partial-then-full',
      [
        'repeat 3 times:',
        '    go to scrap pile',
        '    pick up materials',
        '    go to hub',
        '    if hub is full:',
        '        say "Hub full"',
        '    else:',
        '        drop all',
      ].join('\n'),
      [cart.id],
    );
    w.runProgram(p.id);
    for (let elapsed = 0; elapsed < 180; elapsed += TICK_SECONDS) {
      w.tick(TICK_SECONDS);
    }
    expect(cart.runtime?.error).toBeFalsy();
    expect(w.freeSpace(hub)).toBe(0);
    expect(w.flags.has('cond_handled_full_hub')).toBe(true);
  });
});

describe('Playtest P1: ConceptCard scoping prevents stale concept leaks across chapters', () => {
  it('does not leak unseen Ch 7 catch-error into Ch 8 completion card', () => {
    const flags = new Set<string>([doneFlag('catch-error')]);
    const ch8 = selectActiveLearnedConcept(flags, {
      chapterCompleteMissionId: '8',
      activeMissionId: '8',
    });
    expect(ch8.learnedKey).toBeNull();
    expect(ch8.pendingAll).toContain('catch-error');

    // Ch 7 itself still shows catch-error.
    const ch7 = selectActiveLearnedConcept(flags, {
      chapterCompleteMissionId: '7',
      activeMissionId: '7',
    });
    expect(ch7.learnedKey).toBe('catch-error');

    // Once seen, it no longer appears.
    flags.add(seenFlag('catch-error'));
    expect(
      selectActiveLearnedConcept(flags, {
        chapterCompleteMissionId: '7',
        activeMissionId: '7',
      }).learnedKey,
    ).toBeNull();
  });
});

describe('Playtest P2 & P3: Arabic labels, workshop power wording, names, and gender', () => {
  it('distinguishes Pause vs Stop labels in Arabic', () => {
    setLocale('ar-EG');
    expect(t('term.pause')).not.toBe(t('term.stop'));
    expect(t('term.pause')).toBe('وقّف مؤقت');
    expect(t('term.stop')).toBe('وقّف');
  });

  it('never reports contradictory power deficit when grid production >= demand', () => {
    jumpToChapter('5');
    const w = useGame.getState().world!;
    const ws = w.buildings.find((b) => b.type === 'workshop')!;
    w.runBuildingCode(ws.id, 'craft repair kit');
    w.power.produced = 85;
    w.power.demand = 55;
    ws.powered = false;

    setLocale('ar-EG');
    const arSurplus = describeBuilding(w, ws);
    expect(arSurplus.why?.fix).toContain('كهربا');
    expect(arSurplus.why?.fix).not.toContain('مش مكفية');

    w.power.produced = 40;
    w.power.demand = 55;
    const arDeficit = describeBuilding(w, ws);
    expect(arDeficit.why?.fix).toContain('مش مكفية');
  });

  it('localizes newcomer names, default program names, wording, and feminine Arabic statuses', () => {
    setLocale('ar-EG');
    expect(displaySettlerName('Ilyas')).toBe('إلياس');
    expect(displaySettlerName('June')).toBe('جون');
    expect(displaySettlerName('Sami')).toBe('سامي');
    expect(displayProgramName('Cart-1 program')).toBe('برنامج العربة 1');

    expect(translateSettlerStatus('Settling in', { name: 'Mara', role: 'mara' })).toBe('بتستقر في المخيم');
    expect(translateSettlerStatus('Settling in', { name: 'Teo', role: 'teo' })).toBe('بيستقر في المخيم');
    expect(translateSettlerStatus('Resident', { name: 'Ruth', role: 'ruth' })).toBe('ساكنة');
    expect(translateSettlerStatus('Waiting (scout)', { name: 'Nadia', role: 'settler' })).toBe(
      'مستنية (مستكشف)',
    );
    expect(translateSettlerStatus('Working at the Workshop', { name: 'Mara', role: 'mara' })).toBe(
      'شغالة في الورشة',
    );
    expect(translateSettlerStatus('Hauling materials to warehouse', { name: 'Ilyas', role: 'settler' })).toContain(
      'المخزن',
    );

    expect(t('scriptErr.needsIndentedBody', { what: 'كرّر' })).toContain('بمسافة بادئة تحته');
    expect(t('journey.prog.journalOlderWarn')).toContain('الحفظ الحالي');

    // English remains completely untouched.
    setLocale('en');
    expect(displaySettlerName('Ilyas')).toBe('Ilyas');
    expect(displayProgramName('Cart-1 program')).toBe('Cart-1 program');
  });
});

describe('Playtest 3.3: Midnight clock rollover & saveInfo day consistency', () => {
  it('increments world.day at midnight (00:00) while keeping morning dawn report at 06:00 and restoring lastDayNum', () => {
    const w = createCampaignWorld(buildTerrainOracle());
    expect(w.day).toBe(1);
    expect(w.clockHours).toBeCloseTo(6, 5);

    // 23:59 on Day 1 -> still Day 1
    w.time = (17.99 / 24) * BALANCE.dayNightSeconds;
    expect(w.day).toBe(1);
    expect(w.nightId()).toBe(1);

    // 00:01 on Day 2 -> Day 2, same nightId (1), no dawn report yet
    w.time = (18.02 / 24) * BALANCE.dayNightSeconds;
    w.tick(1);
    expect(w.day).toBe(2);
    expect(w.nightId()).toBe(1);
    expect(w.lastDayReport).toBeNull();

    // 06:01 on Day 2 -> Morning dawn report triggers
    w.time = BALANCE.dayNightSeconds + 5;
    w.tick(1);
    expect(w.day).toBe(2);
    expect(w.lastDayReport).not.toBeNull();

    // Restoring a Day 8 save does not fire a spurious dawn report on tick 1
    const snap = w.serialize();
    snap.time = BALANCE.dayNightSeconds * 7 + 100;
    const w2 = createCampaignWorld(buildTerrainOracle());
    w2.restore(snap);
    expect(w2.day).toBe(dayFromTime(snap.time));
    w2.tick(1);
    expect(w2.lastDayReport).toBeNull();
  });

  it('derives saveInfo Day label from saved world time so Continue, HUD, and Pause agree', () => {
    const w = createCampaignWorld(buildTerrainOracle());
    w.time = BALANCE.dayNightSeconds * 7 + 100; // Day 8
    const store = new Map<string, string>();
    const prevWin = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
    };
    try {
      store.set(
        'reboot-save-v2-slot-1',
        JSON.stringify({
          savedAt: 1700000000000,
          label: 'Day 24',
          data: w.serialize(),
        }),
      );
      const info = saveInfo();
      expect(info?.label).toBe(`Day ${w.day}`);
    } finally {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  });
});

describe('Playtest: Chapter 5 fix-cart2 hero pathfinding wedge recovery', () => {
  it('recovers when wedged on a multi-waypoint path and reaches Cart-2 at (42, 0)', () => {
    jumpToChapter('5');
    const { world: w } = useGame.getState();
    expect(w).toBeTruthy();
    const world = w!;
    const cart2 = world.machines.find((m) => m.name === 'Cart-2')!;
    expect(cart2).toBeTruthy();

    // 1. Place hero at the (38.0, 5.55) edge of eastScrap (38, 8) with a multi-waypoint path
    //    whose first waypoint is blocked through eastScrap beyond moveAlong's immediate 3.45m reach.
    world.hero.x = 38.0;
    world.hero.z = 5.55;
    world.hero.path = [
      { x: 38, z: 12 },
      { x: cart2.x, z: cart2.z },
    ];
    world.hero.task = { kind: 'move' };

    for (let elapsed = 0; elapsed < 20; elapsed += TICK_SECONDS) {
      world.tick(TICK_SECONDS);
      if (world.hero.path.length === 0 && world.hero.task.kind === 'none') break;
    }

    expect(world.hero.path.length).toBe(0);
    expect(Math.hypot(world.hero.x - cart2.x, world.hero.z - cart2.z)).toBeLessThan(2.0);

    // 2. Sending the hero from the Hub/Workshop area to repair Cart-2 reaches Cart-2 without wedging.
    const hub = world.buildings.find((b) => b.type === 'hub')!;
    world.hero.x = hub.accessX;
    world.hero.z = hub.accessZ;
    world.hero.path = [];
    world.hero.task = { kind: 'none' };
    world.heroInteract({ kind: 'machine', id: cart2.id });

    for (let elapsed = 0; elapsed < 30; elapsed += TICK_SECONDS) {
      world.tick(TICK_SECONDS);
      if (world.hero.task.kind !== 'repairMachine' || world.hero.task.phase === 'work') break;
    }

    expect(Math.hypot(world.hero.x - cart2.x, world.hero.z - cart2.z)).toBeLessThan(2.5);
  });
});
