import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '../../src/game/assistant/assistantBridge';
import { finishedReplies, type ReplyTracker } from '../../src/game/assistant/live/chatVoice';
import {
  HandsFreeVoiceController,
  type HandsFreeDeps,
} from '../../src/game/assistant/live/handsFreeVoice';
import type { LiveConnection, LiveHandlers } from '../../src/game/assistant/live/liveSession';
import { speechLevel, TurnDetector } from '../../src/game/assistant/live/turnDetector';

it('rejects repeated loud taps, rumble and hiss but keeps sustained voiced energy', () => {
  const wave = (hz: number) => Int16Array.from({ length: 1600 }, (_, i) =>
    4000 * Math.sin(2 * Math.PI * hz * i / 16000));
  const taps = wave(200);
  taps.fill(0, 240);
  for (const frame of [taps, wave(40), wave(4800)]) {
    const detector = new TurnDetector();
    for (let i = 0; i < 12; i++)
      expect(detector.push(speechLevel(frame), 100 * i, 'listening')).toBe('none');
  }
  expect(speechLevel(wave(200))).toBeGreaterThan(0.4);
});

function makeFakeTrack() {
  const listeners = new Map<string, Set<() => void>>();
  const track = {
    stopped: false,
    stop: vi.fn(() => {
      track.stopped = true;
    }),
    addEventListener: (name: string, fn: () => void) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(fn);
    },
    removeEventListener: (name: string, fn: () => void) => {
      listeners.get(name)?.delete(fn);
    },
    emit: (name: string) => {
      for (const fn of listeners.get(name) ?? []) fn();
    },
  };
  return track;
}

function makeFakeStream(track = makeFakeTrack()) {
  return {
    track,
    stream: { getTracks: () => [track] } as unknown as MediaStream,
  };
}

function makeHarness(overrides: Partial<HandsFreeDeps> = {}) {
  let now = 1000;
  let connected = true;
  let streaming = false;
  let speaking = false;
  let micEnabled = true;
  let voiceEnabled = true;
  let timerSeq = 1;
  const timers = new Map<number, { fn: () => void; ms: number }>();
  const bridgeListeners = new Set<() => void>();
  const speakerListeners = new Set<(s: boolean) => void>();
  const fake = makeFakeStream();
  let onChunk: ((pcm: Int16Array, level: number) => void) | null = null;
  const tapStop = vi.fn();
  const openedConnections: Array<{ conn: LiveConnection; handlers: LiveHandlers; sent: object[]; closed: boolean }> = [];

  const deps: HandsFreeDeps = {
    getUserMedia: vi.fn(async () => fake.stream),
    startAudioTap: vi.fn(async (_stream, cb) => {
      onChunk = cb;
      return { stop: tapStop };
    }),
    openListen: vi.fn(async (handlers) => {
      const entry = {
        sent: [] as object[],
        closed: false,
        handlers,
        conn: null as unknown as LiveConnection,
      };
      entry.conn = {
        model: 'fake-listen',
        send: (msg: object) => {
          entry.sent.push(msg);
        },
        close: () => {
          entry.closed = true;
        },
      };
      openedConnections.push(entry);
      return entry.conn;
    }),
    sendMessage: vi.fn(() => {
      streaming = true;
      for (const fn of bridgeListeners) fn();
      return true;
    }),
    cancelBridge: vi.fn(() => {
      streaming = false;
      for (const fn of bridgeListeners) fn();
    }),
    isBridgeConnected: () => connected,
    isBridgeStreaming: () => streaming,
    subscribeBridge: (fn) => {
      bridgeListeners.add(fn);
      return () => bridgeListeners.delete(fn);
    },
    installChatVoice: vi.fn(),
    markNextReplyVoiced: vi.fn(),
    clearNextReplyVoiced: vi.fn(),
    cancelPendingVoice: vi.fn(),
    stopChatVoice: vi.fn(),
    isSpeakerActive: () => speaking,
    subscribeSpeaker: (fn) => {
      speakerListeners.add(fn);
      return () => speakerListeners.delete(fn);
    },
    stopHubVoiceClips: vi.fn(),
    markChatUsed: vi.fn(),
    isMicEnabled: () => micEnabled,
    isVoiceEnabled: () => voiceEnabled,
    now: () => now,
    setTimeoutFn: (fn, ms) => {
      const id = timerSeq++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeoutFn: (id) => {
      timers.delete(id);
    },
    ...overrides,
  };

  const controller = new HandsFreeVoiceController(deps);

  const pushFrame = (level: number, stepMs = 100) => {
    now += stepMs;
    const pcm = new Int16Array(1600);
    pcm.fill(Math.round(level * 12000));
    onChunk?.(pcm, level);
  };

  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  };

  return {
    controller,
    deps,
    fake,
    tapStop,
    openedConnections,
    pushFrame,
    flush,
    setConnected: (v: boolean) => {
      connected = v;
      for (const fn of bridgeListeners) fn();
    },
    setStreaming: (v: boolean) => {
      streaming = v;
      for (const fn of bridgeListeners) fn();
    },
    setSpeaking: (v: boolean) => {
      speaking = v;
      for (const fn of speakerListeners) fn(v);
    },
    setMicEnabled: (v: boolean) => {
      micEnabled = v;
    },
    setVoiceEnabled: (v: boolean) => {
      voiceEnabled = v;
    },
    runTimers: () => {
      const pending = Array.from(timers.values());
      timers.clear();
      for (const t of pending) t.fn();
    },
  };
}

