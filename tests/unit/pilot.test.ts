import { describe, expect, it } from 'vitest';
import {
  ADAPTIVE_CHAPTERS,
  OBJECTIVE_SPECS,
  completedHistory,
  editorPath,
  evidenceFor,
  migratePath,
  newPath,
  objectiveConcept,
  pilotTask,
  profileRule,
  readiness,
  recordCompletion,
  recordHelp,
  respond,
  routeKey,
  supportsCards,
  syncAutoPromotion,
  type Evidence,
  type LearningPath,
} from '../../src/game/learningPath';
import type { LearnerProfile } from '../../src/game/assistant/profile';
import { CampaignDirector, LESSON_PROGRAMS, MISSIONS } from '../../src/game/content/missions';
import { CART1_SHUFFLED } from '../../src/game/content/scenario';
import {
  addList,
  addToList,
  applyGuidedChoice,
  canStructure,
  guardDrop,
  guidedChoice,
  lessonGoal,
  lessonTip,
  repeatRoute,
  swapSteps,
  wrapInForEach,
  wrapInTry,
  type GuidedHelperId,
} from '../../src/game/ui/editors/pilot';
import { parseProgram } from '../../src/script';

const p = (
  age_band: LearnerProfile['age_band'],
  experience: LearnerProfile['experience'],
): LearnerProfile => ({ name: null, age_band, experience });

const child = p('under_10', 'first_time');
const clean: Evidence = {
  runs: 1,
  errors: 0,
  helped: false,
  helpClass: 'none',
  reused: true,
  completed: true,
};
const struggling: Evidence = {
  runs: 5,
  errors: 2,
  helped: true,
  helpClass: 'solution',
  reused: false,
  completed: true,
};

function complete(path: LearningPath, task: string, ev: Evidence = clean) {
  path.evidence[task] = { ...ev, completed: false };
  recordCompletion(path, task);
}

describe('Concept tagging and adaptive chapter switch', () => {
  it('enables adaptive editors only for Cart-1 objectives in Chapters 2, 3, and 4', () => {
    expect(ADAPTIVE_CHAPTERS['2']).toBe(true);
    expect(ADAPTIVE_CHAPTERS['3']).toBe(true);
    expect(ADAPTIVE_CHAPTERS['4']).toBe(true);
    expect(ADAPTIVE_CHAPTERS['5']).toBe(true);
    expect(ADAPTIVE_CHAPTERS['6']).toBe(true);
    expect(ADAPTIVE_CHAPTERS['7']).toBe(true);
    expect(ADAPTIVE_CHAPTERS['8']).toBe(true);
    expect(ADAPTIVE_CHAPTERS['9']).toBe(true);

    expect(pilotTask('2', 'order')).toBe('order');
    expect(pilotTask('2', 'repair')).toBeNull();
    expect(pilotTask('3', 'loop')).toBe('loop');
    expect(pilotTask('3', 'variables')).toBe('variables');
    expect(pilotTask('3', 'conditions')).toBe('conditions');

    // Ch4 building objectives are BuildingTerminal lessons, not Cart-1 tasks (F3).
    for (const id of ['water', 'farm', 'warehouse', 'shelter', 'solar', 'workshop']) {
      expect(pilotTask('4', id)).toBeNull();
      expect(objectiveConcept('4', id)).toBe('sequence');
      expect(supportsCards(id)).toBe(true);
    }

    // Floodlight is tagged 'condition' but uses BuildingTerminal, not Cart-1.
    expect(objectiveConcept('4', 'night-lamp')).toBe('condition');
    expect(pilotTask('4', 'night-lamp')).toBeNull();

    // Non-adaptive chapters / non-Cart-1 steps
    expect(pilotTask('1', 'boot-hub')).toBeNull();
    expect(pilotTask('1', 'start-gen')).toBeNull();
    // Phase 2: log-machine and programmable mandatory requests are now on the ladder.
    expect(pilotTask('5', 'log-machine')).toBe('log-machine');
    expect(pilotTask('2', 'request-pump-site')).toBe('request-pump-site');
    expect(pilotTask('5', 'request-two-carts')).toBe('request-two-carts');
    expect(pilotTask('6', 'request-site-list')).toBe('request-site-list');
    expect(pilotTask('7', 'request-warehouse-full')).toBe('request-warehouse-full');

    // Chapters 5–9 renumbered sequentially
    expect(objectiveConcept('5', 'func-define')).toBe('function');
    expect(pilotTask('5', 'func-define')).toBe('func-define');
    expect(pilotTask('5', 'program-workshop')).toBeNull();
    expect(objectiveConcept('6', 'use-lists')).toBe('list');
    expect(pilotTask('6', 'use-lists')).toBe('use-lists');
    expect(pilotTask('6', 'grow-list')).toBe('grow-list');
    expect(pilotTask('6', 'list-sites')).toBe('list-sites');
    expect(objectiveConcept('7', 'catch-error')).toBe('error');
    expect(pilotTask('7', 'catch-error')).toBe('catch-error');
    expect(supportsCards('catch-error')).toBe(false);
    expect(objectiveConcept('8', 'decode-radio')).toBe('encoding');
    expect(objectiveConcept('9', 'order-explore')).toBe('delegation');
  });

  it('matches every tagged objective spec to a real mission objective in MISSIONS', () => {
    for (const spec of OBJECTIVE_SPECS) {
      const mission = MISSIONS.find((m) => m.id === spec.chapter);
      expect(mission, `missing mission ${spec.chapter}`).toBeDefined();
      expect(
        mission!.objectives.some((o) => o.id === spec.id),
        `missing objective ${spec.chapter}:${spec.id}`,
      ).toBe(true);
    }
  });
});

