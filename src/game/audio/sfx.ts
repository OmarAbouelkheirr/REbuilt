/**
 * Placeholder UI and world sounds synthesised with Web Audio (no audio files).
 * Final sounds come from the audio plan (AUDIOVISUAL_SPEC, decision D-13).
 */
export type Sfx =
  | 'click'
  | 'select'
  | 'order'
  | 'place'
  | 'deliver'
  | 'pickup'
  | 'error'
  | 'objective'
  | 'unlock'
  | 'boot'
  | 'complete'
  | 'run'
  | 'step'
  | 'dialogue'
  | 'repair'
  | 'horn'
  | 'scan';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let background: GainNode | null = null;
const voices = new Set<object>();
const DUCK_GAIN = 0.32;

/** Keep the player volume independent of speech and overlapping voice sources. */
export function setSpeechActive(owner: object, active: boolean): void {
  const wasDucked = voices.size > 0;
  if (active) voices.add(owner);
  else voices.delete(owner);
  const duck = voices.size > 0;
  if (wasDucked === duck || !background || !ctx) return;
  // A fast attack clears the first syllable. Release gradually across short pauses.
  background.gain.setTargetAtTime(duck ? DUCK_GAIN : 1, ctx.currentTime, duck ? 0.025 : 0.16);
}

let volume = 0.7;
let ambience: {
  stop: () => void;
  update: (hour: number, generatorOnline: boolean) => void;
} | null = null;

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = volume;
    background = ctx.createGain();
    background.gain.value = voices.size ? DUCK_GAIN : 1;
    master.connect(background);
    background.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: master! };
}

export function setVolume(v: number): void {
  volume = v;
  if (master) master.gain.value = v;
}

function tone(
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  glideTo?: number,
): void {
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + start;
  const osc = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(start: number, dur: number, gain: number, freq: number): void {
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + start;
  const buf = a.ctx.createBuffer(1, Math.ceil(a.ctx.sampleRate * dur), a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const f = a.ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = a.ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.out);
  src.start(t0);
}

const last = new Map<Sfx, number>();

const SFX_FILES: Partial<Record<Sfx, { url: string; gain: number; jitter?: number }>> = {
  click: { url: '/assets/audio/click.ogg', gain: 0.45 },
  select: { url: '/assets/audio/select.ogg', gain: 0.42 },
  order: { url: '/assets/audio/order.ogg', gain: 0.45 },
  place: { url: '/assets/audio/place.wav', gain: 0.55, jitter: 0.08 },
  deliver: { url: '/assets/audio/deliver.ogg', gain: 0.42, jitter: 0.06 },
  pickup: { url: '/assets/audio/pickup.wav', gain: 0.4, jitter: 0.1 },
  error: { url: '/assets/audio/error.ogg', gain: 0.5 },
  objective: { url: '/assets/audio/objective.ogg', gain: 0.5 },
  unlock: { url: '/assets/audio/unlock.ogg', gain: 0.5 },
  boot: { url: '/assets/audio/boot.ogg', gain: 0.55 },
  complete: { url: '/assets/audio/complete.ogg', gain: 0.52 },
  run: { url: '/assets/audio/run.ogg', gain: 0.32 },
  step: { url: '/assets/audio/step.ogg', gain: 0.35 },
  dialogue: { url: '/assets/audio/dialogue.ogg', gain: 0.28, jitter: 0.1 },
  repair: { url: '/assets/audio/repair.ogg', gain: 0.5, jitter: 0.08 },
  scan: { url: '/assets/audio/scan.mp3', gain: 0.48 },
};

const bufferCache = new Map<string, AudioBuffer>();
const bufferLoading = new Set<string>();

function loadBuffer(url: string): AudioBuffer | null {
  const hit = bufferCache.get(url);
  if (hit) return hit;
  const a = audio();
  if (!a || bufferLoading.has(url) || typeof fetch === 'undefined') return null;
  bufferLoading.add(url);
  void fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((ab) => (ab ? a.ctx.decodeAudioData(ab) : null))
    .then((decoded) => {
      if (decoded) bufferCache.set(url, decoded);
    })
    .catch(() => {
      // Fall back silently to synthesized tone in headless/offline environments
    });
  return null;
}

function playSample(s: Sfx): boolean {
  const spec = SFX_FILES[s];
  if (!spec) return false;
  const a = audio();
  if (!a) return false;
  const buf = loadBuffer(spec.url);
  if (!buf) return false;
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  if (spec.jitter) {
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * spec.jitter;
  }
  const g = a.ctx.createGain();
  g.gain.value = spec.gain;
  src.connect(g).connect(a.out);
  src.start();
  return true;
}

export function play(s: Sfx): void {
  const now = performance.now();
  // Avoid machine-gun repeats of the same sound.
  if (now - (last.get(s) ?? 0) < 60) return;
  last.set(s, now);
  if (playSample(s)) return;
  switch (s) {
    case 'click':
      tone(900, 0, 0.05, 'triangle', 0.12);
      break;
    case 'select':
      tone(620, 0, 0.07, 'triangle', 0.12);
      tone(930, 0.04, 0.08, 'triangle', 0.09);
      break;
    case 'order':
      tone(520, 0, 0.08, 'sine', 0.14, 700);
      break;
    case 'place':
      noise(0, 0.18, 0.35, 420);
      tone(180, 0, 0.18, 'sine', 0.2, 120);
      break;
    case 'deliver':
      tone(784, 0, 0.09, 'triangle', 0.1);
      tone(1046, 0.06, 0.12, 'triangle', 0.08);
      break;
    case 'pickup':
      noise(0, 0.1, 0.2, 1600);
      break;
    case 'error':
      tone(220, 0, 0.16, 'square', 0.06, 160);
      tone(160, 0.12, 0.2, 'square', 0.05);
      break;
    case 'objective':
      tone(660, 0, 0.12, 'triangle', 0.12);
      tone(990, 0.09, 0.22, 'triangle', 0.11);
      break;
    case 'unlock':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.08, 0.5, 'sine', 0.1));
      tone(1568, 0.34, 0.8, 'sine', 0.05);
      break;
    case 'boot':
      tone(110, 0, 1.6, 'sawtooth', 0.04, 440);
      [262, 392, 523, 784].forEach((f, i) => tone(f, 1.0 + i * 0.12, 0.9, 'sine', 0.08));
      break;
    case 'complete':
      [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.1, 0.6, 'triangle', 0.09));
      break;
    case 'run':
      tone(440, 0, 0.08, 'triangle', 0.12, 880);
      break;
    case 'step':
      tone(740, 0, 0.05, 'square', 0.04);
      break;
    case 'dialogue':
      tone(500 + Math.random() * 80, 0, 0.04, 'sine', 0.04);
      break;
    case 'repair':
      noise(0, 0.25, 0.4, 2600);
      tone(880, 0.1, 0.25, 'triangle', 0.08);
      break;
    case 'horn':
      // Punchy dual-tone 4x4 air horn (F#4 + A#4 chord, double honk)
      tone(370, 0, 0.14, 'sawtooth', 0.22);
      tone(466, 0, 0.14, 'sawtooth', 0.2);
      tone(370, 0, 0.14, 'triangle', 0.16);
      tone(370, 0.18, 0.22, 'sawtooth', 0.24);
      tone(466, 0.18, 0.22, 'sawtooth', 0.22);
      tone(370, 0.18, 0.22, 'triangle', 0.18);
      break;
    case 'scan':
      tone(520, 0, 0.35, 'sine', 0.1, 1240);
      tone(880, 0.12, 0.35, 'triangle', 0.06, 1560);
      break;
  }
}

