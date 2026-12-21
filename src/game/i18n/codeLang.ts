/**
 * Single source of truth for the effective programming language (`'en' | 'ar'`)
 * and shared display helpers for rendering REBOOT Script in UI surfaces.
 */
import { useSyncExternalStore } from 'react';
import {
  toArabic,
  translateInlineCodeToArabic,
  translatePlaceToArabic,
  translateQuotedTextToArabic,
} from '../../script/arabic';
import { getLocale, subscribeLocale } from './index';

export type CodeLanguage = 'en' | 'ar';

let configuredCodeLanguage: CodeLanguage = 'en';
const codeLangListeners = new Set<() => void>();

export function isValidCodeLanguage(value: unknown): value is CodeLanguage {
  return value === 'en' || value === 'ar';
}

export function getCodeLanguage(): CodeLanguage {
  return configuredCodeLanguage;
}

export function setCodeLanguage(lang: CodeLanguage): void {
  if (!isValidCodeLanguage(lang) || lang === configuredCodeLanguage) return;
  configuredCodeLanguage = lang;
  for (const listener of codeLangListeners) listener();
}

export function subscribeCodeLanguage(listener: () => void): () => void {
  codeLangListeners.add(listener);
  return () => {
    codeLangListeners.delete(listener);
  };
}

/**
 * Effective programming language: `'ar'` ONLY when the UI locale is `'ar-EG'`
 * AND the player chose `'ar'` in Settings. Always `'en'` in English UI.
 */
export function getEffectiveCodeLanguage(): CodeLanguage {
  return getLocale() === 'ar-EG' && configuredCodeLanguage === 'ar' ? 'ar' : 'en';
}

export function isArabicCode(): boolean {
  return getEffectiveCodeLanguage() === 'ar';
}

function subscribeEffective(listener: () => void): () => void {
  const unsubLocale = subscribeLocale(listener);
  const unsubLang = subscribeCodeLanguage(listener);
  return () => {
    unsubLocale();
    unsubLang();
  };
}

/** React hook returning the effective code language (`'en' | 'ar'`), updating live when locale or setting changes. */
export function useCodeLanguage(): CodeLanguage {
  return useSyncExternalStore(subscribeEffective, getEffectiveCodeLanguage, getEffectiveCodeLanguage);
}

/** Shared helper: renders a multi-line or single-line English REBOOT Script program for display. */
export function displayCode(enSource: string, lang: CodeLanguage = getEffectiveCodeLanguage()): string {
  return lang === 'ar' ? toArabic(enSource) : enSource;
}

/** Shared helper: renders an inline REBOOT Script fragment (toolbox label, chip, hint code) for display. */
export function displayInlineCode(enFragment: string, lang: CodeLanguage = getEffectiveCodeLanguage()): string {
  return lang === 'ar' ? translateInlineCodeToArabic(enFragment) : enFragment;
}

/** Shared helper: renders a script place name (e.g. `scrap pile`, `warehouse 2`) for display. */
export function displayPlace(enPlace: string, lang: CodeLanguage = getEffectiveCodeLanguage()): string {
  return lang === 'ar' ? translatePlaceToArabic(enPlace) : enPlace;
}

/** Shared helper: renders a quoted script string (say bubble, message, nadia.bring item) for display. */
export function displayQuotedText(
  enText: string,
  expectPlace = false,
  lang: CodeLanguage = getEffectiveCodeLanguage(),
): string {
  return lang === 'ar' ? translateQuotedTextToArabic(enText, expectPlace) : enText;
}
