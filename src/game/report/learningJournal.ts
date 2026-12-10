/**
 * Local learning journal for the parent report.
 * Stores timings and counts only — never chat text, code, or transcripts.
 * Lives beside `reboot-save-v2-slot-1` and `reboot-learner-profile-v1`.
 */

export const JOURNAL_STORAGE_KEY = 'reboot-learning-journal-v1';
const CLEAR_ON_NEW_KEY = 'reboot-clear-journal-on-new-game';

export type ErrorCategory = 'indentation' | 'syntax' | 'unknown_place' | 'storage_full' | 'runtime';

export const ERROR_CATEGORIES: readonly ErrorCategory[] = [
  'indentation',
  'syntax',
  'unknown_place',
  'storage_full',
  'runtime',
];

export interface ChapterStats {
  startedAt: number;
  completedAt?: number;
  hintsUsed: number;
  codeRuns: number;
  failedRuns: number;
  runtimeErrors: number;
  assistantQuestions: number;
  /** Runs before the chapter was completed. */
  attemptsBeforePass: number;
}

export interface ConceptUsage {
  learnedAt?: number;
  /** Chapters where a successful run used this concept. A later chapter means independent use. */
  usedInChapters: string[];
}

export interface LearningJournal {
  version: 1;
  firstPlayedAt: number;
  lastPlayedAt: number;
  totalPlaySeconds: number;
  chapters: Record<string, ChapterStats>;
  errorStats: {
    fixedSolo: number;
    fixedWithHub: number;
    byCategory: Record<ErrorCategory, number>;
  };
  conceptUsage: Record<string, ConceptUsage>;
  /** Counts of inferred topics. Keys are short labels, never the child's words. */
  assistantTopics: Record<string, number>;
  /** Chapter currently being played. */
  activeMissionId?: string;
  lastErrorAt?: number;
  lastHubQuestionAt?: number;
  /** Set after an error until the next successful run. */
  pendingError?: boolean;
}

export interface JournalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CodeAttempt {
  ok: boolean;
  diagnostics: Array<{ message: string; severity: string }>;
  concepts: Iterable<string>;
  kind: 'machine' | 'building';
}

const memory = new Map<string, string>();
const memoryStorage: JournalStorage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => {
    memory.set(key, value);
  },
  removeItem: (key) => {
    memory.delete(key);
  },
};

let storageOverride: JournalStorage | null = null;

/** Test hook. Pass null to use localStorage or the in-memory fallback. */
export function setLearningJournalStorage(storage: JournalStorage | null): void {
  storageOverride = storage;
}

function storage(): JournalStorage {
  if (storageOverride) return storageOverride;
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // private mode or a locked storage
  }
  return memoryStorage;
}

function emptyCategories(): Record<ErrorCategory, number> {
  return { indentation: 0, syntax: 0, unknown_place: 0, storage_full: 0, runtime: 0 };
}

export function emptyJournal(now = Date.now()): LearningJournal {
  return {
    version: 1,
    firstPlayedAt: 0,
    lastPlayedAt: now,
    totalPlaySeconds: 0,
    chapters: {},
    errorStats: { fixedSolo: 0, fixedWithHub: 0, byCategory: emptyCategories() },
    conceptUsage: {},
    assistantTopics: {},
  };
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

function normalizeChapter(raw: unknown, fallbackStarted: number): ChapterStats | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const startedAt = num(row.startedAt) || fallbackStarted;
  const chapter: ChapterStats = {
    startedAt,
    hintsUsed: num(row.hintsUsed),
    codeRuns: num(row.codeRuns),
    failedRuns: num(row.failedRuns),
    runtimeErrors: num(row.runtimeErrors),
    assistantQuestions: num(row.assistantQuestions),
    attemptsBeforePass: num(row.attemptsBeforePass),
  };
  const completed = num(row.completedAt);
  if (completed > 0) chapter.completedAt = completed;
  return chapter;
}

