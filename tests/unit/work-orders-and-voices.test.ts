import { describe, expect, it } from 'vitest';
import { requestSettlerLine, validateSettlerLine } from '../../src/game/assistant/settlerLineClient';
import { buildTurnContext } from '../../src/game/assistant/summarize';
import { CampVoiceRuntime } from '../../src/game/content/campVoices';
import {
  composeBlocksToSource,
  FARM_NIGHT_LIGHT_ORDER,
  getWorkOrderFallbackText,
  LAMP_BATTERY_ORDER,
  LAMP_NIGHT_ORDER,
  resolveBuildingDifficulty,
  WORK_ORDER_TEMPLATES,
  WORKSHOP_MATERIALS_ORDER,
  WorkOrderManager,
} from '../../src/game/content/workOrders';
import {
  gradeLampBatteryProgram,
  gradeLampProgram,
  gradeWorkshopProgram,
} from '../../src/game/sim/buildingEval';
import { BALANCE } from '../../src/game/sim/defs';
import { GameWorld, type TerrainOracle } from '../../src/game/sim/world';

function makeWorld(): GameWorld {
  const N = 128;
  const cells = new Uint8Array(N * N);
  const terrain: TerrainOracle = {
    heightAt: () => 0,
    isFlat: () => true,
    grid: { size: N, cellSize: 1, originX: -N / 2, originZ: -N / 2, cells },
  };
  return new GameWorld(terrain);
}

describe('Phase A: isolated Floodlight grading and command validation', () => {
  it('rejects an inverted rule (OFF at night, ON by day)', () => {
    const res = gradeLampProgram('if is_night:\n    turn off\nelse:\n    turn on');
    expect(res.ok).toBe(false);
    expect(res.failedIds).toEqual(expect.arrayContaining(['day-on', 'day-off', 'night-off', 'night-on']));
  });

  it('rejects a constant ON rule', () => {
    const res = gradeLampProgram('turn on');
    expect(res.ok).toBe(false);
    expect(res.failedIds).toEqual(expect.arrayContaining(['day-on', 'day-off']));
  });

  it('rejects a dead / contradictory branch rule', () => {
    const dead =
      'if is_night:\n    if is_day:\n        turn on\n    else:\n        turn off\nelse:\n    turn off';
    const res = gradeLampProgram(dead);
    expect(res.ok).toBe(false);
    expect(res.failedIds).toEqual(expect.arrayContaining(['night-off', 'night-on']));
  });

  it('rejects a rule missing the daytime else branch', () => {
    const res = gradeLampProgram('if is_night:\n    turn on');
    expect(res.ok).toBe(false);
    expect(res.failedIds).toContain('day-on');
  });

  it('passes a correct alternative phrasing (if is_day: turn off / else: turn on)', () => {
    const res = gradeLampProgram('if is_day:\n    turn off\nelse:\n    turn on');
    expect(res.ok).toBe(true);
    expect(res.failedIds).toEqual([]);
  });

  it('supports expert battery edge fixtures (19% OFF, 20% ON)', () => {
    const simple = 'if is_night:\n    turn on\nelse:\n    turn off';
    expect(gradeLampProgram(simple, { includeExpert: true }).ok).toBe(false);
    expect(gradeLampProgram(simple, { includeExpert: true }).failedIds).toContain('night-bat-19');

    const expert = ['if is_night and battery_percent >= 20:', '    turn on', 'else:', '    turn off'].join(
      '\n',
    );
    expect(gradeLampProgram(expert, { includeExpert: true }).ok).toBe(true);
  });

  it('rejects unsupported commands and preserves the last valid building program', () => {
    const w = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const lamp = w.addBuilding('lamp', 16, 20, 0, 'operational');
    const valid = 'if is_night:\n    turn on\nelse:\n    turn off';
    expect(w.runBuildingCode(lamp.id, valid).ok).toBe(true);
    expect(lamp.codeSource).toBe(valid);

    const bad = w.runBuildingCode(lamp.id, 'go to hub');
    expect(bad.ok).toBe(false);
    expect(bad.status).toMatch(/does not support/i);
    expect(lamp.codeSource).toBe(valid);
  });
});

