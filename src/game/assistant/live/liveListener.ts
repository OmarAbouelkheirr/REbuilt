/**
 * The player talks to HUB: the mic streams 16 kHz PCM to a Gemini Live
 * transcription session and the final transcript becomes a normal chat message.
 */
import { openLive, pcmToBase64, type LiveConnection } from './liveSession';

export const INPUT_RATE = 16000;
const MAX_TALK_MS = 30_000;
const FINAL_WAIT_MS = 2500;

/** Streams any input rate down to 16 kHz Int16, keeping position across chunks. */
export class Resampler {
  private pos = 0;
  private last = 0;
  constructor(private readonly inRate: number) {}

  push(input: Float32Array): Int16Array {
    const step = this.inRate / INPUT_RATE;
    const out: number[] = [];
    // pos is measured from the sample before input[0] (held in `last`), so index -1 is `last`.
    while (this.pos < input.length) {
      const i = Math.floor(this.pos);
      const frac = this.pos - i;
      const a = i === 0 ? this.last : input[i - 1];
      const b = input[i];
      out.push(a + (b - a) * frac);
      this.pos += step;
    }
    this.pos -= input.length;
    if (input.length) this.last = input[input.length - 1];
    const pcm = new Int16Array(out.length);
    for (let k = 0; k < out.length; k++) {
      const s = Math.max(-1, Math.min(1, out[k]));
      pcm[k] = Math.round(s < 0 ? s * 32768 : s * 32767);
    }
    return pcm;
  }
}

const WORKLET = `
class HubMicTap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('hub-mic-tap', HubMicTap);
`;

export type ListenFailure = 'no-mic' | 'denied' | 'offline' | 'no-speech';

/** Logarithmic meter, from -60 dBFS to full scale. */
export function micLevel(samples: Int16Array): number {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return Math.max(0, 1 + Math.log10(peak / 32768) / 3);
}

export class LiveListener {
  private conn: LiveConnection | null = null;
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private finals: string[] = [];
  private interim = '';
  private finish: (() => void) | null = null;
  private timer = 0;
  private finalTimer = 0;
  private gen = 0;
  listening = false;

  /**
   * Start the mic. `onInterim` receives the running transcript; `onAutoStop` fires
   * when the 30 s cap ends the turn. Returns a failure reason, or null when listening.
   */
  async start(
    onInterim: (text: string) => void,
    onAutoStop: () => void,
    deviceId = '',
    onLevel?: (level: number) => void,
  ): Promise<ListenFailure | null> {
    if (this.listening) return null;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return 'no-mic';
    const gen = ++this.gen;
    this.finals = [];
    this.interim = '';
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(deviceId && { deviceId: { exact: deviceId } }),
          channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true,
        },
      });
    } catch (err) {
      return (err as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'no-mic';
    }
    if (gen !== this.gen) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    this.stream = stream;
    const conn = await openLive('listen', {
      onMessage: (msg) => {
        if (gen !== this.gen) return;
        const sc = msg.serverContent;
        if (!sc) return;
        if (sc.inputTranscription?.text) {
          this.finals.push(sc.inputTranscription.text);
          this.interim = '';
        } else if (sc.interimInputTranscription?.text) {
          this.interim = sc.interimInputTranscription.text;
        }
        onInterim(this.text());
        if (sc.generationComplete || sc.turnComplete) this.finish?.();
      },
      onClose: () => {
        if (gen === this.gen) this.finish?.();
      },
    });
    if (gen !== this.gen) {
      conn?.close();
      return null;
    }
    if (!conn) {
      this.release();
      return 'offline';
    }
    this.conn = conn;
    try {
      await this.tapMic(conn, onLevel);
    } catch {
      if (gen === this.gen) this.release();
      return 'no-mic';
    }
    if (gen !== this.gen) {
      this.release();
      return null;
    }
    this.listening = true;
    this.timer = window.setTimeout(onAutoStop, MAX_TALK_MS);
    return null;
  }

  /** Stop the mic and resolve with everything the player said. */
  async stop(): Promise<string> {
    if (!this.listening) return '';
    const gen = this.gen;
    this.listening = false;
    window.clearTimeout(this.timer);
    this.releaseMic();
    const conn = this.conn;
    if (conn) {
      const done = new Promise<void>((resolve) => {
        this.finish = resolve;
        this.finalTimer = window.setTimeout(resolve, FINAL_WAIT_MS);
      });
      conn.send({ realtimeInput: { audioStreamEnd: true } });
      await done;
      window.clearTimeout(this.finalTimer);
      this.finalTimer = 0;
    }
    if (gen !== this.gen) return '';
    this.finish = null;
    this.release();
    return this.text();
  }

  /** Drop the turn without sending anything. */
  cancel(): void {
    this.gen++;
    this.listening = false;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.finalTimer);
    this.finalTimer = 0;
    const finish = this.finish;
    this.finish = null;
    finish?.();
    this.release();
  }

  private text(): string {
    return [...this.finals, this.interim].join(' ').replace(/\s+/g, ' ').trim();
  }

  private async tapMic(conn: LiveConnection, onLevel?: (level: number) => void): Promise<void> {
    const ctx = new AudioContext();
    this.ctx = ctx;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const source = ctx.createMediaStreamSource(this.stream!);
    const node = new AudioWorkletNode(ctx, 'hub-mic-tap');
    this.node = node;
    const resampler = new Resampler(ctx.sampleRate);
    // Batch ~100 ms per message instead of one per 128-sample render quantum.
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
      onLevel?.(micLevel(chunk));
      conn.send({ realtimeInput: { audio: { data: pcmToBase64(chunk), mimeType: `audio/pcm;rate=${INPUT_RATE}` } } });
    };
    source.connect(node);
    // The tap writes no output; connecting it keeps the graph pulling it in every browser.
    node.connect(ctx.destination);
  }

  private releaseMic(): void {
    this.node?.port.close();
    this.node?.disconnect();
    this.node = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    void this.ctx?.close();
    this.ctx = null;
  }

  private release(): void {
    this.releaseMic();
    this.conn?.close();
    this.conn = null;
  }
}
