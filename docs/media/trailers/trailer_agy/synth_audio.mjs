/**
 * Synthesizes a driving 128 BPM cinematic synthwave/tech trailer soundtrack (54.0s, 48kHz stereo WAV)
 * with sub-bass drops, tension risers, punchy kick/snare/hi-hat groove, arpeggiated synths,
 * whip-pan whooshes, and beat-synced impact hits — completely self-contained in Node.js!
 */
import fs from 'node:fs';
import path from 'node:path';

const SR = 48000;
const DURATION = 54.0;
const SAMPLES = Math.floor(SR * DURATION);
const BPM = 128;
const BEAT = 60 / BPM; // 0.46875s

const L = new Float32Array(SAMPLES);
const R = new Float32Array(SAMPLES);

function addSample(idx, l, r) {
  if (idx >= 0 && idx < SAMPLES) {
    L[idx] += l;
    R[idx] += r;
  }
}

// Fast deterministic PRNG for crisp noise/hats/snare/whooshes
let seed = 1337;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 0xffffffff) * 2 - 1;
}

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** Punchy EDM/trailer kick drum */
function kick(t0, gain = 0.75) {
  const dur = 0.32;
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const freq = 46 + 130 * Math.exp(-t * 36);
    phase += (2 * Math.PI * freq) / SR;
    const env = Math.exp(-t * 9.5) * Math.min(1, t * 400);
    const click = Math.exp(-t * 140) * 0.35 * rand();
    const s = (Math.sin(phase) + click) * env * gain;
    addSample(start + i, s, s);
  }
}

/** Crisp layered snare / clap */
function snare(t0, gain = 0.46) {
  const dur = 0.22;
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const body = Math.sin(2 * Math.PI * (190 - t * 240) * t) * Math.exp(-t * 24);
    const n = rand();
    lp = lp * 0.35 + n * 0.65;
    const hp = n - lp * 0.5;
    const env = Math.exp(-t * 16);
    const s = (body * 0.45 + hp * 0.7) * env * gain;
    addSample(start + i, s, s * 0.96);
  }
}

/** Tight 16th-note hi-hat */
function hihat(t0, gain = 0.14, open = false) {
  const dur = open ? 0.16 : 0.055;
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const n = rand();
    const hp = n - prev;
    prev = n * 0.85;
    const env = Math.exp(-t * (open ? 18 : 65));
    const s = hp * env * gain;
    addSample(start + i, s * 0.9, s * 1.1);
  }
}

/** Cinematic sub-bass impact boom */
function subBoom(t0, gain = 0.85, dur = 1.6) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const freq = 38 + 55 * Math.exp(-t * 7);
    phase += (2 * Math.PI * freq) / SR;
    const env = Math.exp(-t * 2.4) * Math.min(1, t * 200);
    const grit = Math.tanh(Math.sin(phase) * 1.8) * env * gain;
    addSample(start + i, grit, grit);
  }
}

/** Rising noise/pitch sweep into a major transition */
function riser(tEnd, dur = 1.8, gain = 0.34) {
  const start = Math.floor((tEnd - dur) * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const k = i / len;
    const k2 = k * k * k;
    const freq = 140 + k2 * 1400;
    phase += (2 * Math.PI * freq) / SR;
    const n = rand();
    const alpha = 0.05 + k2 * 0.65;
    lp = lp + alpha * (n - lp);
    const s = (Math.sin(phase) * 0.25 + (n - lp * 0.6) * 0.75) * k2 * gain;
    addSample(start + i, s * (0.85 + 0.15 * Math.sin(k * 20)), s * (0.85 - 0.15 * Math.sin(k * 20)));
  }
}

/** Quick whip-pan whoosh on fast cuts */
function whoosh(tCenter, dur = 0.36, gain = 0.3) {
  const start = Math.floor((tCenter - dur / 2) * SR);
  const len = Math.floor(dur * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const k = i / len;
    const env = Math.sin(Math.PI * k);
    const n = rand();
    lp = lp + (0.08 + env * 0.35) * (n - lp);
    const s = lp * env * env * gain;
    const pan = (k - 0.5) * 0.7;
    addSample(start + i, s * (1 - pan), s * (1 + pan));
  }
}

/** Driving saw/pulse bass note */
function bassNote(t0, midi, dur, gain = 0.34) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  const freq = midiToHz(midi);
  let p1 = 0;
  let p2 = 0;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    p1 = (p1 + freq / SR) % 1;
    p2 = (p2 + (freq * 1.004) / SR) % 1;
    const saw = (p1 * 2 - 1) * 0.55 + (p2 * 2 - 1) * 0.45;
    const sub = Math.sin(2 * Math.PI * (freq * 0.5) * t) * 0.6;
    const cut = 0.08 + 0.32 * Math.exp(-t * 8);
    lp = lp + cut * (saw - lp);
    const env = Math.min(1, t * 220) * Math.exp(-t * 3.8) * Math.min(1, (dur - t) * 80);
    const s = (lp * 0.7 + sub * 0.55) * env * gain;
    addSample(start + i, s, s);
  }
}

