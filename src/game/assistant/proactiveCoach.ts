/**
 * Local proactive decisions. New voiced reactions use Live only for playback.
 *
 * Watches code runs, repeated errors, unchanged re-runs, and idle pauses inside
 * active coding lessons. Surfaces a single non-blocking HUB nudge with strict
 * anti-annoyance guards (per-objective dismissal, per-reason dedup, cooldown).
 */

import { consistentlyIndependent, objectiveSpec, type LearningPath } from '../learningPath';

export type ProactiveReason =
  | 'achievement'
  | 'off_course'
  | 'familiar_error'
  | 'repeated_error'
  | 'unchanged_failed_run'
  | 'no_progress_runs'
  | 'idle_in_lesson';

export interface ProactiveNudge {
  id: string;
  reason: ProactiveReason;
  objectiveKey: string;
  messageEn: string;
  messageAr: string;
  promptEn: string;
  promptAr: string;
  line?: number;
  mood?: 'celebrate' | 'playful' | 'concern' | 'encourage' | 'explain';
  targetKey?: string;
}

export interface ProgramRunObservation {
  objectiveKey: string | null;
  owner: string;
  source: string;
  errorKey: string | null;
  errorLine?: number | null;
  assistantOpen?: boolean;
  now?: number;
}

export interface IdleCheckInput {
  objectiveKey: string | null;
  inCodeLesson: boolean;
  hasOpenEditor: boolean;
  assistantOpen: boolean;
  now?: number;
}

export interface ProactiveCoachOptions {
  cooldownMs?: number;
  idleMs?: number;
  repeatedErrorThreshold?: number;
  unchangedRunThreshold?: number;
  noProgressRunThreshold?: number;
}

export const DEFAULT_COOLDOWN_MS = 120_000;
export const DEFAULT_IDLE_MS = 75_000;
export const DEFAULT_REPEATED_ERROR_THRESHOLD = 3;
export const DEFAULT_UNCHANGED_RUN_THRESHOLD = 2;
export const DEFAULT_NO_PROGRESS_RUN_THRESHOLD = 3;

export class ProactiveCoach {
  private readonly cooldownMs: number;
  private readonly idleMs: number;
  private readonly repeatedErrorThreshold: number;
  private readonly unchangedRunThreshold: number;
  private readonly noProgressRunThreshold: number;

  private activeNudge: ProactiveNudge | null = null;
  private currentObjective: string | null = null;
  private lastActivityAt = 0;
  private lastNudgeAt = -Infinity;

  private lastSource = '';
  private lastHadError = false;
  private unchangedFailedRuns = 0;
  private lastErrorKey: string | null = null;
  private sameErrorStreak = 0;
  private cleanRunsOnObjective = 0;

  private dismissedObjectives = new Set<string>();
  private shownReasons = new Set<string>();
  private listeners = new Set<() => void>();
  private seq = 0;
  private independent = false;
  private lastCompleted = '';
  private journey: { key: string; distance: number; since: number } | null = null;
  private previousErrors = new Map<string, string>();
  private pendingPraise: { task: string; at: number } | null = null;

  startSession(path: LearningPath): void {
    this.reset();
    this.lastCompleted = path.history?.at(-1) ?? '';
    this.independent = consistentlyIndependent(path);
  }

