/**
 * HUB's spoken voice: pre-generated clips for fixed lines (story dialogue and
 * proactive nudges). Clips come from scripts/voice-generate.mjs and live under
 * /assets/audio/voice/hub/<lang>/<id>.mp3. A line without a clip stays text only.
 *
 * One voice plays at a time. A new line stops the current one. Delivery per age
 * is a small playback-rate change with pitch preserved, so HUB keeps one voice.
 */
import type { AgeBand } from '../assistant/profile';
import heroCatalog from '../content/voice/heroVoiceLines.json';
import hubCatalog from '../content/voice/hubVoiceLines.json';
import maraCatalog from '../content/voice/maraVoiceLines.json';
import teoCatalog from '../content/voice/teoVoiceLines.json';
import { setSpeechActive } from './sfx';

export type VoiceLang = 'en' | 'ar';
export type VoiceSpeaker = 'hub' | 'mara' | 'teo' | 'hero';

const VOICE_ROOT = '/assets/audio/voice';

/** Slightly slower for young players, slightly brisker for adults. */
export const AGE_PLAYBACK_RATE: Record<AgeBand, number> = {
  under_10: 0.9,
  '10_13': 0.95,
  '14_17': 1,
  '18_plus': 1.05,
};

const CATALOGS: ReadonlyArray<{ speaker: VoiceSpeaker; lines: ReadonlyArray<{ id: string; en: string }> }> = [
  { speaker: 'hub', lines: hubCatalog.lines },
  { speaker: 'mara', lines: maraCatalog.lines },
  { speaker: 'teo', lines: teoCatalog.lines },
  { speaker: 'hero', lines: heroCatalog.lines },
];

const idByEnglish = new Map<string, string>();
const speakerById = new Map<string, VoiceSpeaker>();
for (const { speaker, lines } of CATALOGS) {
  for (const line of lines) {
    idByEnglish.set(line.en, line.id);
    speakerById.set(line.id, speaker);
  }
}

/** The clip id for a spoken line as the game shows it in English, if one exists. */
export function voiceIdForText(text: string): string | null {
  return idByEnglish.get(text) ?? null;
}

export function voiceIdForNudge(reason: string): string | null {
  const id = `nudge.${reason}`;
  return speakerById.has(id) ? id : null;
}

export function clipUrl(id: string, lang: VoiceLang): string {
  const speaker = speakerById.get(id) ?? 'hub';
  return `${VOICE_ROOT}/${speaker}/${lang}/${id}.mp3`;
}

export interface VoiceOptions {
  lang: VoiceLang;
  ageBand: AgeBand | null;
  /** 0–1 master volume from Settings. */
  volume: number;
  enabled: boolean;
}

/** Minimal audio element surface, so tests can pass a fake. */
export interface VoiceAudio {
  src: string;
  volume: number;
  playbackRate: number;
  preservesPitch?: boolean;
  onplaying?: (() => void) | null;
  onwaiting?: (() => void) | null;
  onpause?: (() => void) | null;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play(): Promise<void>;
  pause(): void;
}

export class HubVoice {
  private playing = false;

  private setPlaying(playing: boolean): void {
    this.playing = playing;
    setSpeechActive(this, playing && (this.audio?.volume ?? 0) > 0);
  }

  private audio: VoiceAudio | null = null;
  private queue: string[] = [];
  private opts: VoiceOptions | null = null;
  /** Increases on every speak/stop so callbacks from an older line are ignored. */
  private token = 0;

  constructor(private readonly createAudio: () => VoiceAudio | null) {}

  /**
   * Speak clip ids in order, replacing whatever HUB was saying. Returns a token; pass it
   * to stop() so a caller only silences its own line, not a newer one.
   */
  speak(ids: Array<string | null | undefined>, opts: VoiceOptions): number {
    this.stop();
    if (!opts.enabled || opts.volume <= 0) return this.token;
    this.queue = ids.filter((id): id is string => Boolean(id));
    this.opts = opts;
    this.next(this.token);
    return this.token;
  }

  stop(token?: number): void {
    if (token !== undefined && token !== this.token) return;
    this.token++;
    this.setPlaying(false);
    this.queue = [];
    if (this.audio) {
      this.audio.onplaying = this.audio.onwaiting = this.audio.onpause = null;
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
    }
  }

  /** Change volume while a line plays (Settings slider). */
  setVolume(volume: number): void {
    if (this.opts) this.opts = { ...this.opts, volume };
    if (this.audio) this.audio.volume = clamp01(volume);
    this.setPlaying(this.playing);
  }

  private next(token: number): void {
    if (token !== this.token || !this.opts) return;
    const id = this.queue.shift();
    if (!id) return;
    if (!this.audio) this.audio = this.createAudio();
    const audio = this.audio;
    if (!audio) return;
    const valid = () => token === this.token && audio.onended === advance;
    const advance = () => {
      if (!valid()) return;
      audio.onplaying = audio.onwaiting = audio.onpause = audio.onended = audio.onerror = null;
      this.setPlaying(false);
      this.next(token);
    };
    audio.onplaying = () => { if (valid()) this.setPlaying(true); };
    audio.onpause = audio.onwaiting = () => { if (valid()) this.setPlaying(false); };
    audio.onended = advance;
    // A missing or broken clip skips to the next line; the text is still on screen.
    audio.onerror = advance;
    audio.src = clipUrl(id, this.opts.lang);
    audio.volume = clamp01(this.opts.volume);
    audio.playbackRate = this.opts.ageBand ? AGE_PLAYBACK_RATE[this.opts.ageBand] : 1;
    audio.preservesPitch = true;
    // Browsers block audio before the first click; HUB then stays silent for that line.
    audio.play().catch(() => undefined);
  }
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

let shared: HubVoice | null = null;

export function getHubVoice(): HubVoice {
  if (!shared) {
    shared = new HubVoice(() => (typeof Audio === 'undefined' ? null : (new Audio() as VoiceAudio)));
  }
  return shared;
}
