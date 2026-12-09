/**
 * Learner profile & hero naming (GAME-2).
 * Matches `LearnerProfile` in ai-server/app/protocol.py (extra="forbid").
 */
import { CAST } from '../content/cast';
import type { DialogueLine } from '../sim/types';

export type AgeBand = 'under_10' | '10_13' | '14_17' | '18_plus';
export type Experience = 'first_time' | 'blocks' | 'knows_language' | 'programmer';

export interface LearnerProfile {
  name: string | null;
  age_band: AgeBand | null;
  experience: Experience | null;
}

export const MAX_PLAYER_NAME_LENGTH = 20;
const PROFILE_STORAGE_KEY = 'reboot-learner-profile-v1';

export const AGE_BAND_OPTIONS: ReadonlyArray<{ value: AgeBand; label: string }> = [
  { value: 'under_10', label: 'Under 10' },
  { value: '10_13', label: '10–13' },
  { value: '14_17', label: '14–17' },
  { value: '18_plus', label: '18+' },
];

export const EXPERIENCE_OPTIONS: ReadonlyArray<{ value: Experience; label: string }> = [
  { value: 'first_time', label: 'First time' },
  { value: 'blocks', label: 'Scratch / blocks' },
  { value: 'knows_language', label: 'Know a language' },
  { value: 'programmer', label: 'Programmer' },
];

const VALID_AGE_BANDS = new Set<string>(AGE_BAND_OPTIONS.map((o) => o.value));
const VALID_EXPERIENCES = new Set<string>(EXPERIENCE_OPTIONS.map((o) => o.value));

export function emptyProfile(): LearnerProfile {
  return { name: null, age_band: null, experience: null };
}

/**
 * Cleans a player-entered display name: keeps Unicode letters (including Arabic),
 * digits, spaces, hyphens, and apostrophes; strips control/markup/injection chars;
 * collapses spaces; caps at 20 characters. Returns null if nothing usable remains.
 */
export function sanitizePlayerName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[^\p{L}\p{N}\s'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PLAYER_NAME_LENGTH)
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

/** Normalizes any untrusted/persisted object into a strict LearnerProfile. */
export function normalizeProfile(raw: unknown): LearnerProfile {
  if (!raw || typeof raw !== 'object') return emptyProfile();
  const obj = raw as Record<string, unknown>;
  const name = sanitizePlayerName(obj.name);
  const age_band =
    typeof obj.age_band === 'string' && VALID_AGE_BANDS.has(obj.age_band)
      ? (obj.age_band as AgeBand)
      : null;
  const experience =
    typeof obj.experience === 'string' && VALID_EXPERIENCES.has(obj.experience)
      ? (obj.experience as Experience)
      : null;
  return { name, age_band, experience };
}

/** Returns null when every field was skipped, otherwise the exact protocol payload. */
export function toProtocolProfile(profile: LearnerProfile | null | undefined): LearnerProfile | null {
  if (!profile) return null;
  const norm = normalizeProfile(profile);
  if (!norm.name && !norm.age_band && !norm.experience) return null;
  return norm;
}

/** Display name for a story speaker: returns the player's name for `hero` when set, else CAST default. */
export function castName(
  speaker: DialogueLine['speaker'],
  profile?: LearnerProfile | null,
): string {
  if (speaker === 'hero') {
    const clean = sanitizePlayerName(profile?.name);
    if (clean) return clean;
  }
  return CAST[speaker].name;
}

/** Replaces `{hero}` placeholders in dialogue lines with the active hero name. */
export function interpolateHero(text: string, profile?: LearnerProfile | null): string {
  if (!text.includes('{hero}')) return text;
  return text.replaceAll('{hero}', castName('hero', profile));
}

export function loadStoredProfile(): LearnerProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    return raw ? normalizeProfile(JSON.parse(raw)) : emptyProfile();
  } catch {
    return emptyProfile();
  }
}

export function saveStoredProfile(profile: LearnerProfile): LearnerProfile {
  const norm = normalizeProfile(profile);
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(norm));
  } catch {
    // storage may be unavailable
  }
  return norm;
}
