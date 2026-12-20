import { writeFile } from 'node:fs/promises';

// Original stereo score. Cut times drive the designed hits and sweeps.
export async function writeScore(file, duration, cuts) {
  const rate = 48_000;
  const length = Math.ceil(duration * rate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const tau = 2 * Math.PI;
  let seed = 76309;
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const add = (at, length, pan, fn) => {
    const start = Math.round(at * rate);
    const end = Math.min(left.length, start + Math.ceil(length * rate));
    const gainLeft = Math.sqrt((1 - pan) / 2);
    const gainRight = Math.sqrt((1 + pan) / 2);
    for (let i = Math.max(0, start); i < end; i++) {
      const value = fn((i - start) / rate);
      left[i] += value * gainLeft;
      right[i] += value * gainRight;
    }
  };
  const tone = (t, hz) => Math.sin(tau * hz * t);
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const impact = (at, gain = 1) => {
    add(at, 0.85, 0, (t) => gain * (0.48 * Math.sin(tau * (44 * t + 5 * (1 - Math.exp(-17 * t)))) * Math.exp(-6 * t)
      + 0.18 * noise() * Math.exp(-16 * t) + 0.08 * tone(t, 116) * Math.exp(-5.8 * t)));
    add(at + 0.013, 0.5, -0.5, (t) => gain * 0.07 * noise() * Math.exp(-9 * t));
  };
  const sweep = (at, length, pan, gain) => {
    let smooth = 0;
    add(at - length, length, pan, (t) => {
      smooth = 0.86 * smooth + 0.14 * noise();
      const q = t / length;
      return gain * q ** 3 * (smooth * 2.2 + 0.17 * tone(t, 100 + 430 * q)) * Math.max(0, Math.min(1, (1 - q) * 60));
    });
  };
  const tick = (at, strength, pan, decay) => {
    let previous = 0;
    add(at, 0.25, pan, (t) => {
      const n = noise();
      const high = n - previous;
      previous = n;
      return strength * high * Math.exp(-t * decay);
    });
  };
  const beat = 60 / 114;
  const roots = [38, 38, 34, 36, 38, 41, 34, 36, 38, 36];
  impact(0.04, 0.75);
  for (let bar = 0; bar < Math.ceil(duration / (beat * 4)); bar++) {
    const time = bar * 4 * beat;
    const root = roots[bar % roots.length];
    const build = time > 6;
    const high = time > 22;
    [root, root + 7, root + 12, root + (bar % 4 === 1 ? 15 : 19)].forEach((note, voice) => {
      const f = hz(note);
      add(time, beat * 4.35, (voice - 1.5) * 0.42, (t) => {
        const envelope = Math.min(1, t * 2.9) * Math.min(1, Math.max(0, (beat * 4.35 - t) * 3.2));
        const swell = 0.79 + 0.21 * tone(t, 2.1 + voice * 0.15);
        return envelope * swell * ((voice === 0 ? 0.095 : 0.056) * tone(t, f)
          + 0.019 * tone(t, f * 2.003) + 0.01 * tone(t, f * 3.002));
      });
    });
    if (!build) continue;
    for (let step = 0; step < 8; step++) {
      const at = time + step * beat / 2;
      if (step === 0 || step === 4 || (high && step === 6)) impact(at, high ? 0.72 : 0.57);
      if (step === 2 || step === 6) {
        tick(at, 0.155, 0.05, 19);
        add(at, 0.15, 0, (t) => 0.15 * tone(t, 182 - 160 * t) * Math.exp(-42 * t));
      }
      tick(at + 0.018, step % 2 === 0 ? 0.036 : 0.061, step % 2 === 0 ? -0.6 : 0.65, 54);
      if (high && step % 2) tick(at + beat / 4, 0.046, -0.35, 65);
      const f = hz(root + (step === 3 || step === 7 ? 7 : 0));
      add(at, 0.28, 0, (t) => 0.27 * (tone(t, f) + 0.2 * tone(t, f * 2)) * Math.min(1, t * 140) * Math.exp(-9 * t));
      if (step % 2 || high) {
        const note = hz(root + 24 + [0, 7, 12, 7, 3, 10, 12, 7][step]);
        add(at, 0.34, Math.cos(step) * 0.55, (t) => 0.057 * (tone(t, note) + 0.26 * tone(t, note * 2)) * Math.min(1, t * 280) * Math.exp(-12 * t));
      }
    }
  }
  for (const [i, cut] of cuts.entries()) {
    if (cut < 0.5) continue;
    sweep(cut, i % 3 === 0 ? 0.48 : 0.25, i % 2 === 0 ? 0.65 : -0.65, 0.19);
    impact(cut, i % 4 === 0 ? 0.82 : 0.42);
    if (i === 3 || i === 4 || i === 5) {
      for (let key = 0; key < 4; key++) {
        add(cut + 0.13 + key * 0.095, 0.1, key / 6, (t) => 0.075 * tone(t, 410 + key * 79) * Math.exp(-45 * t));
      }
    }
  }
  const end = cuts.at(-2);
  if (end) {
    [50, 57, 62, 65, 69].forEach((note, i) => {
      add(end, 2.9, (i - 2) * 0.3, (t) => 0.1 * tone(t, hz(note)) * Math.min(1, t * 30) * Math.exp(-t * 1.8));
    });
  }
  const pcm = Buffer.allocUnsafe(44 + length * 4);
  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(pcm.length - 8, 4);
  pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(2, 22);
  pcm.writeUInt32LE(rate, 24);
  pcm.writeUInt32LE(rate * 4, 28);
  pcm.writeUInt16LE(4, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36);
  pcm.writeUInt32LE(pcm.length - 44, 40);
  for (let i = 0; i < length; i++) {
    const at = i / rate;
    const head = Math.min(1, at * 16);
    const tail = Math.min(1, Math.max(0, (duration - 0.45 - at) / 1.2));
    const mute = 1 - 0.82 * Math.exp(-(((at - 3.92) / 0.14) ** 2));
    const master = 28_000 * head * tail * mute;
    pcm.writeInt16LE(Math.round(Math.tanh(left[i] * 1.8) * master), 44 + i * 4);
    pcm.writeInt16LE(Math.round(Math.tanh(right[i] * 1.8) * master), 46 + i * 4);
  }
  await writeFile(file, pcm);
}
