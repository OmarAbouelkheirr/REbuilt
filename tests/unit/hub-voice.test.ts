import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AGE_PLAYBACK_RATE,
  clipUrl,
  HubVoice,
  voiceIdForNudge,
  voiceIdForText,
  type VoiceAudio,
  type VoiceOptions,
} from '../../src/game/audio/hubVoice';
import catalog from '../../src/game/content/voice/hubVoiceLines.json';

class FakeAudio implements VoiceAudio {
  src = '';
  volume = 1;
  playbackRate = 1;
  preservesPitch?: boolean;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  played: string[] = [];
  paused = 0;
  play(): Promise<void> {
    this.played.push(this.src);
    return Promise.resolve();
  }
  pause(): void {
    this.paused++;
  }
}

function setup() {
  const audio = new FakeAudio();
  return { audio, voice: new HubVoice(() => audio) };
}

const opts: VoiceOptions = { lang: 'en', ageBand: null, volume: 0.7, enabled: true };

describe('HUB voice clips', () => {
  it('has an English and an Arabic clip for every catalog line', () => {
    const missing: string[] = [];
    for (const line of catalog.lines) {
      for (const lang of ['en', 'ar'] as const) {
        const file = resolve('public', `.${clipUrl(line.id, lang)}`);
        if (!existsSync(file)) missing.push(`${lang}:${line.id}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('finds the clip for a line by its English text, and none for unknown text', () => {
    expect(voiceIdForText("...Hello? I'm still here.")).toBe('opening.1');
    expect(voiceIdForText('Something HUB never says')).toBeNull();
  });

  it('maps every proactive nudge reason to a clip', () => {
    for (const reason of ['repeated_error', 'unchanged_failed_run', 'no_progress_runs', 'idle_in_lesson']) {
      expect(voiceIdForNudge(reason)).toBe(`nudge.${reason}`);
    }
    expect(voiceIdForNudge('made_up')).toBeNull();
  });
});

describe('HubVoice playback', () => {
  it('plays queued lines in order and skips missing ids', () => {
    const { audio, voice } = setup();
    voice.speak(['1.outro.1', null, '2.intro.1'], opts);
    expect(audio.played).toEqual([clipUrl('1.outro.1', 'en')]);
    audio.onended?.();
    expect(audio.played).toEqual([clipUrl('1.outro.1', 'en'), clipUrl('2.intro.1', 'en')]);
    audio.onended?.();
    expect(audio.played).toHaveLength(2);
  });

  it('moves on when a clip fails to load', () => {
    const { audio, voice } = setup();
    voice.speak(['a', 'b'], opts);
    audio.onerror?.();
    expect(audio.played).toEqual([clipUrl('a', 'en'), clipUrl('b', 'en')]);
  });

  it('replaces the current line when a new one starts', () => {
    const { audio, voice } = setup();
    voice.speak(['a', 'b'], opts);
    voice.speak(['c'], { ...opts, lang: 'ar' });
    expect(audio.paused).toBeGreaterThan(0);
    expect(audio.played.at(-1)).toBe(clipUrl('c', 'ar'));
    audio.onended?.();
    expect(audio.played).toHaveLength(2);
  });

  it('lets a caller stop only its own line', () => {
    const { audio, voice } = setup();
    const first = voice.speak(['a'], opts);
    const second = voice.speak(['b', 'c'], opts);
    voice.stop(first);
    audio.onended?.();
    expect(audio.played.at(-1)).toBe(clipUrl('c', 'en'));
    voice.stop(second);
    expect(audio.onended).toBeNull();
  });

  it('stays silent when the HUB voice is off or the volume is zero', () => {
    const { audio, voice } = setup();
    voice.speak(['a'], { ...opts, enabled: false });
    voice.speak(['a'], { ...opts, volume: 0 });
    expect(audio.played).toEqual([]);
  });

  it('slows slightly for young players and keeps the pitch', () => {
    const { audio, voice } = setup();
    voice.speak(['a'], { ...opts, ageBand: 'under_10' });
    expect(audio.playbackRate).toBe(AGE_PLAYBACK_RATE.under_10);
    expect(audio.playbackRate).toBeLessThan(1);
    expect(audio.preservesPitch).toBe(true);
    voice.speak(['a'], { ...opts, ageBand: '18_plus' });
    expect(audio.playbackRate).toBeGreaterThan(1);
    voice.speak(['a'], opts);
    expect(audio.playbackRate).toBe(1);
  });

  it('applies volume changes to the playing line', () => {
    const { audio, voice } = setup();
    voice.speak(['a'], opts);
    voice.setVolume(0.3);
    expect(audio.volume).toBe(0.3);
  });

  it('survives a browser that blocks autoplay', async () => {
    const audio = new FakeAudio();
    audio.play = () => Promise.reject(new Error('NotAllowedError'));
    const voice = new HubVoice(() => audio);
    expect(() => voice.speak(['a'], opts)).not.toThrow();
    await Promise.resolve();
  });
});
