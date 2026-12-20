/**
 * HUB reads a finished chat reply aloud through Gemini Live (voice locked by the
 * server token). Audio streams in as 24 kHz PCM and plays as it arrives.
 */
import { base64ToPcm, openLive, type LiveConnection, type VoiceTone } from './liveSession';
import { setSpeechActive } from '../../audio/sfx';

const OUTPUT_RATE = 24000;

export class LiveSpeaker {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private meter: AnalyserNode | null = null;
  private samples = new Float32Array(512);

  /** Measure playing audio, including scheduled gaps, without storing a recording. */
  outputLevel(): number {
    if (!this.speaking || !this.meter) return 0;
    this.meter.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const sample of this.samples) sum += sample * sample;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 8);
  }
  private conn: LiveConnection | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private playAt = 0;
  private token = 0;
  private drainTimer = 0;
  private volume = 0.7;
  private listeners = new Set<(speaking: boolean) => void>();
  speaking = false;
  tone: VoiceTone = 'neutral';

  /** Dismissing a cue must never stop a newer chat reply. */
  speakCue(text: string, volume: number, tone: VoiceTone): () => void {
    void this.speak(text, volume, tone);
    const token = this.token;
    return () => { if (token === this.token) this.stop(); };
  }

  onChange(fn: (speaking: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.gain) this.gain.gain.value = this.volume;
    setSpeechActive(this, this.sources.size > 0 && this.volume > 0);
  }

  /** Read `text` aloud, replacing anything HUB is saying. Resolves when playback is scheduled to end. */
  async speak(text: string, volume: number, tone: VoiceTone = 'neutral'): Promise<void> {
    this.stop();
    this.tone = tone;
    const token = this.token;
    if (!text.trim()) return;
    this.setVolume(volume);
    const ctx = this.audio();
    if (!ctx) return;
    this.setSpeaking(true);
    await this.run(text, token, 0);
  }

  stop(): void {
    this.token++;
    if (this.drainTimer) {
      window.clearTimeout(this.drainTimer);
      this.drainTimer = 0;
    }
    this.conn?.close();
    this.conn = null;
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        // already stopped
      }
    }
    this.sources.clear();
    setSpeechActive(this, false);
    this.playAt = 0;
    this.setSpeaking(false);
  }

  private async run(text: string, token: number, attempt: number): Promise<void> {
    let gotAudio = false;
    let finished = false;
    const conn = await openLive(
      'speak',
      {
        onMessage: (msg) => {
          if (token !== this.token) return;
          for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              gotAudio = true;
              this.enqueue(base64ToPcm(part.inlineData.data), token);
            }
          }
          if (msg.serverContent?.turnComplete) {
            finished = true;
            this.conn?.close();
            this.conn = null;
            this.endWhenDrained(token);
          }
        },
        onClose: (failed) => {
          if (token !== this.token || finished) return;
          this.conn = null;
          // A session that died before any audio (usually a spent quota) retries on the next model.
          if (failed && !gotAudio && attempt < 3) void this.run(text, token, attempt + 1);
          else this.endWhenDrained(token);
        },
      },
      attempt, this.tone,
    );
    if (token !== this.token) {
      conn?.close();
      return;
    }
    if (!conn) {
      this.setSpeaking(false);
      return;
    }
    this.conn = conn;
    conn.send({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true } });
  }

  private audio(): AudioContext | null {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(this.ctx.destination);
      if (this.ctx.createAnalyser) {
        this.meter = this.ctx.createAnalyser();
        this.meter.fftSize = this.samples.length;
        this.gain.connect(this.meter);
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private enqueue(pcm: Int16Array, token: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.gain || token !== this.token || pcm.length === 0) return;
    const buffer = ctx.createBuffer(1, pcm.length, OUTPUT_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 32768;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gain);
    // A small lead keeps the first chunks from stuttering.
    this.playAt = Math.max(this.playAt, ctx.currentTime + 0.05);
    source.start(this.playAt);
    this.playAt += buffer.duration;
    this.sources.add(source);
    setSpeechActive(this, this.volume > 0);
    source.onended = () => {
      if (this.sources.delete(source) && !this.sources.size) setSpeechActive(this, false);
    };
  }

  private endWhenDrained(token: number): void {
    if (this.drainTimer) window.clearTimeout(this.drainTimer);
    const ctx = this.ctx;
    const wait = ctx ? Math.max(0, this.playAt - ctx.currentTime) * 1000 : 0;
    this.drainTimer = window.setTimeout(() => {
      this.drainTimer = 0;
      if (token === this.token) this.setSpeaking(false);
    }, wait);
  }

  private setSpeaking(speaking: boolean): void {
    if (this.speaking === speaking) return;
    this.speaking = speaking;
    for (const fn of this.listeners) fn(speaking);
  }
}
