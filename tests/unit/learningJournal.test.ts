import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CampaignDirector } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';
import {
  classifyError,
  clearLearningJournal,
  loadLearningJournal,
  noteAssistantQuestion,
  noteCodeAttempt,
  noteHintUsed,
  noteMissionCompleted,
  noteMissionStarted,
  noteRuntimeError,
  setLearningJournalStorage,
  type JournalStorage,
} from '../../src/game/report/learningJournal';
import { buildTerrainOracle } from '../../src/game/terrain';

function memoryStorage(): JournalStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('learning journal', () => {
  beforeEach(() => {
    setLearningJournalStorage(memoryStorage());
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));
  });

  afterEach(() => {
    clearLearningJournal();
    setLearningJournalStorage(null);
    vi.useRealTimers();
  });

  it('classifies the mistakes a parent sees', () => {
    expect(classifyError('This line is indented, but nothing above it opens a block.')).toBe('indentation');
    expect(classifyError('There\'s no place called "hut". Did you mean "hub"?')).toBe('unknown_place');
    expect(classifyError('The Hub is full. Cart-1 still carries 4.')).toBe('storage_full');
    expect(classifyError('Add a ":" at the end of this line to open its block.')).toBe('syntax');
  });

  it('counts a solo fix when the next run succeeds without a HUB question', () => {
    noteMissionStarted('4');
    noteCodeAttempt({
      ok: false,
      diagnostics: [{ severity: 'error', message: 'Add a ":" at the end of this line to open its block.' }],
      concepts: [],
      kind: 'machine',
    });
    vi.setSystemTime(new Date('2026-06-01T12:00:02Z'));
    noteCodeAttempt({
      ok: true,
      diagnostics: [],
      concepts: ['loops', 'sequence'],
      kind: 'machine',
    });
    const journal = loadLearningJournal();
    expect(journal.errorStats.fixedSolo).toBe(1);
    expect(journal.errorStats.fixedWithHub).toBe(0);
    expect(journal.errorStats.byCategory.syntax).toBe(1);
    expect(journal.chapters['4']?.failedRuns).toBe(1);
    expect(journal.chapters['4']?.codeRuns).toBe(1);
    expect(journal.chapters['4']?.attemptsBeforePass).toBe(2);
    expect(journal.conceptUsage.loops?.usedInChapters).toEqual(['4']);
  });

  it('counts a HUB fix only when the question comes after the error', () => {
    noteMissionStarted('4');
    noteCodeAttempt({
      ok: false,
      diagnostics: [{ severity: 'error', message: 'This line is indented, but nothing above it opens a block.' }],
      concepts: [],
      kind: 'machine',
    });
    vi.setSystemTime(new Date('2026-06-01T12:00:03Z'));
    noteAssistantQuestion('indentation');
    vi.setSystemTime(new Date('2026-06-01T12:00:04Z'));
    noteCodeAttempt({ ok: true, diagnostics: [], concepts: ['loops'], kind: 'machine' });
    const journal = loadLearningJournal();
    expect(journal.errorStats.fixedWithHub).toBe(1);
    expect(journal.errorStats.fixedSolo).toBe(0);
    expect(journal.chapters['4']?.assistantQuestions).toBe(1);
    expect(journal.assistantTopics.indentation).toBe(1);
    expect(journal.lastHubQuestionAt).toBeGreaterThan(journal.lastErrorAt ?? 0);
  });

  it('records a later chapter as independent use and keeps hints on the chapter', () => {
    noteMissionStarted('4');
    noteHintUsed('4');
    noteMissionCompleted('4');
    noteMissionStarted('5');
    noteCodeAttempt({ ok: true, diagnostics: [], concepts: ['loops'], kind: 'machine' });
    const journal = loadLearningJournal();
    expect(journal.chapters['4']?.hintsUsed).toBe(1);
    expect(journal.chapters['4']?.completedAt).toBeTypeOf('number');
    expect(journal.conceptUsage.loops?.usedInChapters).toEqual(['5']);
    expect(journal.activeMissionId).toBe('5');
  });

  it('stores runtime errors and round-trips through storage without chat text', () => {
    noteMissionStarted('8');
    noteRuntimeError('The scrap pile is empty.');
    noteAssistantQuestion('errors');
    const first = loadLearningJournal();
    expect(first.chapters['8']?.runtimeErrors).toBe(1);
    expect(first.errorStats.byCategory.runtime).toBe(1);
    expect(first.pendingError).toBe(true);
    const saved = JSON.stringify(first);
    expect(saved).not.toContain('what should I do');
    expect(saved).not.toContain('SECRET');
    clearLearningJournal();
    setLearningJournalStorage(null);
    const store = memoryStorage();
    store.setItem('reboot-learning-journal-v1', saved);
    setLearningJournalStorage(store);
    expect(loadLearningJournal().chapters['8']?.runtimeErrors).toBe(1);
  });

  it('does not keep a sentence that was passed as a topic', () => {
    noteAssistantQuestion('What should I do about the hub?');
    const topics = loadLearningJournal().assistantTopics;
    expect(topics.whatshouldidoaboutthehub).toBe(1);
    expect(JSON.stringify(topics)).not.toContain(' ');
    expect(JSON.stringify(topics)).not.toContain('?');
  });
});

describe('learning journal hooks on a live world', () => {
  beforeEach(() => {
    setLearningJournalStorage(memoryStorage());
  });

  afterEach(() => {
    clearLearningJournal();
    setLearningJournalStorage(null);
  });

  it('records a failed run from the world and a later solo fix', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    const director = new CampaignDirector();
    world.director = director;
    world.tick();
    const program = world.addProgram('Try', 'go to nowhere\npick up materials', []);
    expect(world.runProgram(program.id).ok).toBe(false);
    expect(loadLearningJournal().errorStats.byCategory.unknown_place).toBe(1);
    program.source = 'go to hub\nwait 1 seconds';
    expect(world.runProgram(program.id).ok).toBe(true);
    expect(loadLearningJournal().errorStats.fixedSolo).toBe(1);
  });
});