describe('Rule 1 — Starting level and soft ceiling by age and experience', () => {
  const cases: Array<[string, LearnerProfile, number, number, boolean]> = [
    ['under_10, first_time', p('under_10', 'first_time'), 0, 1, false],
    ['under_10, unknown exp', p('under_10', null), 0, 1, false],
    ['unknown age, first_time (behaves like under_10)', p(null, 'first_time'), 0, 1, false],
    ['unknown age, unknown exp', p(null, null), 0, 1, false],
    ['under_10, blocks', p('under_10', 'blocks'), 1, 2, false],
    ['unknown age, blocks', p(null, 'blocks'), 1, 2, false],
    ['10_13, first_time', p('10_13', 'first_time'), 0, 2, false],
    ['10_13, blocks', p('10_13', 'blocks'), 1, 3, false],
    ['14_17, first_time', p('14_17', 'first_time'), 1, 3, false],
    ['18_plus, first_time', p('18_plus', 'first_time'), 1, 3, false],
    ['14_17, blocks', p('14_17', 'blocks'), 3, 4, false],
    ['18_plus, blocks', p('18_plus', 'blocks'), 3, 4, false],
    ['under_10, knows_language', p('under_10', 'knows_language'), 4, 4, true],
    ['10_13, programmer', p('10_13', 'programmer'), 4, 4, true],
    ['18_plus, programmer', p('18_plus', 'programmer'), 4, 4, true],
    ['unknown age, programmer', p(null, 'programmer'), 4, 4, true],
  ];

  for (const [label, profile, startLevel, softCeiling, freeSwitch] of cases) {
    it(`maps ${label} -> start ${startLevel}, softCeiling ${softCeiling}`, () => {
      expect(profileRule(profile)).toEqual({ startLevel, softCeiling, freeSwitch });
      const res = editorPath(profile, 'order', newPath());
      if (freeSwitch) {
        expect(res.available).toEqual(['Code']);
        expect(res.start).toBe('Code');
      } else {
        expect(res.level).toBe(startLevel);
      }
    });
  }
});

