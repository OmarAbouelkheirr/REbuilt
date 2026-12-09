import { describe, expect, it } from 'vitest';
import {
  castName,
  emptyProfile,
  interpolateHero,
  MAX_PLAYER_NAME_LENGTH,
  normalizeProfile,
  sanitizePlayerName,
  toProtocolProfile,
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
