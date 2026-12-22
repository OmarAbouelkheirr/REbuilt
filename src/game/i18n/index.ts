import { useSyncExternalStore } from 'react';
import type { AgeBand } from '../assistant/profile';
import { ageToneKey, getAgeBand, useAgeBand } from './ageTone';
import { localizeArabicCodeProse } from './arabicProse';
import { fixBidi } from './bidi';
import { isArabicCode, useCodeLanguage } from './codeLang';
import { arEG } from './locales/ar-EG';
import { en } from './locales/en';
import {
  LOCALE_OPTIONS,
  type Locale,
  type LocaleOption,
  type PluralCategory,
  type PluralEntry,
  type TranslationDict,
  type TranslationValue,
  type TranslationVars,
} from './types';

export type { Locale, LocaleOption, PluralCategory, PluralEntry, TranslationDict, TranslationValue, TranslationVars };
export { LOCALE_OPTIONS };
export {
  AGE_BANDS,
  ageToneKey,
  getAgeBand,
  isValidAgeBand,
  setAgeBand,
  subscribeAgeBand,
  useAgeBand,
} from './ageTone';
export {
  displayCode,
  displayInlineCode,
  displayPlace,
  displayQuotedText,
  getCodeLanguage,
  getEffectiveCodeLanguage,
  isArabicCode,
  isValidCodeLanguage,
  setCodeLanguage,
  subscribeCodeLanguage,
  useCodeLanguage,
  type CodeLanguage,
} from './codeLang';

const DICTS: Record<Locale, TranslationDict> = {
  en,
  'ar-EG': arEG,
};

let currentLocale: Locale = 'en';
const listeners = new Set<() => void>();
const pluralRulesCache = new Map<string, Intl.PluralRules>();

export function isValidLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'ar-EG';
}

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  if (!isValidLocale(locale) || locale === currentLocale) return;
  currentLocale = locale;
  for (const listener of listeners) listener();
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLocaleOption(locale: Locale = currentLocale): LocaleOption {
  return LOCALE_OPTIONS.find((opt) => opt.code === locale) ?? LOCALE_OPTIONS[0];
}

export function isRtl(locale: Locale = currentLocale): boolean {
  return getLocaleOption(locale).dir === 'rtl';
}

export function registerTranslations(locale: Locale, entries: TranslationDict): void {
  Object.assign(DICTS[locale], entries);
}

function getPluralRules(locale: Locale): Intl.PluralRules {
  let pr = pluralRulesCache.get(locale);
  if (!pr) {
    pr = new Intl.PluralRules(locale === 'ar-EG' ? 'ar-EG' : locale);
    pluralRulesCache.set(locale, pr);
  }
  return pr;
}

function interpolate(template: string, vars?: TranslationVars): string {
  const text = fillVars(template, vars);
  if (currentLocale === 'en') return text;
  const localized = isArabicCode() ? localizeArabicCodeProse(text) : text;
  return fixBidi(localized);
}

function fillVars(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    const val = vars[name];
    return val === undefined || val === null ? match : String(val);
  });
}

function lookupRaw(key: string, locale: Locale): TranslationValue | undefined {
  const active = DICTS[locale];
  if (active && Object.prototype.hasOwnProperty.call(active, key)) {
    return active[key];
  }
  if (locale !== 'en') {
    const fallbackDict = DICTS.en;
    if (fallbackDict && Object.prototype.hasOwnProperty.call(fallbackDict, key)) {
      return fallbackDict[key];
    }
  }
  return undefined;
}

export function hasTranslation(key: string, locale: Locale = currentLocale): boolean {
  const dict = DICTS[locale];
  return Boolean(dict && Object.prototype.hasOwnProperty.call(dict, key));
}

/**
 * Translates `key`. When the caller passes `fallback`, it is the English text that lives in the
 * game's own code, so it always wins over the `en` dictionary: localization never rewords English.
 */
export function t(key: string, vars?: TranslationVars, fallback?: string): string {
  if (fallback !== undefined && (currentLocale === 'en' || !Object.prototype.hasOwnProperty.call(DICTS[currentLocale], key)))
    return interpolate(fallback, vars);
  const raw = lookupRaw(key, currentLocale);
  if (typeof raw === 'string') return interpolate(raw, vars);
  if (raw && typeof raw === 'object') return interpolate(raw.other, vars);
  return interpolate(fallback ?? key, vars);
}

