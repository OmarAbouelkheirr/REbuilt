/**
 * Pure parent-report assembly. No React and no Three.js.
 * Chat text is never read or stored here.
 */
import { parseProgram } from '../../script';
import type { LearnerProfile } from '../assistant/profile';
import { sanitizePlayerName } from '../assistant/profile';
import { summarizePlayerProgress } from '../assistant/summarize';
import { loadVault, type VaultScript } from '../content/scriptVault';
import { MISSIONS, type CampaignDirector } from '../content/missions';
import type { GameWorld } from '../sim/world';
import type { Program } from '../sim/types';
import {
  activityForMistakes,
  buildLocalArabicSummary,
  explainCodeLineAr,
  nextStepAr,
  reportAudienceForAge,
  reportLabelsForAudience,
  SKILLS,
  type ReportAudience,
  type ReportLabels,
  type SkillLevel,
} from './arabicContent';
import {
  ERROR_CATEGORIES,
  type ErrorCategory,
  type LearningJournal,
} from './learningJournal';

export interface SkillRow {
  id: string;
  titleAr: string;
  detailAr: string;
  level: SkillLevel;
  badge: '⚪' | '🟡' | '🟢';
}

export interface ProudCode {
  name: string;
  source: string;
  explanationAr: string[];
}

export interface HintBar {
  id: string;
  label: string;
  hints: number;
}

export interface AiParentNotes {
  paragraph_ar?: string;
  recurring_mistakes?: string[];
  understood_concepts?: string[];
}

export interface ParentReport {
  audience: ReportAudience;
  labels: ReportLabels;
  heroName: string;
  ageBandAr: string;
  playTimeAr: string;
  lastPlayedAr: string;
  progressAr: string;
  skills: SkillRow[];
  hintsByChapter: HintBar[];
  independenceAr: string;
  persistenceAr: string;
  perseveranceMarks: string[];
  confusionTitleAr: string;
  confusionAr: string;
  homeActivityAr: string;
  proud: ProudCode | null;
  hubParagraphAr: string;
  hubSource: 'ai' | 'local';
  nextStepAr: string;
  privacyAr: string;
}

const BADGE: Record<SkillLevel, SkillRow['badge']> = {
  upcoming: '⚪',
  learned: '🟡',
  independent: '🟢',
};

const AGE_AR: Record<string, string> = {
  under_10: 'أقل من 10 سنين',
  '10_13': 'من 10 لـ 13 سنة',
  '14_17': 'من 14 لـ 17 سنة',
  '18_plus': '18 سنة أو أكتر',
};

const PRIVACY_AR = 'مفيش أي محادثة متسجلة — التقرير ده محفوظ على جهازك بس.';

function missionIndex(id: string): number {
  return MISSIONS.findIndex((m) => m.id === id);
}

function completedMissionIds(director: CampaignDirector | null): Set<string> {
  if (!director) return new Set();
  if (director.s.phase === 'free') return new Set(MISSIONS.map((m) => m.id));
  return new Set(MISSIONS.slice(0, Math.max(0, director.s.missionIndex)).map((m) => m.id));
}

function skillLevel(
  skill: (typeof SKILLS)[number],
  world: GameWorld,
  journal: LearningJournal,
  completed: Set<string>,
): SkillLevel {
  const usage = journal.conceptUsage[skill.concept];
  const teachIndex = missionIndex(skill.teachMissionId);
  const usedLater = (usage?.usedInChapters ?? []).some((id) => missionIndex(id) > teachIndex);
  const flagGreen = (skill.independentFlags ?? []).some((flag) => world.flags.has(flag));
  if (usedLater || flagGreen) return 'independent';
  const learned =
    completed.has(skill.teachMissionId) ||
    Boolean(skill.usedFlag && world.flags.has(skill.usedFlag)) ||
    Boolean(usage?.learnedAt) ||
    (usage?.usedInChapters.includes(skill.teachMissionId) ?? false);
  return learned ? 'learned' : 'upcoming';
}

export function formatPlayTimeAr(totalSeconds: number): string {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return `${hours} ساعة و${mins} دقيقة`;
  if (hours > 0) return `${hours} ساعة`;
  if (mins > 0) return `${mins} دقيقة`;
  return 'أقل من دقيقة';
}

