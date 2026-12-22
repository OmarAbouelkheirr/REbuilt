import { useDeck } from './deck';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;

function audio(): { c: AudioContext; o: GainNode } | null {
  if (!useDeck.getState().sound) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0.5;
      out.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return { c: ctx, o: out! };
  } catch {
    return null;
  }
}

function noise(c: AudioContext, seconds: number): AudioBufferSourceNode {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource();
  n.buffer = b;
  return n;
}

function tone(
  c: AudioContext,
  o: AudioNode,
  f: number,
  at: number,
  len: number,
  gain: number,
  type: OscillatorType = 'sine',
): void {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = f;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + Math.min(0.4, len * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  osc.connect(g).connect(o);
  osc.start(at);
  osc.stop(at + len + 0.05);
}

/** Small synthesized cues. Every scene reads the same with the sound off. */
export function playSound(kind: 'pen' | 'rise' | 'bloom' | 'land' | 'lamp', i = 0): void {
  const a = audio();
  if (!a) return;
  const { c, o } = a;
  const t = c.currentTime + 0.02;
  if (kind === 'pen') {
    for (let k = 0; k < 9; k++) {
      const n = noise(c, 0.22);
      const f = c.createBiquadFilter();
      const g = c.createGain();
      f.type = 'bandpass';
      f.frequency.value = 3200 + Math.random() * 1800;
      f.Q.value = 1.2;
      const at = t + k * 0.26;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.09, at + 0.05);
      g.gain.linearRampToValueAtTime(0, at + 0.2);
      n.connect(f).connect(g).connect(o);
      n.start(at);
    }
  } else if (kind === 'rise') {
    [110, 164.8, 220].forEach((f, k) => tone(c, o, f, t + k * 0.5, 4.2, 0.1, 'triangle'));
  } else if (kind === 'bloom') {
    const n = noise(c, 4);
    const f = c.createBiquadFilter();
    const g = c.createGain();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(200, t);
    f.frequency.exponentialRampToValueAtTime(5200, t + 2.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 1.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4);
    n.connect(f).connect(g).connect(o);
    n.start(t);
    [220, 277.2, 329.6, 440, 554.4, 659.3].forEach((fr, k) =>
      tone(c, o, fr, t + 0.5 + k * 0.22, 5, 0.07, 'triangle'),
    );
  } else if (kind === 'land') {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.frequency.setValueAtTime(130 + i * 6, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.24);
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    osc.connect(g).connect(o);
    osc.start(t);
    osc.stop(t + 0.4);
  } else tone(c, o, 523.3, t, 1.6, 0.12, 'triangle');
}