describe('Phase B: proactive camp voices and anti-spam rules', () => {
  it('fires dark-workshop at night when workshop is operational and lamp is unprogrammed', () => {
    const w = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    w.addBuilding('workshop', 10, 20, 0, 'operational');
    w.addBuilding('lamp', 14, 20, 0, 'operational');
    w.addSettler('Teo', 'teo', 'worker', 12, 20, true, 'engineer');
    w.setClockTo(21);

    const voices = new CampVoiceRuntime();
    const em = voices.evaluate(w, { locale: 'en' });
    expect(em?.observationId).toBe('dark-workshop');
    expect(em?.workOrderId).toBe('lamp-night');
    expect(w.settlers[0].bubble?.text).toBeTruthy();

    // Anti-spam: while talking, another talk observation does not fire.
    expect(voices.evaluate(w, { locale: 'en' })).toBeNull();
  });

  it('blocks talk observations while editor is open or lesson is running, allowing mutters', () => {
    const w = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    w.addBuilding('workshop', 10, 20, 0, 'operational');
    w.addBuilding('lamp', 14, 20, 0, 'operational');
    w.addSettler('Teo', 'teo', 'worker', 12, 20, true, 'engineer');
    w.setClockTo(21);

    const voices = new CampVoiceRuntime();
    expect(voices.evaluate(w, { editorOpen: true })).toBeNull();
    expect(voices.evaluate(w, { lessonRunning: true })).toBeNull();
    expect(voices.emitDirect(w, 'teo', 'mutter', 'Hmm...', { editorOpen: true })).toBe(true);
    expect(voices.emitDirect(w, 'teo', 'talk', 'Hello!', { editorOpen: true })).toBe(false);
  });

  it('sends at most one reminder per observation cooldown', () => {
    const w = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const hub = w.buildings.find((b) => b.type === 'hub') ?? w.addBuilding('hub', 0, 0, 0, 'operational');
    hub.stock.supplies = 20;
    w.addBuilding('workshop', 10, 20, 0, 'operational');
    w.addBuilding('lamp', 14, 20, 0, 'operational');
    w.addSettler('Teo', 'teo', 'worker', 12, 20, true, 'engineer');
    w.setClockTo(21);

    const voices = new CampVoiceRuntime();
    const first = voices.evaluate(w, { locale: 'en' });
    expect(first?.isReminder).toBe(false);

    // Advance 95s (past 90s reminder threshold, still inside cooldown).
    w.time += 95;
    const rem = voices.evaluate(w, { locale: 'en' });
    expect(rem?.isReminder).toBe(true);

    // Advance another 95s: no second reminder allowed.
    w.time += 95;
    expect(voices.evaluate(w, { locale: 'en' })).toBeNull();
  });
});

describe('Phase C: minimal work-order engine and lamp-night', () => {
  it('checks eligibility, exposes distractor blocks, and provides offline fallback text', () => {
    const w = makeWorld();
    w.addBuilding('hub', 0, 0, 0, 'operational');
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const lamp = w.addBuilding('lamp', 14, 20, 0, 'operational');
    const mgr = new WorkOrderManager();

    // Not eligible before conditionals are learned.
    expect(mgr.offer(w, 'lamp-night')).toBeNull();

    w.flags.add('used_conditionals');
    const offered = mgr.offer(w, 'lamp-night', 'kid');
    expect(offered?.id).toBe('lamp-night');
    expect(offered?.status).toBe('active');

    // Kid composer includes distractor blocks.
    expect(LAMP_NIGHT_ORDER.blocks.some((b) => b.distractor)).toBe(true);
    expect(getWorkOrderFallbackText(LAMP_NIGHT_ORDER, 'kid', 'ar')).toContain('الكشاف');
    expect(getWorkOrderFallbackText(LAMP_NIGHT_ORDER, 'adult', 'en')).toContain('Floodlight');

    // Solving during daytime moves to solved-preview (no reward until real night).
    w.setClockTo(10);
    w.runBuildingCode(lamp.id, 'if is_night:\n    turn on\nelse:\n    turn off');
    const grade = mgr.gradeActive(w, lamp.codeSource!);
    expect(grade?.ok).toBe(true);
    expect(mgr.active?.status).toBe('solved-preview');
    expect(mgr.checkLivePayoff(w, 'en')).toBeNull();

    // Real night arrives: payoff completes and awards 2 repair kits once.
    w.setClockTo(21);
    lamp.switchedOff = false;
    const kitsBefore = w.totalStock('repairKits');
    const payoff = mgr.checkLivePayoff(w, 'en');
    expect(payoff?.orderId).toBe('lamp-night');
    expect(mgr.active?.status).toBe('completed');
    expect(w.totalStock('repairKits')).toBe(kitsBefore + 2);
    expect(mgr.checkLivePayoff(w, 'en')).toBeNull();
  });

  it('persists active work order via serialize and restore', () => {
    const w = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    w.addBuilding('lamp', 14, 20, 0, 'operational');
    w.flags.add('used_conditionals');
    w.workOrders.offer(w, 'lamp-night', 'blocks');
    const saved = w.serialize();

    const w2 = makeWorld();
    w2.restore(saved);
    expect(w2.workOrders.active?.id).toBe('lamp-night');
    expect(w2.workOrders.active?.status).toBe('active');
  });
});

