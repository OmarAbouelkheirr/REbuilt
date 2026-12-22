import type { AgeBand, Experience, LearnerProfile } from './assistant/profile';

export const modes = ['Cards', 'Blocks', 'Guided', 'Code'] as const;
export type Mode = (typeof modes)[number];

export type Level = 0 | 1 | 2 | 3 | 4;
export type RungLabel = 'Cards' | 'Blocks' | 'Preview' | 'Guided' | 'Code';
export type Upgrade = 'Blocks' | 'Preview' | 'Guided' | 'Code';

export interface Rung {
  level: Level;
  mode: Mode;
  preview: boolean;
  label: RungLabel;
}

/** Global adaptive editor ladder (0 Cards -> 1 Blocks -> 2 Blocks+Preview -> 3 Guided -> 4 Code). */
export const LADDER: readonly Rung[] = [
  { level: 0, mode: 'Cards', preview: false, label: 'Cards' },
  { level: 1, mode: 'Blocks', preview: false, label: 'Blocks' },
  { level: 2, mode: 'Blocks', preview: true, label: 'Preview' },
  { level: 3, mode: 'Guided', preview: true, label: 'Guided' },
  { level: 4, mode: 'Code', preview: true, label: 'Code' },
] as const;

const UPGRADE_TO_LEVEL: Record<Upgrade, Level> = {
  Blocks: 1,
  Preview: 2,
  Guided: 3,
  Code: 4,
};

export type Concept =
  | 'sequence'
  | 'loop'
  | 'variable'
  | 'condition'
  | 'function'
  | 'list'
  | 'error'
  | 'encoding'
  | 'delegation';

/** Concepts that CardEditor can express directly. */
export const CARDS_CONCEPTS: ReadonlySet<Concept> = new Set<Concept>(['sequence', 'loop']);

/** Explicit per-chapter switch for adaptive editors. Ch1 is intro (no adaptive Cart-1 editor). */
export const ADAPTIVE_CHAPTERS: Readonly<Record<string, boolean>> = {
  '2': true,
  '3': true,
  '4': true,
  '5': true,
  '6': true,
  '7': true,
  '8': true,
  '9': true,
};

export interface ObjectiveSpec {
  chapter: string;
  id: string;
  concept: Concept;
  /** True when the objective is programmed on Cart-1 (adaptive editor target). */
  cart1: boolean;
  /** Prior concept expected to be reused when demonstrating mastery. */
  reuses?: Concept;
}

