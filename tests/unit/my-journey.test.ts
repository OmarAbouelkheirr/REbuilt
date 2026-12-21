import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CampaignDirector, LESSON_PROGRAMS } from '../../src/game/content/missions';
import {
  CART1_SHUFFLED,
  createCampaignWorld,
  MERIDIAN_SUPPLY_ROUTE,
  PROLOGUE_HAULER_CODE,
} from '../../src/game/content/scenario';
import { setCodeLanguage, setLocale } from '../../src/game/i18n';
import {
  buildJourneyAnalytics,
  buildJourneyEconomy,
  collectPlayerProjects,
  JOURNEY_SAVE_KEY,
  loadJourneySaveSnapshot,
  type StorageReader,
} from '../../src/game/journey/snapshot';
import {
  highlightRebootSource,
  prepareJourneyCodeDisplay,
  stripCommentFromLine,
  stripCommentsForDisplay,
} from '../../src/game/journey/syntaxHighlight';
import {
  formatBuildingCodeStatus,
  formatBuildingState,
  formatMachineState,
} from '../../src/game/journey/statusFormat';
import { emptyJournal } from '../../src/game/report/learningJournal';
import { buildTerrainOracle } from '../../src/game/terrain';

function makeMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  const writes: Array<[string, string]> = [];
  const removes: string[] = [];
  const storage: StorageReader & {
    setItem: (k: string, v: string) => void;
    removeItem: (k: string) => void;
    writes: Array<[string, string]>;
    removes: string[];
    raw: (k: string) => string | null;
  } = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      writes.push([k, v]);
      map.set(k, v);
    },
    removeItem: (k) => {
      removes.push(k);
      map.delete(k);
    },
    writes,
    removes,
    raw: (k) => map.get(k) ?? null,
  };
  return storage;
}

