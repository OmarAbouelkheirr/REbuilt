/**
 * Client for the ai-server `/api/settler-line` endpoint with strict timeout (<= 1.5s),
 * template-term validation, and immediate offline fallback.
 * Text-only, never blocks the simulation.
 */
import type { VoiceLocale, VoiceSpeaker } from '../content/campVoices';
import { resolveAssistantWsUrl } from './assistantBridge';

export interface SettlerLineTerms {
  buildingName: { ar: string; en: string };
  sensorName: { ar: string; en: string };
  buildingTerms: string[];
  sensorTerms: string[];
}

export const SETTLER_LINE_TERMS: Record<string, SettlerLineTerms> = {
  'lamp-night': {
    buildingName: { ar: 'الكشاف', en: 'Floodlight' },
    sensorName: { ar: 'الليل', en: 'night' },
    buildingTerms: ['كشاف', 'الكشاف', 'نور', 'النور', 'lamp', 'floodlight', 'light'],
    sensorTerms: ['ليل', 'الليل', 'ضلمة', 'الضلمة', 'is_night', 'night', 'dark'],
  },
  'lamp-battery': {
    buildingName: { ar: 'الكشاف', en: 'Floodlight' },
    sensorName: { ar: 'البطارية', en: 'battery' },
    buildingTerms: ['كشاف', 'الكشاف', 'نور', 'النور', 'lamp', 'floodlight', 'light'],
    sensorTerms: ['بطارية', 'البطارية', 'battery', 'battery_percent', '%'],
  },
  'farm-night-light': {
    buildingName: { ar: 'المزرعة', en: 'Hydro Farm' },
    sensorName: { ar: 'الليل', en: 'night' },
    buildingTerms: ['مزرعة', 'المزرعة', 'زرع', 'الزرع', 'farm', 'crop'],
    sensorTerms: ['ليل', 'الليل', 'ضلمة', 'الضلمة', 'نور', 'كشاف', 'is_night', 'night', 'dark', 'light'],
  },
  'workshop-materials': {
    buildingName: { ar: 'الورشة', en: 'Workshop' },
    sensorName: { ar: 'الخامات', en: 'materials' },
    buildingTerms: ['ورشة', 'الورشة', 'workshop'],
    sensorTerms: ['خامات', 'الخامات', 'مواد', 'materials'],
  },
  'farm-route': {
    buildingName: { ar: 'المزرعة', en: 'Hydro Farm' },
    sensorName: { ar: 'الأكل', en: 'supplies' },
    buildingTerms: ['مزرعة', 'المزرعة', 'مخزن', 'المخزن', 'farm', 'warehouse'],
    sensorTerms: ['أكل', 'الأكل', 'طعام', 'hub', 'supplies', 'food'],
  },
  'trip-counter': {
    buildingName: { ar: 'العربية', en: 'Cart' },
    sensorName: { ar: 'الرحلات', en: 'trips' },
    buildingTerms: ['عربية', 'العربية', 'cart', 'rover'],
    sensorTerms: ['رحلة', 'رحلات', 'الرحلات', 'عدّ', 'trip', 'trips', 'count', 'deliver'],
  },
};

const SENTENCE_SPLIT_RE = /[.!?؟\n]+/;
const CODE_FENCE_RE = /```|`[^`\n]{12,}`/;
export const SETTLER_LINE_MAX_CHARS = 320;
export const SETTLER_LINE_MAX_SENTENCES = 2;
export const SETTLER_LINE_TIMEOUT_MS = 1500;

export function countSentences(text: string): number {
  return text
    .split(SENTENCE_SPLIT_RE)
    .map((s) => s.trim())
    .filter(Boolean).length;
}

export function validateSettlerLine(
  text: string,
  buildingTerms: readonly string[],
  sensorTerms: readonly string[],
  maxSentences = SETTLER_LINE_MAX_SENTENCES,
): { ok: boolean; reason: string } {
  const cleaned = text.trim();
  if (!cleaned) return { ok: false, reason: 'empty' };
  if (CODE_FENCE_RE.test(cleaned)) return { ok: false, reason: 'contains_code' };
  if (cleaned.length > SETTLER_LINE_MAX_CHARS) return { ok: false, reason: 'too_long_chars' };
  if (countSentences(cleaned) > maxSentences) return { ok: false, reason: 'too_many_sentences' };

  const low = cleaned.toLowerCase();
  const hasBuilding = buildingTerms.some((t) => t.trim() && low.includes(t.trim().toLowerCase()));
  if (!hasBuilding) return { ok: false, reason: 'missing_building_term' };
  const hasSensor = sensorTerms.some((t) => t.trim() && low.includes(t.trim().toLowerCase()));
  if (!hasSensor) return { ok: false, reason: 'missing_sensor_term' };
  return { ok: true, reason: 'ok' };
}

export function resolveAssistantHttpBase(wsUrl?: string): string {
  const url = wsUrl ?? resolveAssistantWsUrl();
  try {
    const parsed = new URL(url);
    const proto = parsed.protocol === 'wss:' ? 'https:' : 'http:';
    return `${proto}//${parsed.host}`;
  } catch {
    return 'http://127.0.0.1:8787';
  }
}

export interface SettlerLineParams {
  templateId: string;
  speaker: VoiceSpeaker;
  ageBand?: string | null;
  locale: VoiceLocale;
  problemHint?: string;
  fallbackText: string;
}

export interface SettlerLineResult {
  text: string;
  source: 'llm' | 'fallback';
  validationOk: boolean;
  reason: string;
  latencyMs: number;
}

export async function requestSettlerLine(
  params: SettlerLineParams,
  opts: {
    fetchImpl?: typeof fetch;
    baseUrl?: string;
    timeoutMs?: number;
  } = {},
): Promise<SettlerLineResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const elapsed = () =>
    Math.max(0, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started));
  const fallback = (reason: string, validationOk = false): SettlerLineResult => ({
    text: params.fallbackText,
    source: 'fallback',
    validationOk,
    reason,
    latencyMs: elapsed(),
  });

  const terms = SETTLER_LINE_TERMS[params.templateId];
  if (!terms) return fallback('unknown_template');

  const fetchFn = opts.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchFn) return fallback('no_fetch');

  const timeoutMs = Math.min(SETTLER_LINE_TIMEOUT_MS, opts.timeoutMs ?? SETTLER_LINE_TIMEOUT_MS);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const base = opts.baseUrl ?? resolveAssistantHttpBase();
    const res = await fetchFn(`${base}/api/settler-line`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        template_id: params.templateId,
        speaker: params.speaker,
        age_band: params.ageBand ?? null,
        locale: params.locale,
        building_name: terms.buildingName[params.locale],
        sensor_name: terms.sensorName[params.locale],
        building_terms: terms.buildingTerms,
        sensor_terms: terms.sensorTerms,
        problem_hint: params.problemHint ?? '',
      }),
    });
    if (!res.ok) return fallback(`http_${res.status}`);
    const data = (await res.json()) as { text?: string; valid?: boolean; reason?: string };
    const candidate = typeof data.text === 'string' ? data.text.trim() : '';
    if (data.valid === false) return fallback(data.reason ?? 'server_rejected');
    const check = validateSettlerLine(candidate, terms.buildingTerms, terms.sensorTerms);
    if (!check.ok) return fallback(check.reason);
    return {
      text: candidate,
      source: 'llm',
      validationOk: true,
      reason: 'ok',
      latencyMs: elapsed(),
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return fallback(isAbort ? 'timeout' : 'offline');
  } finally {
    clearTimeout(timer);
  }
}
