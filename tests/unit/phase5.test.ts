import { describe, expect, it } from 'vitest';
import {
  ADAPTIVE_CHAPTERS,
  editorPath,
  migratePath,
  newPath,
  ordersTask,
  pilotTask,
  recordCompletion,
  supportsCards,
  syncAutoPromotion,
  type Evidence,
  type LearningPath,
} from '../../src/game/learningPath';
import type { LearnerProfile } from '../../src/game/assistant/profile';
import { buildTurnContext } from '../../src/game/assistant/summarize';
import {
  addWhenReturnsSection,
  appendMainOrder,
  appendReturnOrder,
  ordersCanShow,
  ordersGoal,
  ordersHints,
  ordersToolbox,
  readOrdersProgram,
  swapOrderLines,
  visibleOrdersEditor,
  writeOrdersProgram,
} from '../../src/game/ui/editors/ordersProgram';
import {
  buildTowerPresentation,
  resolveTowerState,
  towerAudience,
} from '../../src/game/ui/terminals/towerPresentation';
import { parseProgram } from '../../src/script';
import { GameWorld } from '../../src/game/sim/world';
import { buildTerrainOracle } from '../../src/game/terrain';
import { CampaignDirector, MISSIONS } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';

const p = (
  age_band: LearnerProfile['age_band'],
  experience: LearnerProfile['experience'],
): LearnerProfile => ({ name: 'Alex', age_band, experience });

const clean: Evidence = {
  runs: 1,
  errors: 0,
  helped: false,
  helpClass: 'none',
  reused: true,
  completed: true,
};

function complete(path: LearningPath, task: string, ev: Evidence = clean) {
  path.evidence[task] = { ...ev, completed: false };
  recordCompletion(path, task);
}

describe('Phase 5: Chapter 8 and 9 learningPath integration', () => {
  it('enables chapters 8 (radio) and 9 (explore) while keeping pilotTask strictly for Cart-1', () => {
    expect(ADAPTIVE_CHAPTERS['8']).toBe(true);
    expect(ADAPTIVE_CHAPTERS['9']).toBe(true);

    // Neither chapter forces Cart-1 editor
    expect(pilotTask('8', 'decode-radio')).toBeNull();
    expect(pilotTask('9', 'order-explore')).toBeNull();

    // Chapter 9 delegation objectives are recognized by ordersTask
    for (const id of ['order-explore', 'order-bring', 'order-when', 'find-mechanic', 'far-valley']) {
      expect(ordersTask('9', id)).toBe(id);
      expect(supportsCards(id)).toBe(false);
    }

    // Non-code objectives stay excluded
    expect(ordersTask('9', 'build-truck')).toBeNull();
    expect(ordersTask('8', 'decode-radio')).toBeNull();
    expect(ordersTask('2', 'order')).toBeNull();
  });

  it('enforces age/experience access, progression, deferral cooldown, and persistence', () => {
    const child = p('under_10', 'first_time');
    const teenBlocks = p('14_17', 'blocks');
    const expert = p('18_plus', 'programmer');

    const path = newPath();

    // Beginners do not get raw Code or Guided automatically (Cards disabled for delegation => floor is Blocks)
    const childStart = editorPath(child, 'order-explore', path);
    expect(childStart.available).toEqual(['Blocks']);
    expect(childStart.start).toBe('Blocks');
    expect(childStart.preview).toBe(false);

    // Experienced players see only the code editor
    const expertStart = editorPath(expert, 'order-explore', path);
    expect(expertStart.available).toEqual(['Code']);
    expect(expertStart.start).toBe('Code');
    expect(expertStart.preview).toBe(true);

    // Auto-promotion after 2 clean completions below soft ceiling
    const teenPath = newPath();
    const teenFirst = editorPath(teenBlocks, 'order-explore', teenPath);
    expect(teenFirst.promoted).toBeUndefined();
    complete(teenPath, 'order-explore');
    complete(teenPath, 'order-bring');
    const teenPromoted = editorPath(teenBlocks, 'order-when', teenPath);
    expect(teenPromoted.promoted).toMatchObject({ level: 4, mode: 'Code', previousMode: 'Guided' });
    expect(teenPromoted.start).toBe('Code');
    expect(teenPromoted.available).toEqual(['Guided', 'Code']);

    // Persisting auto-promotion survives save/load
    expect(syncAutoPromotion(teenPath, teenBlocks, 'order-when')).toBe(true);
    const roundTripped = migratePath(JSON.parse(JSON.stringify(teenPath)));
    expect(roundTripped.evidence['order-explore']?.completed).toBe(true);
    expect(roundTripped.decisions[Object.keys(teenPath.decisions)[0]]?.level).toBe(4);
    expect(roundTripped.decisions[Object.keys(teenPath.decisions)[0]]?.promotedTask).toBe('order-when');
  });
});

