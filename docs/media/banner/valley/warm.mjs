// node valley/warm.mjs <in> <out>: turns the meadow's greens into v37's warm sand; every other colour stays.
import sharp from 'sharp';
const [a, b] = process.argv.slice(2), f = (n) => new URL(`out/${n}.png`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replaceAll('%20', ' ');
const { data: d, info } = await sharp(f(a)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const st = (x, p, q) => { const t = Math.min(1, Math.max(0, (x - p) / (q - p))); return t * t * (3 - 2 * t); };
for (let i = 0; i < d.length; i += 3) {
  const R = d[i], G = d[i + 1], B = d[i + 2], M = Math.max(R, G, B), m = Math.min(R, G, B), c = M - m; if (c < 6 || M === B) continue;
  const h = 60 * (M === R ? (G - B) / c : 2 + (B - R) / c), q = c / M, w = st(h, 46, 60) * (1 - st(h, 115, 138)) * st(q, 0.08, 0.2); if (!w) continue;
  // Same light and shade, new hue: brown in the dark, gold in the light.
  const L = (0.3 * R + 0.59 * G + 0.11 * B) / 255, k = Math.min(1, L * 1.5);
  const n = [255 * Math.min(1, L * 1.32 + 0.02), 255 * L * (0.92 + 0.19 * k), 255 * L * (0.52 + 0.17 * k)];
  for (let j = 0; j < 3; j++) d[i + j] = Math.round(d[i + j] * (1 - w) + n[j] * w);
}
await sharp(d, { raw: info }).png().toFile(f(b));
