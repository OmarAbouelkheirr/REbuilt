/**
 * Quiet UI sounds synthesised with Web Audio, plus the background ambience.
 * Most game events are deliberately silent; see play().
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

const last = new Map<Sfx, number>();

/** One soft tick for every basic interaction: pressing, selecting, giving an order, placing. */
function tick(): void {
  tone(700, 0, 0.045, 'sine', 0.035);
}

/** One short, quiet note when something is achieved. */
function chime(): void {
  tone(880, 0, 0.28, 'sine', 0.04);
}

/**
 * Only basic interaction and achievement make a sound, and both are kept soft. Running code,
 * stepping, hauling, repairs, errors, scans and chatter stay silent; the background ambience
 * and the spoken voices carry the rest.
 */
export function play(s: Sfx): void {
  const now = performance.now();
  // Avoid machine-gun repeats of the same sound.
  if (now - (last.get(s) ?? 0) < 60) return;
  last.set(s, now);
  switch (s) {
    case 'click':
    case 'select':
    case 'order':
    case 'place':
      tick();
      break;
    case 'objective':
    case 'unlock':
    case 'complete':
      chime();
      break;
    case 'horn':
      // The player honks on purpose (X), so it stays, but short and soft.
      tone(370, 0, 0.12, 'triangle', 0.06);
      tone(466, 0, 0.12, 'triangle', 0.05);
      break;
    default:
      break;
  }
}

/** Real valley birds/wind day ambience, night crickets, and subtle generator hum with smooth crossfading. */
export function startAmbience(): void {
  const a = audio();
  if (!a || ambience) return;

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