describe('Phase 5: Chapter 10 non-cryptographic Comm Tower presentation', () => {
  it('resolves all four non-cryptographic tower states accurately', () => {
    expect(
      resolveTowerState({ operational: false, powered: false, signalReady: false, doneTonight: false }),
    ).toBe('build-power');
    expect(
      resolveTowerState({ operational: true, powered: false, signalReady: false, doneTonight: false }),
    ).toBe('build-power');
    expect(
      resolveTowerState({ operational: true, powered: true, signalReady: false, doneTonight: false }),
    ).toBe('wait-night');
    expect(
      resolveTowerState({ operational: true, powered: true, signalReady: true, doneTonight: false }),
    ).toBe('signal-ready');
    expect(
      resolveTowerState({ operational: true, powered: true, signalReady: false, doneTonight: true }),
    ).toBe('arrival-dawn');
  });

  it('personalizes wording for kid, teen, and experienced audiences with active step navigation', () => {
    expect(towerAudience(p('under_10', 'first_time'))).toBe('kid');
    expect(towerAudience(p('10_13', 'first_time'))).toBe('teen');
    expect(towerAudience(p('14_17', 'programmer'))).toBe('experienced');

    const kidView = buildTowerPresentation(p('under_10', 'first_time'), {
      operational: true,
      powered: true,
      signalReady: true,
      doneTonight: false,
    });
    const expView = buildTowerPresentation(p('18_plus', 'programmer'), {
      operational: true,
      powered: true,
      signalReady: true,
      doneTonight: false,
    });

    expect(kidView.headline).not.toBe(expView.headline);
    expect(kidView.steps.filter((s) => s.current).map((s) => s.state)).toEqual(['signal-ready']);
    expect(kidView.steps.filter((s) => s.done).map((s) => s.state)).toEqual(['build-power', 'wait-night']);
  });
});