describe('Rule 2 — One rung at a time (never skip)', () => {
  it('auto-promotes strictly level + 1 across every promotion and keeps the previous mode open', () => {
    const teen = p('10_13', 'first_time'); // start 0, ceiling 2
    const path = newPath();
    complete(path, 'order');
    complete(path, 'loop');
    // 0 -> 1 (Blocks) automatically, with Cards still available on Cards-supported tasks
    const promo1 = editorPath(teen, 'variables', path);
    expect(promo1).toMatchObject({
      level: 1,
      start: 'Blocks',
      promoted: { level: 1, label: 'Blocks', mode: 'Blocks' },
    });
    expect(syncAutoPromotion(path, teen, 'variables')).toBe(true);
    // Persisted: never chains a second promotion on the same objective
    expect(syncAutoPromotion(path, teen, 'variables')).toBe(false);

    // A new rung must be proven on its own: variables alone is not enough for the next promotion.
    complete(path, 'variables');
    expect(editorPath(teen, 'conditions', path)).toMatchObject({ level: 1, promoted: undefined });

    // Two completions at Blocks -> 1 -> 2 (Preview) automatically
    complete(path, 'conditions');
    expect(editorPath(teen, 'water', path)).toMatchObject({
      level: 2,
      start: 'Blocks',
      preview: true,
      promoted: { level: 2, label: 'Preview', mode: 'Blocks' },
    });
    expect(syncAutoPromotion(path, teen, 'water')).toBe(true);

    // Now at ceiling 2: three high scores at this rung, but all in Chapter 4 -> no promotion yet.
    complete(path, 'water');
    complete(path, 'farm');
    complete(path, 'warehouse');
    expect(editorPath(teen, 'shelter', path)).toMatchObject({ level: 2, promoted: undefined });
  });

  it('does not chain promotions from scores earned before the last level change', () => {
    const teen = p('14_17', 'first_time'); // start 1, ceiling 3
    const path = newPath();
    complete(path, 'order');
    complete(path, 'loop');
    expect(editorPath(teen, 'variables', path)).toMatchObject({
      level: 2,
      promoted: { level: 2, label: 'Preview' },
    });
    syncAutoPromotion(path, teen, 'variables');
    complete(path, 'variables');
    // loop + variables are both >= 85, but loop was earned on the old rung.
    expect(editorPath(teen, 'conditions', path)).toMatchObject({ level: 2, promoted: undefined });
    complete(path, 'conditions');
    expect(editorPath(teen, 'water', path)).toMatchObject({
      level: 3,
      start: 'Guided',
      available: ['Blocks', 'Guided'],
      promoted: { level: 3, label: 'Guided', mode: 'Guided', previousMode: 'Blocks' },
    });
  });
});

describe('Rule 3 — New concept starts one rung easier', () => {
  it('steps back one rung on an uncompleted concept and returns to normal level once completed', () => {
    const teenBlocks = p('14_17', 'blocks'); // start 3 (Guided)
    const path = newPath();
    // 'order' is first 'sequence' -> steps back from 3 (Guided) to 2 (Preview)
    expect(editorPath(teenBlocks, 'order', path)).toMatchObject({
      level: 3,
      effectiveLevel: 2,
      start: 'Blocks',
      preview: true,
    });

    // Complete 'order' (sequence) -> Ch5 'water' (also sequence) is back at normal level 3 (Guided)
    complete(path, 'order');
    expect(editorPath(teenBlocks, 'water', path)).toMatchObject({
      level: 3,
      effectiveLevel: 3,
      start: 'Guided',
      preview: true,
    });

    // 'loop' is a new concept -> steps back to 2 (Preview)
    expect(editorPath(teenBlocks, 'loop', path)).toMatchObject({
      level: 3,
      effectiveLevel: 2,
      start: 'Blocks',
      preview: true,
    });
  });

  it('never drops below Cards, and floors non-Cards concepts at Blocks (level 1)', () => {
    const path = newPath();
    // under_10 first_time (level 0): Cards on sequence/loop, Blocks on variable/condition
    expect(editorPath(child, 'order', path)).toMatchObject({
      effectiveLevel: 0,
      start: 'Cards',
      available: ['Cards'],
    });
    expect(editorPath(child, 'variables', path)).toMatchObject({
      effectiveLevel: 1,
      start: 'Blocks',
      available: ['Blocks'],
    });
    expect(editorPath(child, 'conditions', path)).toMatchObject({
      effectiveLevel: 1,
      start: 'Blocks',
      available: ['Blocks'],
    });

    // 14+ first_time (startLevel 1) stays at Blocks on order (does not drop to Cards)
    const older = p('14_17', 'first_time');
    expect(editorPath(older, 'order', path)).toMatchObject({
      effectiveLevel: 1,
      start: 'Blocks',
      available: ['Blocks'],
    });
  });

  it('exempts programmers and knows_language from Rule 3', () => {
    const prog = p('10_13', 'programmer');
    const knows = p('under_10', 'knows_language');
    const path = newPath();
    for (const prof of [prog, knows]) {
      expect(editorPath(prof, 'order', path)).toMatchObject({
        start: 'Code',
        effectiveLevel: 4,
        available: ['Code'],
      });
      expect(editorPath(prof, 'variables', path)).toMatchObject({
        start: 'Code',
        effectiveLevel: 4,
        available: ['Code'],
      });
    }
  });
});

