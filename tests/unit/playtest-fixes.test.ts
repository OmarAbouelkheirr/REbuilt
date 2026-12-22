import { afterEach, describe, expect, it } from 'vitest';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { setLocale, t } from '../../src/game/i18n';
import {
  displayProgramName,
  displaySettlerName,
  translateSettlerStatus,
} from '../../src/game/i18n/content';
import { jumpToChapter } from '../../src/game/session';
import { TICK_SECONDS } from '../../src/game/sim/world';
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