describe('TurnDetector', () => {
  it('ignores silence, steady room noise, and single-frame click spikes', () => {
    const det = new TurnDetector();
    let t = 0;
    for (let i = 0; i < 30; i++) {
      expect(det.push(0.05, (t += 100), 'listening')).toBe('none');
    }
    // Single click spike does not open a turn
    expect(det.push(0.7, (t += 100), 'listening')).toBe('none');
    expect(det.push(0.05, t + 100, 'listening')).toBe('none');
    expect(det.speaking).toBe(false);
  });

  it('tolerates natural hesitation pauses and ends after sustained silence', () => {
    const det = new TurnDetector({ endSilenceMs: 1300, onsetFrames: 2 });
    let t = 0;
    expect(det.push(0.55, (t += 100), 'listening')).toBe('none');
    expect(det.push(0.6, (t += 100), 'listening')).toBe('speech-start');

    // Short 600ms pause inside a sentence does not finalize
    for (let i = 0; i < 6; i++) {
      expect(det.push(0.05, (t += 100), 'listening')).toBe('none');
    }
    // Continues speaking
    expect(det.push(0.58, (t += 100), 'listening')).toBe('none');

    // Silence until 1300ms triggers end-of-turn
    for (let i = 0; i < 12; i++) {
      expect(det.push(0.05, (t += 100), 'listening')).toBe('none');
    }
    expect(det.push(0.05, t + 100, 'listening')).toBe('end-of-turn');
    expect(det.speaking).toBe(false);
  });

  it('requires sustained louder speech to barge in during speaking mode', () => {
    const det = new TurnDetector({ bargeInFrames: 3 });
    let t = 0;
    // Brief echo blip does not barge in
    expect(det.push(0.28, (t += 100), 'speaking')).toBe('none');
    expect(det.push(0.29, (t += 100), 'speaking')).toBe('none');
    expect(det.push(0.28, (t += 100), 'speaking')).toBe('none');
    // Sustained near-end speech interrupts on frame 3
    expect(det.push(0.65, (t += 100), 'speaking')).toBe('none');
    expect(det.push(0.7, (t += 100), 'speaking')).toBe('none');
    expect(det.push(0.68, t + 100, 'speaking')).toBe('barge-in');
    expect(det.speaking).toBe(true);
  });
});

describe('finishedReplies cancelled reply guard', () => {
  it('never speaks a reply that was cancelled before streaming completed', () => {
    const tracker: ReplyTracker = { pending: new Map(), nextVoiced: true, cancelled: new Set() };
    const prefs = { hubVoice: true, hubChatVoice: false };
    const streamingMsg: ChatMessage = { id: 'm1', role: 'assistant', text: 'Partial...', streaming: true };

    expect(finishedReplies(tracker, [streamingMsg], prefs)).toEqual([]);
    expect(tracker.pending.has('m1')).toBe(true);
    expect(tracker.nextVoiced).toBe(false);

    tracker.cancelled!.add('m1');
    const cancelledDone: ChatMessage = { ...streamingMsg, streaming: false };
    expect(finishedReplies(tracker, [cancelledDone], prefs)).toEqual([]);
  });
});