describe('Rule 4 — Readiness, soft ceiling, cooldown, step-down, and 2-tab safety net', () => {
  it('requires two consecutive >= 85 objectives below soft ceiling to auto-promote', () => {
    const path = newPath();
    complete(path, 'order');
    // Only 1 completed -> no promotion
    expect(editorPath(child, 'loop', path)).toMatchObject({ level: 0, promoted: undefined });

    // 2nd completed with score < 85 -> still no promotion
    complete(path, 'loop', { ...clean, reused: false }); // 75
    expect(editorPath(child, 'variables', path)).toMatchObject({ level: 0, promoted: undefined });

    // Two in a row >= 85 -> auto-promotes to level 1 (Blocks)
    const path2 = newPath();
    complete(path2, 'order');
    complete(path2, 'loop', { ...clean, errors: 1, runs: 2 }); // 100
    expect(editorPath(child, 'variables', path2)).toMatchObject({
      level: 1,
      start: 'Blocks',
      promoted: { level: 1, label: 'Blocks', mode: 'Blocks' },
    });
  });

  it('requires three consecutive >= 85 objectives across at least two chapters at or above soft ceiling', () => {
    const path = newPath();
    // Put under_10 first_time at their soft ceiling (level 1 Blocks)
    path.decisions[routeKey(child)] = { level: 1 };

    // 2 clean across 2 chapters -> NOT enough at soft ceiling
    complete(path, 'order'); // Ch2
    complete(path, 'loop'); // Ch3
    expect(editorPath(child, 'variables', path)).toMatchObject({ level: 1, promoted: undefined });

    // 3 clean in ONE chapter only (Ch3) -> NOT enough
    const oneChapter = newPath();
    oneChapter.decisions[routeKey(child)] = { level: 1 };
    complete(oneChapter, 'loop'); // Ch3
    complete(oneChapter, 'variables'); // Ch3
    complete(oneChapter, 'conditions'); // Ch3
    expect(editorPath(child, 'water', oneChapter)).toMatchObject({ level: 1, promoted: undefined });

    // 3 clean across 2 chapters (Ch2 + Ch3) -> allowed! Child breaks past soft ceiling to Preview (2)
    complete(path, 'variables'); // Ch3 -> last 3: order(2), loop(3), variables(3)
    expect(editorPath(child, 'conditions', path)).toMatchObject({
      level: 2,
      preview: true,
      promoted: { level: 2, label: 'Preview', mode: 'Blocks' },
    });
  });

  it('enforces a two-objective cooldown after Maybe later on step-down and allows reopen on the same objective', () => {
    const teen = p('14_17', 'blocks'); // start 3 (Guided)
    const path = newPath();
    complete(path, 'order', struggling);
    complete(path, 'loop', struggling);
    complete(path, 'variables', struggling);
    expect(editorPath(teen, 'water', path).offer?.label).toBe('Preview');

    respond(path, teen, 'water', 'later');
    // Same objective: offer hidden, canReopen true
    expect(editorPath(teen, 'water', path)).toMatchObject({ offer: undefined, canReopen: true });

    // Reopen works on the same objective
    respond(path, teen, 'water', 'reopen');
    expect(editorPath(teen, 'water', path).offer?.label).toBe('Preview');

    // Click Maybe later again, then complete 1 objective -> still in cooldown (no offer, no reopen)
    respond(path, teen, 'water', 'later');
    complete(path, 'water', struggling);
    expect(editorPath(teen, 'farm', path)).toMatchObject({ offer: undefined, canReopen: false });

    // Complete 2nd objective -> cooldown expires -> step-down offer returns!
    complete(path, 'farm', struggling);
    expect(editorPath(teen, 'warehouse', path).offer?.label).toBe('Preview');
  });

  it('keeps the promoted mode active while leaving the previous mode open as a fallback tab (never unreached rungs)', () => {
    const path = newPath();
    complete(path, 'order');
    complete(path, 'loop');
    syncAutoPromotion(path, child, 'water'); // level 0 -> 1 (Blocks)
    // On a Cards-supported concept ('water' is sequence), child starts in Blocks AND can switch back to Cards (never Guided/Code)
    expect(editorPath(child, 'water', path)).toMatchObject({
      level: 1,
      start: 'Blocks',
      available: ['Cards', 'Blocks'],
    });
    // On a non-Cards concept ('variables'), floor stays Blocks (no Cards, no Guided/Code)
    expect(editorPath(child, 'variables', path)).toMatchObject({
      level: 1,
      start: 'Blocks',
      available: ['Blocks'],
    });
  });

  it('offers step-down after three consecutive < 50 objectives and never forces it', () => {
    const teen = p('14_17', 'blocks'); // start 3 (Guided)
    const path = newPath();
    complete(path, 'order', struggling); // 0
    complete(path, 'loop', struggling); // 0
    // Only 2 struggling -> no step-down yet
    expect(editorPath(teen, 'variables', path).offer).toBeUndefined();

    complete(path, 'variables', struggling); // 0
    const res = editorPath(teen, 'water', path);
    expect(res.level).toBe(3); // not forced
    expect(res.offer).toMatchObject({ level: 2, label: 'Preview', direction: 'down' });

    // Deferring step-down uses the same 2-objective cooldown
    respond(path, teen, 'water', 'later');
    expect(editorPath(teen, 'water', path).offer).toBeUndefined();
    complete(path, 'water', struggling);
    expect(editorPath(teen, 'farm', path).offer).toBeUndefined();
    complete(path, 'farm', struggling);
    expect(editorPath(teen, 'warehouse', path).offer).toMatchObject({ level: 2, direction: 'down' });

    // Accepting drops level by 1
    respond(path, teen, 'warehouse', 'accept');
    expect(editorPath(teen, 'warehouse', path)).toMatchObject({
      level: 2,
      start: 'Blocks',
      preview: true,
      offer: undefined,
    });
  });
});