/** Single authoritative concept registry for every programming objective across the campaign. */
export const OBJECTIVE_SPECS: readonly ObjectiveSpec[] = [
  // Chapter 2 — Sequence
  { chapter: '2', id: 'order', concept: 'sequence', cart1: true },
  { chapter: '2', id: 'request-pump-site', concept: 'sequence', cart1: true, reuses: 'sequence' },
  // Chapter 3 — Loops, Variables, Conditionals
  { chapter: '3', id: 'loop', concept: 'loop', cart1: true, reuses: 'sequence' },
  { chapter: '3', id: 'variables', concept: 'variable', cart1: true, reuses: 'loop' },
  { chapter: '3', id: 'conditions', concept: 'condition', cart1: true, reuses: 'loop' },
  { chapter: '3', id: 'request-lamp-night', concept: 'condition', cart1: false },
  // Chapter 4 — Camp building supply routes & Farm night lighting
  { chapter: '4', id: 'water', concept: 'sequence', cart1: false, reuses: 'loop' },
  { chapter: '4', id: 'farm', concept: 'sequence', cart1: false, reuses: 'loop' },
  { chapter: '4', id: 'warehouse', concept: 'sequence', cart1: false, reuses: 'loop' },
  { chapter: '4', id: 'shelter', concept: 'sequence', cart1: false, reuses: 'loop' },
  { chapter: '4', id: 'solar', concept: 'sequence', cart1: false, reuses: 'loop' },
  { chapter: '4', id: 'workshop', concept: 'sequence', cart1: false, reuses: 'loop' },
  { chapter: '4', id: 'night-lamp', concept: 'condition', cart1: false },
  { chapter: '4', id: 'request-farm-night-light', concept: 'condition', cart1: false },
  // Chapter 5 — Functions & Logs
  { chapter: '5', id: 'func-define', concept: 'function', cart1: true, reuses: 'sequence' },
  { chapter: '5', id: 'func-params', concept: 'function', cart1: true, reuses: 'function' },
  { chapter: '5', id: 'func-return', concept: 'function', cart1: true, reuses: 'condition' },
  { chapter: '5', id: 'log-machine', concept: 'function', cart1: true, reuses: 'function' },
  { chapter: '5', id: 'log-building', concept: 'function', cart1: false },
  { chapter: '5', id: 'request-two-carts', concept: 'function', cart1: true, reuses: 'function' },
  // Chapter 6 — Lists
  { chapter: '6', id: 'use-lists', concept: 'list', cart1: true, reuses: 'function' },
  { chapter: '6', id: 'grow-list', concept: 'list', cart1: true, reuses: 'list' },
  { chapter: '6', id: 'list-sites', concept: 'list', cart1: true, reuses: 'list' },
  { chapter: '6', id: 'request-site-list', concept: 'list', cart1: true, reuses: 'list' },
  // Chapter 7 — Error handling
  { chapter: '7', id: 'catch-error', concept: 'error', cart1: true, reuses: 'list' },
  { chapter: '7', id: 'request-warehouse-full', concept: 'error', cart1: true, reuses: 'error' },
  // Chapter 8 — Radio / Encoding & Messages (non-Cart-1)
  { chapter: '8', id: 'decode-radio', concept: 'encoding', cart1: false },
  { chapter: '8', id: 'request-lamp-battery', concept: 'condition', cart1: false },
  // Chapter 9 — Delegation (non-Cart-1)
  { chapter: '9', id: 'order-explore', concept: 'delegation', cart1: false },
  { chapter: '9', id: 'order-bring', concept: 'delegation', cart1: false },
  { chapter: '9', id: 'order-when', concept: 'delegation', cart1: false },
  { chapter: '9', id: 'find-mechanic', concept: 'delegation', cart1: false },
  { chapter: '9', id: 'far-valley', concept: 'delegation', cart1: false },
  { chapter: '9', id: 'request-nadia-explore', concept: 'delegation', cart1: false },
] as const;

const SPEC_BY_ID: ReadonlyMap<string, ObjectiveSpec> = new Map(OBJECTIVE_SPECS.map((s) => [s.id, s]));

export type Task = string;

export function objectiveSpec(id?: string): ObjectiveSpec | undefined {
  return id ? SPEC_BY_ID.get(id) : undefined;
}

export function objectiveConcept(chapter?: string, id?: string): Concept | null {
  const spec = objectiveSpec(id);
  if (!spec) return null;
  if (chapter !== undefined && spec.chapter !== chapter) return null;
  return spec.concept;
}

/** Returns the adaptive Nadia orders task id when Chapter 9 has adaptive editors enabled, else null. */
export function ordersTask(chapter?: string, id?: string): Task | null {
  if (!chapter || !id || !ADAPTIVE_CHAPTERS[chapter]) return null;
  const spec = SPEC_BY_ID.get(id);
  if (!spec || spec.chapter !== chapter || spec.concept !== 'delegation') return null;
  return spec.id;
}

/** Returns the adaptive Cart-1 task id when the chapter has adaptive editors enabled, else null. */
export function pilotTask(chapter?: string, id?: string): Task | null {
  if (!chapter || !id || !ADAPTIVE_CHAPTERS[chapter]) return null;
  const spec = SPEC_BY_ID.get(id);
  if (!spec || spec.chapter !== chapter || !spec.cart1) return null;
  return spec.id;
}

export function supportsCards(task: Task): boolean {
  const spec = SPEC_BY_ID.get(task);
  return !!spec && CARDS_CONCEPTS.has(spec.concept);
}

/** Rule 5 help classes: (a) clarify, (b) concept, (c) name, (d) solution. Only (c)/(d) penalize independence. */
export type HelpClass = 'none' | 'clarify' | 'concept' | 'name' | 'solution';

const HELP_RANK: Readonly<Record<HelpClass, number>> = {
  none: 0,
  clarify: 1,
  concept: 2,
  name: 3,
  solution: 4,
};

export interface Evidence {
  runs: number;
  errors: number;
  /** Legacy boolean flag; true with no helpClass is treated as 'solution' (d). */
  helped: boolean;
  /** Classified help level (Rule 5). */
  helpClass?: HelpClass;
  reused: boolean;
  completed: boolean;
  /** Whether the learner tapped the correct concept line on the first try in ConceptCard. */
  conceptFirstTry?: boolean;
}

