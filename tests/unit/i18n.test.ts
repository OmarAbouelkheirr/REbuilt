import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getLocale,
  getLocaleOption,
  isRtl,
  isValidLocale,
  registerTranslations,
  setLocale,
  t,
  tc,
  tp,
  translateMessage,
} from '../../src/game/i18n';
import { arEG } from '../../src/game/i18n/locales/ar-EG';
import { en } from '../../src/game/i18n/locales/en';
import { LOCALE_OPTIONS, type Locale, type TranslationValue } from '../../src/game/i18n/types';
import { useGame } from '../../src/game/store';

function extractPlaceholders(val: TranslationValue): Set<string> {
  const vars = new Set<string>();
  const collect = (str: string) => {
    for (const m of str.matchAll(/\{(\w+)\}/g)) vars.add(m[1]);
  };
  if (typeof val === 'string') {
    collect(val);
  } else {
    for (const s of Object.values(val)) {
      if (typeof s === 'string') collect(s);
    }
  }
  return vars;
}

describe('i18n translation dictionaries (en + ar-EG)', () => {
  const enKeys = Object.keys(en);
  const arEgKeys = Object.keys(arEG);

  it('has identical key sets across en and ar-EG', () => {
    const missingInArEg = enKeys.filter((k) => !(k in arEG));
    const extraInArEg = arEgKeys.filter((k) => !(k in en));

    expect(missingInArEg).toEqual([]);
    expect(extraInArEg).toEqual([]);
  });

  it('contains no empty strings or TODO placeholders in en or ar-EG (except intentionally empty en keys)', () => {
    for (const [name, dict] of [
      ['en', en],
      ['ar-EG', arEG],
    ] as const) {
      for (const [k, v] of Object.entries(dict)) {
        if (typeof v === 'string') {
          if (en[k] === '') {
            expect(v, `${name}:${k} should match empty en`).toBe('');
          } else {
            expect(v.trim().length, `${name}:${k} is empty`).toBeGreaterThan(0);
          }
          expect(v, `${name}:${k} has TODO`).not.toMatch(/\bTODO\b/);
        } else {
          expect(v.other.trim().length, `${name}:${k}.other is empty`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('preserves interpolation placeholders across en and ar-EG', () => {
    const mismatches: string[] = [];
    for (const k of enKeys) {
      const enVars = [...extractPlaceholders(en[k])].sort();
      const egVars = [...extractPlaceholders(arEG[k])].sort();
      if (JSON.stringify(enVars) !== JSON.stringify(egVars)) {
        mismatches.push(`ar-EG:${k} (${egVars.join(',')}) != en (${enVars.join(',')})`);
      }
    }
    expect(mismatches).toEqual([]);
  });
});

describe('i18n runtime behavior', () => {
  beforeEach(() => {
    setLocale('en');
  });

  afterEach(() => {
    setLocale('en');
    vi.unstubAllGlobals();
  });

  it('defaults to English, offers only en and ar-EG, and rejects ar', () => {
    expect(getLocale()).toBe('en');
    expect(LOCALE_OPTIONS.map((o) => o.code)).toEqual(['en', 'ar-EG']);
    expect(LOCALE_OPTIONS.map((o) => o.label)).toEqual(['English', 'العربية (المصرية)']);

    expect(isValidLocale('en')).toBe(true);
    expect(isValidLocale('ar-EG')).toBe(true);
    expect(isValidLocale('ar')).toBe(false);
    expect(isValidLocale('fr')).toBe(false);
    expect(isValidLocale(undefined)).toBe(false);

    expect(isRtl('en')).toBe(false);
    expect(isRtl('ar-EG')).toBe(true);
    expect(getLocaleOption('en').htmlLang).toBe('en');
    expect(getLocaleOption('ar-EG').htmlLang).toBe('ar-EG');

    // Attempting to set unsupported 'ar' must be ignored.
    setLocale('ar' as unknown as Locale);
    expect(getLocale()).toBe('en');

    setLocale('ar-EG');
    expect(getLocale()).toBe('ar-EG');
    expect(t('game.pausedChip')).toBe(arEG['game.pausedChip']);
  });

  it('interpolates dynamic variables and falls back to English when a key is missing', () => {
    registerTranslations('en', { 'test.onlyEn': 'Hello {name}!' });
    setLocale('ar-EG');
    expect(t('test.onlyEn', { name: 'Nadia' })).toBe('Hello Nadia!');
    expect(t('test.nonExistentKey', undefined, 'Fallback text')).toBe('Fallback text');
    expect(t('test.nonExistentKey')).toBe('test.nonExistentKey');
  });

  it('handles English and Egyptian Arabic pluralization rules', () => {
    setLocale('en');
    expect(tp('binfo.makes.waterOn', 1)).toBe('Water for 1 Hydro Farm');
    expect(tp('binfo.makes.waterOn', 3)).toBe('Water for 3 Hydro Farms');

    setLocale('ar-EG');
    expect(tp('binfo.makes.waterOn', 1)).toBe(
      typeof arEG['binfo.makes.waterOn'] === 'object' ? arEG['binfo.makes.waterOn'].one : '',
    );
    expect(tp('binfo.makes.waterOn', 2)).toBe(
      typeof arEG['binfo.makes.waterOn'] === 'object' ? arEG['binfo.makes.waterOn'].two : '',
    );
    expect(tp('binfo.makes.waterOn', 5)).toContain('5');
  });

  it('resolves contextual keys and falls back to base key', () => {
    registerTranslations('en', {
      'test.greet': 'Welcome',
      'test.greet.formal': 'Greetings',
    });
    expect(tc('test.greet', 'formal')).toBe('Greetings');
    expect(tc('test.greet', 'casual')).toBe('Welcome');
  });

  it('translates simulation messages by key+vars and falls back cleanly without a key', () => {
    setLocale('en');
    expect(
      translateMessage('Hydro Farm complete!', 'world.toast.complete', {
        label: 'Hydro Farm',
        labelKey: 'building.farm.label',
      }),
    ).toBe('Hydro Farm complete!');
    expect(translateMessage('Legacy saved message')).toBe('Legacy saved message');

    setLocale('ar-EG');
    const arToast = translateMessage('Hydro Farm complete!', 'world.toast.complete', {
      label: 'Hydro Farm',
      labelKey: 'building.farm.label',
    });
    expect(arToast).not.toBe('Hydro Farm complete!');
    expect(arToast).toContain(String(arEG['building.farm.label']));
    // Old saves/messages without key still return their original text safely.
    expect(translateMessage('Legacy saved message')).toBe('Legacy saved message');
  });

  it('persists locale in settings separately from gameplay save data and rejects invalid locales', () => {
    const storeMap = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => storeMap.get(k) ?? null,
      setItem: (k: string, v: string) => storeMap.set(k, v),
      removeItem: (k: string) => storeMap.delete(k),
      clear: () => storeMap.clear(),
    };
    vi.stubGlobal('localStorage', mockStorage);
    vi.stubGlobal('window', { localStorage: mockStorage });

    useGame.getState().updateSettings({ locale: 'ar-EG' });
    expect(getLocale()).toBe('ar-EG');

    const rawSettings = JSON.parse(storeMap.get('reboot-game-settings') ?? '{}');
    expect(rawSettings.locale).toBe('ar-EG');
    expect(storeMap.has('reboot-save-v2-slot-1')).toBe(false);

    // Invalid locale (including 'ar') must coerce back to 'en'.
    useGame.getState().updateSettings({ locale: 'ar' as unknown as Locale });
    expect(getLocale()).toBe('en');
    expect(useGame.getState().settings.locale).toBe('en');
  });
});
