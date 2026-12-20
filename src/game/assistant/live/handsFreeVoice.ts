/**
 * Continuous hands-free HUB voice conversation controller.
 *
 * Lifecycle:
 * - Explicit opt-in per session via `start()`. Never runs the mic while off.
 * - Keeps one MediaStream + AudioContext + AudioWorklet alive across turns so the
 *   player is not re-prompted and leading words are preserved via a PCM pre-roll buffer.
 * - Opens a transcription-only Gemini Live session (`openLive('listen')`) only when
 *   speech actually begins (zero token spam on silence), flushes pre-roll chunks so
 *   opening syllables are kept, and finalizes each utterance exactly once.
 * - Sends the finalized transcript through the normal guarded WebSocket chat turn
 *   (`AssistantBridge.sendMessage`), so pedagogy, hints, tools, guard, memory, and
 *   chat history remain identical to typed chat.
 * - While HUB is thinking or speaking, continues monitoring the mic with a stricter
 *   barge-in threshold. Only a transcript with words can interrupt playback or
 *   cancel an in-flight reply.
 * - Explicit `stop()`, permission revocation, disabled settings, disconnect, hidden tab,
 *   or teardown immediately releases tracks, worklet, AudioContext, sockets, and timers.
 *   Never auto-restarts after an explicit stop.
 */
import { getHubVoice } from '../../audio/hubVoice';
import { useGame } from '../../store';
import { getAssistantBridge } from '../assistantBridge';
import { getProactiveCoach } from '../proactiveCoach';
import { getChatVoice } from './chatVoice';
import { INPUT_RATE, Resampler, type ListenFailure } from './liveListener';
import { openLive, pcmToBase64, type LiveConnection, type LiveHandlers } from './liveSession';
import { speechLevel, TurnDetector, type DetectorMode } from './turnDetector';

export type HandsFreePhase =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'finalizing'
  | 'thinking'
  | 'speaking'
  | 'error';

export type HandsFreeReason =
  | ListenFailure
  | 'permission-revoked'
  | 'disabled'
  | 'disconnected'
  | 'hidden'
  | null;

export interface HandsFreeSnapshot {
  active: boolean;
  phase: HandsFreePhase;
  level: number;
  inSpeech: boolean;
  interim: string;
  error: HandsFreeReason;
  deviceId: string;
}

const PRE_ROLL_CHUNKS = 15; // ~1.5 s of 100 ms PCM chunks
const FINAL_WAIT_MS = 2500;
function containsSpeech(text: string): boolean {
  // Ignore punctuation and standalone sound annotations such as [noise].
  return /[\p{L}\p{N}]/u.test(text.replace(/\[[^\]]*\]/g, ''));
}
const WORKLET_CODE = `
class HubHandsFreeTap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('hub-handsfree-tap', HubHandsFreeTap);
`;

export interface HandsFreeDeps {
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  startAudioTap: (
    stream: MediaStream,
    onChunk: (pcm: Int16Array, level: number) => void,
  ) => Promise<{ stop(): void }>;
  openListen: (handlers: LiveHandlers) => Promise<LiveConnection | null>;
  sendMessage: (text: string) => boolean;
  cancelBridge: () => void;
  isBridgeConnected: () => boolean;
  isBridgeStreaming: () => boolean;
  subscribeBridge: (fn: () => void) => () => void;
  installChatVoice: () => void;
  markNextReplyVoiced: () => void;
  clearNextReplyVoiced: () => void;
  cancelPendingVoice: () => void;
  stopChatVoice: () => void;
  isSpeakerActive: () => boolean;
  subscribeSpeaker: (fn: (speaking: boolean) => void) => () => void;
  stopHubVoiceClips: () => void;
  markChatUsed: () => void;
  isMicEnabled: () => boolean;
  isVoiceEnabled: () => boolean;
  now: () => number;
  setTimeoutFn: (fn: () => void, ms: number) => number;
  clearTimeoutFn: (id: number) => void;
}

async function defaultStartAudioTap(
  stream: MediaStream,
  onChunk: (pcm: Int16Array, level: number) => void,
): Promise<{ stop(): void }> {
  const ctx = new AudioContext();
  const url = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }));
  try {
    await ctx.audioWorklet.addModule(url);
  } catch (err) {
    URL.revokeObjectURL(url);
    void ctx.close();
    throw err;
  }
  URL.revokeObjectURL(url);

  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'hub-handsfree-tap');
  const resampler = new Resampler(ctx.sampleRate);
  let pending: Int16Array[] = [];
  let size = 0;

  node.port.onmessage = (event: MessageEvent<Float32Array>) => {
    const pcm = resampler.push(event.data);
    pending.push(pcm);
    size += pcm.length;
    if (size < INPUT_RATE / 10) return;
    const chunk = new Int16Array(size);
    let at = 0;
    for (const p of pending) {
      chunk.set(p, at);
      at += p.length;
    }
    pending = [];
    size = 0;
    onChunk(chunk, speechLevel(chunk));
  };

  source.connect(node);
  node.connect(ctx.destination);

  return {
    stop: () => {
      node.port.close();
      node.disconnect();
      source.disconnect();
      void ctx.close();
    },
  };
}

