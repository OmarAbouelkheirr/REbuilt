// node render.mjs <dir>/<name>.html  -> <name>.card.png (1524x2872) + <name>.banner.png (organiser template mock)
import { chromium } from 'playwright'
import sharp from 'sharp'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const print = process.argv.includes('--print') // twice the size, for the printer
const S = print ? 8 : 4 // template px -> output px
const b = await chromium.launch()
for (const f of process.argv.slice(2).filter((f) => f.endsWith('.html'))) {
  const base = path.resolve(f).replace(/\.html$/, '')
  const p = await b.newPage({ viewport: { width: 762, height: 1436 }, deviceScaleFactor: print ? 4 : 2 })
  await p.goto(pathToFileURL(base + '.html').href, { waitUntil: 'networkidle' })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: base + '.card.png' })
  await p.close()
  const w = 383 * S, h = 720 * S, r = 20 * S
  const mask = Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" fill="#fff"/></svg>`)
  const card = await sharp(base + '.card.png').resize(w, h).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
  const tpl = await sharp(path.join(here, 'refs/template.png')).removeAlpha().extract({ left: 11, top: 5, width: 429, height: 1016 }).resize(429 * S, 1016 * S, { kernel: 'lanczos3' }).toBuffer()
  await sharp(tpl).composite([{ input: card, left: (35 - 11) * S, top: (277 - 5) * S }]).png().toFile(base + '.banner.png')
  console.log(base + '.banner.png')
}
await b.close()