function normalizeJournal(raw: unknown): LearningJournal {
  const fresh = emptyJournal(0);
  if (!raw || typeof raw !== 'object') return emptyJournal();
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return emptyJournal();
  fresh.firstPlayedAt = num(obj.firstPlayedAt);
  fresh.lastPlayedAt = num(obj.lastPlayedAt);
  fresh.totalPlaySeconds = num(obj.totalPlaySeconds);
  if (obj.chapters && typeof obj.chapters === 'object') {
    for (const [id, row] of Object.entries(obj.chapters as Record<string, unknown>)) {
      if (!/^[a-z0-9-]{1,32}$/i.test(id)) continue;
      const chapter = normalizeChapter(row, fresh.firstPlayedAt || Date.now());
      if (chapter) fresh.chapters[id] = chapter;
    }
  }
  if (obj.errorStats && typeof obj.errorStats === 'object') {
    const stats = obj.errorStats as Record<string, unknown>;
    fresh.errorStats.fixedSolo = num(stats.fixedSolo);
    fresh.errorStats.fixedWithHub = num(stats.fixedWithHub);
    if (stats.byCategory && typeof stats.byCategory === 'object') {
      const cats = stats.byCategory as Record<string, unknown>;
      for (const cat of ERROR_CATEGORIES) fresh.errorStats.byCategory[cat] = num(cats[cat]);
    }
  }
  if (obj.conceptUsage && typeof obj.conceptUsage === 'object') {
    for (const [id, row] of Object.entries(obj.conceptUsage as Record<string, unknown>)) {
      if (!/^[a-z0-9-]{1,32}$/i.test(id) || !row || typeof row !== 'object') continue;
      const usage = row as Record<string, unknown>;
      const used = Array.isArray(usage.usedInChapters)
        ? usage.usedInChapters.filter((c): c is string => typeof c === 'string' && /^[a-z0-9-]{1,32}$/i.test(c))
        : [];
      const entry: ConceptUsage = { usedInChapters: [...new Set(used)] };
      const learned = num(usage.learnedAt);
      if (learned > 0) entry.learnedAt = learned;
      fresh.conceptUsage[id] = entry;
    }
  }
  if (obj.assistantTopics && typeof obj.assistantTopics === 'object') {
    for (const [topic, count] of Object.entries(obj.assistantTopics as Record<string, unknown>)) {
      const key = cleanTopic(topic);
      if (key === 'objective' && topic !== 'objective') continue;
      fresh.assistantTopics[key] = (fresh.assistantTopics[key] ?? 0) + num(count);
    }
  }
  if (typeof obj.activeMissionId === 'string' && /^[a-z0-9-]{1,32}$/i.test(obj.activeMissionId)) {
    fresh.activeMissionId = obj.activeMissionId;
  }
  const lastErrorAt = num(obj.lastErrorAt);
  const lastHubQuestionAt = num(obj.lastHubQuestionAt);
  if (lastErrorAt > 0) fresh.lastErrorAt = lastErrorAt;
  if (lastHubQuestionAt > 0) fresh.lastHubQuestionAt = lastHubQuestionAt;
  if (obj.pendingError === true) fresh.pendingError = true;
  return fresh;
}

function load(): LearningJournal {
  try {
    const raw = storage().getItem(JOURNAL_STORAGE_KEY);
    if (!raw) return emptyJournal(0);
    return normalizeJournal(JSON.parse(raw) as unknown);
  } catch {
    return emptyJournal(0);
  }
}

function save(journal: LearningJournal): void {
  try {
    storage().setItem(JOURNAL_STORAGE_KEY, JSON.stringify(journal));
  } catch {
    // storage may be full or unavailable
  }
}

function touch(journal: LearningJournal, now: number): void {
  if (!journal.firstPlayedAt) journal.firstPlayedAt = now;
  journal.lastPlayedAt = now;
}

