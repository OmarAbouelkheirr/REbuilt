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
    master.connect(ctx.destination);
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

export function play(s: Sfx): void {
  const now = performance.now();
  // Avoid machine-gun repeats of the same sound.
  if (now - (last.get(s) ?? 0) < 60) return;
  last.set(s, now);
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

/** Soft valley wind bed + subtle industrial generator hum that shifts gently between day and night. */
export function startAmbience(): void {
  const a = audio();
  if (!a || ambience) return;
  const len = a.ctx.sampleRate * 4;
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const d = buf.getChannelData(0);
  let v = 0;
  for (let i = 0; i < len; i++) {
    v = v * 0.995 + (Math.random() * 2 - 1) * 0.02;
    d[i] = v;
  }
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const windFilter = a.ctx.createBiquadFilter();
  windFilter.type = 'lowpass';
  windFilter.frequency.value = 600;
  const windGain = a.ctx.createGain();
  windGain.gain.value = 0.45;
  src.connect(windFilter).connect(windGain).connect(a.out);
  src.start();

  // Subtle warm low-frequency generator hum (active only when Generator is operational)
  const humOsc = a.ctx.createOscillator();
  humOsc.type = 'sine';
  humOsc.frequency.value = 64;
  const humGain = a.ctx.createGain();
  humGain.gain.value = 0.0001;
  humOsc.connect(humGain).connect(a.out);
  humOsc.start();

  ambience = {
    stop: () => {
      try {
        src.stop();
        humOsc.stop();
      } catch {
        // already stopped
      }
    },
    update: (hour: number, generatorOnline: boolean) => {
      const h = ((hour % 24) + 24) % 24;
      const isNight = h < 6 || h >= 18;
      const now = a.ctx.currentTime;
      windFilter.frequency.setTargetAtTime(isNight ? 320 : 620, now, 0.8);
      windGain.gain.setTargetAtTime(isNight ? 0.32 : 0.48, now, 0.8);
      humGain.gain.setTargetAtTime(generatorOnline ? (isNight ? 0.018 : 0.012) : 0.0001, now, 0.6);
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
