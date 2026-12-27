// node check-qr.mjs <jsqr dir> <png...>: decodes the QR from finished banners
import sharp from 'sharp'; import { createRequire } from 'node:module'
const jsQR = createRequire(process.argv[2] + '/')('jsqr')
for (const f of process.argv.slice(3)) for (const w of [1524, 500]) {
  const { data, info } = await sharp(f).resize(w).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  console.log(f, w, jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? 'NOT READ')
}
