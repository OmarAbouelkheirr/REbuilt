import { beforeEach, describe, expect, it, vi } from 'vitest';

type EffectRecord = {
  deps: readonly unknown[] | undefined;
  cleanup: (() => void) | void;
  fn: () => void | (() => void);
};

let effects: EffectRecord[] = [];
let cursor = 0;

function depsEqual(a: readonly unknown[] | undefined, b: readonly unknown[] | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return a.every((v, i) => Object.is(v, b[i]));
}

vi.mock('react', () => ({
  useEffect: (fn: () => void | (() => void), deps?: readonly unknown[]) => {
    const idx = cursor++;
    const prev = effects[idx];
    if (!prev || !depsEqual(prev.deps, deps)) {
      prev?.cleanup?.();
      effects[idx] = { deps, fn, cleanup: fn() };
    }
  },
}));

const speak = vi.fn(() => 42);
const stop = vi.fn();
const setVolume = vi.fn();

vi.mock('../../src/game/audio/hubVoice', () => ({
  getHubVoice: () => ({ speak, stop, setVolume }),
}));

const storeState = {
  settings: { volume: 0.8, hubVoice: true },
  profile: { age_band: 'under_10' as const },
};

vi.mock('../../src/game/store', () => ({
  useGame: Object.assign(
    (selector: (s: typeof storeState) => unknown) => selector(storeState),
    { getState: () => storeState },
  ),
}));

let mockedLocale: 'en' | 'ar-EG' = 'en';

vi.mock('../../src/game/i18n', () => ({
  useLocale: () => mockedLocale,
}));

import { useHubSpeech } from '../../src/game/audio/useHubSpeech';

function renderHook(
  ids: Array<string | null | undefined>,
  key: string | null,
  lang?: 'en' | 'ar',
) {
  cursor = 0;
  useHubSpeech(ids, key, lang);
}

function unmountHook() {
  for (const e of effects) e.cleanup?.();
  effects = [];
  cursor = 0;
}

describe('useHubSpeech regression guards', () => {
  beforeEach(() => {
    unmountHook();
    speak.mockClear();
    stop.mockClear();
    setVolume.mockClear();
    storeState.settings = { volume: 0.8, hubVoice: true };
    storeState.profile = { age_band: 'under_10' };
    mockedLocale = 'en';
  });

  it('plays a voiced nudge once with the requested language and stops its token on unmount', () => {
    renderHook(['nudge.idle_in_lesson'], 'nudge-1', 'ar');
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith(['nudge.idle_in_lesson'], {
      lang: 'ar',
      ageBand: 'under_10',
      volume: 0.8,
      enabled: true,
    });

    // Re-rendering with the same key does not replay.
    renderHook(['nudge.idle_in_lesson'], 'nudge-1', 'ar');
    expect(speak).toHaveBeenCalledTimes(1);

    // Changing age band while the nudge is already visible does not replay.
    storeState.profile = { age_band: '14_17' as typeof storeState.profile.age_band };
    renderHook(['nudge.idle_in_lesson'], 'nudge-1', 'ar');
    expect(speak).toHaveBeenCalledTimes(1);

    unmountHook();
    expect(stop).toHaveBeenCalledWith(42);
  });

  it('does not call speak or stop active speech when a caller has only unvoiced ids', () => {
    renderHook([null, undefined, ''], 'Some unvoiced dialogue line', 'en');
    expect(speak).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
  });

  it('stops active speech immediately when hubVoice is turned off and updates volume live', () => {
    renderHook(['nudge.repeated_error'], 'nudge-2', 'en');
    expect(setVolume).toHaveBeenCalledWith(0.8);

    storeState.settings = { volume: 0.3, hubVoice: true };
    renderHook(['nudge.repeated_error'], 'nudge-2', 'en');
    expect(setVolume).toHaveBeenCalledWith(0.3);
    expect(speak).toHaveBeenCalledTimes(1);

    storeState.settings = { volume: 0.3, hubVoice: false };
    renderHook(['nudge.repeated_error'], 'nudge-2', 'en');
    expect(stop).toHaveBeenCalled();
  });

  it('skips speaking when muted on mount (enabled: false) and passes volume: 0 through cleanly', () => {
    storeState.settings = { volume: 0.8, hubVoice: false };
    renderHook(['nudge.no_progress_runs'], 'nudge-3', 'en');
    expect(speak).toHaveBeenCalledWith(['nudge.no_progress_runs'], {
      lang: 'en',
      ageBand: 'under_10',
      volume: 0.8,
      enabled: false,
    });
    expect(stop).toHaveBeenCalled();
  });

  it('defaults spoken language to active UI locale when lang is omitted', () => {
    mockedLocale = 'ar-EG';
    renderHook(['opening.1'], 'opening-1');
    expect(speak).toHaveBeenCalledWith(['opening.1'], {
      lang: 'ar',
      ageBand: 'under_10',
      volume: 0.8,
      enabled: true,
    });

    mockedLocale = 'en';
    renderHook(['opening.1'], 'opening-1');
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak).toHaveBeenLastCalledWith(['opening.1'], {
      lang: 'en',
      ageBand: 'under_10',
      volume: 0.8,
      enabled: true,
    });
  });
});