function ensureChapter(journal: LearningJournal, missionId: string, now: number): ChapterStats {
  const existing = journal.chapters[missionId];
  if (existing) return existing;
  const created: ChapterStats = {
    startedAt: now,
    hintsUsed: 0,
    codeRuns: 0,
    failedRuns: 0,
    runtimeErrors: 0,
    assistantQuestions: 0,
    attemptsBeforePass: 0,
  };
  journal.chapters[missionId] = created;
  return created;
}

function chapterId(journal: LearningJournal): string {
  return journal.activeMissionId || 'play';
}

export function loadLearningJournal(): LearningJournal {
  return load();
}

export function clearLearningJournal(): void {
  try {
    storage().removeItem(JOURNAL_STORAGE_KEY);
  } catch {
    // ignore
  }
  memory.delete(JOURNAL_STORAGE_KEY);
}

export function clearJournalOnNewGameEnabled(): boolean {
  try {
    return storage().getItem(CLEAR_ON_NEW_KEY) === '1';
  } catch {
    return false;
  }
}

export function setClearJournalOnNewGame(enabled: boolean): void {
  try {
    storage().setItem(CLEAR_ON_NEW_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

/** Clears the journal only when the player opted in from Settings. */
export function maybeClearJournalForNewGame(): void {
  if (clearJournalOnNewGameEnabled()) clearLearningJournal();
}

export function addPlaySeconds(seconds: number): void {
  try {
    const add = Math.min(60, Math.max(0, Math.round(seconds)));
    if (add <= 0) return;
    const journal = load();
    const now = Date.now();
    touch(journal, now);
    journal.totalPlaySeconds += add;
    save(journal);
  } catch {
    // journal must not break play
  }
}

export function noteMissionStarted(missionId: string): void {
  try {
    if (!/^[a-z0-9-]{1,32}$/i.test(missionId)) return;
    const journal = load();
    const now = Date.now();
    touch(journal, now);
    journal.activeMissionId = missionId;
    ensureChapter(journal, missionId, now);
    save(journal);
  } catch {
    // journal must not break play
  }
}

export function noteMissionCompleted(missionId: string): void {
  try {
    if (!/^[a-z0-9-]{1,32}$/i.test(missionId)) return;
    const journal = load();
    const now = Date.now();
    touch(journal, now);
    const chapter = ensureChapter(journal, missionId, now);
    if (!chapter.completedAt) chapter.completedAt = now;
    if (journal.activeMissionId === missionId) journal.activeMissionId = undefined;
    save(journal);
  } catch {
    // journal must not break play
  }
}

export function noteHintUsed(missionId: string): void {
  try {
    if (!/^[a-z0-9-]{1,32}$/i.test(missionId)) return;
    const journal = load();
    const now = Date.now();
    touch(journal, now);
    journal.activeMissionId = missionId;
    const chapter = ensureChapter(journal, missionId, now);
    chapter.hintsUsed += 1;
    save(journal);
  } catch {
    // journal must not break play
  }
}

/** Groups a diagnostic or runtime message into a parent-facing category. */
export function classifyError(message: string): ErrorCategory {
  const text = message.toLowerCase();
  if (
    text.includes('indent') ||
    text.includes('spaces at the start') ||
    text.includes('extra spaces') ||
    text.includes('same indent')
  ) {
    return 'indentation';
  }
  if (text.includes('no place called') || text.includes('not a storage') || text.includes('unknown place')) {
    return 'unknown_place';
  }
  if (text.includes('is full')) return 'storage_full';
  return 'syntax';
}

function classifyRuntime(message: string): ErrorCategory {
  const specific = classifyError(message);
  return specific === 'syntax' ? 'runtime' : specific;
}

function bumpCategory(journal: LearningJournal, category: ErrorCategory): void {
  journal.errorStats.byCategory[category] += 1;
}

export function noteRuntimeError(message: string, countAttempt = false): void {
  try {
    const journal = load();
    const now = Date.now();
    touch(journal, now);
    const chapter = ensureChapter(journal, chapterId(journal), now);
    chapter.runtimeErrors += 1;
    if (countAttempt) chapter.attemptsBeforePass += 1;
    bumpCategory(journal, classifyRuntime(message));
    journal.lastErrorAt = now;
    journal.pendingError = true;
    save(journal);
  } catch {
    // journal must not break play
  }
}

export function noteCodeAttempt(attempt: CodeAttempt): void {
  try {
    const journal = load();
    const now = Date.now();
    touch(journal, now);
    const id = chapterId(journal);
    const chapter = ensureChapter(journal, id, now);
    chapter.attemptsBeforePass += 1;
    if (attempt.ok) {
      chapter.codeRuns += 1;
      if (journal.pendingError) {
        const askedHub = (journal.lastHubQuestionAt ?? 0) > (journal.lastErrorAt ?? 0);
        if (askedHub) journal.errorStats.fixedWithHub += 1;
        else journal.errorStats.fixedSolo += 1;
        journal.pendingError = false;
      }
      const concepts = [...attempt.concepts];
      if (attempt.kind === 'building') concepts.push('building-code');
      for (const concept of concepts) {
        if (!/^[a-z0-9-]{1,32}$/i.test(concept)) continue;
        const row = journal.conceptUsage[concept] ?? { usedInChapters: [] };
        if (!row.learnedAt) row.learnedAt = now;
        if (!row.usedInChapters.includes(id)) row.usedInChapters.push(id);
        journal.conceptUsage[concept] = row;
      }
    } else {
      chapter.failedRuns += 1;
      const error = attempt.diagnostics.find((d) => d.severity === 'error') ?? attempt.diagnostics[0];
      bumpCategory(journal, classifyError(error?.message ?? ''));
      journal.lastErrorAt = now;
      journal.pendingError = true;
    }
    save(journal);
  } catch {
    // journal must not break play
  }
}

/** Keeps only a short label so a sentence can never land in storage. */
export function cleanTopic(topic: string): string {
  const cleaned = topic.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return cleaned || 'objective';
}

/**
 * Infers a topic from the current goal or diagnostics.
 * The child's message is intentionally not a parameter.
 */
export function inferAssistantTopic(input: {
  intent?: string | null;
  objective?: string | null;
  diagnosticMessages?: string[];
}): string {
  const diagnostic = input.diagnosticMessages?.find((m) => m.trim().length > 0);
  if (diagnostic) return classifyError(diagnostic);
  const goal = (input.objective ?? '').toLowerCase();
  if (/indent|spaces at the start/.test(goal)) return 'indentation';
  if (/no place|unknown place/.test(goal)) return 'unknown_place';
  if (/\bfull\b/.test(goal)) return 'storage_full';
  if (/loop|repeat|while/.test(goal)) return 'loops';
  if (/\bif\b|else|condition/.test(goal)) return 'conditionals';
  if (/function|return/.test(goal)) return 'functions';
  if (/list|for each/.test(goal)) return 'lists';
  if (/variable|\bset\b/.test(goal)) return 'variables';
  if (/try|on error|debug/.test(goal)) return 'errors';
  if (/message|radio|send /.test(goal)) return 'messages';
  if (input.intent === 'explain_concept') return 'concept';
  if (input.intent === 'explain_more') return 'explain';
  return 'objective';
}

export function noteAssistantQuestion(topic: string): void {
  try {
    const journal = load();
    const now = Date.now();
    touch(journal, now);
    const key = cleanTopic(topic);
    journal.assistantTopics[key] = (journal.assistantTopics[key] ?? 0) + 1;
    journal.lastHubQuestionAt = now;
    if (journal.activeMissionId) {
      const chapter = ensureChapter(journal, journal.activeMissionId, now);
      chapter.assistantQuestions += 1;
    }
    save(journal);
  } catch {
    // journal must not break play
  }
}
