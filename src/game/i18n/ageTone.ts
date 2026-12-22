import { useSyncExternalStore } from 'react';
import type { AgeBand } from '../assistant/profile';
import type { TranslationDict } from './types';

export type AgeToneSet = Record<AgeBand, string>;

export const AGE_BANDS: readonly AgeBand[] = ['under_10', '10_13', '14_17', '18_plus'] as const;

const VALID_AGE_BANDS = new Set<string>(AGE_BANDS);

let currentAgeBand: AgeBand | null = null;
const listeners = new Set<() => void>();

export function isValidAgeBand(value: unknown): value is AgeBand {
  return typeof value === 'string' && VALID_AGE_BANDS.has(value);
}

export function getAgeBand(): AgeBand | null {
  return currentAgeBand;
}

export function setAgeBand(band: AgeBand | null | undefined): void {
  const next: AgeBand | null = isValidAgeBand(band) ? band : null;
  if (next === currentAgeBand) return;
  currentAgeBand = next;
  for (const listener of listeners) listener();
}

export function subscribeAgeBand(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAgeBand(): AgeBand | null {
  return useSyncExternalStore(subscribeAgeBand, getAgeBand, getAgeBand);
}

/** Builds the age-specific translation key suffix (e.g. `mission.obj.order.text@under_10`). */
export function ageToneKey(baseKey: string, band: AgeBand): string {
  return `${baseKey}@${band}`;
}

/** Expands a map of `{ baseKey: { under_10, 10_13, 14_17, 18_plus } }` into flat `@band` translation keys. */
export function expandAgeTones(entries: Record<string, AgeToneSet>): TranslationDict {
  const dict: TranslationDict = {};
  for (const [baseKey, tones] of Object.entries(entries)) {
    for (const band of AGE_BANDS) {
      dict[ageToneKey(baseKey, band)] = tones[band];
    }
  }
  return dict;
}
