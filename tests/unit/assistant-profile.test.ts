import { describe, expect, it, vi } from 'vitest';
import {
  castName,
  createPlayerUuid,
  emptyProfile,
  getOrCreatePlayerId,
  interpolateHero,
  MAX_PLAYER_NAME_LENGTH,
  normalizeProfile,
  PLAYER_ID_STORAGE_KEY,
  sanitizePlayerName,
  toProtocolProfile,
  type PlayerIdStorage,
} from '../../src/game/assistant/profile';

describe('learner profile and hero naming (GAME-2)', () => {
  it('sanitizes English and Arabic names, strips unsafe chars, and enforces max length', () => {
    expect(sanitizePlayerName('  Omar  ')).toBe('Omar');
    expect(sanitizePlayerName('أحمد علي')).toBe('أحمد علي');
    expect(sanitizePlayerName('<Omar>!@#')).toBe('Omar');
    expect(sanitizePlayerName('   !@#$%^&*()  ')).toBeNull();
    expect(sanitizePlayerName('A'.repeat(40))).toHaveLength(MAX_PLAYER_NAME_LENGTH);
  });

  it('castName returns player name for hero when present and falls back to You when skipped', () => {
    expect(castName('hero', { name: 'Salma', age_band: '10_13', experience: 'blocks' })).toBe('Salma');
    expect(castName('hero', { name: 'سلمى', age_band: null, experience: null })).toBe('سلمى');
    expect(castName('hero', emptyProfile())).toBe('You');
    expect(castName('hero', null)).toBe('You');
    expect(castName('mara', { name: 'Salma', age_band: null, experience: null })).toBe('Mara');
    expect(castName('hub', { name: 'Salma', age_band: null, experience: null })).toBe('HUB');
  });

  it('interpolates {hero} in dialogue text', () => {
    expect(interpolateHero('Welcome back, {hero}!', { name: 'Nour', age_band: null, experience: null })).toBe(
      'Welcome back, Nour!',
    );
    expect(interpolateHero('Welcome back, {hero}!', emptyProfile())).toBe('Welcome back, You!');
  });

  it('normalizes untrusted profile objects and produces strict protocol payloads', () => {
    expect(toProtocolProfile(emptyProfile())).toBeNull();
    const norm = normalizeProfile({
      name: '  Youssef!  ',
      age_band: '14_17',
      experience: 'knows_language',
      extra_field: 'ignored',
    });
    expect(norm).toEqual({
      name: 'Youssef',
      age_band: '14_17',
      experience: 'knows_language',
    });
    expect(Object.keys(norm).sort()).toEqual(['age_band', 'experience', 'name']);

    // Invalid enum values fall back to null
    expect(
      normalizeProfile({ name: 'Ali', age_band: '999', experience: 'wizard' }),
    ).toEqual({ name: 'Ali', age_band: null, experience: null });
  });
});

function memoryStorage(): PlayerIdStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe('stable player_id (GAME-4)', () => {
  it('creates one UUID, persists it, and reuses a valid stored id', () => {
    expect(PLAYER_ID_STORAGE_KEY).toBe('reboot-assistant-player-id-v1');
    const storage = memoryStorage();
    const first = getOrCreatePlayerId(storage);
    const second = getOrCreatePlayerId(storage);
    expect(second).toBe(first);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(storage.getItem(PLAYER_ID_STORAGE_KEY)).toBe(first);

    storage.setItem(PLAYER_ID_STORAGE_KEY, 'player-stable-1');
    expect(getOrCreatePlayerId(storage)).toBe('player-stable-1');

    storage.setItem(PLAYER_ID_STORAGE_KEY, 'a'.repeat(129));
    const replaced = getOrCreatePlayerId(storage);
    expect(replaced).not.toBe('a'.repeat(129));
    expect(replaced.length).toBeLessThanOrEqual(128);
    expect(storage.getItem(PLAYER_ID_STORAGE_KEY)).toBe(replaced);
  });

  it('keeps a stable id when storage is unavailable', () => {
    const broken: PlayerIdStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const first = getOrCreatePlayerId(broken);
    expect(getOrCreatePlayerId(broken)).toBe(first);
    expect(getOrCreatePlayerId()).toBe(getOrCreatePlayerId());
  });

  it('falls back to a UUID when crypto.randomUUID is missing', () => {
    const cryptoObj = globalThis.crypto;
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => cryptoObj.getRandomValues(bytes),
    });
    try {
      const id = createPlayerUuid();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      const storage = memoryStorage();
      const stored = getOrCreatePlayerId(storage);
      expect(stored).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      expect(getOrCreatePlayerId(storage)).toBe(stored);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