describe('Rule 5 — Asking HUB must not punish', () => {
  it('scores help classes (a) clarify=0, (b) concept=0, (c) name=half, (d) solution=full', () => {
    expect(readiness({ ...clean, helpClass: 'none' })).toBe(100);
    expect(readiness({ ...clean, helpClass: 'clarify' })).toBe(100);
    expect(readiness({ ...clean, helpClass: 'concept' })).toBe(100);
    expect(readiness({ ...clean, helpClass: 'name' })).toBe(82.5);
    expect(readiness({ ...clean, helpClass: 'solution' })).toBe(65);
    // Legacy boolean helped: true without helpClass -> treated as (d) solution
    expect(readiness({ runs: 1, errors: 0, helped: true, reused: true, completed: true })).toBe(65);
  });

  it('keeps the highest help severity on an objective and classifies director help calls', () => {
    const d = new CampaignDirector();
    d.s.missionIndex = 2; // Chapter 3, objective 'loop'
    d.onCartRun(false, false);
    d.notePilotHelp('clarify');
    expect(d.s.learningPath.evidence.loop?.helpClass).toBe('clarify');
    expect(d.s.learningPath.evidence.loop?.helped).toBe(false);

    d.notePilotHelp('concept');
    expect(d.s.learningPath.evidence.loop?.helpClass).toBe('concept');
    expect(d.s.learningPath.evidence.loop?.helped).toBe(false);

    d.notePilotHelp('name');
    expect(d.s.learningPath.evidence.loop?.helpClass).toBe('name');
    expect(d.s.learningPath.evidence.loop?.helped).toBe(true);

    d.requestHint(); // explicit hint -> solution
    expect(d.s.learningPath.evidence.loop?.helpClass).toBe('solution');

    // Clarifying later never downgrades solution
    const row = evidenceFor(d.s.learningPath, 'loop');
    recordHelp(row, 'clarify');
    expect(row.helpClass).toBe('solution');
  });
});