function makeRichSaveData(opts?: {
  version?: 1 | 2;
  omitFog?: boolean;
  freePlay?: boolean;
  legacyUnclassified?: boolean;
}) {
  const world = createCampaignWorld(buildTerrainOracle());
  const director = new CampaignDirector();
  world.director = director;

  // Progress to Chapter 5 with buildings, shared program, unrun draft, and work orders.
  const hub = world.buildings.find((b) => b.type === 'hub')!;
  hub.state = 'operational';
  hub.powered = true;
  hub.stock.materials = 20;
  hub.stock.supplies = 12;
  hub.stock.repairKits = 2;

  const gen = world.buildings.find((b) => b.type === 'generator')!;
  gen.state = 'operational';
  gen.powered = true;

  const wh = world.addBuilding('warehouse', -8, 26, 0, 'operational');
  wh.stock.materials = 10;
  wh.codeSource = 'say "Warehouse ready"';
  wh.codeDraft = 'say "Draft not run yet"';
  wh.codeStatus = 'OK';

  const water = world.addBuilding('water', 4, 26, 0, 'operational');
  water.codeSource = 'pump water';

  const farm = world.addBuilding('farm', 16, 30, 0, 'operational');
  farm.outputTarget = 'warehouse';

  const lamp = world.addBuilding('lamp', -4, 8, 0, 'operational');
  lamp.codeSource = 'if is_night:\n    turn on\nelse:\n    turn off';

  world.addBuilding('shelter', 26, 20, 0, 'operational');
  world.addBuilding('solar', 26, 4, 0, 'operational');
  world.addBuilding('substation', 26, -4, 0, 'operational');
  world.power.batteryStored = 50;

  // Settlers
  world.addSettler('Mara', 'mara', 'p3-worker-builder-female', 2, 12, true, 'worker');
  world.addSettler('Teo', 'teo', 'p3-worker-technician', 6, 14, true, 'engineer');
  world.addSettler('Ruth', 'ruth', 'p3-survivor-elder', 10, 12, false, 'worker');

  // Machines: Cart-1 with shared player program + cargo; Cart-2 with same program; Cart-3 with dangling link.
  const cart1 = world.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1')!;
  cart1.name = 'Cart-1';
  cart1.state = 'running';
  cart1.cargo = 4;
  cart1.cargoKind = 'materials';
  cart1.stats = { trips: 7, delivered: 28, idleSeconds: 10 };

  const cart2 = world.machines.find((m) => m.name === 'Cart-2')!;
  cart2.state = 'idle';
  cart2.stats = { trips: 3, delivered: 12, idleSeconds: 5 };

  const playerProg = world.addProgram(
    'Valley Hauler Loop',
    'repeat 3 times:\n    go to scrap pile\n    pick up materials\n    go to warehouse\n    drop all',
    [cart1.id, cart2.id],
  );
  cart1.programId = playerProg.id;
  cart2.programId = playerProg.id;

  // Also add template and starter programs that MUST be excluded from My Projects.
  world.addProgram('Lesson Template', LESSON_PROGRAMS.variables, [], false, { isTemplate: true });
  world.addProgram('Starter Shuffled', CART1_SHUFFLED, []);
  world.addProgram('Old Route', MERIDIAN_SUPPLY_ROUTE, []);

  // Add a machine with missing program link to verify no guessing.
  const orphanCart = world.addMachine('Cart-Orphan', 18, 18, 'idle', 0, 0);
  orphanCart.programId = 'missing-prog-id';
  orphanCart.stats = { trips: 5, delivered: 20, idleSeconds: 0 };

  // Unlocks & flags
  world.unlock('sequence');
  world.unlock('loops');
  world.unlock('variables');
  world.unlock('conditionals');
  world.flags.add('used_loops');
  world.flags.add('used_variables');
  world.flags.add('used_conditionals');

  // Work orders: one completed live, one passed in preview only.
  world.workOrders.restore({
    active: {
      id: 'lamp-night',
      status: 'solved-preview',
      difficulty: 'blocks',
      startedAt: 100,
      solvedAt: 120,
      rewarded: false,
      failedFixtureIds: [],
      reminderCount: 0,
    },
    cooldowns: {},
    completedIds: ['pump-site'],
    solvedIds: ['pump-site', 'lamp-night'],
  });

  director.s.missionIndex = opts?.freePlay ? 9 : 4;
  director.s.phase = opts?.freePlay ? 'free' : 'active';
  director.s.done = ['program-workshop'];
  director.s.learningPath.evidence = {
    order: { runs: 1, errors: 0, helped: false, helpClass: 'none', reused: true, completed: true },
    loop: { runs: 2, errors: 1, helped: false, helpClass: 'concept', reused: true, completed: true },
    variables: { runs: 3, errors: 1, helped: true, helpClass: 'name', reused: false, completed: true },
  };
  director.s.learningPath.history = ['order', 'loop', 'variables'];

  world.updatePower(0);
  const data = world.serialize();
  if (opts?.version === 1) data.version = 1;
  if (opts?.omitFog) delete data.fog;

  if (opts?.legacyUnclassified) {
    const dir = data.director as { learningPath?: { evidence?: Record<string, Record<string, unknown>> } };
    if (dir.learningPath?.evidence) {
      delete dir.learningPath.evidence.variables.helpClass;
    }
  }

  return {
    savedAt: 1_750_000_000_000,
    label: '5 · Buildings, Functions & Logs',
    data,
    profile: { name: 'Nour', age_band: '10_13', experience: 'blocks' },
  };
}