  observeWorld(path: LearningPath, objective: string | null, blocked: boolean,
    destination: { key: string; distance: number } | null, now = Date.now()): void {
    const task = path.history?.at(-1) ?? '';
    if (task !== this.lastCompleted) {
      this.lastCompleted = task;
      this.independent = consistentlyIndependent(path);
      this.pendingPraise = task ? { task, at: now } : null;
    }
    if (objective !== this.currentObjective) {
      this.journey = null;
      this.syncObjective(objective, now);
    }
    if (blocked) {
      this.journey = null;
      this.lastActivityAt = now;
      return;
    }
    if (this.pendingPraise) {
      const { task: id, at } = this.pendingPraise;
      this.pendingPraise = null;
      const row = path.evidence[id];
      if (now - at < 30000 && row?.completed && row.runs > 0 && this.canShow(id, 'achievement', false, now)) {
        const reusedLoop = row.reused && objectiveSpec(id)?.reuses === 'loop';
        const first = row.runs === 1 && row.errors === 0;
        this.trigger({
          reason: 'achievement', objectiveKey: id, promptEn: '', promptAr: '',
          mood: first ? 'playful' : 'celebrate',
          messageEn: row.runs > 1 ? `You stuck with it for ${row.runs} runs. You did it!`
            : reusedLoop ? 'You put that loop to work again. Nice thinking!' : first ? 'First run and it worked! High five!' : 'You got it working. Nice job!',
          messageAr: row.runs > 1 ? `نجحت في المحاولة رقم ${row.runs}! عاش على إصرارك!`
            : reusedLoop ? 'استخدمت التكرار تاني في مكانه. حلوة دي!' : first ? 'من أول محاولة؟ كفّك!' : 'اشتغلت! عاش عليك!',
        }, now);
        return;
      }
    }
    if (this.activeNudge?.reason === 'off_course' &&
        (this.activeNudge.targetKey !== destination?.key || (destination?.distance ?? 0) < 8)) {
      this.markChatUsed(now);
    }
    if (!objective || !destination) {
      this.journey = null;
      return;
    }
    const { key, distance } = destination;
    if (!this.journey || this.journey.key !== key || distance < this.journey.distance) {
      this.journey = { key, distance, since: now };
    }
    const away = distance - this.journey.distance;
    if (away < 4) this.journey.since = now;
    if (distance >= 14 && away >= 9 && now - this.journey.since >= 15000 &&
      this.canShow(objective, 'off_course', false, now)) {
      this.trigger({
        objectiveKey: objective, targetKey: key, reason: 'off_course', mood: 'concern',
        messageEn: 'Your target is back the other way. Want me to point it out?',
        messageAr: 'إحنا بنبعد عن الهدف شوية. أوريك مكانه؟', promptAr: '', promptEn: '',
      }, now);
    }
  }

  constructor(options: ProactiveCoachOptions = {}) {
    this.cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    this.idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
    this.repeatedErrorThreshold = options.repeatedErrorThreshold ?? DEFAULT_REPEATED_ERROR_THRESHOLD;
    this.unchangedRunThreshold = options.unchangedRunThreshold ?? DEFAULT_UNCHANGED_RUN_THRESHOLD;
    this.noProgressRunThreshold = options.noProgressRunThreshold ?? DEFAULT_NO_PROGRESS_RUN_THRESHOLD;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): ProactiveNudge | null => this.activeNudge;

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private resetObjectiveCounters(objectiveKey: string | null, now: number): void {
    this.currentObjective = objectiveKey;
    this.lastActivityAt = now;
    this.lastSource = '';
    this.lastHadError = false;
    this.unchangedFailedRuns = 0;
    this.lastErrorKey = null;
    this.sameErrorStreak = 0;
    this.cleanRunsOnObjective = 0;
  }

  syncObjective(objectiveKey: string | null, now = Date.now()): void {
    if (objectiveKey === this.currentObjective) {
      if (this.lastActivityAt === 0) this.lastActivityAt = now;
      return;
    }
    this.resetObjectiveCounters(objectiveKey, now);
    if (this.activeNudge !== null) {
      this.activeNudge = null;
      this.emit();
    }
  }

  markChatUsed(now = Date.now()): void {
    this.lastActivityAt = now;
    if (this.activeNudge !== null) {
      this.activeNudge = null;
      this.emit();
    }
  }

  noteEditorActivity(now = Date.now()): void {
    this.lastActivityAt = now;
  }

  dismiss(): void {
    if (this.activeNudge === null) return;
    this.dismissedObjectives.add(this.activeNudge.objectiveKey);
    this.activeNudge = null;
    this.emit();
  }

  accept(): ProactiveNudge | null {
    const nudge = this.activeNudge;
    if (nudge === null) return null;
    this.activeNudge = null;
    this.lastActivityAt = Date.now();
    this.emit();
    return nudge;
  }

