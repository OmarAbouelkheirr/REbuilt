// Pure Node procedural 512x512 PBR PNG generator for REBOOT Phase 3 assets.
// Zero external dependencies (uses node:zlib CRC32 + deflateSync).

import { deflateSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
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

export function encodeRgbaPng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexToRgb(hex) {
  const v = hex.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function hash2d(x, y, seed = 17) {
  let n = Math.imul(x + seed * 37, 374761393) + Math.imul(y - seed * 13, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/**
 * Generates tileable 512x512 BaseColor, Normal, and MetallicRoughness PNGs.
 * Supports patterns: 'fabric', 'twill', 'knit', 'leather', 'painted-metal', 'wood-slat', 'rubber', 'skin', 'screen'.
 */
export function generatePbrBuffers({
  size = 512,
  pattern = 'fabric',
  hex = '#69747E',
  accentHex = '#48525B',
  baseRoughness = 0.8,
  baseMetalness = 0.04,
  seed = 1,
}) {
  const base = hexToRgb(hex);
  const accent = hexToRgb(accentHex);
  const colorRgba = Buffer.alloc(size * size * 4);
  const mrRgba = Buffer.alloc(size * size * 4);
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p4 = idx * 4;
      // Smooth 4x4 cell micro-variation keeps 512x512 PNGs visually crisp and compact (~4-6x smaller on disk)
      const noise = (hash2d(x >> 2, y >> 2, seed) - 0.5) * 0.06;
      let shade = 1.0 + noise;
      let h = 0.5 + noise * 0.4;
      let rough = baseRoughness + noise * 0.1;
      let metal = baseMetalness;
      let r = base[0];
      let g = base[1];
      let b = base[2];

      if (pattern === 'fabric') {
        const warp = Math.sin((x / size) * Math.PI * 128) * 0.5 + 0.5;
        const weft = Math.sin((y / size) * Math.PI * 128) * 0.5 + 0.5;
        const checker = ((x >> 2) + (y >> 2)) & 1 ? warp : weft;
        shade += (checker - 0.5) * 0.09;
        h += (checker - 0.5) * 0.16;
        rough += (0.5 - checker) * 0.06;
      } else if (pattern === 'twill') {
        const diag = Math.sin(((x + y) / size) * Math.PI * 96) * 0.5 + 0.5;
        shade += (diag - 0.5) * 0.11;
        h += (diag - 0.5) * 0.2;
      } else if (pattern === 'knit') {
        const rib = Math.sin((y / size) * Math.PI * 64) * 0.5 + 0.5;
        shade += (rib - 0.5) * 0.12;
        h += (rib - 0.5) * 0.22;
      } else if (pattern === 'leather') {
        const cell = hash2d(x >> 2, y >> 2, seed + 31);
        shade += (cell - 0.5) * 0.12;
        h += (cell - 0.5) * 0.22;
        rough += (cell - 0.5) * 0.08;
      } else if (pattern === 'painted-metal') {
        const edgeWear = x < 8 || y < 8 || x > size - 9 || y > size - 9;
        const seam = x === 0 || y === 0 || x === size >> 1 || y === size >> 1;
        const grain = (hash2d(x >> 2, y >> 2, seed + 11) - 0.5) * 0.06;
        shade += grain;
        if (seam) {
          shade -= 0.24;
          h -= 0.3;
          rough = Math.min(0.95, baseRoughness + 0.12);
        } else if (edgeWear) {
          r = r * 0.72 + accent[0] * 0.28;
          g = g * 0.72 + accent[1] * 0.28;
          b = b * 0.72 + accent[2] * 0.28;
          metal = Math.min(0.55, baseMetalness + 0.18);
          rough = Math.max(0.45, baseRoughness - 0.14);
        }
      } else if (pattern === 'wood-slat') {
        const plank = Math.floor((y / size) * 6);
        const plankLocal = (y / size) * 6 - plank;
        const plankTint = 0.92 + hash2d(plank, 3, seed) * 0.16;
        const grain = Math.sin((x / size) * Math.PI * 10 + Math.sin((y / size) * Math.PI * 18) * 1.4) * 0.06;
        shade = plankTint + grain + noise * 0.5;
        h += grain * 1.5;
        if (plankLocal < 0.05 || plankLocal > 0.95) {
          shade -= 0.35;
          h -= 0.45;
        }
      } else if (pattern === 'rubber') {
        const tread = (x + ((y >> 4) % 2) * 12) % 32 < 10 ? 1 : 0;
        shade += tread ? -0.14 : 0.04;
        h += tread ? -0.28 : 0.08;
        rough = 0.88 + (tread ? 0.05 : -0.02);
      } else if (pattern === 'skin') {
        shade = 1.0 + noise * 0.35;
        h = 0.5;
      } else if (pattern === 'screen') {
        const gridX = x % 32 < 2;
        const gridY = y % 32 < 2;
        const line = (y >> 4) % 3 === 0 && x > 48 && x < size - 48 - ((y * 13) % 140);
        if (line) {
          r = 165;
          g = 242;
          b = 252;
        } else if (gridX || gridY) {
          shade *= 0.82;
        }
        rough = 0.35;
      }

      heightField[idx] = h;
      colorRgba[p4] = clampByte(r * shade);
      colorRgba[p4 + 1] = clampByte(g * shade);
      colorRgba[p4 + 2] = clampByte(b * shade);
      colorRgba[p4 + 3] = 255;

      // glTF metallicRoughnessTexture: G = roughness, B = metalness
      mrRgba[p4] = 255;
      mrRgba[p4 + 1] = clampByte(Math.max(0.08, Math.min(0.98, rough)) * 255);
      mrRgba[p4 + 2] = clampByte(Math.max(0, Math.min(1, metal)) * 255);
      mrRgba[p4 + 3] = 255;
    }
  }

  const normalRgba = Buffer.alloc(size * size * 4);
  const strength = 2.0;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const p4 = (y * size + x) * 4;
      normalRgba[p4] = clampByte(((-dx / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 1] = clampByte(((-dy / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 2] = clampByte(((1 / len) * 0.5 + 0.5) * 255);
      normalRgba[p4 + 3] = 255;
    }
  }

  return {
    size,
    colorRgba,
    normalRgba,
    mrRgba,
  };
}

export function generatePbrMapSet(opts) {
  const { size, colorRgba, normalRgba, mrRgba } = generatePbrBuffers(opts);
  return {
    baseColorPng: encodeRgbaPng(size, size, colorRgba),
    normalPng: encodeRgbaPng(size, size, normalRgba),
    mrPng: encodeRgbaPng(size, size, mrRgba),
  };
}

/**
 * Packs up to `cols * rows` tile PBR sets into a single compact atlas (default 4x2 of 128x128 = 512x256).
 * Returns encoded PNGs plus per-slot padded UV bounds [u0, v0, u1, v1].
 */
export function generateAtlasPbrMapSet(slots, { tileSize = 128, cols = 4, padPx = 4 } = {}) {
  const rows = Math.max(1, Math.ceil(slots.length / cols));
  const width = cols * tileSize;
  const height = rows * tileSize;
  const colorAtlas = Buffer.alloc(width * height * 4);
  const normalAtlas = Buffer.alloc(width * height * 4);
  const mrAtlas = Buffer.alloc(width * height * 4);
  const slotBounds = [];

  for (let i = 0; i < slots.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const tile = generatePbrBuffers({ size: tileSize, ...slots[i] });
    const ox = col * tileSize;
    const oy = row * tileSize;

    for (let y = 0; y < tileSize; y++) {
      const dstRowStart = ((oy + y) * width + ox) * 4;
      const srcRowStart = y * tileSize * 4;
      tile.colorRgba.copy(colorAtlas, dstRowStart, srcRowStart, srcRowStart + tileSize * 4);
      tile.normalRgba.copy(normalAtlas, dstRowStart, srcRowStart, srcRowStart + tileSize * 4);
      tile.mrRgba.copy(mrAtlas, dstRowStart, srcRowStart, srcRowStart + tileSize * 4);
    }

    const u0 = (ox + padPx) / width;
    const v0 = (oy + padPx) / height;
    const u1 = (ox + tileSize - padPx) / width;
    const v1 = (oy + tileSize - padPx) / height;
    slotBounds.push({ u0, v0, u1, v1 });
  }

  return {
    width,
    height,
    slotBounds,
    baseColorPng: encodeRgbaPng(width, height, colorAtlas),
    normalPng: encodeRgbaPng(width, height, normalAtlas),
    mrPng: encodeRgbaPng(width, height, mrAtlas),
  };
}
