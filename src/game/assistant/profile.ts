/**
 * Learner profile & hero naming (GAME-2).
 * Matches `LearnerProfile` in ai-server/app/protocol.py (extra="forbid").
 */
import { CAST } from '../content/cast';
import { t } from '../i18n';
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
  return t(`cast.${speaker}.name`, undefined, CAST[speaker].name);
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

/** localStorage key for the stable assistant player id (GAME-4). Sent as `hello.player_id`. */
export const PLAYER_ID_STORAGE_KEY = 'reboot-assistant-player-id-v1';

export interface PlayerIdStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

let volatilePlayerId: string | null = null;

function browserLocalStorage(): PlayerIdStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

function normalizeStoredPlayerId(raw: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const id = raw.trim();
  if (id.length < 1 || id.length > 128) return null;
  if (hasControlChar(id)) return null;
  return id;
}

/** UUID v4. Uses `crypto.randomUUID` when it exists, otherwise a getRandomValues / Math.random fallback. */
export function createPlayerUuid(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Returns the same player id for this browser profile.
 * Pass a storage object in tests. When storage is missing, the id stays stable for the page session.
 */
export function getOrCreatePlayerId(storage?: PlayerIdStorage | null): string {
  const store = storage === undefined ? browserLocalStorage() : storage;
  if (store) {
    try {
      const existing = normalizeStoredPlayerId(store.getItem(PLAYER_ID_STORAGE_KEY));
      if (existing) return existing;
      const created = createPlayerUuid();
      store.setItem(PLAYER_ID_STORAGE_KEY, created);
      return created;
    } catch {
      // storage may be unavailable or full
    }
  }
  if (!volatilePlayerId) volatilePlayerId = createPlayerUuid();
  return volatilePlayerId;
}
