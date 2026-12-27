// Saves the three English sign faces as pictures: out/board-*.png
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const b = await chromium.launch(), p = await b.newPage();
await p.goto('http://localhost:5192/docs/media/banner/valley/boards.html');
for (const k of ['cards', 'blocks', 'code']) {
  const url = await p.evaluate(async (kind) => {
    for (const [n, f, w] of [['BannerArabic', 'cairo-arabic', '200 1000'], ['BannerMono', 'jetbrains-mono-latin', '100 800'], ['BannerLatin', 'fredoka-latin', '300 700']]) document.fonts.add(await new FontFace(n, 'url(../refs/' + f + '.woff2)', { weight: w }).load());
    const m = await import('/docs/media/banner/valley/boardEn.ts'); return m.boardEn(kind, 960, 829, 14).image.toDataURL();
  }, k);
  writeFileSync(new URL('out/board-' + k + '.png', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
}
await b.close();