describe('HandsFreeVoiceController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retains the first syllables while the listen socket is opening', async () => {
    const h = makeHarness();
    await h.controller.start();
    // Deliver two seconds before the openListen promise resolves.
    for (let i = 0; i < 20; i++) h.pushFrame(0.6);
    await h.flush();
    expect(h.openedConnections[0].sent).toHaveLength(20);
    h.controller.stop();
  });

  it('closes a late socket without sending the next turn to it', async () => {
    let resolve!: (conn: LiveConnection) => void;
    const h = makeHarness({ openListen: () => new Promise(r => { resolve = r; }) });
    await h.controller.start();
    for (let i = 0; i < 5; i++) h.pushFrame(0.6);
    for (let i = 0; i < 16; i++) h.pushFrame(0.01);
    expect(h.controller.getSnapshot().phase).toBe('finalizing');
    h.runTimers();
    await h.flush();
    h.pushFrame(0.6);
    const conn = { model: 'late', send: vi.fn(), close: vi.fn() };
    resolve(conn);
    await h.flush();
    expect(conn.close).toHaveBeenCalledOnce();
    expect(conn.send).not.toHaveBeenCalled();
    h.controller.stop();
  });

  it('handles repeated turns automatically without opening chat or spamming tokens on silence', async () => {
    const h = makeHarness();
    expect(await h.controller.start()).toBe(true);
    expect(h.controller.getSnapshot().phase).toBe('listening');

    // Pure silence: zero listen tokens opened, zero messages sent.
    for (let i = 0; i < 20; i++) h.pushFrame(0.04);
    expect(h.deps.openListen).toHaveBeenCalledTimes(0);
    expect(h.deps.sendMessage).toHaveBeenCalledTimes(0);

    // Turn 1
    h.pushFrame(0.6);
    h.pushFrame(0.65);
    await h.flush();
    expect(h.deps.openListen).toHaveBeenCalledTimes(1);
    const turn1 = h.openedConnections[0];
    // Pre-roll chunks flushed immediately so leading words are kept.
    expect(turn1.sent.length).toBeGreaterThan(0);

    turn1.handlers.onMessage({ serverContent: { inputTranscription: { text: 'أعمل إيه' } } });
    // End of turn after natural silence
    for (let i = 0; i < 14; i++) h.pushFrame(0.04);
    turn1.handlers.onMessage({ serverContent: { turnComplete: true } });
    await h.flush();

    expect(h.deps.markNextReplyVoiced).toHaveBeenCalledTimes(1);
    expect(h.deps.sendMessage).toHaveBeenCalledTimes(1);
    expect(h.deps.sendMessage).toHaveBeenCalledWith('أعمل إيه');
    expect(h.controller.getSnapshot().phase).toBe('thinking');

    // HUB finishes thinking and speaks, then stops speaking.
    h.setSpeaking(true);
    h.setStreaming(false);
    expect(h.controller.getSnapshot().phase).toBe('speaking');
    h.setSpeaking(false);
    expect(h.controller.getSnapshot().phase).toBe('listening');

    // Turn 2 without pressing any button
    h.pushFrame(0.62);
    h.pushFrame(0.64);
    await h.flush();
    expect(h.deps.openListen).toHaveBeenCalledTimes(2);
    const turn2 = h.openedConnections[1];
    turn2.handlers.onMessage({ serverContent: { inputTranscription: { text: 'تمام شكرا' } } });
    for (let i = 0; i < 14; i++) h.pushFrame(0.04);
    turn2.handlers.onMessage({ serverContent: { generationComplete: true } });
    await h.flush();

    expect(h.deps.sendMessage).toHaveBeenCalledTimes(2);
    expect(h.deps.sendMessage).toHaveBeenLastCalledWith('تمام شكرا');
  });

  it.each(['thinking', 'speaking'])('keeps the reply during noise while %s', async phase => {
    const h = makeHarness();
    await h.controller.start();
    h.setStreaming(phase === 'thinking');
    h.setSpeaking(phase === 'speaking');
    vi.mocked(h.deps.stopChatVoice).mockClear();
    for (let i = 0; i < 4; i++) h.pushFrame(0.7);
    await h.flush();
    for (let i = 0; i < 15; i++) h.pushFrame(0.01);
    h.openedConnections[0].handlers.onMessage({ serverContent: { inputTranscription: { text: '[noise] … ' }, turnComplete: true } });
    await h.flush();
    expect(h.controller.getSnapshot().phase).toBe(phase);
    expect(h.deps.stopChatVoice).not.toHaveBeenCalled();
    expect(h.deps.cancelBridge).not.toHaveBeenCalled();
    expect(h.deps.sendMessage).not.toHaveBeenCalled();
    h.controller.stop();
  });

  it('barges in during speaking, cancels streaming reply, and captures the new utterance', async () => {
    const h = makeHarness();
    expect(await h.controller.start()).toBe(true);

    h.setStreaming(true);
    h.setSpeaking(true);
    expect(h.controller.getSnapshot().phase).toBe('speaking');

    // Sustained near-end speech interrupts HUB
    h.pushFrame(0.7);
    h.pushFrame(0.75);
    h.pushFrame(0.72);
    await h.flush();
    expect(h.deps.cancelBridge).not.toHaveBeenCalled();
    expect(h.controller.getSnapshot().phase).toBe('speaking');
    h.openedConnections[0].handlers.onMessage({ serverContent: { interimInputTranscription: { text: 'استنى' } } });

    expect(h.deps.stopChatVoice).toHaveBeenCalled();
    expect(h.deps.cancelPendingVoice).toHaveBeenCalled();
    expect(h.deps.cancelBridge).toHaveBeenCalled();
    expect(h.controller.getSnapshot().phase).toBe('listening');
    expect(h.controller.getSnapshot().inSpeech).toBe(true);
    expect(h.deps.openListen).toHaveBeenCalledTimes(1);
  });

  it('does not send empty turns and clears any pending voiced flag', async () => {
    const h = makeHarness();
    await h.controller.start();
    h.pushFrame(0.6);
    h.pushFrame(0.65);
    await h.flush();

    const turn1 = h.openedConnections[0];
    for (let i = 0; i < 14; i++) h.pushFrame(0.04);
    turn1.handlers.onMessage({ serverContent: { turnComplete: true } });
    await h.flush();

    expect(h.deps.sendMessage).not.toHaveBeenCalled();
    expect(h.deps.clearNextReplyVoiced).toHaveBeenCalled();
    expect(h.controller.getSnapshot().phase).toBe('listening');
  });

  it('handles stop, permission revocation, disabled settings, and offline cleanly', async () => {
    const h = makeHarness();
    await h.controller.start();
    h.controller.stop();
    expect(h.fake.track.stopped).toBe(true);
    expect(h.tapStop).toHaveBeenCalledTimes(1);
    expect(h.controller.getSnapshot().active).toBe(false);
    expect(h.controller.getSnapshot().phase).toBe('idle');

    // Permission revocation stops immediately
    const h2 = makeHarness();
    await h2.controller.start();
    h2.fake.track.emit('ended');
    expect(h2.controller.getSnapshot().active).toBe(false);
    expect(h2.controller.getSnapshot().error).toBe('permission-revoked');

    // Disabled settings block start and stop active session
    const h3 = makeHarness();
    h3.setMicEnabled(false);
    expect(await h3.controller.start()).toBe(false);
    expect(h3.controller.getSnapshot().error).toBe('disabled');
    expect(h3.deps.getUserMedia).not.toHaveBeenCalled();

    // Denied permission fails gracefully
    const h4 = makeHarness({
      getUserMedia: vi.fn(async () => {
        throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
      }),
    });
    expect(await h4.controller.start()).toBe(false);
    expect(h4.controller.getSnapshot().error).toBe('denied');

    // Offline bridge blocks start
    const h5 = makeHarness();
    h5.setConnected(false);
    expect(await h5.controller.start()).toBe(false);
    expect(h5.controller.getSnapshot().error).toBe('offline');
  });

  it('stops tracks immediately if stop() races with pending getUserMedia()', async () => {
    let resolveMedia!: (s: MediaStream) => void;
    const late = makeFakeStream();
    const h = makeHarness({
      getUserMedia: () =>
        new Promise<MediaStream>((resolve) => {
          resolveMedia = resolve;
        }),
    });

    const startPromise = h.controller.start();
    h.controller.stop();
    resolveMedia(late.stream);
    const ok = await startPromise;

    expect(ok).toBe(false);
    expect(late.track.stopped).toBe(true);
    expect(h.controller.getSnapshot().active).toBe(false);
    expect(h.controller.getSnapshot().phase).toBe('idle');
  });
});
