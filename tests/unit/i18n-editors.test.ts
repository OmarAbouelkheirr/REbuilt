import { afterEach, describe, expect, it } from 'vitest';
import * as B from 'blockly/core';
import { setLocale } from '../../src/game/i18n';
import { arEG } from '../../src/game/i18n/locales/ar-EG';
import { en } from '../../src/game/i18n/locales/en';
import { WORK_ORDER_TEMPLATES } from '../../src/game/content/workOrders';
import { buildCartPrediction } from '../../src/game/ui/editors/cartPrediction';
import {
  applyGuidedChoice,
  goals,
  guidedChoice,
  lessonGoal,
  lessonInstruction,
  lessonTip,
  tips,
  type GuidedHelperId,
  type Mode,
  type Task,
} from '../../src/game/ui/editors/pilot';
import {
  ordersGoal,
  ordersHints,
  ordersInstruction,
  readOrdersProgram,
  writeOrdersProgram,
} from '../../src/game/ui/editors/ordersProgram';
import { readProgram, writeProgram } from '../../src/game/ui/editors/blockProgram';
import { registerCartBlocks } from '../../src/game/ui/editors/BlockWorkspace';
import { registerOrderBlocks } from '../../src/game/ui/editors/OrdersBlockWorkspace';
import { localizeQuickFixLabel, localizeScriptError } from '../../src/game/ui/editors/scriptErrorI18n';
import { buildTowerPresentation } from '../../src/game/ui/terminals/towerPresentation';

const HAS_ARABIC = /[\u0600-\u06FF]/;

afterEach(() => {
  setLocale('en');
  registerCartBlocks('en');
  registerOrderBlocks('en');
});