function createDefaultDeps(): HandsFreeDeps {
  return {
    getUserMedia: (constraints) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        return Promise.reject(Object.assign(new Error('No microphone'), { name: 'NotFoundError' }));
      }
      return navigator.mediaDevices.getUserMedia(constraints);
    },
    startAudioTap: defaultStartAudioTap,
    openListen: (handlers) => openLive('listen', handlers),
    sendMessage: (text) => getAssistantBridge().sendMessage(text),
    cancelBridge: () => getAssistantBridge().cancel(),
    isBridgeConnected: () => getAssistantBridge().getSnapshot().status === 'connected',
    isBridgeStreaming: () => getAssistantBridge().getSnapshot().streaming,
    subscribeBridge: (fn) => getAssistantBridge().subscribe(fn),
    installChatVoice: () => getChatVoice().install(),
    markNextReplyVoiced: () => getChatVoice().markNextReplyVoiced(),
    clearNextReplyVoiced: () => getChatVoice().clearNextReplyVoiced(),
    cancelPendingVoice: () => getChatVoice().cancelPending(),
    stopChatVoice: () => getChatVoice().stop(),
    isSpeakerActive: () => getChatVoice().speaker.speaking,
    subscribeSpeaker: (fn) => getChatVoice().speaker.onChange(fn),
    stopHubVoiceClips: () => getHubVoice().stop(),
    markChatUsed: () => getProactiveCoach().markChatUsed(),
    isMicEnabled: () => useGame.getState().settings.hubMic,
    isVoiceEnabled: () => useGame.getState().settings.hubVoice,
    now: () => Date.now(),
    setTimeoutFn: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeoutFn: (id) => window.clearTimeout(id),
  };
}

export class HandsFreeVoiceController {
  private readonly deps: HandsFreeDeps;
  private readonly detector: TurnDetector;
  private listeners = new Set<() => void>();
  private snapshot: HandsFreeSnapshot = {
    active: false,
    phase: 'idle',
    level: 0,
    inSpeech: false,
    interim: '',
    error: null,
    deviceId: '',
  };

  /** Incremented on every start/stop so stale async callbacks are ignored. */
  private sessionGen = 0;
  /** Incremented for every turn so transcripts finalize at most once. */
  private turnGen = 0;

  private stream: MediaStream | null = null;
  private trackCleanup: (() => void) | null = null;
  private audioTap: { stop(): void } | null = null;
  private conn: LiveConnection | null = null;
  private connState: 'closed' | 'opening' | 'open' = 'closed';
  private preRoll: Int16Array[] = [];
  private finals: string[] = [];
  private interim = '';
  private finalResolve: (() => void) | null = null;
  private finalTimer = 0;
  private offBridge: (() => void) | null = null;
  private offSpeaker: (() => void) | null = null;
  private offVisibility: (() => void) | null = null;
  private finalizedTurnGen = -1;
  private waitingForTurn = false;
  private pendingInterruption = false;

  constructor(deps?: Partial<HandsFreeDeps>, detector?: TurnDetector) {
    this.deps = { ...createDefaultDeps(), ...deps };
    this.detector = detector ?? new TurnDetector();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): HandsFreeSnapshot => this.snapshot;

  isActive(): boolean {
    return this.snapshot.active;
  }

  setDeviceId(deviceId: string): void {
    if (this.snapshot.deviceId === deviceId) return;
    this.update({ deviceId });
  }

  clearError(): void {
    if (this.snapshot.phase === 'error' || this.snapshot.error !== null) {
      this.update({ phase: this.snapshot.active ? this.snapshot.phase : 'idle', error: null });
    }
  }