describe('Legacy save migration and persistence', () => {
  it('migrates old pilot v1 evidence keys, boolean helped, and accepted upgrades', () => {
    const legacy = {
      evidence: {
        order: { runs: 1, errors: 0, helped: false, reused: true, completed: true },
        loop: { runs: 2, errors: 1, helped: true, reused: true, completed: true },
      },
      decisions: {
        'under_10-first_time': { accepted: 'Blocks', acceptedAt: 'loop' },
      },
    };
    const migrated = migratePath(legacy);
    expect(completedHistory(migrated)).toEqual(['order', 'loop']);
    expect(migrated.evidence.loop?.helpClass).toBe('solution');
    expect(migrated.decisions['under_10-first_time']).toMatchObject({
      level: 1,
      handledTask: 'loop',
    });

    // Survives CampaignDirector serialize/restore
    const d = new CampaignDirector();
    d.restore({ learningPath: legacy });
    const roundTrip = new CampaignDirector();
    roundTrip.restore(d.serialize());
    expect(editorPath(child, 'variables', roundTrip.s.learningPath)).toMatchObject({
      level: 1,
      start: 'Blocks',
      preview: false,
    });
  });
});

describe('Structured editor helpers and Chapter 5 routes', () => {
  it('accepts building site routes and rejects unsupported scripts', () => {
    expect(canStructure(LESSON_PROGRAMS.variables)).toBe(true);
    expect(
      canStructure(
        'repeat 4 times:\n    go to scraps\n    pick up materials\n    go to building site\n    drop all',
      ),
    ).toBe(true);
    expect(canStructure('while hub is full:\n    stop')).toBe(false);
    expect(swapSteps(LESSON_PROGRAMS.variables, 1, 2)).toBe(LESSON_PROGRAMS.variables);
    expect(swapSteps(LESSON_PROGRAMS.variables, 0, 3)).toBe(LESSON_PROGRAMS.variables);
  });

  it('emits executable loops, guards, and Chapter 5 goals/tips', () => {
    const route = swapSteps(swapSteps(CART1_SHUFFLED, 0, 3), 1, 2);
    expect(route).toBe('go to scrap pile\npick up materials\ngo to hub\ndrop all');
    const loop = repeatRoute(route, 4);
    const guarded = LESSON_PROGRAMS.conditions.replace('    drop all', guardDrop('    '));
    for (const source of [loop, guarded]) {
      expect(canStructure(source)).toBe(true);
      expect(parseProgram(source).diagnostics).toEqual([]);
    }
    expect(parseProgram(guarded).program.concepts.has('conditionals')).toBe(true);

    for (const id of [
      'water',
      'farm',
      'warehouse',
      'shelter',
      'solar',
      'workshop',
      'use-lists',
      'grow-list',
      'list-sites',
      'catch-error',
    ]) {
      expect(lessonGoal(id, 'Blocks').length).toBeGreaterThan(10);
      expect(lessonGoal(id, 'Code').length).toBeGreaterThan(10);
      expect(lessonTip(id).length).toBeGreaterThan(10);
    }

    const withList = addList(route, 'piles', ['scrap pile', 'east scrap pile']);
    const looped = wrapInForEach(withList, 'pile', 'piles');
    const grown = addToList(looped, 'north scrap pile');
    for (const source of [withList, looped, grown]) {
      expect(canStructure(source)).toBe(true);
      expect(parseProgram(source).diagnostics).toEqual([]);
    }
    expect(grown).toContain('set piles to ["scrap pile", "east scrap pile", "north scrap pile"]');
    expect(grown).toContain('for each pile in piles:');

    const tryRoute = wrapInTry(route);
    const tryLoop = wrapInTry(looped);
    const delayed = wrapInTry(looped, 'wait 2 seconds');
    expect(delayed).toContain('    on error:\n        wait 2 seconds');
    expect(canStructure(delayed)).toBe(true);
    expect(parseProgram(delayed).diagnostics).toEqual([]);
    for (const source of [tryRoute, tryLoop]) {
      expect(canStructure(source)).toBe(true);
      expect(parseProgram(source).diagnostics).toEqual([]);
      expect(source).toContain('try:');
      expect(source).toContain('on error:');
      // Wrapping never auto-solves by inserting roadside scrap.
      expect(source).not.toContain('roadside scrap');
    }
    expect(parseProgram(tryLoop).program.concepts.has('errors')).toBe(true);
    expect(editorPath(child, 'catch-error', newPath())).toMatchObject({
      effectiveLevel: 1,
      start: 'Blocks',
      available: ['Blocks'],
    });
  });

  it('requires a right choice on every Guided helper and rejects wrong picks without editing code', () => {
    const route = 'go to scrap pile\npick up materials\ngo to hub\ndrop all';
    const fnSrc = 'function bring_scrap():\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all\n\nbring_scrap()';
    const listSrc = 'set piles to ["scrap pile", "east scrap pile"]\nfor each pile in piles:\n    go to pile\n    pick up materials\n    go to hub\n    drop all';
    const realSites = ['solar 2 site', 'shelter 2 site'];

    const cases: Array<[GuidedHelperId, string, string[]]> = [
      ['func-define', route, []],
      ['func-params', fnSrc, []],
      ['func-return', fnSrc, []],
      ['piles-list', route, []],
      ['piles-loop', 'set piles to ["scrap pile", "east scrap pile"]\n' + route, []],
      ['grow-list', listSrc, []],
      ['sites-list', route, realSites],
      ['sites-loop', 'set sites to ["solar 2 site", "shelter 2 site"]\n' + route, realSites],
      ['try-error', listSrc, []],
    ];

    for (const [id, src, sites] of cases) {
      const choice = guidedChoice(id, sites);
      const wrong = choice.options.filter((o) => !o.correct);
      const right = choice.options.filter((o) => o.correct);
      expect(wrong.length, `${id} wrong options`).toBeGreaterThanOrEqual(1);
      expect(right.length, `${id} right options`).toBeGreaterThanOrEqual(1);

      for (const w of wrong) {
        const res = applyGuidedChoice(id, w.id, src, sites);
        expect(res.ok, `${id}:${w.id}`).toBe(false);
        if (!res.ok) expect(res.reason.length).toBeGreaterThan(10);
      }

      for (const r of right) {
        const res = applyGuidedChoice(id, r.id, src, sites);
        expect(res.ok, `${id}:${r.id}`).toBe(true);
        if (res.ok) {
          expect(res.next).not.toBe(src);
          expect(parseProgram(res.next).diagnostics).toEqual([]);
        }
      }
    }

    // sites-list uses real world construction sites, never hard-coded fake names.
    const sitesChoice = guidedChoice('sites-list', ['battery bank site', 'workshop 2 site']);
    const rightSiteOpt = sitesChoice.options.find((o) => o.correct)!;
    expect(rightSiteOpt.label).toBe('["battery bank site", "workshop 2 site"]');
    const applied = applyGuidedChoice('sites-list', rightSiteOpt.id, route, ['battery bank site', 'workshop 2 site']);
    expect(applied.ok).toBe(true);
    if (applied.ok) {
      expect(applied.next).toContain('set sites to ["battery bank site", "workshop 2 site"]');
    }
  });
});