/** Bright synthwave arpeggio pluck with stereo width */
function arpPluck(t0, midi, dur, gain = 0.16, pan = 0) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  const freq = midiToHz(midi);
  let p = 0;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    p = (p + freq / SR) % 1;
    const wave = (p < 0.35 ? 1 : -1) * 0.5 + (p * 2 - 1) * 0.5;
    const cut = 0.12 + 0.55 * Math.exp(-t * 14);
    lp = lp + cut * (wave - lp);
    const env = Math.min(1, t * 300) * Math.exp(-t * 7.5);
    const s = lp * env * gain;
    addSample(start + i, s * (1 - pan * 0.4), s * (1 + pan * 0.4));
  }
}

/** Warm cinematic chord pad for hook & finale */
function padChord(t0, midis, dur, gain = 0.11) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  const freqs = midis.map(midiToHz);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.8) * Math.min(1, (dur - t) / 1.1);
    let sl = 0;
    let sr = 0;
    for (let k = 0; k < freqs.length; k++) {
      const f = freqs[k];
      sl += Math.sin(2 * Math.PI * f * 0.998 * t) + 0.28 * Math.sin(2 * Math.PI * f * 2 * t);
      sr += Math.sin(2 * Math.PI * f * 1.002 * t) + 0.28 * Math.sin(2 * Math.PI * f * 2 * t);
    }
    const norm = (env * gain) / freqs.length;
    addSample(start + i, sl * norm, sr * norm);
  }
}

// ── Composition Timeline (D minor: D2=38, Bb1=34, F1=29, C2=36, A1=33) ──

// Section 1: Dark Tension Hook (0.0 – 4.5s)
subBoom(0.05, 0.9, 2.2);
padChord(0.0, [50, 57, 62, 65], 4.5, 0.16);
riser(4.5, 2.2, 0.42);
subBoom(4.5, 0.95, 1.8); // BIG DROP into Valley!

// Main Driving Groove (4.5s – 47.0s) — 4-bar chord loop in D minor
const progression = [
  { root: 38, arp: [62, 65, 69, 74] }, // Dm
  { root: 34, arp: [58, 62, 65, 70] }, // Bb
  { root: 36, arp: [60, 64, 67, 72] }, // C
  { root: 33, arp: [57, 60, 64, 69] }, // Am
];

for (let b = 0; b < 90; b++) {
  const t = 4.5 + b * BEAT;
  if (t >= 46.8) break;
  const bar = Math.floor(b / 4);
  const chord = progression[bar % progression.length];
  const inBar = b % 4;
  const intense = t >= 30.5; // Second half kicks into overdrive!

  // Kick on 1 & 3 (and 4-on-the-floor in intense second half)
  if (inBar === 0 || inBar === 2 || intense) kick(t, intense ? 0.78 : 0.68);
  if (inBar === 1 || inBar === 3) snare(t, intense ? 0.5 : 0.42);

  // Driving 8th-note hi-hats + bass
  hihat(t, 0.11, false);
  hihat(t + BEAT * 0.5, intense ? 0.16 : 0.12, inBar === 3);
  bassNote(t, chord.root, BEAT * 0.46, intense ? 0.38 : 0.32);
  bassNote(t + BEAT * 0.5, chord.root + (inBar === 3 ? 12 : 0), BEAT * 0.44, 0.28);

  // Sparkling 16th-note synth arpeggio
  for (let s = 0; s < 4; s++) {
    const note = chord.arp[(b * 4 + s) % chord.arp.length] + (intense && s === 3 ? 12 : 0);
    arpPluck(t + s * (BEAT / 4), note, BEAT * 0.35, intense ? 0.15 : 0.11, s % 2 ? 0.6 : -0.6);
  }
}

// Section Transition Whooshes, Risers & Drops matching exact edit cuts!
for (const cutT of [9.0, 14.5, 19.5, 25.0, 36.5, 42.5]) {
  whoosh(cutT, 0.38, 0.34);
}
riser(30.5, 1.5, 0.36);
subBoom(30.5, 0.85, 1.4); // Split-screen Day/Night drop!
riser(47.0, 1.8, 0.46);
subBoom(47.0, 1.0, 2.5); // GRAND FINALE REBOOT LOGO SLAM!

// Section 10: Heroic Finale Pad (47.0 – 54.0s)
padChord(47.0, [50, 57, 62, 66, 74], 6.8, 0.22); // D major heroic resolution!

// Soft limiter + master fade-out on last 1.5s & write 48kHz 16-bit Stereo WAV
const outPath = path.resolve('trailer_agy/soundtrack_raw.wav');
const header = Buffer.alloc(44);
const dataSize = SAMPLES * 4;
header.write('RIFF', 0);
header.writeUInt32LE(36 + dataSize, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(2, 22); // stereo
header.writeUInt32LE(SR, 24);
header.writeUInt32LE(SR * 4, 28);
header.writeUInt16LE(4, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(dataSize, 40);

const pcm = Buffer.alloc(dataSize);
for (let i = 0; i < SAMPLES; i++) {
  const t = i / SR;
  const fade = t > DURATION - 1.6 ? Math.max(0, (DURATION - t) / 1.6) : 1;
  const sl = Math.tanh(L[i] * 0.9) * fade;
  const sr = Math.tanh(R[i] * 0.9) * fade;
  pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sl * 32767))), i * 4);
  pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sr * 32767))), i * 4 + 2);
}

fs.writeFileSync(outPath, Buffer.concat([header, pcm]));
console.log(`✅ Synthesized 54s 128 BPM trailer soundtrack: ${outPath} (${(dataSize / 1e6).toFixed(1)} MB)`);
