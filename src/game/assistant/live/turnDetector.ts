/**
 * Pure, deterministic turn detector for hands-free HUB voice mode.
 *
 * Operates on normalized speech-band levels (0..1) arriving roughly
 * every 100 ms. Uses an adaptive noise floor so steady room noise does not trigger
 * turns, requires consecutive active frames to reject mouse clicks/taps, allows
 * natural hesitations before finalizing, and uses a stricter sustained threshold
 * while HUB is speaking to guard against self-echo during barge-in.
 */

export type DetectorMode = 'listening' | 'speaking' | 'thinking' | 'paused';
export type DetectorEvent = 'none' | 'speech-start' | 'end-of-turn' | 'barge-in';

/** Score a ~100 ms chunk of 16 kHz PCM without modifying the audio sent to Live.
 * A peak meter treats a single key strike like a whole syllable. Measure energy
 * in 20 ms windows instead and require it in the majority of the chunk.
 */
export function speechLevel(pcm: Int16Array): number {
  const windows: number[] = [];
  let prev = pcm[0] ?? 0;
  let filtered = 0;
  for (let start = 0; start + 320 <= pcm.length; start += 320) {
    let energy = 0;
    let crossings = 0;
    for (let i = start; i < start + 320; i++) {
      // High-pass around 120 Hz to attenuate handling noise and DC offset.
      const sample = 0.955 * (filtered + pcm[i] - prev);
      prev = pcm[i];
      if ((sample < 0) !== (filtered < 0)) crossings++;
      filtered = sample;
      energy += sample * sample;
    }
    // Reject low rumble and broadband hiss as turn starters.
    windows.push(crossings >= 3 && crossings <= 100 ? energy / 320 : 0);
  }
  windows.sort((a, b) => b - a);
  const rms = Math.sqrt(windows[Math.floor(windows.length / 2)] ?? 0);
  return Math.max(0, 1 + Math.log10(rms / 32768) / 3);
}

export interface TurnDetectorConfig {
  /** Minimum absolute level (0..1) considered speech even in a silent room. */
  minSpeechLevel: number;
  /** Offset above the adaptive noise floor required to count as speech. */
  noiseMargin: number;
  /** Extra offset required while HUB is speaking (echo-cancellation guard). */
  bargeInMargin: number;
  /** Consecutive speech frames required to open a turn (~200 ms at 100 ms/frame). */
  onsetFrames: number;
  /** Consecutive speech frames required to interrupt HUB (~300 ms at 100 ms/frame). */
  bargeInFrames: number;
  /** Silence duration after speech before finalizing the turn. */
  endSilenceMs: number;
  /** Hard cap for a single utterance (stays safely under the 30 s Live session limit). */
  maxTurnMs: number;
  /** Initial assumed noise floor before quiet samples arrive. */
  initialNoiseFloor: number;
  /** Maximum value the noise floor can drift up to. */
  maxNoiseFloor: number;
}

export const DEFAULT_DETECTOR_CONFIG: TurnDetectorConfig = {
  minSpeechLevel: 0.24,
  noiseMargin: 0.14,
  bargeInMargin: 0.22,
  onsetFrames: 2,
  bargeInFrames: 3,
  endSilenceMs: 1300,
  maxTurnMs: 25_000,
  initialNoiseFloor: 0.08,
  maxNoiseFloor: 0.45,
};

export class TurnDetector {
  private readonly cfg: TurnDetectorConfig;
  private noiseFloor: number;
  private speechStreak = 0;
  private inSpeech = false;
  private turnStartMs = 0;
  private lastSpeechMs = 0;

  constructor(config: Partial<TurnDetectorConfig> = {}) {
    this.cfg = { ...DEFAULT_DETECTOR_CONFIG, ...config };
    this.noiseFloor = this.cfg.initialNoiseFloor;
  }

  get speaking(): boolean {
    return this.inSpeech;
  }

  get floor(): number {
    return this.noiseFloor;
  }

  reset(): void {
    this.speechStreak = 0;
    this.inSpeech = false;
    this.turnStartMs = 0;
    this.lastSpeechMs = 0;
  }

  /** Begin a fresh in-speech turn immediately (e.g., right after barge-in). */
  enterSpeech(nowMs: number): void {
    this.inSpeech = true;
    this.speechStreak = 0;
    this.turnStartMs = nowMs;
    this.lastSpeechMs = nowMs;
  }

  /** Current threshold for the given mode. */
  threshold(mode: DetectorMode): number {
    const margin =
      mode === 'speaking' || mode === 'thinking'
        ? this.cfg.bargeInMargin
        : this.cfg.noiseMargin;
    const base = this.noiseFloor + margin;
    const minLevel =
      mode === 'speaking' || mode === 'thinking'
        ? Math.max(this.cfg.minSpeechLevel + 0.08, 0.32)
        : this.cfg.minSpeechLevel;
    return Math.min(0.95, Math.max(minLevel, base));
  }

  /**
   * Process one mic level frame and return any turn-taking event.
   * No events fire while `mode === 'paused'`.
   */
  push(level: number, nowMs: number, mode: DetectorMode): DetectorEvent {
    const clamped = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
    if (mode === 'paused') {
      this.speechStreak = 0;
      return 'none';
    }

    const thresh = this.threshold(mode);
    const isVoice = clamped >= thresh;

    if (mode === 'speaking' || mode === 'thinking') {
      if (isVoice) {
        this.speechStreak += 1;
        if (this.speechStreak >= this.cfg.bargeInFrames) {
          this.enterSpeech(nowMs);
          return 'barge-in';
        }
      } else {
        this.speechStreak = 0;
        // Slowly track room floor downward or upward during quiet frames.
        this.adaptNoiseFloor(clamped);
      }
      return 'none';
    }

    // Listening mode
    if (!this.inSpeech) {
      if (isVoice) {
        this.speechStreak += 1;
        if (this.speechStreak >= this.cfg.onsetFrames) {
          this.enterSpeech(nowMs);
          return 'speech-start';
        }
      } else {
        this.speechStreak = 0;
        this.adaptNoiseFloor(clamped);
      }
      return 'none';
    }

    // Already inside a turn
    if (isVoice) {
      this.lastSpeechMs = nowMs;
    } else if (clamped < this.noiseFloor + this.cfg.noiseMargin * 0.5) {
      this.adaptNoiseFloor(clamped);
    }

    const silenceMs = nowMs - this.lastSpeechMs;
    const durationMs = nowMs - this.turnStartMs;
    if (silenceMs >= this.cfg.endSilenceMs || durationMs >= this.cfg.maxTurnMs) {
      this.reset();
      return 'end-of-turn';
    }

    return 'none';
  }

  private adaptNoiseFloor(sample: number): void {
    // Track down faster than up so loud speech tails don't inflate the floor.
    const alpha = sample < this.noiseFloor ? 0.15 : 0.03;
    const next = this.noiseFloor + (sample - this.noiseFloor) * alpha;
    this.noiseFloor = Math.max(0.02, Math.min(this.cfg.maxNoiseFloor, next));
  }
}
