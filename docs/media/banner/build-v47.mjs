// node build-v47.mjs -> REBOOT-banner-v47.png + .jpg (4818x11338, 85x200 cm at 144 dpi)
// The organiser's own file (T1-12.pptx) stays pixel for pixel: the design fills the card, the
// template's own footer words sit on it, and only the institute name is replaced.
import { chromium } from 'playwright'
import sharp from 'sharp'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url)) + '/'
const S = 2, X = 0, Y = 0, W = 2409, H = 5669
const NAME = 'Misr Higher Institute - CS', OLD = 'MET Mansoura'
const box = { l: 815, t: 1330, r: 1595, b: 1405 } // ink of the old name in the template
const design = { l: 141, t: 1521, w: 2127, h: 4008 }
const { data, info } = await sharp(here + 'refs/template-original-T1-12.jpg').toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true })
const original = Buffer.from(data)
// take the old name out: fill its pixels from the background around the letters
const pad = 5, x0 = box.l - pad, x1 = box.r + pad, y0 = box.t - pad, y1 = box.b + pad
const at = (x, y) => (y * info.width + x) * 3
const hole = []
for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
  let ink = false
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (original[at(x + i, y + j)] > 60) ink = true
  if (ink) hole.push([x, y])
}
const f = Float32Array.from(original)
for (const [x, y] of hole) for (let c = 0; c < 3; c++) f[at(x, y) + c] = 6
for (let n = 0; n < 600; n++) for (const [x, y] of hole) for (let c = 0; c < 3; c++)
  f[at(x, y) + c] = (f[at(x - 1, y) + c] + f[at(x + 1, y) + c] + f[at(x, y - 1) + c] + f[at(x, y + 1) + c]) / 4
const clean = Buffer.from(f.map(Math.round))
const up = (buf) => sharp(buf, { raw: { width: info.width, height: info.height, channels: 3 } }).extract({ left: X, top: Y, width: W, height: H }).resize(W * S, H * S, { kernel: 'lanczos3' }).png().toBuffer()

const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 762, height: 1436 }, deviceScaleFactor: 5.6 })
await p.goto(pathToFileURL(here + 'valley/v47.html').href, { waitUntil: 'networkidle' })
await p.evaluate(() => document.fonts.ready)
const card = await p.screenshot()
// the name: same size as the old one, found by matching the old name's ink width
const q = await b.newPage({ viewport: { width: W, height: 200 }, deviceScaleFactor: 1 })
const font = 'data:font/woff2;base64,' + (await import('node:fs')).readFileSync(here + 'refs/poppins-bold.woff2').toString('base64')
await q.setContent(`<style>@font-face{font-family:P;src:url(${font})}body{margin:0;background:transparent}</style><canvas></canvas>`)
const url = await q.evaluate(async ({ NAME, OLD, S, W, wide }) => {
  await document.fonts.load('700 20px P')
  const c = document.querySelector('canvas'); c.width = W * S; c.height = 200 * S
  const g = c.getContext('2d'); g.font = '700 100px P'
  const ink = (t) => { const m = g.measureText(t); return m.actualBoundingBoxRight + m.actualBoundingBoxLeft }
  const size = (100 * wide) / ink(OLD)
  g.font = `700 ${size * S}px P`; g.fillStyle = '#fff'
  const m = g.measureText(NAME), cap = g.measureText('M').actualBoundingBoxAscent
  g.fillText(NAME, 1205 * S - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, 150 * S)
  return { size, cap: cap / S, w: ink(NAME) / S, png: c.toDataURL() }
}, { NAME, OLD, S, W, wide: 781 })
await b.close()
console.log('name size', url.size, 'cap height', url.cap, 'width', url.w)
const w = design.w * S, h = design.h * S, r = 135 * S
const mask = Buffer.from(`<svg width="${w}" height="${h}"><path d="M0 ${h}V${r}a${r} ${r} 0 0 1 ${r} ${-r}H${w - r}a${r} ${r} 0 0 1 ${r} ${r}V${h - r}a${r} ${r} 0 0 1 ${-r} ${r}H${r}a${r} ${r} 0 0 1 ${-r} ${-r}z" fill="#fff"/></svg>`)
const art = await sharp(card).resize(w, h, { fit: 'fill' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
// the footer words, lifted from the template: its pale card becomes transparent
const fb = { left: 560, top: 5225, width: 1290, height: 235 }
const fp = await sharp(original, { raw: { width: info.width, height: info.height, channels: 3 } }).extract(fb).resize(fb.width * S, fb.height * S, { kernel: 'lanczos3' }).raw().toBuffer()
const words = Buffer.alloc((fp.length / 3) * 4)
for (let i = 0; i < fp.length / 3; i++) { words[i * 4] = words[i * 4 + 1] = words[i * 4 + 2] = 4; words[i * 4 + 3] = Math.max(0, Math.min(255, ((215 - fp[i * 3 + 1]) / 211) * 255)) }
const foot = await sharp(words, { raw: { width: fb.width * S, height: fb.height * S, channels: 4 } }).png().toBuffer()
const out = here + 'REBOOT-banner-v47.png'
await sharp(await up(clean)).composite([
  { input: art, left: (design.l - X) * S, top: (design.t - Y) * S },
  { input: foot, left: fb.left * S, top: fb.top * S },
  { input: Buffer.from(url.png.split(',')[1], 'base64'), left: 0, top: Math.round((box.b - Y - 150) * S) },
]).withIccProfile('srgb').withMetadata({ density: 144 }).png().toFile(out)
await sharp(out).withIccProfile('srgb').withMetadata({ density: 144 }).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toFile(out.replace('.png', '.jpg'))
// check: nothing outside the design and the name differs from the original template
const A = await sharp(await up(original)).raw().toBuffer(), B = await sharp(out).removeAlpha().raw().toBuffer()
let bad = 0
for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) {
  const tx = x / S + X, ty = y / S + Y
  if (tx >= design.l && tx < design.l + design.w && ty >= design.t && ty < design.t + design.h) continue
  if (ty >= box.t - 12 && ty <= box.b + 32 && tx > 500 && tx < 1910) continue
  const i = (y * W * S + x) * 3
  if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) bad++
}
console.log('template pixels changed outside the design and the name:', bad)