describe('Phase 5: Chapter 11 Nadia orders Blockly converter and helpers', () => {
  it('losslessly round-trips supported orders scripts including comments and when nadia returns:', () => {
    const scripts = [
      '# Orders for Nadia',
      'nadia.explore("rail yard")',
      'nadia.bring("scrap")\nnadia.explore("rail yard")',
      'nadia.explore("depot")\n\nwhen nadia returns:\n    say nadia.found',
      '# Check garage\nnadia.bring("food")\nnadia.explore("garage")\nwait 2\n\nwhen nadia returns:\n    say nadia.found\n    say "Back safely"',
      'wait 3 seconds\nnadia.explore("far valley")',
    ];

    for (const source of scripts) {
      expect(ordersCanShow(source), `should support:\n${source}`).toBe(true);
      const { root, events } = readOrdersProgram(source);
      const out = writeOrdersProgram(root, events);
      expect(out.source).toBe(source);
      if (source.startsWith('# Orders for Nadia')) {
        expect(out.missing).toBe(true);
      } else {
        expect(out.missing).toBe(false);
        expect(parseProgram(out.source).diagnostics).toEqual([]);
      }
    }
  });

  it('flags empty or incomplete order blocks and refuses unsupported scripts without rewriting', () => {
    const empty = readOrdersProgram('');
    expect(writeOrdersProgram(empty.root, empty.events).missing).toBe(true);

    const emptyWhen = readOrdersProgram('nadia.explore("depot")\n\nwhen nadia returns:');
    expect(writeOrdersProgram(emptyWhen.root, emptyWhen.events).missing).toBe(true);

    const blankSay = readOrdersProgram('say "hello"');
    blankSay.root.next!.block!.fields!.VALUE = '   ';
    expect(writeOrdersProgram(blankSay.root, blankSay.events).missing).toBe(true);

    // Unsupported syntax must return false so Code mode preserves it untouched.
    expect(ordersCanShow('if nadia.found = "scrap":\n    say "yes"')).toBe(false);
    expect(ordersCanShow('nadia.explore("unknown place")')).toBe(false);
    expect(ordersCanShow('repeat 2 times:\n    wait 1')).toBe(false);
    expect(ordersCanShow('nadia.dance()')).toBe(false);
  });

  it('offers lesson-specific toolbox blocks and non-spoiler goals/hints', () => {
    const exploreBlocks = ordersToolbox('order-explore').contents.map((b) => b.type);
    expect(exploreBlocks).toContain('nadia_explore');
    expect(exploreBlocks).not.toContain('nadia_when_returns');

    const bringBlocks = ordersToolbox('order-bring').contents.map((b) => b.type);
    expect(bringBlocks).toContain('nadia_bring');
    expect(bringBlocks).not.toContain('nadia_when_returns');

    const whenBlocks = ordersToolbox('order-when').contents.map((b) => b.type);
    expect(whenBlocks).toContain('nadia_when_returns');
    expect(whenBlocks).toContain('nadia_say_found');

    // Goals should not dump full solution script syntax
    expect(ordersGoal('order-explore', 'Blocks')).not.toContain('nadia.explore("rail yard")');
    expect(ordersGoal('order-when', 'Blocks')).not.toContain('say nadia.found');
    expect(ordersHints('order-when')[0]).not.toContain('say nadia.found');
  });

  it('supports pure Guided editing helpers cleanly', () => {
    let src = appendMainOrder('', 'nadia.explore("rail yard")');
    expect(src).toBe('nadia.explore("rail yard")');
    src = appendMainOrder(src, 'nadia.bring("scrap")');
    src = swapOrderLines(src, 0, 1);
    expect(src).toBe('nadia.bring("scrap")\nnadia.explore("rail yard")');
    src = addWhenReturnsSection(src);
    expect(src).toContain('when nadia returns:');
    src = appendReturnOrder(src, 'say nadia.found');
    expect(src).toBe(
      'nadia.bring("scrap")\nnadia.explore("rail yard")\n\nwhen nadia returns:\n    say nadia.found',
    );
  });

  it('exposes active Nadia editor mode and objective to HUB context', () => {
    const world = new GameWorld(buildTerrainOracle());
    visibleOrdersEditor.set(world, { task: 'order-when', mode: 'Blocks' });
    const ctx = buildTurnContext({
      world,
      director: {
        view: () => ({
          mission: { number: '11', act: 'Chapter 11', title: 'Outer Valley', brief: { problem: '', goal: '', learn: '' } },
          objectives: [
            {
              id: 'order-when',
              text: 'Listen for Nadia',
              done: false,
              current: true,
              howTo: '',
              target: null,
            },
          ],
          offer: null,
          hints: ['First hint'],
          hasMoreHints: true,
          target: null,
          requests: [],
          freePlay: false,
        }),
      } as unknown as Parameters<typeof buildTurnContext>[0]['director'],
      terminalMachineId: null,
      terminalBuildingId: null,
      ordersOpen: true,
    });

    expect(ctx.open_editor).toBe('orders (Blocks editor)');
    expect(ctx.in_code_lesson).toBe(true);
    expect(ctx.objective).toContain('Editor: Blocks');
    expect(ctx.hints).toEqual(['First hint']);
    visibleOrdersEditor.delete(world);
  });

  it('keeps complete script examples out of the default Nadia objective text', () => {
    const mission = MISSIONS.find((m) => m.id === '9')!;
    for (const objective of mission.objectives) {
      if (!ordersTask(mission.id, objective.id)) continue;
      expect(objective.howTo).toBeTruthy();
      expect(objective.howTo).not.toMatch(/nadia\.|when nadia returns:/i);
    }
  });

  it('only counts active Nadia attempts for the orders lesson', () => {
    const director = new CampaignDirector();
    director.s.missionIndex = MISSIONS.findIndex((m) => m.id === '9');
    director.s.objectiveIndex = director.mission!.objectives.findIndex((o) => o.id === 'order-explore');
    director.onCartRun(true, true);
    expect(director.s.learningPath.evidence['order-explore']).toBeUndefined();
    director.onOrdersRun(false, false);
    director.onOrdersRun(true, false);
    expect(director.s.learningPath.evidence['order-explore']).toMatchObject({ runs: 2, errors: 1 });
  });

  it('restores a matching draft even with empty source and discards it on a script change', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    world.setOrders('');
    const draft = { source: '', state: { blocks: { blocks: [{ type: 'nadia_wait' }] } } };
    world.ordersBlockDraft = draft;
    const restored = createCampaignWorld(buildTerrainOracle());
    restored.restore(JSON.parse(JSON.stringify(world.serialize())));
    expect(restored.ordersSource).toBe('');
    expect(restored.ordersBlockDraft).toEqual(draft);
    restored.setOrders('wait 2');
    expect(restored.ordersBlockDraft).toBeUndefined();
  });

  it('keeps Nadia orders asynchronous and fires when nadia returns: after she walks back', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    world.addSettler('Nadia', 'settler', 'p3-scout-female', 4, 10, true, 'scout');
    world.setOrders('nadia.explore("rail yard")\nsay nadia.found\n\nwhen nadia returns:\n    say nadia.found');
    const res = world.runOrders();
    expect(res.ok).toBe(true);

    // Tick once: explore returns immediately while Nadia is still walking out
    world.tick();
    expect(world.scoutTrip).not.toBeNull();
    expect(world.scoutFound).toBe('nothing');
    expect(world.flags.has('nadia_when_returns')).toBe(false);

    // Advance until Nadia completes her trip and returns
    for (let i = 0; i < 6000; i++) {
      world.tick();
      if (!world.scoutTrip) break;
    }

    expect(world.scoutTrip).toBeNull();
    expect(world.flags.has('nadia_trip_done')).toBe(true);
    expect(world.flags.has('nadia_when_returns')).toBe(true);
    for (let i = 0; i < 100 && world.ordersSaid.length < 2; i++) world.tick();
    expect(world.ordersSaid).toEqual(['nothing', 'scrap']);
    expect(world.scoutFound).toBe('scrap');
  });
});