describe('Phase D: adaptive difficulty, block composer, and offline fallbacks', () => {
  it('maps learner profiles to kid, blocks, or coder tiers', () => {
    expect(resolveBuildingDifficulty({ name: null, age_band: 'under_10', experience: 'first_time' })).toBe(
      'kid',
    );
    expect(resolveBuildingDifficulty({ name: null, age_band: '10_13', experience: 'blocks' })).toBe('blocks');
    expect(resolveBuildingDifficulty({ name: null, age_band: '18_plus', experience: 'programmer' })).toBe(
      'coder',
    );
  });

  it('composes valid REBOOT Script from block selections including thresholds', () => {
    const lampCode = composeBlocksToSource(
      'lamp',
      'is_night and battery_percent >= {threshold}',
      'turn on',
      'turn off',
      20,
    );
    expect(gradeLampBatteryProgram(lampCode).ok).toBe(true);

    const wsCode = composeBlocksToSource(
      'workshop',
      'materials > {threshold}',
      'craft repair kit',
      undefined,
      15,
    );
    expect(gradeWorkshopProgram(wsCode).ok).toBe(true);
  });

  it('provides offline fallback text and predict prompts for every work order template', () => {
    for (const tpl of WORK_ORDER_TEMPLATES) {
      expect(getWorkOrderFallbackText(tpl, 'kid', 'ar').length).toBeGreaterThan(0);
      expect(getWorkOrderFallbackText(tpl, 'kid', 'en').length).toBeGreaterThan(0);
      expect(getWorkOrderFallbackText(tpl, 'coder', 'ar').length).toBeGreaterThan(0);
      expect(getWorkOrderFallbackText(tpl, 'coder', 'en').length).toBeGreaterThan(0);
      expect(tpl.predictPrompt?.ar.length).toBeGreaterThan(0);
      expect(tpl.predictChoices?.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Phase E: ط2 lamp-battery, ط3 farm-night-light, ط4 workshop-materials', () => {
  it('ط2 lamp-battery: rejects night-only rule, accepts any threshold 10–40, and rewards +10% battery cap once', () => {
    // Wrong solutions fail.
    expect(gradeLampBatteryProgram('if is_night:\n    turn on\nelse:\n    turn off').ok).toBe(false);
    expect(gradeLampBatteryProgram('turn on').ok).toBe(false);
    expect(
      gradeLampBatteryProgram('if is_night and battery_percent >= 60:\n    turn on\nelse:\n    turn off').ok,
    ).toBe(false);

    // Alternate valid thresholds in 10–40 all pass.
    for (const t of [10, 20, 30, 40]) {
      const code = `if is_night and battery_percent >= ${t}:\n    turn on\nelse:\n    turn off`;
      expect(gradeLampBatteryProgram(code).ok).toBe(true);
    }

    const w = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    w.addBuilding('substation', 6, 16, 0, 'operational');
    const lamp = w.addBuilding('lamp', 14, 20, 0, 'operational');
    w.flags.add('used_conditionals');
    w.updatePower(0);
    const baseCap = w.power.batteryCap;
    expect(baseCap).toBe(BALANCE.batteryCapacityPerBank);

    // Not eligible before ط1 is completed.
    expect(w.workOrders.offer(w, LAMP_BATTERY_ORDER.id, 'kid')).toBeNull();

    // Complete ط1 at night.
    w.setClockTo(21);
    w.workOrders.offer(w, 'lamp-night', 'kid');
    w.runBuildingCode(lamp.id, 'if is_night:\n    turn on\nelse:\n    turn off');
    lamp.switchedOff = false;
    expect(w.workOrders.checkLivePayoff(w, 'en')?.orderId).toBe('lamp-night');

    // Low battery (< 20%) makes ط2 eligible.
    w.power.batteryStored = baseCap * 0.1;
    expect(w.workOrders.offer(w, LAMP_BATTERY_ORDER.id, 'kid')?.id).toBe('lamp-battery');

    // Teo reports low battery proactively.
    w.addSettler('Teo', 'teo', 'worker', 12, 20, true, 'engineer');
    const voices = new CampVoiceRuntime();
    const em = voices.evaluate(w, { locale: 'ar' });
    expect(em?.observationId).toBe('lamp-battery-low');

    // Solve with threshold 25% and receive +10% battery capacity once.
    w.runBuildingCode(lamp.id, 'if is_night and battery_percent >= 25:\n    turn on\nelse:\n    turn off');
    const payoff = w.workOrders.checkLivePayoff(w, 'en');
    expect(payoff?.orderId).toBe('lamp-battery');
    expect(w.power.batteryCap).toBe(Math.round(baseCap * 1.1));
    expect(w.workOrders.checkLivePayoff(w, 'en')).toBeNull();

    // Persist bonus through serialize/restore.
    const w2 = makeWorld();
    w2.restore(w.serialize());
    expect(w2.batteryCapBonus).toBeCloseTo(0.1);
  });

  it('ط3 farm-night-light: requires a night-ruled lamp near the farm and awards supplies once', () => {
    const w = makeWorld();
    w.addBuilding('hub', 0, 0, 0, 'operational');
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const lampNearWorkshop = w.addBuilding('lamp', 14, 20, 0, 'operational');
    w.addBuilding('farm', 80, 80, 0, 'operational');
    w.flags.add('used_conditionals');
    w.setClockTo(21);

    // Complete ط1 first.
    w.workOrders.offer(w, 'lamp-night', 'blocks');
    w.runBuildingCode(lampNearWorkshop.id, 'if is_night:\n    turn on\nelse:\n    turn off');
    lampNearWorkshop.switchedOff = false;
    expect(w.workOrders.checkLivePayoff(w, 'en')?.orderId).toBe('lamp-night');

    // Far lamp does NOT satisfy ط3; farm is unlit so Ruth speaks.
    w.addSettler('Ruth', 'ruth', 'worker', 78, 78, true, 'farmer');
    const voices = new CampVoiceRuntime();
    const em = voices.evaluate(w, { locale: 'en' });
    expect(em?.observationId).toBe('dark-farm');
    w.flags.add('done_night-lamp');
    expect(w.workOrders.offer(w, FARM_NIGHT_LIGHT_ORDER.id, 'blocks')?.id).toBe('farm-night-light');

    // Place a lamp near the farm with a valid night rule.
    const farmLamp = w.addBuilding('lamp', 84, 80, 0, 'operational');
    w.runBuildingCode(farmLamp.id, 'if is_day:\n    turn off\nelse:\n    turn on');
    farmLamp.switchedOff = false;

    const suppliesBefore = w.totalStock('supplies');
    const payoff = w.workOrders.checkLivePayoff(w, 'en');
    expect(payoff?.orderId).toBe('farm-night-light');
    expect(payoff?.speaker).toBe('ruth');
    expect(w.totalStock('supplies')).toBe(suppliesBefore + 10);
    expect(w.workOrders.checkLivePayoff(w, 'en')).toBeNull();
  });

  it('ط4 workshop-materials: Mara vs Teo debate, fixture grading, coder kits constraint, and one-craft-per-cycle', () => {
    // Wrong solutions fail.
    expect(gradeWorkshopProgram('craft repair kit').ok).toBe(false);
    expect(gradeWorkshopProgram('if materials > 50:\n    craft repair kit').ok).toBe(false);
    expect(gradeWorkshopProgram('if materials > 10:\n    craft repair kit', { includeExpert: true }).ok).toBe(
      false,
    );

    // Alternate thresholds pass for kid/blocks; coder requires kits < 4.
    expect(gradeWorkshopProgram('if materials > 10:\n    craft repair kit').ok).toBe(true);
    expect(gradeWorkshopProgram('if materials > 20:\n    craft repair kit').ok).toBe(true);
    expect(
      gradeWorkshopProgram('if materials > 10 and kits < 4:\n    craft repair kit', { includeExpert: true })
        .ok,
    ).toBe(true);

    const w = makeWorld();
    w.addBuilding('hub', 0, 0, 0, 'operational');
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const ws = w.addBuilding('workshop', 10, 20, 0, 'operational');
    w.addSettler('Mara', 'mara', 'worker', 11, 20, true, 'builder');
    w.addSettler('Teo', 'teo', 'worker', 12, 20, true, 'engineer');
    w.flags.add('used_conditionals');
    w.depositToPreferred('materials', 40);

    const voices = new CampVoiceRuntime();
    const em = voices.evaluate(w, { locale: 'ar' });
    expect(em?.observationId).toBe('workshop-debate');
    expect(em?.tier).toBe('debate');
    expect(em?.debateTurns?.length).toBe(2);

    expect(w.workOrders.offer(w, WORKSHOP_MATERIALS_ORDER.id, 'coder')?.id).toBe('workshop-materials');

    // Run valid coder program once -> crafts 1 kit and sets lastCraftAt.
    const kitsBefore = w.totalStock('repairKits');
    w.runBuildingCode(ws.id, 'if materials > 10 and kits < 4:\n    craft repair kit');
    expect(w.totalStock('repairKits')).toBe(kitsBefore + 1);

    // Re-running within craftCooldownSeconds must NOT craft a second kit.
    w.time += 1;
    w.runBuildingCode(ws.id, 'if materials > 10 and kits < 4:\n    craft repair kit');
    expect(w.totalStock('repairKits')).toBe(kitsBefore + 1);

    // Also verify economy tick respects the same cooldown when worker progress is full.
    ws.produce = 1;
    ws.powered = true;
    w.tick(1.1);
    expect(w.totalStock('repairKits')).toBe(kitsBefore + 1);

    // Live payoff already completed inside w.tick(1.1); no duplicate reward allowed.
    expect(w.workOrders.isCompleted('workshop-materials')).toBe(true);
    expect(w.workOrders.checkLivePayoff(w, 'en')).toBeNull();
  });
});

describe('Phase و: LLM settler lines, validation, fallback, HUB context, and AI Trace', () => {
  it('validates settler lines against building/sensor terms, sentence cap, and code fences', () => {
    expect(
      validateSettlerLine('يا هندسة! الكشاف طافي بالليل.', ['كشاف', 'الكشاف'], ['ليل', 'الليل']),
    ).toEqual({ ok: true, reason: 'ok' });

    expect(
      validateSettlerLine('الورشة ضلمة خالص!', ['كشاف', 'الكشاف'], ['ليل', 'الليل']),
    ).toEqual({ ok: false, reason: 'missing_building_term' });

    expect(
      validateSettlerLine('الكشاف مش مظبوط.', ['كشاف', 'الكشاف'], ['ليل', 'الليل']),
    ).toEqual({ ok: false, reason: 'missing_sensor_term' });

    expect(
      validateSettlerLine('Lamp broken. Off at night. Fix it.', ['lamp'], ['night']),
    ).toEqual({ ok: false, reason: 'too_many_sentences' });

    expect(
      validateSettlerLine('Lamp at night ```turn on```', ['lamp'], ['night']),
    ).toEqual({ ok: false, reason: 'contains_code' });
  });

  it('uses LLM text when valid and immediately falls back on invalid output or offline/error', async () => {
    const okRes = await requestSettlerLine(
      {
        templateId: 'lamp-night',
        speaker: 'teo',
        locale: 'en',
        fallbackText: 'Fallback floodlight night text.',
      },
      {
        baseUrl: 'http://127.0.0.1:8787',
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({
              text: 'Chief, the floodlight is stuck off at night!',
              valid: true,
              reason: 'ok',
            }),
            { status: 200 },
          )) as typeof fetch,
      },
    );
    expect(okRes.source).toBe('llm');
    expect(okRes.validationOk).toBe(true);
    expect(okRes.text).toContain('floodlight');

    const badTermRes = await requestSettlerLine(
      {
        templateId: 'lamp-night',
        speaker: 'teo',
        locale: 'en',
        fallbackText: 'Fallback floodlight night text.',
      },
      {
        baseUrl: 'http://127.0.0.1:8787',
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({
              text: 'Something feels weird today!',
              valid: true,
              reason: 'ok',
            }),
            { status: 200 },
          )) as typeof fetch,
      },
    );
    expect(badTermRes.source).toBe('fallback');
    expect(badTermRes.validationOk).toBe(false);
    expect(badTermRes.text).toBe('Fallback floodlight night text.');
    expect(badTermRes.reason).toBe('missing_building_term');

    const offlineRes = await requestSettlerLine(
      {
        templateId: 'lamp-night',
        speaker: 'teo',
        locale: 'en',
        fallbackText: 'Fallback floodlight night text.',
      },
      {
        baseUrl: 'http://127.0.0.1:8787',
        fetchImpl: (async () => {
          throw new Error('ECONNREFUSED');
        }) as typeof fetch,
      },
    );
    expect(offlineRes.source).toBe('fallback');
    expect(offlineRes.reason).toBe('offline');
    expect(offlineRes.text).toBe('Fallback floodlight night text.');
  });

  it('includes active work order details in HUB TurnContext and records AI Trace with simulation grading', () => {
    const w = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const lamp = w.addBuilding('lamp', 14, 20, 0, 'operational');
    w.flags.add('used_conditionals');
    w.workOrders.offer(w, 'lamp-night', 'blocks');
    lamp.codeDraft = 'turn on';
    w.workOrders.gradeActive(w, 'turn on');

    const ctx = buildTurnContext({
      world: w,
      director: null,
      terminalBuildingId: lamp.id,
    });
    expect(ctx.in_code_lesson).toBe(true);
    expect(ctx.active_work_order?.id).toBe('lamp-night');
    expect(ctx.active_work_order?.failed_fixtures.length).toBeGreaterThan(0);
    expect(ctx.active_work_order?.current_code).toBe('turn on');

    const trace = w.workOrders.getTrace();
    expect(trace.length).toBe(1);
    expect(trace[0].orderId).toBe('lamp-night');
    expect(trace[0].gradedBy).toBe('simulation');
    expect(trace[0].eligibleRules.length).toBeGreaterThan(0);
    expect(trace[0].lineSource).toBe('fallback');

    w.workOrders.updateTraceLine('lamp-night', {
      lineSource: 'llm',
      validationOk: true,
      validationReason: 'ok',
      linePreview: 'Chief, the floodlight is dark at night!',
    });
    expect(w.workOrders.getTrace()[0].lineSource).toBe('llm');
  });
});