  reset(): void {
    this.independent = false;
    this.lastCompleted = '';
    this.journey = this.pendingPraise = null;
    this.previousErrors.clear();
    this.activeNudge = null;
    this.currentObjective = null;
    this.lastActivityAt = 0;
    this.lastNudgeAt = -Infinity;
    this.lastSource = '';
    this.lastHadError = false;
    this.unchangedFailedRuns = 0;
    this.lastErrorKey = null;
    this.sameErrorStreak = 0;
    this.cleanRunsOnObjective = 0;
    this.dismissedObjectives.clear();
    this.shownReasons.clear();
    this.emit();
  }

  private canShow(objectiveKey: string, reason: ProactiveReason, assistantOpen: boolean, now: number): boolean {
    if (assistantOpen) return false;
    if (this.activeNudge !== null) return false;
    if (this.dismissedObjectives.has(objectiveKey)) return false;
    if (this.shownReasons.has(`${objectiveKey}:${reason}`)) return false;
    if (now - this.lastNudgeAt < this.cooldownMs * (this.independent ? 2 : 1)) return false;
    return true;
  }

  private trigger(nudge: Omit<ProactiveNudge, 'id'>, now: number): ProactiveNudge {
    const full: ProactiveNudge = { ...nudge, id: `nudge-${++this.seq}` };
    this.activeNudge = full;
    this.lastNudgeAt = now;
    this.shownReasons.add(`${nudge.objectiveKey}:${nudge.reason}`);
    this.emit();
    return full;
  }