export interface RouteDecision {
  /** Persistent ladder level for this learner route. */
  level?: Level;
  /** Legacy accepted upgrade (migrated into `level`). */
  accepted?: Upgrade;
  /** Legacy task where an upgrade was accepted (migrated into `handledTask`). */
  acceptedAt?: Task;
  /** Objective where an offer or auto-promotion was applied (prevents double changes on the same objective). */
  handledTask?: Task;
  /** Objective where the player was most recently auto-promoted (shows the unlock banner during that objective). */
  promotedTask?: Task;
  /** Completed adaptive objective count at the time of the last level change. */
  acceptedAtCount?: number;
  /** Objective where the player deferred a step-down offer with "Maybe later". */
  later?: Task;
  /** Completed adaptive objective count at the time of "Maybe later" (2-objective cooldown). */
  laterAtCount?: number;
}

export interface LearningPath {
  evidence: Partial<Record<Task, Evidence>>;
  decisions: Record<string, RouteDecision>;
  /** Ordered list of completed adaptive objective ids (only player-run objectives). */
  history?: Task[];
}

export function newPath(): LearningPath {
  return { evidence: {}, decisions: {}, history: [] };
}

export function evidenceFor(path: LearningPath, task: Task): Evidence {
  return (path.evidence[task] ??= {
    runs: 0,
    errors: 0,
    helped: false,
    helpClass: 'none',
    reused: false,
    completed: false,
  });
}

export function effectiveHelpClass(row?: Evidence): HelpClass {
  if (!row) return 'none';
  if (row.helpClass) return row.helpClass;
  return row.helped ? 'solution' : 'none';
}

export function recordHelp(row: Evidence, cls: HelpClass): void {
  const current = effectiveHelpClass(row);
  const next = HELP_RANK[cls] > HELP_RANK[current] ? cls : current;
  row.helpClass = next;
  row.helped = HELP_RANK[next] >= HELP_RANK.name;
}

/** Marks an adaptive objective completed and appends it to ordered completion history if player-run. */
export function recordCompletion(path: LearningPath, task: Task): void {
  const row = path.evidence[task];
  if (!row || row.runs <= 0) return;
  row.completed = true;
  path.history ??= [];
  if (!path.history.includes(task)) path.history.push(task);
}

function isCountedCompletion(row?: Evidence): boolean {
  return Boolean(row?.completed && row.runs > 0);
}