describe('Phase ز: live wrong-rule tracking, wasted daylight, and before/after summary', () => {
  it('records daytime waste seconds, marks lastLiveWrong, and builds before/after card on live completion', () => {
    const w = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const lamp = w.addBuilding('lamp', 14, 20, 0, 'operational');
    w.flags.add('used_conditionals');
    w.setClockTo(12); // daytime

    w.workOrders.offer(w, 'lamp-night', 'blocks');
    w.runBuildingCode(lamp.id, 'turn on'); // wrong live rule during daytime
    lamp.switchedOff = false;
    w.tick(2);
    expect(w.lampWastedDaySeconds).toBeGreaterThan(0);
    expect(lamp.lastLiveWrong).toBe(true);

    // Fix rule and reach real night -> completes and creates before/after card.
    w.runBuildingCode(lamp.id, 'if is_night:\n    turn on\nelse:\n    turn off');
    w.setClockTo(21);
    lamp.switchedOff = false;
    const payoff = w.workOrders.checkLivePayoff(w, 'en');
    expect(payoff?.orderId).toBe('lamp-night');
    expect(w.workOrders.lastBeforeAfter?.orderId).toBe('lamp-night');
    expect(w.workOrders.lastBeforeAfter?.metrics.length).toBe(2);
  });
});
