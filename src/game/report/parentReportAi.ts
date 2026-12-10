/**
 * Optional HUB paragraph. A short timeout, a local cache, and a quiet fallback when the server is down.
 * The request body is the structured summary only.
 */
import { getOrCreatePlayerId } from '../assistant/profile';
import { assistantEnabled, resolveAssistantWsUrl } from '../assistant/assistantBridge';
import type { LearningJournal } from './learningJournal';
import { loadLearningJournal } from './learningJournal';

export interface AiParentReport {
  paragraph_ar: string;
  recurring_mistakes: string[];
  understood_concepts: string[];
}

const CACHE_KEY = 'reboot-parent-report-ai-v1';
const TIMEOUT_MS = 4000;

export interface ParentReportSummary {
  play_seconds: number;
  progress: string;
  skills: Array<{ id: string; level: string }>;
  hints_by_chapter: Array<{ id: string; hints: number }>;
  fixed_solo: number;
  fixed_with_hub: number;
  top_mistake: string | null;
  attempts_max: number;
  understood_locally: string[];
}

interface CacheEntry {
  hash: string;
  result: AiParentReport;
}

function endpoint(): string {
  try {
    const url = new URL(resolveAssistantWsUrl());
    url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
    url.pathname = '/api/parent-report';
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return 'http://127.0.0.1:8787/api/parent-report';
  }
}

export function reportStateHash(summary: ParentReportSummary): string {
  const payload = JSON.stringify(summary);
  let hash = 5381;
  for (let i = 0; i < payload.length; i += 1) hash = (hash * 33) ^ payload.charCodeAt(i);
  return (hash >>> 0).toString(16);
}

function readCache(): CacheEntry | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!parsed || typeof parsed.hash !== 'string' || !parsed.result) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(entry: CacheEntry): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // cache is optional
  }
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string').slice(0, 10);
}

export function summaryFromJournal(
  journal: LearningJournal,
  extra: Omit<ParentReportSummary, 'play_seconds' | 'fixed_solo' | 'fixed_with_hub' | 'understood_locally'>,
): ParentReportSummary {
  const understood = Object.entries(journal.conceptUsage)
    .filter(([, row]) => row.learnedAt || row.usedInChapters.length > 0)
    .map(([id]) => id);
  return {
    play_seconds: journal.totalPlaySeconds,
    fixed_solo: journal.errorStats.fixedSolo,
    fixed_with_hub: journal.errorStats.fixedWithHub,
    understood_locally: understood,
    ...extra,
  };
}

/**
 * Returns a cached or freshly fetched paragraph. Null means "use the offline template"
 * and is the expected result when the server is off.
 */
export async function loadOptionalAiParagraph(summary: ParentReportSummary): Promise<AiParentReport | null> {
  if (!assistantEnabled()) return null;
  const hash = reportStateHash(summary);
  const cached = readCache();
  if (cached && cached.hash === hash) return cached.result;
  const playerId = getOrCreatePlayerId();
  try {
    const response = await fetch(endpoint(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ player_id: playerId, summary }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Partial<AiParentReport>;
    const result: AiParentReport = {
      paragraph_ar: typeof body.paragraph_ar === 'string' ? body.paragraph_ar : '',
      recurring_mistakes: asStringList(body.recurring_mistakes),
      understood_concepts: asStringList(body.understood_concepts),
    };
    writeCache({ hash, result });
    return result;
  } catch {
    return null;
  }
}

/** Helper for the modal: builds the summary from the live journal plus the lines already on the page. */
export function loadJournalForReport(): LearningJournal {
  return loadLearningJournal();
}