  async start(deviceId = this.snapshot.deviceId): Promise<boolean> {
    if (this.snapshot.active) return true;
    if (!this.deps.isMicEnabled() || !this.deps.isVoiceEnabled()) {
      this.update({ active: false, phase: 'error', error: 'disabled', level: 0, inSpeech: false, interim: '' });
      return false;
    }
    if (!this.deps.isBridgeConnected()) {
      this.update({ active: false, phase: 'error', error: 'offline', level: 0, inSpeech: false, interim: '' });
      return false;
    }

    const gen = ++this.sessionGen;
    this.turnGen = 0;
    this.finalizedTurnGen = -1;
    this.waitingForTurn = false;
    this.preRoll = [];
    this.finals = [];
    this.interim = '';
    this.detector.reset();

    this.deps.installChatVoice();
    this.deps.stopHubVoiceClips();
    this.deps.stopChatVoice();
    this.attachGuards(gen);
    this.update({
      active: true,
      phase: 'connecting',
      level: 0,
      inSpeech: false,
      interim: '',
      error: null,
      deviceId,
    });

    let stream: MediaStream;
    try {
      stream = await this.deps.getUserMedia({
        audio: {
          ...(deviceId && { deviceId: { exact: deviceId } }),
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      if (gen !== this.sessionGen) return false;
      const name = (err as DOMException)?.name;
      const reason: ListenFailure = name === 'NotAllowedError' ? 'denied' : 'no-mic';
      this.fail(reason);
      return false;
    }

    if (gen !== this.sessionGen) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    if (!this.deps.isMicEnabled() || !this.deps.isVoiceEnabled()) {
      stream.getTracks().forEach((t) => t.stop());
      this.stop('disabled');
      return false;
    }

    this.stream = stream;
    const onTrackEnded = () => {
      if (gen === this.sessionGen) this.stop('permission-revoked');
    };
    const tracks = stream.getTracks();
    for (const track of tracks) track.addEventListener('ended', onTrackEnded);
    this.trackCleanup = () => {
      for (const track of tracks) track.removeEventListener('ended', onTrackEnded);
    };

    try {
      const tap = await this.deps.startAudioTap(stream, (pcm, level) => {
        if (gen !== this.sessionGen) return;
        this.onAudioChunk(pcm, level, gen);
      });
      if (gen !== this.sessionGen) {
        tap.stop();
        return false;
      }
      this.audioTap = tap;
    } catch {
      if (gen !== this.sessionGen) return false;
      this.fail('no-mic');
      return false;
    }

    this.update({ phase: 'listening', inSpeech: false, interim: '', error: null });
    return true;
  }

  /** Immediately stop voice mode and release mic, worklet, AudioContext, sockets, and timers. */
  stop(reason: HandsFreeReason = null): void {
    const wasActive = this.snapshot.active || this.stream !== null || this.audioTap !== null || this.conn !== null;
    this.sessionGen++;
    this.turnGen++;
    this.waitingForTurn = false;
    this.releaseAll();
    this.deps.clearNextReplyVoiced();
    this.deps.cancelPendingVoice();
    this.detector.reset();
    if (!wasActive && reason === null) return;
    this.update({
      active: false,
      phase: reason && reason !== 'hidden' ? 'error' : 'idle',
      level: 0,
      inSpeech: false,
      interim: '',
      error: reason && reason !== 'hidden' ? reason : null,
    });
  }

  /** Notify controller when settings change (mic/voice disabled while active). */
  syncSettings(): void {
    if (!this.snapshot.active) return;
    if (!this.deps.isMicEnabled() || !this.deps.isVoiceEnabled()) {
      this.stop('disabled');
    }
  }

  private fail(reason: HandsFreeReason): void {
    this.sessionGen++;
    this.releaseAll();
    this.detector.reset();
    this.update({
      active: false,
      phase: 'error',
      level: 0,
      inSpeech: false,
      interim: '',
      error: reason,
    });
  }

  private attachGuards(gen: number): void {
    this.offBridge = this.deps.subscribeBridge(() => {
      if (gen !== this.sessionGen) return;
      if (!this.deps.isBridgeConnected()) {
        this.stop('disconnected');
        return;
      }
      this.syncPhaseFromBridgeAndSpeaker();
    });

    this.offSpeaker = this.deps.subscribeSpeaker(() => {
      if (gen !== this.sessionGen) return;
      this.syncPhaseFromBridgeAndSpeaker();
    });

    if (typeof document !== 'undefined') {
      const onVisibility = () => {
        if (gen !== this.sessionGen) return;
        if (document.hidden) this.stop('hidden');
      };
      document.addEventListener('visibilitychange', onVisibility);
      this.offVisibility = () => document.removeEventListener('visibilitychange', onVisibility);
    }
  }

  private syncPhaseFromBridgeAndSpeaker(): void {
    if (!this.snapshot.active) return;
    if (this.snapshot.phase === 'finalizing' || this.snapshot.phase === 'connecting') return;
    if (this.detector.speaking && !this.pendingInterruption) return;

    const streaming = this.deps.isBridgeStreaming();
    const speaking = this.deps.isSpeakerActive();

    if (speaking) {
      this.waitingForTurn = false;
      this.deps.stopHubVoiceClips();
      if (this.snapshot.phase !== 'speaking') this.update({ phase: 'speaking' });
      return;
    }

    if (streaming) {
      if (this.snapshot.phase !== 'thinking') this.update({ phase: 'thinking' });
      return;
    }

    // Wait briefly between sendMessage and speaking start if speaker hasn't flipped yet.
    if (this.waitingForTurn) {
      this.waitingForTurn = false;
    }

    if (this.snapshot.phase === 'thinking' || this.snapshot.phase === 'speaking') {
      this.update({ phase: 'listening', inSpeech: false, interim: '' });
    }
  }

  private onAudioChunk(pcm: Int16Array, level: number, gen: number): void {
    if (gen !== this.sessionGen || !this.snapshot.active) return;

    if (!this.deps.isMicEnabled() || !this.deps.isVoiceEnabled()) {
      this.stop('disabled');
      return;
    }

    this.update({ level });

    const phase = this.snapshot.phase;
    let mode: DetectorMode = 'listening';
    if (this.finalizedTurnGen === this.turnGen || phase === 'connecting') {
      mode = 'paused';
    } else if (!this.detector.speaking && (phase === 'speaking' || phase === 'thinking')) {
      mode = phase;
    }

    // Keep the beginning of the utterance even when token setup takes longer
    // than the pre-roll. TurnDetector caps the utterance length.
    if (this.connState === 'opening' && mode !== 'paused') {
      this.preRoll.push(pcm);
    } else if (this.connState === 'closed' && mode !== 'paused') {
      this.pushPreRoll(pcm);
    }

    const event = this.detector.push(level, this.deps.now(), mode);

    if (event === 'barge-in') {
      // Capture the candidate, but let HUB finish if Live only hears noise.
      this.beginTurn(gen, true);
      return;
    }

    if (event === 'speech-start') {
      this.deps.stopHubVoiceClips();
      this.beginTurn(gen);
      return;
    }

    if (event === 'end-of-turn') {
      void this.finalizeTurn(gen, this.turnGen);
      return;
    }

    if (this.detector.speaking) {
      if (this.connState === 'open' && this.conn) {
        this.conn.send({
          realtimeInput: { audio: { data: pcmToBase64(pcm), mimeType: `audio/pcm;rate=${INPUT_RATE}` } },
        });
      }
    }
  }

  private confirmInterruption(): void {
    if (!this.pendingInterruption) return;
    this.pendingInterruption = false;
    this.update({ phase: this.detector.speaking ? 'listening' : 'finalizing', inSpeech: this.detector.speaking });
    this.deps.stopHubVoiceClips();
    this.deps.stopChatVoice();
    if (this.deps.isBridgeStreaming()) {
      this.deps.cancelPendingVoice();
      this.deps.cancelBridge();
    } else {
      this.deps.clearNextReplyVoiced();
    }
    this.waitingForTurn = false;
  }

  private beginTurn(gen: number, interrupting = false): void {
    this.pendingInterruption = interrupting;
    const turnGen = ++this.turnGen;
    this.closeConnection();
    this.finals = [];
    this.interim = '';
    this.connState = 'opening';
    if (!interrupting) this.update({ phase: 'listening', inSpeech: true, interim: '', error: null });

    void this.deps
      .openListen({
        onMessage: (msg) => {
          if (gen !== this.sessionGen || turnGen !== this.turnGen) return;
          const sc = msg.serverContent;
          if (!sc) return;
          if (sc.inputTranscription?.text) {
            this.finals.push(sc.inputTranscription.text);
            this.interim = '';
          } else if (sc.interimInputTranscription?.text) {
            this.interim = sc.interimInputTranscription.text;
          }
          const text = this.currentTranscript();
          if (this.pendingInterruption && containsSpeech(text)) this.confirmInterruption();
          this.update({ interim: text });
          if (sc.generationComplete || sc.turnComplete) {
            this.resolveFinalWait();
          }
        },
        onClose: () => {
          if (gen !== this.sessionGen || turnGen !== this.turnGen) return;
          this.conn = null;
          this.connState = 'closed';
          this.resolveFinalWait();
        },
      })
      .then((conn) => {
        if (gen !== this.sessionGen || turnGen !== this.turnGen) {
          conn?.close();
          return;
        }
        if (!conn) {
          this.connState = 'closed';
          this.detector.reset();
          this.fail('offline');
          return;
        }
        this.conn = conn;
        this.connState = 'open';
        this.flushPreRoll(conn);
        // If end-of-turn happened while connecting, flush audioStreamEnd immediately.
        if (this.finalizedTurnGen === turnGen) {
          conn.send({ realtimeInput: { audioStreamEnd: true } });
        }
      });
  }

  private async finalizeTurn(gen: number, turnGen: number): Promise<void> {
    if (gen !== this.sessionGen || turnGen !== this.turnGen) return;
    if (this.finalizedTurnGen === turnGen) return;
    this.finalizedTurnGen = turnGen;

    if (!this.pendingInterruption) this.update({ phase: 'finalizing', inSpeech: false });

    if (this.connState === 'open' && this.conn) {
      await new Promise<void>((resolve) => {
        this.finalResolve = resolve;
        this.finalTimer = this.deps.setTimeoutFn(resolve, FINAL_WAIT_MS);
        this.conn?.send({ realtimeInput: { audioStreamEnd: true } });
      });
    } else if (this.connState === 'opening') {
      await new Promise<void>((resolve) => {
        this.finalResolve = resolve;
        this.finalTimer = this.deps.setTimeoutFn(resolve, FINAL_WAIT_MS);
      });
    }

    if (gen !== this.sessionGen || turnGen !== this.turnGen) return;
    this.clearFinalWait();
    // A late socket must close instead of receiving audio from the next turn.
    this.turnGen++;

    const transcript = this.currentTranscript();
    this.closeConnection();
    this.preRoll = [];
    this.finals = [];
    this.interim = '';

    if (this.pendingInterruption) {
      this.pendingInterruption = false;
      this.update({ inSpeech: false, interim: '' });
      this.syncPhaseFromBridgeAndSpeaker();
      return;
    }
    if (!containsSpeech(transcript)) {
      this.deps.clearNextReplyVoiced();
      this.update({ phase: 'listening', inSpeech: false, interim: '' });
      return;
    }

    if (!this.deps.isBridgeConnected()) {
      this.stop('disconnected');
      return;
    }

    this.deps.markChatUsed();
    this.deps.stopHubVoiceClips();
    this.deps.markNextReplyVoiced();
    this.waitingForTurn = true;
    const sent = this.deps.sendMessage(transcript);
    if (!sent) {
      this.waitingForTurn = false;
      this.deps.clearNextReplyVoiced();
      this.update({ phase: 'listening', inSpeech: false, interim: '' });
      return;
    }

    this.update({ phase: 'thinking', inSpeech: false, interim: '' });
  }

  private pushPreRoll(pcm: Int16Array): void {
    this.preRoll.push(pcm);
    if (this.preRoll.length > PRE_ROLL_CHUNKS) {
      this.preRoll.splice(0, this.preRoll.length - PRE_ROLL_CHUNKS);
    }
  }

  private flushPreRoll(conn: LiveConnection): void {
    const chunks = this.preRoll;
    this.preRoll = [];
    for (const chunk of chunks) {
      conn.send({
        realtimeInput: { audio: { data: pcmToBase64(chunk), mimeType: `audio/pcm;rate=${INPUT_RATE}` } },
      });
    }
  }

  private currentTranscript(): string {
    return [...this.finals, this.interim].join(' ').replace(/\s+/g, ' ').trim();
  }

  private resolveFinalWait(): void {
    const fn = this.finalResolve;
    this.clearFinalWait();
    fn?.();
  }

  private clearFinalWait(): void {
    if (this.finalTimer) {
      this.deps.clearTimeoutFn(this.finalTimer);
      this.finalTimer = 0;
    }
    this.finalResolve = null;
  }

  private closeConnection(): void {
    this.connState = 'closed';
    const conn = this.conn;
    this.conn = null;
    conn?.close();
  }

  private releaseAll(): void {
    this.pendingInterruption = false;
    this.resolveFinalWait();
    this.closeConnection();
    this.audioTap?.stop();
    this.audioTap = null;
    this.trackCleanup?.();
    this.trackCleanup = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.offBridge?.();
    this.offBridge = null;
    this.offSpeaker?.();
    this.offSpeaker = null;
    this.offVisibility?.();
    this.offVisibility = null;
    this.preRoll = [];
    this.finals = [];
    this.interim = '';
  }

  private update(patch: Partial<HandsFreeSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }
}

let shared: HandsFreeVoiceController | null = null;

export function getHandsFreeVoice(): HandsFreeVoiceController {
  shared ??= new HandsFreeVoiceController();
  return shared;
}
