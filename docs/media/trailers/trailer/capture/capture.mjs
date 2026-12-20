// Records clean footage of REBOOT for the trailer.
// Usage: node trailer/capture/capture.mjs <shotName|all>
// Needs the game dev server on http://127.0.0.1:5173 (npm run dev:game).
// Frames come from the Chrome DevTools screencast (real GPU render), then ffmpeg turns them into
// a constant 30 fps MP4 in trailer/public/footage/<shot>.mp4.
import { chromium } from '../../node_modules/playwright-core/index.mjs';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOTS as SHOTS1, SHOTS2, SHOTS3, SHOTS4, SHOTS5, SHOTS6, SHOTS7 } from './shots.mjs';
const SHOTS = [...SHOTS1, ...SHOTS2, ...SHOTS3, ...SHOTS4, ...SHOTS5, ...SHOTS6, ...SHOTS7];

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../public/footage');
const W = 1920;
const H = 1080;
const BASE = 'http://localhost:5173/game.html';

/** Hides everything that should not be in a trailer shot. Shots can opt back in with `keepUi`. */
const CLEAN_CSS = `
  .title-menu, .title-foot { opacity: 0 !important; }
  .film-skip, .title-cut-veil { display: none !important; }
  * { cursor: none !important; }
`;
const NO_HUD_CSS = `
  .topbar, .hud-left, .hud-right, .commandbar, .toasts, .world-labels, .speech, .paused-chip,
  .map-hint, .placing-line, [class^="asst-"], [class*=" asst-"], .chapter-scrim, .letterbox { display: none !important; }
`;

async function record(page, cdp, name, seconds) {
  const dir = join(OUT, 'frames', name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const frames = [];
  const onFrame = async (f) => {
    // Write straight to disk so long shots do not hold every frame in memory.
    const file = `f${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(join(dir, file), Buffer.from(f.data, 'base64'));
    frames.push({ t: f.metadata.timestamp, file });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await page.waitForTimeout(seconds * 1000);
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', onFrame);
  if (frames.length < 2) throw new Error(`${name}: no frames captured`);

  // Concat list with real per-frame durations -> constant 30 fps.
  let list = '';
  frames.forEach((f, i) => {
    const file = f.file;
    const next = frames[i + 1];
    const dur = next ? Math.max(0.001, next.t - f.t) : 1 / 30;
    list += `file '${file}'\nduration ${dur.toFixed(4)}\n`;
  });
  list += `file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'\n`;
  writeFileSync(join(dir, 'list.txt'), list);
  const mp4 = join(OUT, `${name}.mp4`);
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'),
    '-vf', `scale=${W}:${H}:flags=lanczos,fps=30`, '-c:v', 'libx264', '-crf', '16', '-preset', 'medium',
    '-pix_fmt', 'yuv420p', '-g', '15', '-threads', '4', mp4,
  ]);
  const span = frames[frames.length - 1].t - frames[0].t;
  console.log(`${name}: ${frames.length} frames over ${span.toFixed(1)} s (${(frames.length / span).toFixed(1)} fps) -> ${mp4}`);
  rmSync(dir, { recursive: true, force: true });
}

async function main() {
  const which = process.argv[2] ?? 'all';
  const shots = which === 'all' ? SHOTS : SHOTS.filter((s) => which.split(',').includes(s.name));
  if (!shots.length) throw new Error(`Unknown shot "${which}". Known: ${SHOTS.map((s) => s.name).join(', ')}`);
  mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({
    channel: process.env.REBOOT_PLAYWRIGHT_CHANNEL ?? 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'],
  });
  for (const shot of shots) {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await page.goto(BASE + (shot.query ?? ''), { waitUntil: 'load' });
    await page.addStyleTag({ content: CLEAN_CSS + (shot.keepHud ? '' : NO_HUD_CSS) + (shot.css ?? '') });
    // Title loading veil gone = scene ready.
    await page.waitForFunction(() => !document.querySelector('.title-loading'), null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1200);
    if (shot.setup) await shot.setup(page);
    await record(page, cdp, shot.name, shot.seconds);
    await context.close();
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