  recordProgramRun(obs: ProgramRunObservation): ProactiveNudge | null {
    const now = obs.now ?? Date.now();
    const objectiveKey = obs.objectiveKey;
    this.syncObjective(objectiveKey, now);
    this.lastActivityAt = now;

    if (!objectiveKey) return null;

    const normalizedSource = obs.source.trim();
    const assistantOpen = Boolean(obs.assistantOpen);

    if (obs.errorKey) {
      const signature = obs.owner + ':' + obs.errorKey.replace(/^\d+:/, '').trim();
      const previous = this.previousErrors.get(signature);
      if (!previous) this.previousErrors.set(signature, objectiveKey);
      this.cleanRunsOnObjective = 0;
      if (this.lastHadError && normalizedSource === this.lastSource) {
        this.unchangedFailedRuns += 1;
      } else {
        this.unchangedFailedRuns = 1;
      }
      if (obs.errorKey === this.lastErrorKey) {
        this.sameErrorStreak += 1;
      } else {
        this.lastErrorKey = obs.errorKey;
        this.sameErrorStreak = 1;
      }
      this.lastSource = normalizedSource;
      this.lastHadError = true;

      const line = obs.errorLine ?? undefined;
      if (previous && previous !== objectiveKey && this.sameErrorStreak >= 2 &&
        this.canShow(objectiveKey, 'familiar_error', assistantOpen, now)) {
        this.previousErrors.set(signature, objectiveKey);
        return this.trigger({
          objectiveKey, line, reason: 'familiar_error', mood: 'encourage',
          messageAr: 'قابلنا نفس رسالة الخطأ قبل كده. نراجعها سوا؟',
          messageEn: 'We saw this error on an earlier step. Want to check it together?',
          promptAr: 'ساعدني أفهم رسالة الخطأ الحالية.', promptEn: 'Help me understand the current error.',
        }, now);
      }
      if (
        this.unchangedFailedRuns >= this.unchangedRunThreshold &&
        this.canShow(objectiveKey, 'unchanged_failed_run', assistantOpen, now)
      ) {
        const lineNoteEn = line ? ` on line ${line}` : '';
        const lineNoteAr = line ? ` في سطر ${line}` : '';
        return this.trigger(
          {
            reason: 'unchanged_failed_run',
            objectiveKey,
            line,
            messageEn: `Your code hasn't changed since the last run—want a hint on where to edit${lineNoteEn}?`,
            messageAr: `الكود لسه متغيّرش من آخر مرة—تحب تلميح تبدأ تعدّل منين${lineNoteAr}؟`,
            promptEn: line
              ? `I keep getting an error on line ${line} in ${obs.owner} and I'm not sure what to change.`
              : `My code in ${obs.owner} has an error and I'm not sure what to change.`,
            promptAr: line
              ? `عندي غلط في سطر ${line} في ${obs.owner} ومش عارف أعدّل إيه بالظبط.`
              : `الكود في ${obs.owner} فيه غلط ومش عارف أعدّل إيه بالظبط.`,
          },
          now,
        );
      }

      if (
        this.sameErrorStreak >= this.repeatedErrorThreshold &&
        this.canShow(objectiveKey, 'repeated_error', assistantOpen, now)
      ) {
        const lineNoteEn = line ? ` on line ${line}` : '';
        const lineNoteAr = line ? ` في سطر ${line}` : '';
        return this.trigger(
          {
            reason: 'repeated_error',
            objectiveKey,
            line,
            messageEn: `I noticed the same error${lineNoteEn} came up a few times—want to look at it together?`,
            messageAr: `لاحظت إن نفس الغلطة${lineNoteAr} اتكررت كذا مرة—تحب نبص عليها سوا؟`,
            promptEn: line
              ? `The same error keeps happening on line ${line} in ${obs.owner}. Can you help me spot why?`
              : `The same error keeps happening in ${obs.owner}. Can you help me spot why?`,
            promptAr: line
              ? `نفس الغلطة بتتكرر في سطر ${line} في ${obs.owner}، ممكن تساعدني أفهم ليه؟`
              : `نفس الغلطة بتتكرر في ${obs.owner}، ممكن تساعدني أفهم ليه؟`,
          },
          now,
        );
      }

      return null;
    }

    // Code ran without syntax/compile errors.
    this.lastHadError = false;
    this.unchangedFailedRuns = 0;
    this.lastErrorKey = null;
    this.sameErrorStreak = 0;
    this.lastSource = normalizedSource;
    this.cleanRunsOnObjective += 1;

    if (
      this.cleanRunsOnObjective >= this.noProgressRunThreshold &&
      this.canShow(objectiveKey, 'no_progress_runs', assistantOpen, now)
    ) {
      return this.trigger(
        {
          reason: 'no_progress_runs',
          objectiveKey,
          messageEn: `Your code runs, but the goal isn't done yet—want to check what's missing?`,
          messageAr: `الكود بيشتغل بس المهمة لسه مخلصتش—تحب نراجع سوا إيه اللي ناقص؟`,
          promptEn: `My code in ${obs.owner} runs without errors, but I haven't finished the objective yet. What am I missing?`,
          promptAr: `الكود في ${obs.owner} بيشتغل من غير أخطاء بس المهمة لسه مخلصتش، إيه اللي ناقص؟`,
        },
        now,
      );
    }

    return null;
  }

  checkIdle(input: IdleCheckInput): ProactiveNudge | null {
    const now = input.now ?? Date.now();
    this.syncObjective(input.objectiveKey, now);

    if (!input.objectiveKey || !input.inCodeLesson || !input.hasOpenEditor) {
      return null;
    }
    if (input.assistantOpen) {
      this.lastActivityAt = now;
      return null;
    }
    if (now - this.lastActivityAt < this.idleMs * (this.independent ? 2 : 1)) {
      return null;
    }
    if (!this.canShow(input.objectiveKey, 'idle_in_lesson', false, now)) {
      return null;
    }

    return this.trigger(
      {
        reason: 'idle_in_lesson',
        objectiveKey: input.objectiveKey,
        messageEn: `Need a quick hint to get started on this step?`,
        messageAr: `محتاج تلميح صغير عشان تبدأ في الخطوة دي؟`,
        promptEn: `I'm stuck on this step—can you give me a small hint to get started?`,
        promptAr: `أنا واقف في الخطوة دي ومحتاج تلميح صغير أبدأ بيه.`,
      },
      now,
    );
  }
}

let singleton: ProactiveCoach | null = null;

export function getProactiveCoach(): ProactiveCoach {
  if (!singleton) {
    singleton = new ProactiveCoach();
  }
  return singleton;
}