/** Ordered list of completed adaptive objectives, preserving history and migrating legacy evidence keys. */
export function completedHistory(path: LearningPath): Task[] {
  const out: Task[] = [];
  const seen = new Set<Task>();
  for (const id of path.history ?? []) {
    if (!seen.has(id) && isCountedCompletion(path.evidence[id])) {
      seen.add(id);
      out.push(id);
    }
  }
  for (const spec of OBJECTIVE_SPECS) {
    if (!seen.has(spec.id) && isCountedCompletion(path.evidence[spec.id])) {
      seen.add(spec.id);
      out.push(spec.id);
    }
  }
  for (const id of Object.keys(path.evidence)) {
    if (!seen.has(id) && isCountedCompletion(path.evidence[id])) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** Migrates legacy saved LearningPath structures in place (or from untrusted JSON) without losing progress. */
export function migratePath(raw: unknown): LearningPath {
  if (!raw || typeof raw !== 'object') return newPath();
  const src = raw as Partial<LearningPath>;
  const evidence: Partial<Record<Task, Evidence>> = {};
  if (src.evidence && typeof src.evidence === 'object') {
    for (const [id, row] of Object.entries(src.evidence)) {
      if (!row || typeof row !== 'object') continue;
      const cls: HelpClass = row.helpClass ?? (row.helped ? 'solution' : 'none');
      evidence[id] = {
        runs: Number(row.runs) || 0,
        errors: Number(row.errors) || 0,
        helped: HELP_RANK[cls] >= HELP_RANK.name,
        helpClass: cls,
        reused: Boolean(row.reused),
        completed: Boolean(row.completed),
      };
    }
  }
  const base: LearningPath = {
    evidence,
    decisions: {},
    history: Array.isArray(src.history) ? src.history.filter((x): x is string => typeof x === 'string') : [],
  };
  const history = completedHistory(base);
  base.history = history;

  if (src.decisions && typeof src.decisions === 'object') {
    for (const [key, dec] of Object.entries(src.decisions)) {
      if (!dec || typeof dec !== 'object') continue;
      const level: Level | undefined =
        typeof dec.level === 'number' && dec.level >= 0 && dec.level <= 4
          ? (dec.level as Level)
          : dec.accepted && dec.accepted in UPGRADE_TO_LEVEL
            ? UPGRADE_TO_LEVEL[dec.accepted]
            : undefined;
      const handledTask = dec.handledTask ?? dec.acceptedAt;
      const later = dec.later;
      const laterAtCount =
        typeof dec.laterAtCount === 'number' ? dec.laterAtCount : later ? history.length : undefined;
      base.decisions[key] = {
        ...(level !== undefined ? { level } : {}),
        ...(handledTask ? { handledTask } : {}),
        ...(typeof dec.promotedTask === 'string' ? { promotedTask: dec.promotedTask } : {}),
        ...(typeof dec.acceptedAtCount === 'number' ? { acceptedAtCount: dec.acceptedAtCount } : {}),
        ...(later ? { later } : {}),
        ...(laterAtCount !== undefined ? { laterAtCount } : {}),
      };
    }
  }
  return base;
}

/**
 * Per-objective readiness score (Rule 4 & Rule 5):
 * - 35 independence (full for none/clarify/concept, half 17.5 for name, 0 for solution)
 * - 25 reuse of a prior concept
 * - 20 self-debugging (0 errors, or 1 error solved without name/solution help)
 * - 20 reasonable number of runs (<= 3)
 */
export function readiness(row?: Evidence): number {
  if (!row?.completed || !row.runs) return 0;
  const help = effectiveHelpClass(row);
  const independent = help === 'solution' ? 0 : help === 'name' ? 17.5 : 35;
  const priorSkill = row.reused ? 25 : 0;
  const unassisted = help === 'none' || help === 'clarify' || help === 'concept';
  const debugging = row.errors === 0 || (unassisted && row.errors === 1) ? 20 : 0;
  const challenge = row.runs <= 3 ? 20 : 0;
  return independent + priorSkill + debugging + challenge;
}

export interface ProfileRule {
  startLevel: Level;
  softCeiling: Level;
  freeSwitch: boolean;
}

type AgeGroup = 'under_10' | '10_13' | '14_plus';
type ExpGroup = 'first_time' | 'blocks' | 'expert';

/** Rule 1 data table: starting ladder level and soft ceiling by age + experience. */
export const PROFILE_RULES: Readonly<Record<ExpGroup, Readonly<Record<AgeGroup, ProfileRule>>>> = {
  first_time: {
    under_10: { startLevel: 0, softCeiling: 1, freeSwitch: false },
    '10_13': { startLevel: 0, softCeiling: 2, freeSwitch: false },
    '14_plus': { startLevel: 1, softCeiling: 3, freeSwitch: false },
  },
  blocks: {
    under_10: { startLevel: 1, softCeiling: 2, freeSwitch: false },
    '10_13': { startLevel: 1, softCeiling: 3, freeSwitch: false },
    '14_plus': { startLevel: 3, softCeiling: 4, freeSwitch: false },
  },
  expert: {
    under_10: { startLevel: 4, softCeiling: 4, freeSwitch: true },
    '10_13': { startLevel: 4, softCeiling: 4, freeSwitch: true },
    '14_plus': { startLevel: 4, softCeiling: 4, freeSwitch: true },
  },
};

function mapAgeGroup(age: AgeBand | null | undefined): AgeGroup {
  if (age === '10_13') return '10_13';
  if (age === '14_17' || age === '18_plus') return '14_plus';
  return 'under_10';
}

function mapExpGroup(exp: Experience | null | undefined): ExpGroup {
  if (exp === 'programmer' || exp === 'knows_language') return 'expert';
  if (exp === 'blocks') return 'blocks';
  return 'first_time';
}

export function profileRule(profile: LearnerProfile): ProfileRule {
  return PROFILE_RULES[mapExpGroup(profile.experience)][mapAgeGroup(profile.age_band)];
}

export function routeKey(profile: LearnerProfile): string {
  return (profile.age_band ?? 'unknown') + '-' + (profile.experience ?? 'unknown');
}

export interface Offer {
  level: Level;
  label: RungLabel;
  mode: Mode;
  direction: 'up' | 'down';
}

export interface AutoPromotion {
  level: Level;
  label: RungLabel;
  mode: Mode;
  /** Previous distinct mode kept open as a fallback tab (if different from `mode` and allowed by concept floor). */
  previousMode: Mode | null;
}

export interface EditorPathResult {
  available: Mode[];
  start: Mode;
  preview: boolean;
  level: Level;
  effectiveLevel: Level;
  score: number;
  /** Step-down offer (only shown when the learner struggles across 3 consecutive objectives). */
  offer?: Offer;
  /** Non-null when the learner earned an automatic level-up (for banner display and persistence). */
  promoted?: AutoPromotion;
  later: boolean;
  canReopen: boolean;
}

const HIGH_SCORE = 85;

export function consistentlyIndependent(path: LearningPath): boolean {
  const recent = completedHistory(path).slice(-2);
  return recent.length === 2 && recent.every(id => readiness(path.evidence[id]) >= HIGH_SCORE);
}
const LOW_SCORE = 50;
const LATER_COOLDOWN = 2;

function currentLevel(rule: ProfileRule, decision?: RouteDecision): Level {
  if (decision?.level !== undefined) return decision.level;
  if (decision?.accepted && decision.accepted in UPGRADE_TO_LEVEL) return UPGRADE_TO_LEVEL[decision.accepted];
  return rule.startLevel;
}

function modesForRange(lowest: Level, highest: Level): Mode[] {
  const out: Mode[] = [];
  for (let l = lowest; l <= highest; l++) {
    const m = LADDER[l].mode;
    if (!out.includes(m)) out.push(m);
  }
  return out;
}

function previousDistinctMode(targetLevel: Level, conceptFloor: Level): Mode | null {
  const currentMode = LADDER[targetLevel].mode;
  for (let l = targetLevel - 1; l >= conceptFloor; l--) {
    const m = LADDER[l].mode;
    if (m !== currentMode) return m;
  }
  return null;
}

export function editorPath(profile: LearnerProfile, task: Task, path: LearningPath): EditorPathResult {
  const rule = profileRule(profile);
  const decision = path.decisions[routeKey(profile)];
  const history = completedHistory(path);
  const completedCount = history.length;
  const lastScore = completedCount > 0 ? readiness(path.evidence[history[completedCount - 1]]) : 0;

  if (rule.freeSwitch) {
    return {
      // Experts see only the code editor; the HUB can still explain anything they ask about.
      available: ['Code'],
      start: 'Code',
      preview: true,
      level: 4,
      effectiveLevel: 4,
      score: lastScore,
      offer: undefined,
      promoted: undefined,
      later: false,
      canReopen: false,
    };
  }

  const baseLevel = currentLevel(rule, decision);
  const spec = SPEC_BY_ID.get(task);
  const concept = spec?.concept;
  const conceptCompleted = concept ? history.some((id) => SPEC_BY_ID.get(id)?.concept === concept) : true;
  const cardsAllowed = supportsCards(task);
  const canUseCardsFloor = cardsAllowed && (rule.startLevel === 0 || baseLevel === 0);
  const conceptFloor: Level = canUseCardsFloor ? 0 : 1;

  const handledTask = decision?.handledTask ?? decision?.acceptedAt;
  const acceptedAtCount = decision?.acceptedAtCount;
  const alreadyHandled =
    handledTask === task || (acceptedAtCount !== undefined && completedCount <= acceptedAtCount);

  // Rule 2 & Rule 4: evaluate automatic upward promotion (level + 1) or step-down offer (level - 1).
  // Only objectives completed since the last level change count, so a new rung must be
  // proven on its own before the next promotion (no chained promotions from older scores).
  const since = Math.min(acceptedAtCount ?? 0, completedCount);
  const recent = history.slice(since);
  const scores = recent.map((id) => readiness(path.evidence[id]));

  let earnedUp = false;
  if (baseLevel < 4 && !alreadyHandled) {
    const atOrAboveCeiling = baseLevel >= rule.softCeiling;
    if (!atOrAboveCeiling) {
      earnedUp = scores.length >= 2 && scores.slice(-2).every((s) => s >= HIGH_SCORE);
    } else if (scores.length >= 3 && scores.slice(-3).every((s) => s >= HIGH_SCORE)) {
      const chapters = new Set(recent.slice(-3).map((id) => SPEC_BY_ID.get(id)?.chapter ?? id));
      earnedUp = chapters.size >= 2;
    }
  }

  const level: Level = earnedUp ? ((baseLevel + 1) as Level) : baseLevel;
  const justPromoted = earnedUp || decision?.promotedTask === task;
  const optedIntoThisTask = handledTask === task || justPromoted;

  // Rule 3: first objective of an uncompleted concept starts one rung easier, never below conceptFloor,
  // unless the learner just earned a promotion on this task.
  const effectiveLevel = (
    !conceptCompleted && !optedIntoThisTask
      ? Math.max(level - 1, conceptFloor)
      : Math.max(level, conceptFloor)
  ) as Level;

  const rung = LADDER[effectiveLevel];
  const highest = Math.max(level, effectiveLevel) as Level;
  const startMode = rung.mode;
  const prevMode = previousDistinctMode(effectiveLevel, conceptFloor);

  // Keep the new/current mode active AND keep the single previous mode open right beside it
  // so the learner can switch back anytime without losing confidence (at most 2 tabs).
  const available: Mode[] = [];
  if (prevMode) available.push(prevMode);
  for (const m of modesForRange(effectiveLevel, highest)) {
    if (!available.includes(m)) available.push(m);
  }

  const promoted: AutoPromotion | undefined = justPromoted
    ? {
        level,
        label: LADDER[level].label,
        mode: LADDER[level].mode,
        previousMode: previousDistinctMode(level, conceptFloor),
      }
    : undefined;

  let rawDownOffer: Offer | undefined;
  if (!earnedUp && baseLevel > 0 && baseLevel - 1 >= conceptFloor) {
    if (scores.length >= 3 && scores.slice(-3).every((s) => s < LOW_SCORE)) {
      const prevLevel = (baseLevel - 1) as Level;
      const prevRung = LADDER[prevLevel];
      rawDownOffer = { level: prevLevel, label: prevRung.label, mode: prevRung.mode, direction: 'down' };
    }
  }

  const laterAtCount =
    decision?.laterAtCount ?? (decision?.later ? completedCount : undefined);
  const inCooldown = laterAtCount !== undefined && completedCount < laterAtCount + LATER_COOLDOWN;

  const offer = rawDownOffer && !alreadyHandled && !inCooldown ? rawDownOffer : undefined;
  const canReopen = Boolean(
    rawDownOffer && !alreadyHandled && inCooldown && decision?.later === task && laterAtCount === completedCount,
  );

  return {
    available,
    start: startMode,
    preview: rung.preview,
    level,
    effectiveLevel,
    score: lastScore,
    offer,
    promoted,
    later: canReopen,
    canReopen,
  };
}

/**
 * Persists an earned automatic upward promotion into `path.decisions` so the new rung survives
 * save/reload and subsequent promotions require fresh mastery on the new rung.
 * Returns true if a new promotion was persisted.
 */
export function syncAutoPromotion(path: LearningPath, profile: LearnerProfile, task: Task): boolean {
  const rule = profileRule(profile);
  if (rule.freeSwitch) return false;
  const key = routeKey(profile);
  const existing = path.decisions[key];
  const baseLevel = currentLevel(rule, existing);
  const route = editorPath(profile, task, path);
  if (!route.promoted || route.level <= baseLevel) return false;

  const entry = (path.decisions[key] ??= {});
  const history = completedHistory(path);
  entry.level = route.level;
  entry.handledTask = task;
  entry.promotedTask = task;
  entry.acceptedAtCount = history.length;
  entry.later = undefined;
  entry.laterAtCount = undefined;
  return true;
}

export function respond(
  path: LearningPath,
  profile: LearnerProfile,
  task: Task,
  answer: 'accept' | 'later' | 'reopen',
): void {
  const key = routeKey(profile);
  const entry = (path.decisions[key] ??= {});
  const history = completedHistory(path);

  if (answer === 'reopen') {
    entry.later = undefined;
    entry.laterAtCount = undefined;
    return;
  }

  const { offer } = editorPath(profile, task, path);
  if (!offer) return;

  if (answer === 'accept') {
    entry.level = offer.level;
    entry.handledTask = task;
    entry.promotedTask = undefined;
    entry.acceptedAtCount = history.length;
    entry.later = undefined;
    entry.laterAtCount = undefined;
  } else if (answer === 'later') {
    entry.later = task;
    entry.laterAtCount = history.length;
  }
}