/** Real valley birds/wind day ambience, night crickets, and subtle generator hum with smooth crossfading. */
export function startAmbience(): void {
  const a = audio();
  if (!a || ambience) return;

  // Pre-warm common UI & world SFX buffers on game start
  for (const spec of Object.values(SFX_FILES)) {
    if (spec) loadBuffer(spec.url);
  }

  let stopped = false;
  const dayGain = a.ctx.createGain();
  dayGain.gain.value = 0.0001;
  dayGain.connect(a.out);

  const nightGain = a.ctx.createGain();
  nightGain.gain.value = 0.0001;
  nightGain.connect(a.out);

  const genGain = a.ctx.createGain();
  genGain.gain.value = 0.0001;
  genGain.connect(a.out);

  const sources: AudioBufferSourceNode[] = [];
  const startLoop = (url: string, targetGain: GainNode) => {
    if (typeof fetch === 'undefined') return;
    void fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((ab) => (ab ? a.ctx.decodeAudioData(ab) : null))
      .then((decoded) => {
        if (!decoded || stopped) return;
        const src = a.ctx.createBufferSource();
        src.buffer = decoded;
        src.loop = true;
        src.connect(targetGain);
        src.start();
        sources.push(src);
      })
      .catch(() => {
        // Ignore in headless/offline environments
      });
  };

  startLoop('/assets/audio/ambience_day.ogg', dayGain);
  startLoop('/assets/audio/ambience_night.mp3', nightGain);
  startLoop('/assets/audio/generator_loop.wav', genGain);

  ambience = {
    stop: () => {
      stopped = true;
      for (const s of sources) {
        try {
          s.stop();
        } catch {
          // already stopped
        }
      }
      sources.length = 0;
    },
    update: (hour: number, generatorOnline: boolean) => {
      const h = ((hour % 24) + 24) % 24;
      const isNight = h < 6 || h >= 18;
      const now = a.ctx.currentTime;
      dayGain.gain.setTargetAtTime(isNight ? 0.0001 : 0.14, now, 1.2);
      nightGain.gain.setTargetAtTime(isNight ? 0.11 : 0.0001, now, 1.2);
      genGain.gain.setTargetAtTime(generatorOnline ? (isNight ? 0.075 : 0.055) : 0.0001, now, 0.8);
    },
  };
}

export function updateAmbience(hour: number, generatorOnline: boolean): void {
  ambience?.update(hour, generatorOnline);
}

export function stopAmbience(): void {
  ambience?.stop();
  ambience = null;
}
