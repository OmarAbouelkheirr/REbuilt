#!/usr/bin/env node
// Generates the reusable REBOOT Industrial Material Library (512x512 seamless PBR texture sets):
//   assets/style/industrial-materials/<material>/{albedo,normal,roughness}.png
//   assets/style/industrial-materials/manifest.json
// All colors and roughness/metalness bounds derive strictly from src/style/tokens.json.
// Usage: node scripts/generate-p2-industrial-textures.mjs

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outRoot = join(root, 'assets/style/industrial-materials');
const tokens = JSON.parse(readFileSync(join(root, 'src/style/tokens.json'), 'utf8'));

const SIZE = 512;

function hexRgb(hex) {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hash2(ix, iy, seed) {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileNoise(u, v, freq, seed) {
  const x = u * freq;
  const y = v * freq;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % freq) + freq) % freq;
  const y0 = ((yi % freq) + freq) % freq;
  const x1 = (x0 + 1) % freq;
  const y1 = (y0 + 1) % freq;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * sx + (c + (d - c) * sx - (a + (b - a) * sx)) * sy;
}

function fbm(u, v, baseFreq, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, freq, seed + i * 19) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function heightToNormal(heightBuf, size, strength = 2.4) {
  const out = Buffer.alloc(size * size * 3);
  const sample = (x, y) => heightBuf[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const i = (y * size + x) * 3;
      out[i] = clampByte(((nx / len) * 0.5 + 0.5) * 255);
      out[i + 1] = clampByte(((ny / len) * 0.5 + 0.5) * 255);
      out[i + 2] = clampByte(((nz / len) * 0.5 + 0.5) * 255);
    }
  }
  return out;
}

async function generateSet(def) {
  const dir = join(outRoot, def.id);
  mkdirSync(dir, { recursive: true });
  const albedo = Buffer.alloc(SIZE * SIZE * 3);
  const rough = Buffer.alloc(SIZE * SIZE);
  const height = new Float32Array(SIZE * SIZE);

  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE;
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const res = def.evalPixel(u, v);
      const p = y * SIZE + x;
      albedo[p * 3] = clampByte(res.r);
      albedo[p * 3 + 1] = clampByte(res.g);
      albedo[p * 3 + 2] = clampByte(res.b);
      rough[p] = clampByte(res.rough * 255);
      height[p] = res.h;
    }
  }

  const normal = heightToNormal(height, SIZE, def.normalStrength ?? 2.6);
  await sharp(albedo, { raw: { width: SIZE, height: SIZE, channels: 3 } })
    .png({ compressionLevel: 9 })
    .toFile(join(dir, 'albedo.png'));
  await sharp(normal, { raw: { width: SIZE, height: SIZE, channels: 3 } })
    .png({ compressionLevel: 9 })
    .toFile(join(dir, 'normal.png'));
  await sharp(rough, { raw: { width: SIZE, height: SIZE, channels: 1 } })
    .png({ compressionLevel: 9 })
    .toFile(join(dir, 'roughness.png'));
  return {
    id: def.id,
    role: def.role,
    tokenColor: def.tokenColor,
    hex: tokens.palette[def.tokenColor]?.hex ?? def.fallbackHex,
    resolution: `${SIZE}x${SIZE}`,
    roughnessRange: def.roughnessRange,
    metalness: def.metalness,
    maps: {
      albedo: `assets/style/industrial-materials/${def.id}/albedo.png`,
      normal: `assets/style/industrial-materials/${def.id}/normal.png`,
      roughness: `assets/style/industrial-materials/${def.id}/roughness.png`,
    },
    usage: def.usage,
  };
}

const C = Object.fromEntries(Object.entries(tokens.palette).map(([k, v]) => [k, hexRgb(v.hex)]));

