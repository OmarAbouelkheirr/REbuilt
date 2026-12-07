#!/usr/bin/env node
/**
 * REBOOT Phase 1 — Artistic Hand-Painted Stylized Ground & Cliff PBR Texture Generator
 * Generates seamless tileable 512x512 / 1024x1024 PBR maps (albedo, normal, roughness)
 * and feathered transition masks strictly from src/style/tokens.json (locked REBOOT palette).
 *
 * Uses directional painterly brush strokes, Voronoi stone/soil cracking, stratified sedimentary
 * rock ledges, clustered inked grass strokes, and shaded pebbles — never plain blurry fBM noise.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const TOKENS = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/style/tokens.json'), 'utf8'));

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const P = {
  grass: hexToRgb(TOKENS.palette['ground-grass'].hex),
  dirt: hexToRgb(TOKENS.palette['ground-dirt'].hex),
  asphalt: hexToRgb(TOKENS.palette['ground-asphalt'].hex),
  ruin: hexToRgb(TOKENS.palette['ruin-concrete'].hex),
  concreteMid: hexToRgb(TOKENS.palette['concrete-mid'].hex),
  concreteLight: hexToRgb(TOKENS.palette['concrete-light'].hex),
  steelDark: hexToRgb(TOKENS.palette['steel-dark'].hex),
  ink: hexToRgb(TOKENS.palette['ink-charcoal'].hex),
  wood: hexToRgb(TOKENS.palette['wood-crate'].hex),
  amber: hexToRgb(TOKENS.palette['safety-amber'].hex),
};

// Minimal deterministic CRC32 + PNG encoder (RGBA)
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;
  const a = hash2(ix0, iy0, seed);
  const b = hash2(ix1, iy0, seed);
  const c = hash2(ix0, iy1, seed);
  const d = hash2(ix1, iy1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(u, v, basePeriod, octaves, seed) {
  let val = 0,
    amp = 0.5,
    norm = 0,
    per = basePeriod;
  for (let o = 0; o < octaves; o++) {
    val += tileNoise(u, v, per, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    per *= 2;
  }
  return val / norm;
}

// Periodic Voronoi F1 / F2-F1 border distance for stylized rock fractures & cracked earth/concrete
function tileVoronoi(u, v, cellsX, cellsY, seed, metricX = 1, metricY = 1) {
  const x = u * cellsX;
  const y = v * cellsY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let f1 = 999,
    f2 = 999,
    cellVal = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = (((ix + dx) % cellsX) + cellsX) % cellsX;
      const cy = (((iy + dy) % cellsY) + cellsY) % cellsY;
      const px = ix + dx + 0.12 + hash2(cx, cy, seed) * 0.76;
      const py = iy + dy + 0.12 + hash2(cx, cy, seed + 71) * 0.76;
      const ddx = (px - x) * metricX;
      const ddy = (py - y) * metricY;
      const d = Math.hypot(ddx, ddy);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        cellVal = hash2(cx, cy, seed + 137);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return { f1, border: f2 - f1, cellVal };
}

function mixRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function blendPixel(buf, size, px, py, rgb, alpha) {
  const x = ((px % size) + size) % size;
  const y = ((py % size) + size) % size;
  const idx = (y * size + x) * 4;
  buf[idx] = Math.round(buf[idx] * (1 - alpha) + rgb[0] * alpha);
  buf[idx + 1] = Math.round(buf[idx + 1] * (1 - alpha) + rgb[1] * alpha);
  buf[idx + 2] = Math.round(buf[idx + 2] * (1 - alpha) + rgb[2] * alpha);
}

// Painterly soft elliptical dry-brush dabs (breaks up digital noise into authentic painted strokes!)
function stampPainterlyStrokes(
  size,
  albedo,
  heights,
  count,
  seed,
  rgbA,
  rgbB,
  rxRange,
  ryRange,
  angleRad,
  alphaMax,
) {
  const sMul = size / 512;
  const cosA = Math.cos(angleRad),
    sinA = Math.sin(angleRad);
  for (let i = 0; i < count; i++) {
    const cx = hash2(i, 1, seed) * size;
    const cy = hash2(i, 2, seed) * size;
    const rx = (rxRange[0] + hash2(i, 3, seed) * (rxRange[1] - rxRange[0])) * sMul;
    const ry = (ryRange[0] + hash2(i, 4, seed) * (ryRange[1] - ryRange[0])) * sMul;
    const col = hash2(i, 5, seed) > 0.5 ? rgbA : rgbB;
    const hDelta = hash2(i, 5, seed) > 0.5 ? 0.04 : -0.04;
    const a = alphaMax * (0.45 + hash2(i, 6, seed) * 0.55);
    const radMax = Math.ceil(Math.max(rx, ry));
    for (let dy = -radMax; dy <= radMax; dy++) {
      for (let dx = -radMax; dx <= radMax; dx++) {
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        const d = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
        if (d < 1.0) {
          const w = (1 - d) * (1 - d) * a;
          const x = (((Math.round(cx) + dx) % size) + size) % size;
          const y = (((Math.round(cy) + dy) % size) + size) % size;
          blendPixel(albedo, size, x, y, col, w);
          heights[y * size + x] = Math.max(0, Math.min(1, heights[y * size + x] + hDelta * (1 - d)));
        }
      }
    }
  }
}

// Hand-inked crisp small grass tuft clusters (matching 01-base-overview.webp's iconic painted meadow strokes!)
function stampStylizedGrassTufts(size, albedo, heights, count, seed, darkCol, lightCol) {
  const sMul = size / 512;
  for (let i = 0; i < count; i++) {
    const cx = Math.floor(hash2(i, 7, seed) * size);
    const cy = Math.floor(hash2(i, 9, seed) * size);
    const blades = 3 + (i % 4);
    for (let b = 0; b < blades; b++) {
      const ang = -2.25 + b * 0.44 + (hash2(i, b + 20, seed) - 0.5) * 0.24;
      const len = Math.round((10 + hash2(i, b + 40, seed) * 11) * sMul);
      for (let s = 0; s < len; s++) {
        const px = cx + Math.round(Math.cos(ang) * s);
        const py = cy + Math.round(Math.sin(ang) * s);
        const col = s > len * 0.62 ? lightCol : darkCol;
        const alpha = s < len * 0.7 ? 0.72 : 0.48;
        blendPixel(albedo, size, px, py, col, alpha);
        blendPixel(albedo, size, px + 1, py, darkCol, 0.34);
        if (sMul > 1.5) blendPixel(albedo, size, px, py + 1, darkCol, 0.26);
        const hx = ((px % size) + size) % size;
        const hy = ((py % size) + size) % size;
        heights[hy * size + hx] = Math.min(1, heights[hy * size + hx] + 0.1);
      }
    }
  }
}

// Crisp lit-and-shadowed angular stylized pebbles & stones
function stampPebbles(size, albedo, heights, count, seed, lightStone, midStone, shadowCol, maxRad = 5) {
  const sMul = size / 512;
  for (let i = 0; i < count; i++) {
    const cx = Math.floor(hash2(i, 1, seed) * size);
    const cy = Math.floor(hash2(i, 2, seed) * size);
    const rx = Math.max(2, Math.round((2 + hash2(i, 3, seed) * maxRad) * sMul));
    const ry = Math.max(2, Math.round((2 + hash2(i, 4, seed) * (maxRad * 0.78)) * sMul));
    for (let dy = -ry - 2; dy <= ry + 2; dy++) {
      for (let dx = -rx - 2; dx <= rx + 2; dx++) {
        const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        const px = (((cx + dx) % size) + size) % size;
        const py = (((cy + dy) % size) + size) % size;
        if (d <= 1.0) {
          const col = dx + dy < 0 ? lightStone : midStone;
          blendPixel(albedo, size, px, py, col, 0.92);
          heights[py * size + px] = Math.min(1, heights[py * size + px] + 0.35 * (1 - d));
        } else if (d <= 1.55 && dx >= 0 && dy >= 0) {
          blendPixel(albedo, size, px, py, shadowCol, 0.42);
        }
      }
    }
  }
}

function buildNormalFromHeight(size, heights, strength = 3.2) {
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const len = Math.hypot(-dx, -dy, 1);
      const idx = (y * size + x) * 4;
      out[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function generateMaterialSet(size, kind) {
  const albedo = Buffer.alloc(size * size * 4);
  const rough = Buffer.alloc(size * size * 4);
  const heights = new Float32Array(size * size);

  const grassBase = P.grass;
  const grassDark = mixRgb(P.grass, P.ink, 0.36);
  const grassInk = mixRgb(P.grass, P.ink, 0.54);
  const grassWarm = mixRgb(P.grass, P.dirt, 0.32);
  const grassBright = mixRgb(P.grass, P.concreteLight, 0.22);

  const dirtBase = P.dirt;
  const dirtDark = mixRgb(P.dirt, P.ruin, 0.4);
  const dirtLight = mixRgb(P.dirt, P.concreteLight, 0.28);

  // Warm sandy-limestone rock palette matching our 3D stratified rock outcrops seamlessly!
  const rockLight = mixRgb(P.concreteMid, P.dirt, 0.3);
  const rockPeak = mixRgb(P.concreteLight, P.dirt, 0.14);
  const rockDark = mixRgb(P.ruin, P.ink, 0.44);
  const rockCrevice = mixRgb(P.ink, P.ruin, 0.12);

  const cityBase = mixRgb(P.ruin, P.asphalt, 0.42);
  const cityLight = mixRgb(P.concreteMid, P.ruin, 0.45);
  const cityDark = mixRgb(P.asphalt, P.ink, 0.35);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      let rgb, rVal, hVal;

      if (kind === 'grass-olive') {
        // Multi-scale painterly olive meadow (warm dry ochre pockets + lush sage sweeps)
        const macro = fbm(u, v, 4, 4, 101);
        const brush = fbm(u * 1.0 + v * 0.35, v * 0.7, 10, 3, 131);
        const micro = tileNoise(u, v, 28, 163);
        const c1 = mixRgb(grassDark, grassBright, macro * 0.6 + brush * 0.4);
        rgb = mixRgb(c1, grassWarm, Math.max(0, (macro - 0.52) * 1.1));
        rgb = mixRgb(rgb, grassDark, (1 - micro) * 0.08);
        hVal = macro * 0.45 + brush * 0.35 + micro * 0.2;
        rVal = 232 + Math.round(micro * 18);
      } else if (kind === 'dirt-sandy') {
        // Wind-swept compacted sandy earth with subtle baked cracks & dry ruts
        const sweep = fbm(u + v * 0.4, v * 0.65, 5, 4, 211);
        const grain = fbm(u, v, 16, 3, 223);
        const vor = tileVoronoi(u, v, 9, 9, 251);
        const crack = vor.border < 0.032 ? (1 - vor.border / 0.032) * 0.26 : 0;
        rgb = mixRgb(dirtDark, dirtLight, sweep * 0.66 + grain * 0.34);
        rgb = mixRgb(rgb, dirtDark, crack);
        hVal = sweep * 0.5 + grain * 0.35 - crack * 0.25;
        rVal = 235 + Math.round(grain * 18);
      } else if (kind === 'grass-dirt-patchy') {
        const mask = fbm(u, v, 4, 4, 307);
        const detail = fbm(u, v, 12, 3, 317);
        const gCol = mixRgb(grassDark, grassBright, detail);
        const dCol = mixRgb(dirtDark, dirtLight, detail);
        const blend = Math.max(0, Math.min(1, (mask - 0.4) * 3.0));
        rgb = mixRgb(dCol, gCol, blend);
        hVal = mask * 0.55 + detail * 0.45;
        rVal = 234 + Math.round(detail * 18);
      } else if (kind === 'cliff-strata-rock') {
        // HERO TRI-PLANAR STRATIFIED SEDIMENTARY CLIFF ROCK:
        // Horizontal limestone beds, carved shadow shelves, vertical fracture joints, and sunlit lips!
        const warp = (fbm(u, v, 4, 3, 601) - 0.5) * 0.085;
        const strataCoord = (v + warp) * 7.0;
        const bandFrac = strataCoord - Math.floor(strataCoord);
        const bandId = Math.floor(strataCoord + 100);
        const bandTone = hash2(bandId, 1, 613);

        // Anisotropic rock block joints (wide horizontal strata slabs + vertical cracks)
        const vor = tileVoronoi(u, v + warp * 0.5, 5, 7, 631, 1.0, 2.2);
        const fineGrain = fbm(u, v, 18, 3, 647);

        // Band profile: sharp recessed fissure near bandFrac=0.06, bright sunlit bevel lip at 0.14..0.24
        let c = mixRgb(rockDark, rockLight, 0.32 + bandTone * 0.36 + fineGrain * 0.22);
        let h = 0.55 + bandTone * 0.18 + fineGrain * 0.12;

        if (bandFrac < 0.1) {
          // Deep horizontal strata shadow fissure
          const depth = 1 - Math.abs(bandFrac - 0.05) / 0.05;
          c = mixRgb(c, rockCrevice, depth * 0.78);
          h -= depth * 0.42;
        } else if (bandFrac < 0.22) {
          // Crisp sunlit horizontal ledge highlight
          const lip = 1 - (bandFrac - 0.1) / 0.12;
          c = mixRgb(c, rockPeak, lip * 0.42);
          h += lip * 0.18;
        }

        // Irregular organic vertical fracture cracks (gated by noise so they don't form closed paving nets)
        const crackGate = fbm(u, v, 7, 2, 659);
        if (vor.border < 0.036 && crackGate > 0.42) {
          const crackT = (1 - vor.border / 0.036) * Math.min(1, (crackGate - 0.42) * 3.5);
          c = mixRgb(c, rockCrevice, crackT * 0.62);
          h -= crackT * 0.3;
        } else if (vor.border < 0.075 && crackGate > 0.45) {
          const edgeLip = 1 - (vor.border - 0.036) / 0.039;
          c = mixRgb(c, rockLight, edgeLip * 0.16);
        }

        rgb = c;
        hVal = Math.max(0, Math.min(1, h));
        rVal = 228 + Math.round(fineGrain * 22);
      } else if (kind === 'asphalt-old-city') {
        // Cracked weathered old-city concrete/aggregate terrace (sparse organic cracks, NOT closed cobbles!)
        const broad = fbm(u, v, 5, 4, 701);
        const grit = fbm(u, v, 20, 3, 719);
        const vor = tileVoronoi(u, v, 5, 5, 733);
        const crackGate = fbm(u, v, 6, 3, 751);
        const crack =
          vor.border < 0.024 && crackGate > 0.5
            ? (1 - vor.border / 0.024) * Math.min(1, (crackGate - 0.5) * 4.0)
            : 0;
        let c = mixRgb(cityDark, cityLight, broad * 0.55 + grit * 0.45);
        // Subtle warm windblown dust drifts over old urban ground
        c = mixRgb(c, dirtBase, Math.max(0, (broad - 0.48) * 0.78));
        c = mixRgb(c, P.ink, crack * 0.55);
        rgb = c;
        hVal = broad * 0.45 + grit * 0.35 - crack * 0.3;
        rVal = 230 + Math.round(grit * 20);
      } else if (kind === 'highway-asphalt') {
        // Weathered pre-collapse 2-lane REBOOT asphalt highway (matching 01-base-overview.webp, 03-industrial-yard.webp & 04-reboot-hub-hero.jpg!)
        // u spans across road width [0..1]; v tiles cleanly along road length.
        const grit = fbm(u, v, 20, 3, 911);
        const broad = fbm(u, v, 6, 3, 929);
        const vor = tileVoronoi(u, v, 6, 6, 941);
        const crackGate = fbm(u, v, 7, 2, 953);
        const crack =
          vor.border < 0.022 && crackGate > 0.48
            ? (1 - vor.border / 0.022) * Math.min(1, (crackGate - 0.48) * 4.2)
            : 0;

        // Worn charcoal-slate asphalt base with subtle longitudinal tire-track darkening
        const tireDistL = Math.min(Math.abs(u - 0.27), Math.abs(u - 0.37));
        const tireDistR = Math.min(Math.abs(u - 0.63), Math.abs(u - 0.73));
        const tireWear = Math.max(0, 1 - Math.min(tireDistL, tireDistR) / 0.048) * 0.22;
        let c = mixRgb(cityDark, cityBase, 0.38 + broad * 0.36 + grit * 0.26);
        c = mixRgb(c, P.ink, tireWear + crack * 0.58);

        // Crisp weathered warm off-white highway markings (solid shoulder lines + dashed centerline)
        const stripeWear = Math.max(0, Math.min(1, 0.88 - Math.max(0, (broad - 0.55) * 1.1) - crack * 0.6));
        const isEdgeLine = (u > 0.115 && u < 0.142) || (u > 0.858 && u < 0.885);
        const dashPhase = (v * 2.0) % 1.0;
        const isCenterDash = u > 0.487 && u < 0.513 && dashPhase > 0.12 && dashPhase < 0.64;
        if (isEdgeLine || isCenterDash) {
          c = mixRgb(c, P.concreteLight, stripeWear * 0.86);
        }

        // Dusty sandy shoulder encroachment along outer road margins (u < 0.11 or u > 0.89)
        const edgeDist = Math.min(u, 1 - u);
        const dustNoise = (fbm(u, v, 8, 3, 967) - 0.5) * 0.06;
        const shoulderDust = Math.max(0, Math.min(1, (0.125 + dustNoise - edgeDist) / 0.11));
        c = mixRgb(c, dirtBase, shoulderDust * 0.78);

        // Subtle asphalt curb/edge dark seam for crisp isometric readability
        if (Math.abs(edgeDist - 0.075) < 0.012) {
          c = mixRgb(c, P.ink, 0.34);
        }

        rgb = c;
        hVal = 0.52 + grit * 0.24 - crack * 0.34 - shoulderDust * 0.1;
        rVal = 226 + Math.round(grit * 22);
      } else {
        // gravel-earth-grey (dry riverbed gravel & stony mountain soil)
        const broad = fbm(u, v, 5, 4, 401);
        const grit = fbm(u, v, 18, 3, 419);
        const vor = tileVoronoi(u, v, 14, 14, 439);
        rgb = mixRgb(rockDark, rockLight, broad * 0.52 + grit * 0.32 + vor.cellVal * 0.16);
        rgb = mixRgb(rgb, dirtBase, 0.24);
        hVal = broad * 0.4 + grit * 0.35 + (1 - Math.min(1, vor.f1)) * 0.25;
        rVal = 228 + Math.round(grit * 22);
      }

      albedo[idx] = rgb[0];
      albedo[idx + 1] = rgb[1];
      albedo[idx + 2] = rgb[2];
      albedo[idx + 3] = 255;
      rough[idx] = rVal;
      rough[idx + 1] = rVal;
      rough[idx + 2] = rVal;
      rough[idx + 3] = 255;
      heights[y * size + x] = hVal;
    }
  }

  // Layer genuine hand-painted brushwork, grass strokes, and shaded pebbles!
  if (kind === 'grass-olive') {
    stampPainterlyStrokes(
      size,
      albedo,
      heights,
      95,
      801,
      grassWarm,
      grassBright,
      [18, 46],
      [6, 14],
      0.42,
      0.24,
    );
    stampPainterlyStrokes(
      size,
      albedo,
      heights,
      75,
      811,
      grassDark,
      grassBase,
      [14, 34],
      [5, 11],
      -0.28,
      0.2,
    );
    stampStylizedGrassTufts(size, albedo, heights, 108, 501, grassInk, grassBright);
  } else if (kind === 'dirt-sandy') {
    stampPainterlyStrokes(
      size,
      albedo,
      heights,
      115,
      821,
      dirtLight,
      dirtDark,
      [22, 54],
      [6, 13],
      0.35,
      0.28,
    );
    stampPebbles(size, albedo, heights, 62, 521, P.concreteLight, P.concreteMid, P.ink, 4);
  } else if (kind === 'grass-dirt-patchy') {
    stampPainterlyStrokes(
      size,
      albedo,
      heights,
      85,
      831,
      dirtLight,
      grassWarm,
      [18, 44],
      [6, 14],
      0.38,
      0.24,
    );
    stampStylizedGrassTufts(size, albedo, heights, 72, 541, grassInk, grassBright);
    stampPebbles(size, albedo, heights, 34, 557, P.concreteMid, P.ruin, P.ink, 4);
  } else if (kind === 'cliff-strata-rock') {
    stampPainterlyStrokes(size, albedo, heights, 90, 841, rockLight, rockDark, [24, 60], [4, 10], 0.04, 0.22);
  } else if (kind === 'asphalt-old-city') {
    stampPainterlyStrokes(size, albedo, heights, 75, 851, cityLight, dirtBase, [16, 40], [6, 14], 0.25, 0.2);
    stampPebbles(size, albedo, heights, 48, 569, P.concreteMid, P.ruin, P.ink, 4);
  } else if (kind === 'highway-asphalt') {
    stampPainterlyStrokes(size, albedo, heights, 48, 877, cityDark, dirtBase, [8, 22], [18, 44], 0.02, 0.12);
  } else {
    stampPainterlyStrokes(size, albedo, heights, 80, 861, rockLight, dirtDark, [14, 34], [6, 12], 0.3, 0.22);
    stampPebbles(size, albedo, heights, 110, 577, P.concreteLight, P.ruin, P.ink, 5);
  }

  const normal = buildNormalFromHeight(size, heights, kind === 'cliff-strata-rock' ? 4.4 : 2.8);
  return { albedo, normal, rough };
}

function generateTransitionMask(size, kind) {
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbm(u, v, 6, 4, 701 + kind.length * 13);
      let m;
      if (kind === 'mask-grass-to-dirt-edge') {
        const edge = 0.5 + (n - 0.5) * 0.34;
        m = Math.max(0, Math.min(1, (v - edge + 0.14) / 0.28));
      } else if (kind === 'mask-dirt-road-curve') {
        const center = 0.5 + Math.sin(v * Math.PI * 2) * 0.14;
        const dist = Math.abs(u - center) + (n - 0.5) * 0.09;
        m = Math.max(0, Math.min(1, 1 - (dist - 0.16) / 0.12));
      } else {
        const dx = Math.abs(u - 0.5),
          dy = Math.abs(v - 0.5);
        const box = Math.max(dx, dy) + (n - 0.5) * 0.08;
        m = Math.max(0, Math.min(1, 1 - (box - 0.3) / 0.12));
      }
      const val = Math.round(m * 255);
      const idx = (y * size + x) * 4;
      out[idx] = val;
      out[idx + 1] = val;
      out[idx + 2] = val;
      out[idx + 3] = 255;
    }
  }
  return out;
}

function buildContactSheet(tileSize, tiles, cols = 3, rows = 2, pad = 20) {
  const W = tileSize * cols + pad * (cols + 1);
  const H = tileSize * rows + pad * (rows + 1);
  const canvas = Buffer.alloc(W * H * 4);
  const bg = P.concreteLight;
  for (let i = 0; i < W * H; i++) {
    canvas[i * 4] = bg[0];
    canvas[i * 4 + 1] = bg[1];
    canvas[i * 4 + 2] = bg[2];
    canvas[i * 4 + 3] = 255;
  }
  for (let t = 0; t < tiles.length; t++) {
    const col = t % cols;
    const row = Math.floor(t / cols);
    const ox = pad + col * (tileSize + pad);
    const oy = pad + row * (tileSize + pad);
    const src = tiles[t];
    for (let y = 0; y < tileSize; y++) {
      src.copy(canvas, ((oy + y) * W + ox) * 4, y * tileSize * 4, (y + 1) * tileSize * 4);
    }
  }
  return { width: W, height: H, rgba: canvas };
}

const SIZE = 1024;
const dirs = [
  path.join(ROOT, 'assets/textures/phase-1/ground-materials'),
  path.join(ROOT, 'public/textures/phase-1/ground-materials'),
  path.join(ROOT, 'assets/textures/phase-1/ground-transitions'),
  path.join(ROOT, 'public/textures/phase-1/ground-transitions'),
];
for (const d of dirs) fs.mkdirSync(d, { recursive: true });

const matNames = [
  'grass-olive',
  'dirt-sandy',
  'grass-dirt-patchy',
  'gravel-earth-grey',
  'cliff-strata-rock',
  'asphalt-old-city',
  'highway-asphalt',
];
const albedos = [];
for (const name of matNames) {
  const { albedo, normal, rough } = generateMaterialSet(SIZE, name);
  albedos.push(albedo);
  for (const baseDir of [dirs[0], dirs[1]]) {
    fs.writeFileSync(path.join(baseDir, `${name}-albedo.png`), encodePng(SIZE, SIZE, albedo));
    fs.writeFileSync(path.join(baseDir, `${name}-normal.png`), encodePng(SIZE, SIZE, normal));
    fs.writeFileSync(path.join(baseDir, `${name}-roughness.png`), encodePng(SIZE, SIZE, rough));
  }
}

const sheet = buildContactSheet(SIZE, albedos.slice(0, 6), 3, 2, 24);
fs.writeFileSync(
  path.join(dirs[0], 'swatches-contact-sheet.png'),
  encodePng(sheet.width, sheet.height, sheet.rgba),
);

const maskNames = ['mask-grass-to-dirt-edge', 'mask-dirt-road-curve', 'mask-cleared-pad-border'];
const masks = [];
for (const name of maskNames) {
  const mask = generateTransitionMask(SIZE, name);
  masks.push(mask);
  for (const baseDir of [dirs[2], dirs[3]]) {
    fs.writeFileSync(path.join(baseDir, `${name}.png`), encodePng(SIZE, SIZE, mask));
  }
}
const blendPreview = Buffer.alloc(SIZE * SIZE * 4);
for (let i = 0; i < SIZE * SIZE; i++) {
  const t = masks[0][i * 4] / 255;
  for (let c = 0; c < 3; c++) {
    blendPreview[i * 4 + c] = Math.round(albedos[0][i * 4 + c] * (1 - t) + albedos[1][i * 4 + c] * t);
  }
  blendPreview[i * 4 + 3] = 255;
}
const maskSheet = buildContactSheet(SIZE, [...masks, blendPreview], 2, 2, 24);
fs.writeFileSync(
  path.join(dirs[2], 'transitions-contact-sheet.png'),
  encodePng(maskSheet.width, maskSheet.height, maskSheet.rgba),
);

console.log(
  'Generated 6 artistic hand-painted 512x512 seamless PBR ground & cliff sets + 3 transition masks.',
);
