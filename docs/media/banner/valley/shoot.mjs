// Dev server first (repo root): npx vite --configLoader native --port 5192 --strictPort
// node docs/media/banner/valley/shoot.mjs [name] [scale]   -> valley/out/<name>.png, card-shaped (762 x 1436 times scale)
// The graphics driver sometimes drops the scene; a picture with errors is thrown away and taken again.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const [name = 'city', scale = '2', shot = 'r1'] = process.argv.slice(2);
for (let go = 1; ; go++) {
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
  const p = await b.newPage({ viewport: { width: 762, height: 1436 }, deviceScaleFactor: Number(scale) });
  const bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && bad.push(m.text().slice(0, 120)));
  await p.goto('http://localhost:5192/docs/media/banner/valley/index.html?shot=' + shot);
  await p.waitForFunction(() => window.__frames > 40, null, { timeout: 90000 }).catch((e) => bad.push(e.message));
  if (!bad.length) { await p.waitForTimeout(1200);
    const url = await p.evaluate(() => window.__bake ? window.__bake() : document.querySelector('canvas').toDataURL('image/png'));
    writeFileSync(new URL(`out/${name}.png`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
  if (!bad.length) { console.log(`${name}.png, try ${go}`); break; }
  console.log(`try ${go} failed: ${bad[0]}`);
  if (go === 5) process.exit(1);
  await new Promise((r) => setTimeout(r, 2000));
}