describe('Phase 2C i18n — editors, terminals, concepts and settler requests', () => {
  it('states the full-Hub goal and tip without giving away the program', () => {
    for (const locale of ['en', 'ar-EG'] as const) {
      setLocale(locale);
      for (const text of [lessonGoal('conditions', 'Blocks'), lessonTip('conditions')])
        expect(text).not.toMatch(/\b(if|else|stop|wait)\b|drop all/i);
    }
    setLocale('en');
  });

  it('translates every pilot task goal, tip, instruction and guided choice while keeping grading identical', () => {
    const tasks = Object.keys(goals) as Task[];
    const modes: Mode[] = ['Cards', 'Blocks', 'Guided', 'Code'];

    for (const m of modes) {
      setLocale('en');
      const enInst = lessonInstruction(m);
      setLocale('ar-EG');
      const arInst = lessonInstruction(m);
      expect(arInst).not.toBe(enInst);
      expect(arInst).toMatch(HAS_ARABIC);
    }

    for (const task of tasks) {
      for (const m of modes) {
        setLocale('en');
        const enGoal = lessonGoal(task, m);
        setLocale('ar-EG');
        const arGoal = lessonGoal(task, m);
        expect(enGoal.length).toBeGreaterThan(0);
        expect(arGoal).toMatch(HAS_ARABIC);
        expect(arGoal).not.toBe(enGoal);
      }
      if (tips[task]) {
        setLocale('en');
        const enTip = lessonTip(task);
        setLocale('ar-EG');
        const arTip = lessonTip(task);
        expect(arTip).toMatch(HAS_ARABIC);
        expect(arTip).not.toBe(enTip);
      }
    }

    const helpers: GuidedHelperId[] = [
      'func-define',
      'func-params',
      'func-return',
      'piles-list',
      'piles-loop',
      'grow-list',
      'sites-list',
      'sites-loop',
      'try-error',
    ];
    const sampleSites = ['shelter site', 'battery bank site'];
    const sampleSrc = 'go to scrap pile\npick up materials\ngo to hub\ndrop all';

    for (const id of helpers) {
      setLocale('en');
      const enChoice = guidedChoice(id, sampleSites);
      setLocale('ar-EG');
      const arChoice = guidedChoice(id, sampleSites);

      expect(arChoice.buttonLabel).toMatch(HAS_ARABIC);
      expect(arChoice.prompt).toMatch(HAS_ARABIC);
      expect(arChoice.options.map((o) => o.id)).toEqual(enChoice.options.map((o) => o.id));
      expect(arChoice.options.map((o) => o.correct)).toEqual(enChoice.options.map((o) => o.correct));

      for (const opt of arChoice.options) {
        if (!opt.correct) {
          expect(opt.reason ?? '').toMatch(HAS_ARABIC);
        }
        setLocale('en');
        const enRes = applyGuidedChoice(id, opt.id, sampleSrc, sampleSites);
        setLocale('ar-EG');
        const arRes = applyGuidedChoice(id, opt.id, sampleSrc, sampleSites);
        expect(arRes.ok).toBe(enRes.ok);
        if (enRes.ok && arRes.ok) {
          expect(arRes.next).toBe(enRes.next);
        }
      }
    }
  });

  it('translates every ordersProgram task goal, instruction and hint', () => {
    const tasks: Task[] = ['order-explore', 'order-bring', 'order-when', 'find-mechanic', 'far-valley'];
    const modes: Mode[] = ['Cards', 'Blocks', 'Guided', 'Code'];

    for (const m of modes) {
      setLocale('en');
      const enInst = ordersInstruction(m);
      setLocale('ar-EG');
      const arInst = ordersInstruction(m);
      expect(arInst).toMatch(HAS_ARABIC);
      expect(arInst).not.toBe(enInst);
    }

    for (const task of tasks) {
      for (const m of modes) {
        setLocale('en');
        const enGoal = ordersGoal(task, m);
        setLocale('ar-EG');
        const arGoal = ordersGoal(task, m);
        expect(arGoal).toMatch(HAS_ARABIC);
        expect(arGoal).not.toBe(enGoal);
      }
      setLocale('en');
      const enHints = ordersHints(task);
      setLocale('ar-EG');
      const arHints = ordersHints(task);
      expect(arHints.length).toBe(enHints.length);
      for (let i = 0; i < enHints.length; i++) {
        expect(arHints[i]).toMatch(HAS_ARABIC);
        expect(arHints[i]).not.toBe(enHints[i]);
      }
    }
  });

  it('translates every cartPrediction question with identical correct option index and order', () => {
    const cases: Array<{ name: string; task: Task; source: string; expectEnPrompt: string }> = [
      {
        name: 'empty-pile-crash',
        task: 'catch-error',
        source: 'go to roadside scrap\npick up materials\ngo to hub\ndrop all',
        expectEnPrompt: 'When Cart-1 hits an empty pile, what will happen?',
      },
      {
        name: 'empty-pile-recover',
        task: 'catch-error',
        source: [
          'set piles to ["roadside scrap", "scrap pile"]',
          'for each pile in piles:',
          '    try:',
          '        go to pile',
          '        pick up materials',
          '        go to hub',
          '        drop all',
          '    on error:',
          '        say "Skipping empty pile"',
        ].join('\n'),
        expectEnPrompt: 'When Cart-1 hits an empty pile, what will happen?',
      },
      {
        name: 'pick-dest',
        task: 'func-return',
        source: [
          'function pick_dest():',
          '    if hub is full:',
          '        return "warehouse"',
          '    else:',
          '        return "hub"',
          'set dest to pick_dest()',
        ].join('\n'),
        expectEnPrompt: 'If the Hub is full, which place will pick_dest() give back?',
      },
      {
        name: 'use-lists',
        task: 'use-lists',
        source: [
          'set piles to ["scrap pile", "east scrap pile"]',
          'for each pile in piles:',
          '    go to pile',
          '    pick up materials',
          '    go to hub',
          '    drop all',
        ].join('\n'),
        expectEnPrompt: 'How many different piles does your code send Cart-1 to?',
      },
      {
        name: 'func-define-called',
        task: 'func-define',
        source: [
          'function bring_scrap():',
          '    go to scrap pile',
          '    pick up materials',
          '    go to hub',
          '    drop all',
          'bring_scrap()',
          'bring_scrap()',
        ].join('\n'),
        expectEnPrompt: 'How many times will Cart-1 run bring_scrap()?',
      },
      {
        name: 'func-define-uncalled',
        task: 'func-define',
        source: ['function bring_scrap():', '    go to scrap pile', '    pick up materials'].join('\n'),
        expectEnPrompt: 'You defined bring_scrap(). What will Cart-1 do when you press Run?',
      },
      {
        name: 'first-drive',
        task: 'func-params',
        source: [
          'function haul(source, dest):',
          '    go to source',
          '    pick up materials',
          '    go to dest',
          '    drop all',
          'haul("east scrap pile", "warehouse")',
        ].join('\n'),
        expectEnPrompt: 'Where will Cart-1 drive first?',
      },
    ];

    for (const c of cases) {
      setLocale('en');
      const enQ = buildCartPrediction(c.task, c.source);
      expect(enQ, c.name).not.toBeNull();
      expect(enQ!.prompt).toBe(c.expectEnPrompt);

      setLocale('ar-EG');
      const arQ = buildCartPrediction(c.task, c.source);
      expect(arQ, c.name).not.toBeNull();
      expect(arQ!.prompt).toMatch(HAS_ARABIC);
      expect(arQ!.options.length).toBe(enQ!.options.length);
      expect(arQ!.options.map((o) => o.correct)).toEqual(enQ!.options.map((o) => o.correct));
    }
  });

  it('translates towerPresentation for all audiences and states', () => {
    const profiles = [
      { age_band: 'under_10' as const, experience: 'first_time' as const },
      { age_band: '10_13' as const, experience: 'blocks' as const },
      { age_band: '18_plus' as const, experience: 'programmer' as const },
    ];
    const states = [
      { operational: false, powered: false, signalReady: false, doneTonight: false },
      { operational: true, powered: true, signalReady: false, doneTonight: false },
      { operational: true, powered: true, signalReady: true, doneTonight: false },
      { operational: true, powered: true, signalReady: false, doneTonight: true },
    ];

    for (const profile of profiles) {
      for (const st of states) {
        setLocale('en');
        const enP = buildTowerPresentation(profile, st);
        setLocale('ar-EG');
        const arP = buildTowerPresentation(profile, st);

        expect(arP.state).toBe(enP.state);
        expect(arP.audience).toBe(enP.audience);
        expect(arP.badge).toMatch(HAS_ARABIC);
        expect(arP.headline).toMatch(HAS_ARABIC);
        expect(arP.detail).toMatch(HAS_ARABIC);
        if (enP.actionLabel) expect(arP.actionLabel).toMatch(HAS_ARABIC);
        for (const step of arP.steps) {
          expect(step.label).toMatch(HAS_ARABIC);
        }
      }
    }
  });

  it('localizes parser, runtime and building status errors in ar-EG while keeping en byte-identical', () => {
    const samples = [
      'This text is missing its closing quote mark (").',
      'Add a ":" at the end of this line to open its block.',
      'There\'s no place called "scarp pile". Did you mean "scrap pile"?',
      'The scrap pile is empty.',
      'The hub is full. Cart-1 still carries 4.',
      'The hub is full.',
      'Unknown function "foo()". Define it with "function foo():" first.',
      'Code active.',
      'Running: routed output → hub.',
      'Running: made 1 batch (workers keep producing over time).',
      'Line 3: The scrap pile is empty.',
    ];
    for (const msg of samples) {
      setLocale('en');
      expect(localizeScriptError(msg)).toBe(msg);
      setLocale('ar-EG');
      const ar = localizeScriptError(msg);
      expect(ar).toMatch(HAS_ARABIC);
      expect(ar).not.toBe(msg);
    }

    setLocale('en');
    expect(localizeQuickFixLabel('Change to "scrap pile"')).toBe('Change to "scrap pile"');
    setLocale('ar-EG');
    expect(localizeQuickFixLabel('Change to "scrap pile"')).toMatch(HAS_ARABIC);
  });

  it('has Egyptian Arabic in every work order fallback for both kid and adult tiers', () => {
    for (const tpl of WORK_ORDER_TEMPLATES) {
      expect(tpl.fallback.kid.ar, `${tpl.id}.kid.ar`).toMatch(HAS_ARABIC);
      expect(tpl.fallback.adult.ar, `${tpl.id}.adult.ar`).toMatch(HAS_ARABIC);
    }
  });

  it('round-trips Cart-1 and Nadia Blockly programs unchanged across en -> ar-EG -> en switches', () => {
    const cartSource = [
      'function haul(source, dest):',
      '    go to source',
      '    pick up materials',
      '    go to dest',
      '    drop all',
      '',
      'set piles to ["roadside scrap", "scrap pile"]',
      'for each pile in piles:',
      '    try:',
      '        haul(pile, "hub")',
      '    on error:',
      '        say "Skipping empty pile"',
    ].join('\n');

    const ordersSource = [
      'nadia.bring("scrap")',
      'nadia.explore("rail yard")',
      '',
      'when nadia returns:',
      '    say nadia.found',
    ].join('\n');

    // Cart-1 round-trip across locale switch
    setLocale('en');
    registerCartBlocks('en');
    const wsEn = new B.Workspace();
    const cartRead = readProgram(cartSource);
    for (const def of cartRead.defs) B.serialization.blocks.append(def, wsEn);
    B.serialization.blocks.append(cartRead.root, wsEn);
    const savedState = B.serialization.workspaces.save(wsEn);
    wsEn.dispose();

    setLocale('ar-EG');
    registerCartBlocks('ar-EG');
    const wsAr = new B.Workspace();
    B.serialization.workspaces.load(savedState, wsAr);
    const arRun = wsAr.getTopBlocks(false).find((b) => b.type === 'cart_run')!;
    const arDefs = wsAr.getTopBlocks(true).filter((b) => b.type === 'cart_define');
    // Verify Arabic label actually resolved on the block
    expect(arRun.inputList[0].fieldRow[0].getText()).toMatch(HAS_ARABIC);
    const outAr = writeProgram(
      B.serialization.blocks.save(arRun)!,
      arDefs.map((d) => B.serialization.blocks.save(d)!),
    );
    expect(outAr.source).toBe(cartSource);
    const savedStateAr = B.serialization.workspaces.save(wsAr);
    wsAr.dispose();

    setLocale('en');
    registerCartBlocks('en');
    const wsBack = new B.Workspace();
    B.serialization.workspaces.load(savedStateAr, wsBack);
    const backRun = wsBack.getTopBlocks(false).find((b) => b.type === 'cart_run')!;
    const backDefs = wsBack.getTopBlocks(true).filter((b) => b.type === 'cart_define');
    expect(backRun.inputList[0].fieldRow[0].getText()).toBe('When Run');
    const outBack = writeProgram(
      B.serialization.blocks.save(backRun)!,
      backDefs.map((d) => B.serialization.blocks.save(d)!),
    );
    expect(outBack.source).toBe(cartSource);
    wsBack.dispose();

    // Nadia orders round-trip across locale switch
    setLocale('en');
    registerOrderBlocks('en');
    const owsEn = new B.Workspace();
    const ordRead = readOrdersProgram(ordersSource);
    for (const ev of ordRead.events) B.serialization.blocks.append(ev, owsEn);
    B.serialization.blocks.append(ordRead.root, owsEn);
    const savedOrders = B.serialization.workspaces.save(owsEn);
    owsEn.dispose();

    setLocale('ar-EG');
    registerOrderBlocks('ar-EG');
    const owsAr = new B.Workspace();
    B.serialization.workspaces.load(savedOrders, owsAr);
    const ordRun = owsAr.getTopBlocks(false).find((b) => b.type === 'nadia_run')!;
    const ordEvs = owsAr.getTopBlocks(true).filter((b) => b.type === 'nadia_when_returns');
    expect(ordEvs[0].inputList[0].fieldRow[0].getText()).toMatch(HAS_ARABIC);
    const outOrd = writeOrdersProgram(
      B.serialization.blocks.save(ordRun)!,
      ordEvs.map((e) => B.serialization.blocks.save(e)!),
    );
    expect(outOrd.source).toBe(ordersSource);
    owsAr.dispose();
  });

  it('keeps en and ar-EG dictionaries in sync', () => {
    for (const key of Object.keys(en)) {
      expect(arEG[key], `missing ar-EG key ${key}`).toBeDefined();
    }
    for (const key of Object.keys(arEG)) {
      expect(en[key], `orphan ar-EG key ${key}`).toBeDefined();
    }
  });
});