describe('My Journey read-only snapshot, economy & analytics', () => {
  beforeEach(() => {
    setLocale('en');
    setCodeLanguage('en');
  });

  afterEach(() => {
    setLocale('en');
    setCodeLanguage('en');
    vi.restoreAllMocks();
  });

  it('returns empty state without writing to storage when no save exists', () => {
    const storage = makeMemoryStorage();
    const snap = loadJourneySaveSnapshot(storage);
    expect(snap).toEqual({ status: 'empty' });
    expect(storage.writes).toEqual([]);
    expect(storage.removes).toEqual([]);
  });

  it('returns corrupted state without overwriting or clearing damaged save data', () => {
    const broken = '{"savedAt": 123, "data": {INVALID JSON';
    const storage = makeMemoryStorage({ [JOURNEY_SAVE_KEY]: broken });
    const snap = loadJourneySaveSnapshot(storage);
    expect(snap.status).toBe('corrupted');
    expect(storage.writes).toEqual([]);
    expect(storage.removes).toEqual([]);
    expect(storage.raw(JOURNEY_SAVE_KEY)).toBe(broken);
  });

  it('loads a frozen read-only world without restarting running machines or mutating storage', () => {
    const saveFile = makeRichSaveData();
    const rawJson = JSON.stringify(saveFile);
    const storage = makeMemoryStorage({ [JOURNEY_SAVE_KEY]: rawJson });

    const snap = loadJourneySaveSnapshot(storage);
    expect(snap.status).toBe('ready');
    if (snap.status !== 'ready') return;

    expect(snap.world.paused).toBe(true);
    expect(snap.hasFogData).toBe(true);
    expect(snap.world.fogAt(-4, 4)).toBe(0);
    expect(snap.world.events).toEqual([]);
    expect(snap.world.dialogue).toEqual([]);

    const cart1 = snap.world.machines.find((m) => m.name === 'Cart-1')!;
    expect(snap.machineWasRunning[cart1.id]).toBe(true);
    // Machine runtime was NOT started during read-only restore.
    expect(cart1.state).toBe('idle');
    expect(cart1.runtime).toBeNull();

    // Storage completely untouched.
    expect(storage.writes).toEqual([]);
    expect(storage.removes).toEqual([]);
    expect(storage.raw(JOURNEY_SAVE_KEY)).toBe(rawJson);
  });

  it('handles legacy v1 saves without fog or helpClass cleanly', () => {
    const saveFile = makeRichSaveData({ version: 1, omitFog: true, legacyUnclassified: true });
    const storage = makeMemoryStorage({ [JOURNEY_SAVE_KEY]: JSON.stringify(saveFile) });

    const snap = loadJourneySaveSnapshot(storage);
    expect(snap.status).toBe('ready');
    if (snap.status !== 'ready') return;

    expect(snap.hasFogData).toBe(false);
    // Fog around camp was revealed without ticking simulation.
    expect(snap.world.fogAt(8, 0)).toBeLessThan(0.5);

    const analytics = buildJourneyAnalytics(snap, emptyJournal(0));
    // 2 classified ('order', 'loop') + 1 legacy unclassified ('variables').
    expect(analytics.helpSummary.classifiedTotal).toBe(2);
    expect(analytics.helpSummary.unclassifiedCount).toBe(1);
    // < 3 classified missions -> percentages MUST be hidden!
    expect(analytics.helpSummary.showPercent).toBe(false);
    expect(analytics.helpSummary.buckets.every((b) => b.pct === null)).toBe(true);
  });

  it('separates building storage from map raw nodes and machine cargo, and defers water worker bonus', () => {
    const saveFile = makeRichSaveData();
    const storage = makeMemoryStorage({ [JOURNEY_SAVE_KEY]: JSON.stringify(saveFile) });
    const snap = loadJourneySaveSnapshot(storage);
    expect(snap.status).toBe('ready');
    if (snap.status !== 'ready') return;

    const econ = buildJourneyEconomy(snap.world);
    // Hub (20 mat, 12 sup, 2 kits) + Warehouse (10 mat) = 30 mat, 12 sup, 2 kits -> 44 used.
    expect(econ.storage.materials).toBe(30);
    expect(econ.storage.supplies).toBe(12);
    expect(econ.storage.repairKits).toBe(2);
    expect(econ.storage.used).toBe(44);
    expect(econ.storage.buildings).toHaveLength(2);

    // Cart-1 carries 4 materials — NOT mixed into building storage!
    expect(econ.machineCargo.materials).toBe(4);
    expect(econ.machineCargo.total).toBe(4);

    // Map nodes have large raw deposits — NOT mixed into building storage!
    expect(econ.rawNodes.materials).toBeGreaterThan(500);
    expect(econ.rawNodes.supplies).toBeGreaterThan(100);

    // Population counts workers vs non-workers from settlers, never from empty b.workers.
    expect(econ.population.settlers).toBe(3);
    expect(econ.population.workers).toBe(2);
    expect(econ.population.residents).toBe(1);
    expect(econ.population.housingCapacity).toBe(3);

    // Power computed with exact rules (no tick needed).
    expect(econ.power.produced).toBeGreaterThan(0);
    expect(econ.power.demand).toBeGreaterThan(0);
    expect(econ.power.hasBattery).toBe(true);
    expect(econ.power.batteryStored).toBe(50);

    // Water demand exact, worker bonus explicitly deferred.
    expect(econ.water.demand).toBeGreaterThan(0);
    expect(econ.water.poweredPumps).toBe(1);
    expect(econ.water.workerBonusDeferred).toBe(true);
  });

  it('excludes templates and prologue scripts from My Projects, tracks unrun drafts and linked programs', () => {
    const saveFile = makeRichSaveData();
    const storage = makeMemoryStorage({ [JOURNEY_SAVE_KEY]: JSON.stringify(saveFile) });
    const snap = loadJourneySaveSnapshot(storage);
    expect(snap.status).toBe('ready');
    if (snap.status !== 'ready') return;

    const projects = collectPlayerProjects(snap.world);
    // Should include warehouse (with separate draft), water, lamp, Cart-1, Cart-2;
    // must exclude MERIDIAN prologue, lesson template, starter shuffled, old route, and orphan cart.
    const names = projects.map((p) => p.programName);
    expect(names).not.toContain('MERIDIAN route R-7');
    expect(names).not.toContain('Lesson Template');
    expect(names).not.toContain('Starter Shuffled');
    expect(names).not.toContain('Old Route');
    expect(projects.some((p) => p.source.includes(PROLOGUE_HAULER_CODE))).toBe(false);

    const whProj = projects.find((p) => p.kind === 'building' && p.title === 'warehouse');
    expect(whProj?.source).toBe('say "Warehouse ready"');
    expect(whProj?.draftSource).toBe('say "Draft not run yet"');

    expect(projects.some((p) => p.kind === 'machine' && p.title === 'Cart-1')).toBe(true);
  });

  it('does not award skills for a jump to free play or prefilled unlock flags', () => {
    const storage = makeMemoryStorage({ [JOURNEY_SAVE_KEY]: JSON.stringify(makeRichSaveData()) });
    const snap = loadJourneySaveSnapshot(storage);
    if (snap.status !== 'ready') throw new Error('Expected a valid snapshot');
    snap.director.s.phase = 'free';
    snap.director.s.learningPath.evidence = {};
    snap.world.flags.add('used_loops');
    const report = buildJourneyAnalytics(snap, emptyJournal(Date.now()));
    expect(report.skills.every((skill) => skill.status === 'not_yet')).toBe(true);
  });

  it('computes evidence-based analytics, separates journal from save, and builds both approved extras', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const saveFile = makeRichSaveData();
    const storage = makeMemoryStorage({ [JOURNEY_SAVE_KEY]: JSON.stringify(saveFile) });
    const snap = loadJourneySaveSnapshot(storage);
    expect(snap.status).toBe('ready');
    if (snap.status !== 'ready') return;

    const journal = emptyJournal(saveFile.savedAt - 3_600_000);
    journal.firstPlayedAt = saveFile.savedAt - 7_200_000; // older than save
    journal.lastPlayedAt = saveFile.savedAt - 3_600_000;
    journal.totalPlaySeconds = 1800;
    journal.chapters['2'] = {
      startedAt: journal.firstPlayedAt,
      hintsUsed: 2,
      codeRuns: 5,
      failedRuns: 1,
      runtimeErrors: 0,
      assistantQuestions: 4,
      attemptsBeforePass: 3,
    };
    journal.errorStats.byCategory.storage_full = 5;
    journal.errorStats.byCategory.indentation = 2;

    const analytics = buildJourneyAnalytics(snap, journal);

    // Zero network / AI calls!
    expect(fetchSpy).not.toHaveBeenCalled();

    // Journal older than save flagged clearly.
    expect(analytics.journalSource.hasData).toBe(true);
    expect(analytics.journalSource.olderThanSave).toBe(true);

    // Help summary: 3 classified objectives -> showPercent true, separate journal counters.
    expect(analytics.helpSummary.classifiedTotal).toBe(3);
    expect(analytics.helpSummary.unclassifiedCount).toBe(0);
    expect(analytics.helpSummary.showPercent).toBe(true);
    expect(analytics.helpSummary.buckets.find((b) => b.key === 'none')?.count).toBe(1);
    expect(analytics.helpSummary.buckets.find((b) => b.key === 'concept')?.count).toBe(1);
    expect(analytics.helpSummary.buckets.find((b) => b.key === 'name')?.count).toBe(1);
    expect(analytics.helpSummary.journalHubQuestions).toBe(4);
    expect(analytics.helpSummary.journalManualHints).toBe(2);

    // Error bars flag storage_full as resource bottleneck.
    expect(analytics.errorBars[0]).toMatchObject({
      category: 'storage_full',
      count: 5,
      isResourceBottleneck: true,
    });

    // Approved Extra #1: Review Concept enabled only for unlocked entries in this save.
    const loopsSkill = analytics.skills.find((s) => s.id === 'loops')!;
    const listsSkill = analytics.skills.find((s) => s.id === 'lists')!;
    expect(loopsSkill.canReviewLibrary).toBe(true);
    expect(listsSkill.canReviewLibrary).toBe(false);

    // Approved Extra #2: Solved Settler Requests distinguishes completed vs solved-preview.
    expect(analytics.solvedRequests).toHaveLength(2);
    expect(analytics.solvedRequests.find((r) => r.id === 'pump-site')?.status).toBe('completed');
    expect(analytics.solvedRequests.find((r) => r.id === 'lamp-night')?.status).toBe('solved-preview');
  });

  it('highlights REBOOT Script in both English and Arabic code modes with line explanations', () => {
    const src = 'repeat 3 times:\n    go to scrap pile\n    pick up materials';
    const enLines = highlightRebootSource(src, 'en');
    expect(enLines).toHaveLength(3);
    expect(enLines[0].tokens.some((tok) => tok.kind === 'keyword')).toBe(true);
    expect(enLines[1].tokens.some((tok) => tok.kind === 'command')).toBe(true);
    expect(enLines[0].explanation.length).toBeGreaterThan(0);

    setLocale('ar-EG');
    const arLines = highlightRebootSource(src, 'ar');
    expect(arLines).toHaveLength(3);
    expect(arLines[0].tokens.some((tok) => tok.kind === 'keyword')).toBe(true);
    expect(arLines[0].displayedText).toMatch(/[\u0600-\u06FF]/);
  });

  it('hides full-line and trailing comments presentation-only for EN and AR while preserving strings and indentation', () => {
    const rawSource = [
      '# Workshop orders (none yet, so it makes nothing)',
      'repeat 2 times: # loop header',
      '    craft repair kit # make one batch',
      '    # indented note inside loop',
      '    say "Order #1 ready" # trailing note',
      "    say 'Tag #B' # single-quoted marker",
    ].join('\n');
    const originalCopy = rawSource;

    const stripped = stripCommentsForDisplay(rawSource);
    expect(stripped.hadOnlyComments).toBe(false);
    expect(stripped.hiddenCommentCount).toBe(6);
    expect(stripped.lines).toEqual([
      'repeat 2 times:',
      '    craft repair kit',
      '    say "Order #1 ready"',
      "    say 'Tag #B'",
    ]);
    // Saved source string was never mutated.
    expect(rawSource).toBe(originalCopy);

    // English presentation
    const enPrepared = prepareJourneyCodeDisplay(rawSource, 'en');
    expect(enPrepared.hadOnlyComments).toBe(false);
    expect(enPrepared.lines.map((l) => l.displayedText)).toEqual([
      'repeat 2 times:',
      '    craft repair kit',
      '    say "Order #1 ready"',
      "    say 'Tag #B'",
    ]);
    expect(enPrepared.lines.every((l) => !l.tokens.some((tok) => tok.kind === 'comment'))).toBe(true);
    // Line numbers re-indexed from 1 after hiding top comment
    expect(enPrepared.lines.map((l) => l.lineNumber)).toEqual([1, 2, 3, 4]);

    // Arabic presentation (including Arabic guillemets containing #)
    setLocale('ar-EG');
    setCodeLanguage('ar');
    const arPrepared = prepareJourneyCodeDisplay(rawSource, 'ar');
    expect(arPrepared.hadOnlyComments).toBe(false);
    expect(arPrepared.lines).toHaveLength(4);
    expect(arPrepared.lines[1].displayedText.startsWith('    ')).toBe(true);
    expect(arPrepared.lines[2].displayedText).toContain('#1');
    expect(arPrepared.lines.every((l) => !l.tokens.some((tok) => tok.kind === 'comment'))).toBe(true);

    const guillemet = stripCommentFromLine('    قول «طلب #7 جاهز» # تعليق نهائي');
    expect(guillemet.code).toBe('    قول «طلب #7 جاهز»');
    expect(guillemet.hadComment).toBe(true);
  });

  it('handles comment-only programs gracefully without mutating saved source', () => {
    const commentsOnly = '# Workshop orders (none yet, so it makes nothing)\n   # another note\n';
    const enPrepared = prepareJourneyCodeDisplay(commentsOnly, 'en');
    expect(enPrepared.hadAnySource).toBe(true);
    expect(enPrepared.hadOnlyComments).toBe(true);
    expect(enPrepared.lines).toEqual([]);

    setLocale('ar-EG');
    setCodeLanguage('ar');
    const arPrepared = prepareJourneyCodeDisplay(commentsOnly, 'ar');
    expect(arPrepared.hadOnlyComments).toBe(true);
    expect(arPrepared.lines).toEqual([]);
  });

  it('formats building and machine status messages cleanly in Arabic and English without mutating saves', () => {
    setLocale('en');
    expect(formatBuildingState('operational')).toBe('Running');
    expect(formatMachineState('idle', false)).toBe('Idle at save');
    expect(
      formatBuildingCodeStatus('Running: made 1 batch (workers keep producing over time).', 'en'),
    ).toBe('Running: made 1 batch (workers keep producing over time).');

    setLocale('ar-EG');
    expect(formatBuildingState('operational')).toBe('شغّال');
    expect(formatBuildingState('construction')).toBe('تحت البناء');
    expect(formatBuildingState('damaged')).toBe('محتاج تصليح');
    expect(formatMachineState('idle', false)).toBe('متوقفة وقت الحفظ');
    expect(formatMachineState('idle', true)).toBe('كانت شغّالة وقت الحفظ');
    expect(
      formatBuildingCodeStatus('Running: made 1 batch (workers keep producing over time).', 'ar-EG'),
    ).toContain('شغّال');
    expect(
      formatBuildingCodeStatus('Running: made 1 batch (workers keep producing over time).', 'ar-EG'),
    ).not.toContain('Running:');
    expect(formatBuildingCodeStatus('OK', 'ar-EG')).toBe('الكود مفعّل وشغّال');
  });
});