/**
 * Age-adapted translation lookup. When an age band is active (either passed explicitly
 * or from the learner profile), checks `${key}@${band}` in the active locale first
 * (for both English and Arabic), falling back to standard `t(key, vars, fallback)`.
 */
export function tAge(
  key: string,
  vars?: TranslationVars,
  fallback?: string,
  ageBand?: AgeBand | null,
): string {
  const band = ageBand === undefined ? getAgeBand() : ageBand;
  if (band) {
    const agedKey = ageToneKey(key, band);
    const active = DICTS[currentLocale];
    if (active && Object.prototype.hasOwnProperty.call(active, agedKey)) {
      const raw = active[agedKey];
      if (typeof raw === 'string') return interpolate(raw, vars);
      if (raw && typeof raw === 'object') return interpolate(raw.other, vars);
    }
  }
  return t(key, vars, fallback);
}

export function tp(key: string, count: number, vars?: TranslationVars): string {
  const mergedVars: TranslationVars = { ...vars, count };
  const activeDict = DICTS[currentLocale];
  let entry = activeDict && Object.prototype.hasOwnProperty.call(activeDict, key) ? activeDict[key] : undefined;
  let effectiveLocale: Locale = currentLocale;

  if (!entry && currentLocale !== 'en') {
    entry = DICTS.en[key];
    effectiveLocale = 'en';
  }

  if (typeof entry === 'string') return interpolate(entry, mergedVars);
  if (entry && typeof entry === 'object') {
    const category = getPluralRules(effectiveLocale).select(Math.abs(count)) as PluralCategory;
    const template =
      (count === 0 && entry.zero) ||
      (count === 1 && entry.one) ||
      (count === 2 && entry.two) ||
      entry[category] ||
      entry.other;
    return interpolate(template, mergedVars);
  }
  return interpolate(key, mergedVars);
}

export function tc(key: string, context: string, vars?: TranslationVars, fallback?: string): string {
  const contextualKey = `${key}.${context}`;
  const contextual = lookupRaw(contextualKey, currentLocale);
  if (contextual !== undefined) {
    return t(contextualKey, vars, fallback);
  }
  return t(key, vars, fallback);
}

/**
 * Resolves nested translation key pairs in vars (e.g. `{ label: 'Hydro Farm', labelKey: 'building.farm.label' }`)
 * so simulation code can stay locale-free while UI renders localized variable values.
 */
export function resolveI18nVars(vars?: TranslationVars): TranslationVars | undefined {
  if (!vars) return undefined;
  let resolved: TranslationVars | null = null;
  for (const [k, v] of Object.entries(vars)) {
    if (k.endsWith('Key') && k.length > 3 && typeof v === 'string') {
      const targetKey = k.slice(0, -3);
      const fallbackVal = vars[targetKey];
      if (!resolved) resolved = { ...vars };
      resolved[targetKey] = t(v, undefined, fallbackVal !== undefined && fallbackVal !== null ? String(fallbackVal) : undefined);
    }
  }
  return resolved ?? vars;
}

/** Translates a simulation-produced message when a key is present, falling back to its English text. */
export function translateMessage(text: string, key?: string, vars?: TranslationVars): string {
  if (!key) return text;
  return tAge(key, resolveI18nVars(vars), text);
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  const intlLocale = currentLocale === 'en' ? 'en-US' : `${currentLocale}-u-nu-latn`;
  return new Intl.NumberFormat(intlLocale, options).format(value);
}

export function formatPercent(fractionOrPct: number, isFraction = true): string {
  const pct = isFraction ? Math.round(fractionOrPct * 100) : Math.round(fractionOrPct);
  return `${formatNumber(pct)}%`;
}

export function useLocale(): Locale {
  useCodeLanguage();
  useAgeBand();
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}

export function useI18n() {
  const locale = useLocale();
  const codeLanguage = useCodeLanguage();
  const ageBand = useAgeBand();
  const option = getLocaleOption(locale);
  return {
    locale,
    codeLanguage,
    ageBand,
    dir: option.dir,
    isRtl: option.dir === 'rtl',
    t,
    tAge,
    tp,
    tc,
    formatNumber,
    formatPercent,
  };
}