function formatLastPlayed(ts: number): string {
  if (!ts) return 'لسه ما اتسجلش';
  try {
    return new Date(ts).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

function progressAr(world: GameWorld, director: CampaignDirector | null, audience: ReportAudience): string {
  const summary = summarizePlayerProgress({ world, director });
  const total = MISSIONS.length;
  if (director?.s.phase === 'free') {
    return audience === 'parent'
      ? `خلّص الشباتر كلها (${total} من ${total})`
      : `خلّصت الشباتر كلها (${total} من ${total})`;
  }
  const number = director?.mission?.number ?? String(summary.chapter);
  return `الشابتر ${number} من ${total}`;
}

function topCategory(journal: LearningJournal): ErrorCategory | null {
  let best: ErrorCategory | null = null;
  let bestCount = 0;
  for (const cat of ERROR_CATEGORIES) {
    const count = journal.errorStats.byCategory[cat] ?? 0;
    if (count > bestCount) {
      best = cat;
      bestCount = count;
    }
  }
  return best;
}

function attemptStats(journal: LearningJournal): { max: number; avg: number } {
  const attempts = Object.values(journal.chapters)
    .map((c) => c.attemptsBeforePass)
    .filter((n) => n > 0);
  if (attempts.length === 0) return { max: 0, avg: 0 };
  const max = Math.max(...attempts);
  const avg = Math.round(attempts.reduce((sum, n) => sum + n, 0) / attempts.length);
  return { max, avg };
}

function persistenceAr(max: number, avg: number, audience: ReportAudience): string {
  if (audience !== 'parent') {
    if (max <= 0) return 'لسه المحاولات قليلة، ولما تشتغل على الكود هيتسجل هنا إزاي كملت لحد الحل.';
    if (max === 1) return 'وصلت للحل من محاولة واضحة، وكملت من غير ما تسيّب الخطوة.';
    return `جرّبت ${max} مرات قبل ما توصل للحل في أصعب شابتر، ومتوسط المحاولات ${avg}. وماستسلمتش.`;
  }
  if (max <= 0) return 'لسه المحاولات قليلة، ولما يشتغل على الكود هيتسجل هنا إنه كمّل لحد الحل.';
  if (max === 1) return 'وصل للحل من محاولة واضحة، وكمّل من غير ما يسيّب الخطوة.';
  return `جرّب ${max} مرات قبل ما يوصل للحل في أصعب شابتر، ومتوسط المحاولات ${avg}. وماستسلمش.`;
}

function hintBars(journal: LearningJournal): HintBar[] {
  const rows: HintBar[] = [];
  for (const mission of MISSIONS) {
    const chapter = journal.chapters[mission.id];
    if (!chapter) continue;
    rows.push({ id: mission.id, label: mission.number, hints: chapter.hintsUsed });
  }
  return rows;
}

interface ScriptCandidate {
  name: string;
  source: string;
  score: number;
}

function considerScript(
  best: ScriptCandidate | null,
  name: string,
  source: string,
  isTemplate?: boolean,
  readOnly?: boolean,
): ScriptCandidate | null {
  if (isTemplate || readOnly) return best;
  const lines = source.split('\n').filter((line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && !trimmed.startsWith('#');
  });
  if (lines.length < 2) return best;
  const concepts = parseProgram(source).program.concepts.size;
  const score = concepts * 10 + lines.length;
  if (!best || score > best.score) return { name, source, score };
  return best;
}

/** Picks the richest script the player wrote, skipping templates and read-only samples. */
export function pickProudScript(programs: Program[], vault: VaultScript[], buildingSources: Array<{ name: string; source: string }>): ProudCode | null {
  let best: ScriptCandidate | null = null;
  for (const program of programs) {
    best = considerScript(best, program.name, program.source, program.isTemplate, program.readOnly);
  }
  for (const script of vault) {
    best = considerScript(best, script.name, script.source, script.isTemplate, false);
  }
  for (const building of buildingSources) {
    best = considerScript(best, building.name, building.source, false, false);
  }
  if (!best) return null;
  const explanation = best.source
    .split('\n')
    .map((line) => ({ raw: line, text: explainCodeLineAr(line) }))
    .filter((line) => line.raw.trim().length > 0)
    .slice(0, 8)
    .map((line) => line.text);
  if (best.source.split('\n').filter((line) => line.trim()).length > 8) {
    explanation.push('وباقي السطور بتكمل نفس الفكرة.');
  }
  return { name: best.name, source: best.source, explanationAr: explanation };
}

function usableArabic(text: string | undefined): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!/[\u0600-\u06FF]/.test(trimmed)) return null;
  return trimmed;
}

