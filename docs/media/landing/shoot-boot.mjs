/**
 * Pictures for the landing page's loading screen: the same city dark and lit, wide and tall.
 * Needs the dev server: npx vite --configLoader native --port 5192 --strictPort
 * Run from the repo root: node docs/media/landing/shoot-boot.mjs
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const OUT = 'src/landing/media/';
const SITES = ['hub', 'water', 'farm', 'workshop', 'solar', 'site', 'generator', 'warehouse', 'shelter'];
const SHOTS = [
  { name: 'wide', w: 1920, h: 1080, view: { x: 0.15, y: 0.17, w: 0.7, h: 1 } },
  { name: 'tall', w: 1080, h: 1920, view: { x: 0.02, y: 0.02, w: 0.96, h: 1 } },
];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const spots = {};
for (const s of SHOTS) {
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.route('**/boot-stage.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(t)=>t;window.__vite_plugin_react_preamble_installed__=true</script><body style="margin:0;background:#000"><canvas id="c" style="position:fixed;inset:0;width:100vw;height:100vh"></canvas>' }));
  await page.goto('http://localhost:5192/boot-stage.html');
  await page.evaluate(async ({ view, w, h }) => {
    const { createWorld } = await import('/src/landing/world.ts');
    const world = await createWorld(document.querySelector('#c'), { still: true, onProgress() {}, onCart() {} });
    Object.assign(world, { scroll: 4.9, dawn: 0, visible: true, tour: { at: null, turn: 0.1 }, view: { x: view.x * w, y: view.y * h, w: view.w * w, h: view.h * h } });
    window.world = world;
  }, s);
  for (const [state, on] of [['dark', 0], ['lit', 1]]) {
    await page.evaluate((v) => { for (const k of Object.keys(window.world.power)) window.world.power[k] = v; }, on);
    await page.waitForTimeout(5000);
    const png = await page.screenshot({ type: 'png' });
    const file = `${OUT}boot-${s.name}-${state}.webp`;
    const info = await sharp(png).resize(s.name === 'wide' ? 1920 : 900).webp({ quality: 78 }).toFile(file);
    console.log(file, `${info.width}x${info.height}`, `${Math.round(info.size / 1000)} KB`);
  }
  spots[s.name] = await page.evaluate(([names, w, h]) => Object.fromEntries(names.map((n) => { const p = window.world.above(n); return [n, p && [+(p.x / w).toFixed(3), +(p.y / h).toFixed(3)]]; })), [SITES, s.w, s.h]);
  await page.close();
}
writeFileSync('docs/media/landing/boot-spots.json', JSON.stringify(spots, null, 1));
console.log(JSON.stringify(spots));
await browser.close();
