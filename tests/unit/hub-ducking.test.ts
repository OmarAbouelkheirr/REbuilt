import { afterEach, describe, expect, it, vi } from 'vitest';
import { HubVoice, type VoiceAudio } from '../../src/game/audio/hubVoice';
import { play, setVolume } from '../../src/game/audio/sfx';
import { LiveSpeaker } from '../../src/game/assistant/live/liveSpeaker';
import { openLive, type LiveHandlers } from '../../src/game/assistant/live/liveSession';

vi.mock('../../src/game/assistant/live/liveSession', () => ({
  openLive: vi.fn(),
  base64ToPcm: () => new Int16Array(2400),
}));

const gains: Array<{ value: number; setTargetAtTime: ReturnType<typeof vi.fn> }> = [];
const chunks: { onended?: () => void }[] = [];
class TestContext {
  currentTime = 1;
  destination = {};
  createGain() {
    const gain = { value: 1, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    gains.push(gain);
    return { gain, connect: vi.fn() };
  }
  createOscillator() {
    return { frequency: { setValueAtTime: vi.fn() }, connect: (g: unknown) => g, start: vi.fn(), stop: vi.fn() };
  }
  createBuffer() {
    return { duration: 0.1, getChannelData: () => new Float32Array(2400) };
  }
  createBufferSource() {
    const source = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), onended: undefined };
    chunks.push(source);
    return source;
  }
}

function setup() {
  vi.stubGlobal('window', { AudioContext: TestContext });
  vi.stubGlobal('AudioContext', TestContext);
  vi.stubGlobal('fetch', undefined);
  vi.stubGlobal('performance', { now: () => 1000 });
  play('click');
  const audio: VoiceAudio = {
    src: '', volume: 1, playbackRate: 1, onended: null, onerror: null,
    play: async () => {}, pause: vi.fn(),
  };
  return { audio, voice: new HubVoice(() => audio), ramp: gains[1].setTargetAtTime };
}

const opts = { ageBand: null, volume: 0.7, lang: 'en' as const, enabled: true };

describe('game audio during speech', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('waits for playback, restores on buffering, mute, error and stop, and respects slider changes', () => {
    const { audio, voice, ramp } = setup();
    voice.speak(['opening.1'], opts);
    expect(ramp).not.toHaveBeenCalled();
    audio.onplaying?.();
    expect(ramp).toHaveBeenLastCalledWith(0.32, 1, 0.025);
    audio.onwaiting?.();
    expect(ramp).toHaveBeenLastCalledWith(1, 1, 0.16);
    audio.onplaying?.();
    voice.setVolume(0);
    expect(ramp).toHaveBeenLastCalledWith(1, 1, 0.16);
    voice.setVolume(0.5);
    expect(ramp).toHaveBeenLastCalledWith(0.32, 1, 0.025);
    audio.onerror?.();
    expect(ramp).toHaveBeenLastCalledWith(1, 1, 0.16);
    voice.speak(['opening.1'], opts);
    audio.onplaying?.();
    setVolume(0.4);
    voice.stop();
    expect(gains[0].value).toBe(0.4);
    expect(ramp).toHaveBeenLastCalledWith(1, 1, 0.16);
  });

  it('keeps effects quiet until the last live chunk or clip ends, including interruptions', async () => {
    const { audio, voice, ramp } = setup();
    let handlers!: LiveHandlers;
    vi.mocked(openLive).mockImplementation(async (_, h) => {
      handlers = h;
      return { send: vi.fn(), close: vi.fn(), model: 'test' };
    });
    const speaker = new LiveSpeaker();
    await speaker.speak('Hello', 0.7);
    expect(ramp).not.toHaveBeenCalled();
    const emit = () => handlers.onMessage({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'test' } }] } } });
    emit();
    emit();
    expect(ramp).toHaveBeenCalledWith(0.32, 1, 0.025);
    chunks[0].onended?.();
    voice.speak(['opening.1'], opts);
    audio.onplaying?.();
    chunks[1].onended?.();
    expect(ramp).toHaveBeenCalledTimes(1);
    audio.onended?.();
    expect(ramp).toHaveBeenLastCalledWith(1, 1, 0.16);
    emit();
    speaker.stop();
    expect(ramp).toHaveBeenLastCalledWith(1, 1, 0.16);
  });
});