export function buildParentReport(
  world: GameWorld,
  director: CampaignDirector | null,
  profile: LearnerProfile | null,
  journal: LearningJournal,
  aiResult?: AiParentNotes | null,
): ParentReport {
  const audience = reportAudienceForAge(profile?.age_band);
  const labels = reportLabelsForAudience(audience);
  const heroName = sanitizePlayerName(profile?.name) ?? 'البطل';
  const ageBandAr = (profile?.age_band && AGE_AR[profile.age_band]) || 'الفئة العمرية مش متحددة';
  const completed = completedMissionIds(director);
  const skills: SkillRow[] = SKILLS.map((skill) => {
    const level = skillLevel(skill, world, journal, completed);
    return {
      id: skill.id,
      titleAr: skill.titleAr,
      detailAr: skill.detailAr,
      level,
      badge: BADGE[level],
    };
  });
  const activity = activityForMistakes(topCategory(journal), aiResult?.recurring_mistakes ?? [], audience);
  const attempts = attemptStats(journal);
  const marks: string[] = [];
  if (world.flags.has('caught_runtime_error')) {
    marks.push(
      audience === 'parent'
        ? 'مسك الخطأ والماكينة لسه شغالة، وكمّل بخطة بديلة.'
        : 'مسكت الخطأ والماكينة لسه شغالة، وكملت بخطة بديلة.',
    );
  }
  if (world.flags.has('recovered_delivery')) marks.push('التوصيل خلّص بعد ما الخطة البديلة اشتغلت.');
  const playTime = formatPlayTimeAr(journal.totalPlaySeconds);
  const progress = progressAr(world, director, audience);
  const independentCount = skills.filter((s) => s.level === 'independent').length;
  const learnedCount = skills.filter((s) => s.level === 'learned').length;
  const localParagraph = buildLocalArabicSummary({
    heroName,
    playTimeAr: playTime,
    progressAr: progress,
    independentCount,
    learnedCount,
    fixedSolo: journal.errorStats.fixedSolo,
    fixedWithHub: journal.errorStats.fixedWithHub,
    maxAttempts: attempts.max,
    confuseAr: activity.confuseAr,
    audience,
  });
  const aiParagraph = usableArabic(aiResult?.paragraph_ar);
  const freePlay = director?.s.phase === 'free';
  const stepMission =
    director?.s.phase === 'active' || director?.s.phase === 'offer' || director?.s.phase === 'waiting'
      ? (director.mission?.id ?? null)
      : null;
  const buildingSources = world.buildings
    .filter((b) => (b.codeSource ?? '').trim().length > 0)
    .map((b) => ({ name: `${b.name} script`, source: b.codeSource ?? '' }));
  const independenceAr =
    audience === 'parent'
      ? `صلّح ${journal.errorStats.fixedSolo} أخطاء لوحده، و${journal.errorStats.fixedWithHub} بمساعدة HUB.`
      : `صلّحت ${journal.errorStats.fixedSolo} أخطاء لوحدك، و${journal.errorStats.fixedWithHub} بمساعدة HUB.`;

  return {
    audience,
    labels,
    heroName,
    ageBandAr,
    playTimeAr: playTime,
    lastPlayedAr: formatLastPlayed(journal.lastPlayedAt),
    progressAr: progress,
    skills,
    hintsByChapter: hintBars(journal),
    independenceAr,
    persistenceAr: persistenceAr(attempts.max, attempts.avg, audience),
    perseveranceMarks: marks,
    confusionTitleAr: activity.titleAr,
    confusionAr: activity.confuseAr,
    homeActivityAr: activity.activityAr,
    proud: pickProudScript(world.programs, loadVault(), buildingSources),
    hubParagraphAr: aiParagraph ?? localParagraph,
    hubSource: aiParagraph ? 'ai' : 'local',
    nextStepAr: nextStepAr(stepMission, Boolean(freePlay)),
    privacyAr: PRIVACY_AR,
  };
}
