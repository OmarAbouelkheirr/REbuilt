/**
 * Procedural Web Audio UI sound synthesizer for REbuilt.
 * Zero external audio file dependencies; respects user mute & volume settings.
 */

export type UiSoundKind = 'click' | 'confirm' | 'cancel' | 'open' | 'tick' | 'error' | 'chop' | 'mine';

interface AudioSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
}

const STORAGE_KEY = 'rebuilt-audio-settings';

let cachedSettings: AudioSettings | null = null;
let audioCtx: AudioContext | null = null;

export function getAudioSettings(): AudioSettings {
  if (cachedSettings) return cachedSettings;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioSettings>;
        cachedSettings = {
          sfxEnabled: parsed.sfxEnabled ?? true,
          sfxVolume: typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : 0.65,
        };
        return cachedSettings;
      }
    } catch {
      // ignore storage errors
    }
  }
  cachedSettings = { sfxEnabled: true, sfxVolume: 0.65 };
  return cachedSettings;
}

export function setAudioSettings(next: Partial<AudioSettings>): AudioSettings {
  const cur = getAudioSettings();
  cachedSettings = {
    sfxEnabled: next.sfxEnabled ?? cur.sfxEnabled,
    sfxVolume: next.sfxVolume !== undefined ? Math.max(0, Math.min(1, next.sfxVolume)) : cur.sfxVolume,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedSettings));
    } catch {
      // ignore
    }
  }
  return cachedSettings;
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Plays a crisp, tactile cartoon strategy click/pop sound without external assets. */
export function playUiSound(kind: UiSoundKind = 'click'): void {
  const { sfxEnabled, sfxVolume } = getAudioSettings();
  if (!sfxEnabled || sfxVolume <= 0.01) return;

  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const peak = 0.14 * sfxVolume;

    if (kind === 'confirm') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.09);
      gain.gain.setValueAtTime(peak, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (kind === 'cancel') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.09);
      gain.gain.setValueAtTime(peak, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === 'open') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.11);
      gain.gain.setValueAtTime(peak * 0.9, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'chop') {
      // Hollow wooden axe thud placeholder
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
      gain.gain.setValueAtTime(peak * 1.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (kind === 'mine') {
      // Metallic pickaxe clink on rock placeholder
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.075);
      gain.gain.setValueAtTime(peak * 0.9, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (kind === 'error') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(140, now + 0.12);
      gain.gain.setValueAtTime(peak * 0.75, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now);
      osc.stop(now + 0.14);
    } else {
      // crisp tactile wood/stone click
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'tick' ? 680 : 540, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.055);
      gain.gain.setValueAtTime(peak * (kind === 'tick' ? 0.5 : 0.95), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.065);
    }
  } catch {
    // Ignore audio context blocks in headless/test browsers
  }
}