const MATERIAL_DEFS = [
  {
    id: 'precast-concrete',
    role: 'painted-concrete',
    tokenColor: 'concrete-light',
    roughnessRange: [0.78, 0.9],
    metalness: 0.0,
    normalStrength: 3.0,
    usage: 'Primary matte precast concrete building walls, command wings, and modular living pods',
    evalPixel(u, v) {
      const base = C['concrete-light'];
      const n1 = (fbm(u, v, 8, 4, 11) - 0.5) * 18;
      const n2 = (fbm(u, v, 32, 3, 29) - 0.5) * 8;
      // Clean vertical precast joints (4 panels) + 2 horizontal tie-rod rows + subtle bolt dimples
      const gx = (u * 4) % 1;
      const gy = (v * 2) % 1;
      const seamX = gx < 0.016 || gx > 0.984;
      const seamY = gy < 0.014 || gy > 0.986;
      const bevelRim = (!seamX && (gx < 0.032 || gx > 0.968)) || (!seamY && (gy < 0.028 || gy > 0.972));
      const dotDist = Math.hypot((gx - 0.14) * 1.0, (gy - 0.22) * 2.0);
      const dotDist2 = Math.hypot((gx - 0.86) * 1.0, (gy - 0.22) * 2.0);
      const tieHole = dotDist < 0.024 || dotDist2 < 0.024;
      const shade = seamX || seamY ? -28 : tieHole ? -24 : bevelRim ? 7 : 0;
      const h = seamX || seamY ? 0.15 : tieHole ? 0.22 : 0.72 + n1 * 0.008 + n2 * 0.006;
      const rough = seamX || seamY ? 0.92 : 0.83 + (n1 / 18) * 0.06;
      return {
        r: base[0] + n1 + n2 + shade,
        g: base[1] + n1 + n2 + shade,
        b: base[2] + n1 + n2 + shade,
        rough,
        h,
      };
    },
  },
  {
    id: 'poured-slab',
    role: 'painted-concrete:concrete-mid',
    tokenColor: 'concrete-mid',
    roughnessRange: [0.84, 0.95],
    metalness: 0.0,
    normalStrength: 3.4,
    usage: 'Foundation slabs, concrete aprons, pipe cradles, and equipment plinths',
    evalPixel(u, v) {
      const base = C['concrete-mid'];
      const n1 = (fbm(u, v, 6, 4, 41) - 0.5) * 22;
      const grit = (tileNoise(u, v, 64, 57) - 0.5) * 12;
      const gx = (u * 3) % 1;
      const gy = (v * 3) % 1;
      const joint = gx < 0.015 || gx > 0.985 || gy < 0.015 || gy > 0.985;
      const nearJoint = !joint && (gx < 0.035 || gx > 0.965 || gy < 0.035 || gy > 0.965);
      const shade = joint ? -30 : nearJoint ? 6 : 0;
      const h = joint ? 0.12 : 0.7 + n1 * 0.01 + grit * 0.006;
      const rough = joint ? 0.95 : 0.88 + (n1 / 22) * 0.05;
      return {
        r: base[0] + n1 + grit + shade,
        g: base[1] + n1 + grit + shade,
        b: base[2] + n1 + grit + shade,
        rough,
        h,
      };
    },
  },
  {
    id: 'painted-steel-slate',
    role: 'industrial-steel',
    tokenColor: 'steel-slate',
    roughnessRange: [0.54, 0.68],
    metalness: 0.18,
    normalStrength: 2.6,
    usage: 'Server cooling towers, HVAC housings, transformer casings, tanks, and slate steel modules',
    evalPixel(u, v) {
      const base = C['steel-slate'];
      const brush = (fbm(u * 0.5, v * 2.0, 16, 3, 73) - 0.5) * 12;
      const mottle = (fbm(u, v, 6, 3, 83) - 0.5) * 14;
      const gx = (u * 2) % 1;
      const gy = (v * 2) % 1;
      const seam = gx < 0.014 || gx > 0.986 || gy < 0.014 || gy > 0.986;
      const edgeHi = !seam && (gx < 0.028 || gy < 0.028);
      const shade = seam ? -26 : edgeHi ? 10 : 0;
      const h = seam ? 0.2 : 0.72 + brush * 0.006;
      const rough = seam ? 0.72 : 0.6 + (mottle / 14) * 0.06;
      return {
        r: base[0] + brush + mottle + shade,
        g: base[1] + brush + mottle + shade,
        b: base[2] + brush + mottle + shade,
        rough,
        h,
      };
    },
  },
  {
    id: 'corrugated-metal',
    role: 'industrial-steel:corrugated',
    tokenColor: 'steel-slate',
    roughnessRange: [0.56, 0.7],
    metalness: 0.16,
    normalStrength: 4.5,
    usage: 'Corrugated gable warehouse roofs, shipping containers, and standing-seam industrial siding',
    evalPixel(u, v) {
      const base = C['steel-slate'];
      const wave = Math.sin(u * Math.PI * 24);
      const crest = wave * 15;
      const mottle = (fbm(u, v, 8, 3, 97) - 0.5) * 12;
      const lapSeam = Math.abs((v * 2) % 1) < 0.014 ? -20 : 0;
      const h = 0.5 + wave * 0.35 + (lapSeam < 0 ? -0.18 : 0);
      const rough = 0.62 - wave * 0.05 + (mottle / 12) * 0.04;
      return {
        r: base[0] + crest + mottle + lapSeam,
        g: base[1] + crest + mottle + lapSeam,
        b: base[2] + crest + mottle + lapSeam,
        rough,
        h,
      };
    },
  },
  {
    id: 'dark-machinery',
    role: 'dark-machinery',
    tokenColor: 'steel-dark',
    roughnessRange: [0.66, 0.78],
    metalness: 0.22,
    normalStrength: 2.8,
    usage: 'Structural steel I-beams, pipe manifolds, busbar gantries, crane frames, and machinery skirts',
    evalPixel(u, v) {
      const base = C['steel-dark'];
      const n1 = (fbm(u, v, 10, 4, 107) - 0.5) * 14;
      const wear = (fbm(u, v, 24, 2, 113) - 0.5) * 8;
      const gx = (u * 4) % 1;
      const seam = gx < 0.018 || gx > 0.982;
      const shade = seam ? -16 : 0;
      const h = seam ? 0.25 : 0.7 + n1 * 0.008;
      const rough = 0.72 + (n1 / 14) * 0.05;
      return {
        r: base[0] + n1 + wear + shade,
        g: base[1] + n1 + wear + shade,
        b: base[2] + n1 + wear + shade,
        rough,
        h,
      };
    },
  },
  {
    id: 'louver-vent',
    role: 'dark-machinery:louver',
    tokenColor: 'steel-dark',
    roughnessRange: [0.74, 0.88],
    metalness: 0.18,
    normalStrength: 5.0,
    usage: 'Server tower cooling intakes, generator exhaust vents, HVAC louvers, and switchgear vents',
    evalPixel(u, v) {
      const slat = (v * 20) % 1;
      const lit = slat < 0.45 ? 18 - slat * 20 : -26;
      const border = u < 0.04 || u > 0.96 || v < 0.04 || v > 0.96;
      const base = C['steel-dark'];
      const shade = border ? 8 : lit;
      const h = border ? 0.9 : slat < 0.45 ? 0.8 - slat * 0.9 : 0.15;
      const rough = border ? 0.74 : slat < 0.45 ? 0.76 : 0.88;
      return { r: base[0] + shade, g: base[1] + shade, b: base[2] + shade, rough, h };
    },
  },
  {
    id: 'safety-amber-paint',
    role: 'safety-paint',
    tokenColor: 'safety-amber',
    roughnessRange: [0.58, 0.7],
    metalness: 0.05,
    normalStrength: 2.2,
    usage:
      'Safety-amber industrial fascia bands, generator turbines, crane booms, scaffolding, and containers',
    evalPixel(u, v) {
      const base = C['safety-amber'];
      const n1 = (fbm(u, v, 8, 4, 131) - 0.5) * 18;
      const gx = (u * 2) % 1;
      const gy = (v * 2) % 1;
      const seam = gx < 0.015 || gx > 0.985 || gy < 0.015 || gy > 0.985;
      const shade = seam ? -28 : 0;
      const h = seam ? 0.25 : 0.72 + n1 * 0.006;
      const rough = seam ? 0.74 : 0.63 + (n1 / 18) * 0.05;
      return {
        r: base[0] + n1 + shade,
        g: base[1] + n1 * 0.8 + shade,
        b: base[2] + n1 * 0.4 + shade,
        rough,
        h,
      };
    },
  },
  {
    id: 'hazard-striping',
    role: 'safety-paint:hazard',
    tokenColor: 'safety-amber',
    roughnessRange: [0.62, 0.76],
    metalness: 0.04,
    normalStrength: 2.0,
    usage: 'Substation slab hazard edges, cable trench curbs, construction barricades, and safety trim',
    evalPixel(u, v) {
      const diag = ((u + v) * 8) % 1;
      const isAmber = diag < 0.5;
      const base = isAmber ? C['safety-amber'] : C['ink-charcoal'];
      const n1 = (fbm(u, v, 14, 3, 149) - 0.5) * 14;
      const h = isAmber ? 0.65 + n1 * 0.005 : 0.58 + n1 * 0.005;
      const rough = isAmber ? 0.65 : 0.74;
      return { r: base[0] + n1, g: base[1] + n1, b: base[2] + n1, rough, h };
    },
  },
  {
    id: 'crate-wood',
    role: 'painted-wood',
    tokenColor: 'wood-crate',
    roughnessRange: [0.82, 0.92],
    metalness: 0.0,
    normalStrength: 3.4,
    usage: 'Wooden supply crates, timber formwork planks, scaffolding catwalks, and planter boxes',
    evalPixel(u, v) {
      const base = C['wood-crate'];
      const plankIdx = Math.floor(v * 6);
      const pv = (v * 6) % 1;
      const seam = pv < 0.045 || pv > 0.955;
      const grain = (fbm(u * 0.4, v * 4.0, 12, 3, 163 + plankIdx * 7) - 0.5) * 24;
      const plankShift = (hash2(plankIdx, 3, 179) - 0.5) * 18;
      const shade = seam ? -36 : plankShift;
      const h = seam ? 0.14 : 0.72 + grain * 0.008;
      const rough = seam ? 0.94 : 0.86 + (grain / 24) * 0.04;
      return {
        r: base[0] + grain + shade,
        g: base[1] + grain * 0.85 + shade,
        b: base[2] + grain * 0.6 + shade,
        rough,
        h,
      };
    },
  },
  {
    id: 'solar-photovoltaic',
    role: 'solar-cell',
    tokenColor: 'solar-blue',
    roughnessRange: [0.28, 0.4],
    metalness: 0.14,
    normalStrength: 2.8,
    usage: 'Photovoltaic solar array panels and residential rooftop solar collectors',
    evalPixel(u, v) {
      const base = C['solar-blue'];
      const gx = (u * 4) % 1;
      const gy = (v * 8) % 1;
      const gridLine = gx < 0.045 || gx > 0.955 || gy < 0.04 || gy > 0.96;
      const fineBus = Math.abs(gx - 0.5) < 0.012;
      const cellTint = (hash2(Math.floor(u * 4), Math.floor(v * 8), 193) - 0.5) * 14;
      if (gridLine) return { r: 122, g: 148, b: 174, rough: 0.42, h: 0.82 };
      if (fineBus) return { r: 95, g: 126, b: 158, rough: 0.36, h: 0.74 };
      return {
        r: base[0] + cellTint,
        g: base[1] + cellTint,
        b: base[2] + cellTint * 1.1,
        rough: 0.31,
        h: 0.55,
      };
    },
  },
];

mkdirSync(outRoot, { recursive: true });
const manifest = {
  schemaVersion: 1,
  project: 'reboot',
  resolution: `${SIZE}x${SIZE}`,
  generatedFrom: 'src/style/tokens.json',
  materials: [],
};

for (const def of MATERIAL_DEFS) {
  const info = await generateSet(def);
  manifest.materials.push(info);
  console.log(`Generated ${info.id} (${info.resolution}, role=${info.role})`);
}

writeFileSync(join(outRoot, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(
  `REBOOT Industrial Material Library complete: ${manifest.materials.length} PBR sets (${manifest.materials.length * 3} maps).`,
);
