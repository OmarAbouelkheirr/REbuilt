import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { chromium } from '@playwright/test';
import { stat, mkdir, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const folder = new URL('./capture/', import.meta.url);
await mkdir(folder, { recursive: true });
const port = Number(process.env.REBOOT_TRAILER_PORT ?? '4192');
const buildFolder = resolve('trailer-montage/work/game');
if (!process.env.REBOOT_TRAILER_SKIP_BUILD) {
  await build({
    configFile: false,
    publicDir: false,
    plugins: [react(), {
      name: 'trailer-camera',
      enforce: 'pre',
      transform(code, id) {
        const source = id.replaceAll('\\', '/');
        if (source.endsWith('/src/game/scene/GameCanvas.tsx')) {
          return `import { CaptureCamera } from '/trailer-montage/CaptureCamera.tsx';\n` +
            code.replace('<GameCameraGuard cam={gameCam} />', '<GameCameraGuard cam={gameCam} /><CaptureCamera />');
        }
        if (source.endsWith('/src/game/main.tsx')) {
          return `import * as captureGame from './session';\nimport * as captureActions from './ui/actions';\nimport * as captureFilm from './cinematic/runtime';\n` +
            code + '\nObject.assign(window, { __reboot: useGame, captureGame, captureActions, captureFilm });';
        }
        if (source.endsWith('/src/game/cinematic/runtime.ts')) {
          return code.replace("import.meta.env.DEV && typeof window", "typeof window");
        }
      },
    }],
    build: {
      outDir: buildFolder,
      emptyOutDir: true,
      rollupOptions: { input: resolve('game.html') },
    },
    logLevel: 'warn',
  });
}
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
};
const server = createServer(async (request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1);
  for (const base of [buildFolder, resolve('public')]) {
    const path = resolve(base, file);
    if (!path.startsWith(base + sep)) continue;
    const info = await stat(path).catch(() => null);
    if (!info?.isFile()) continue;
    response.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream', 'Content-Length': info.size });
    createReadStream(path).pipe(response);
    return;
  }
  response.writeHead(404).end();
});
await new Promise((ready) => server.listen(port, '127.0.0.1', ready));
let browser;
const only = new Set(process.argv.slice(2));
const wants = (name) => only.size === 0 || only.has(name);
const filmShots = ['city', 'traffic', 'blackout', 'arrival'];

try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error(error.message));
  page.on('response', (res) => { if (res.status() >= 400) console.log(res.status(), res.url()); });
  await page.goto(`http://127.0.0.1:${port}/game.html?quality=medium`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForFunction(() => window.__reboot?.getState().world && document.querySelector('canvas'), undefined, { timeout: 90_000 });
  console.log('Game session ready', port);

  async function chapter(id) {
    await page.evaluate((id) => {
      window.trailerShot = undefined;
      window.captureGame.jumpToChapter(id);
      const store = window.__reboot;
      store.getState().world.dialogue.length = 0;
      store.setState({ briefOpen: false, onboardingOpen: false, toasts: [], objectiveTarget: null });
    }, id);
    await page.waitForTimeout(1200);
  }

  async function ui(name) {
    if (!wants(name)) return;
    await page.waitForTimeout(550);
    await page.screenshot({ path: join('trailer-montage', 'capture', name + '.png'), timeout: 60_000 });
    console.log('UI', name);
  }

  async function motion(name, count, makeFrame) {
    if (!wants(name)) return;
    const sequence = new URL(name + '/', folder);
    await mkdir(sequence, { recursive: true });
    for (let frame = 0; frame < count; frame += 1) {
      const params = makeFrame(frame / (count - 1), frame);
      const data = await page.evaluate(async (params) => {
        const w = window.__reboot.getState().world;
        if (params.film != null) window.__rebootFilmHold(params.film);
        if (params.shot) window.trailerShot = params.shot;
        if (params.drive) {
          w.roverInput.x = params.drive[0];
          w.roverInput.z = params.drive[1];
          w.paused = false;
          w.tick(0.07);
          w.paused = true;
        }
        if (params.buildWork) {
          const site = w.buildings.find((building) => building.id === window.trailerConstruction);
          if (site?.state === 'construction') w.addBuildWork(site, params.buildWork);
        }
        return new Promise((resolve) => { window.trailerFrame = resolve; });
      }, params);
      await writeFile(new URL(String(frame).padStart(4, '0') + '.jpg', sequence), Buffer.from(data.split(',')[1], 'base64'));
      if (frame === 0) console.log('First frame', name);
    }
    console.log('Motion', name, count);
  }

  if (filmShots.some(wants)) {
    await page.evaluate(() => { window.captureGame.newGame(); window.__rebootFilmHold(1.5); });
    await page.waitForFunction(() => Number.isFinite(window.__reboot.getState().cinematic?.started), undefined, { timeout: 90_000 });
    await motion('traffic', 25, (t) => ({ film: 8.1 + t * 2.6 }));
    await motion('city', 36, (t) => ({ film: 2 + t * 4.1 }));
    await motion('blackout', 28, (t) => ({ film: 40 + t * 3.3 }));
    await motion('arrival', 32, (t) => ({ film: 56 + t * 4.2 }));
    await page.evaluate(() => window.__rebootFilmHold(null));
  }

  if (only.size === 0 || [...only].some((item) => !filmShots.includes(item))) {
  await chapter('3');
  await page.evaluate(() => {
    const s = window.__reboot.getState();
    const hauler = s.world.machines.find((machine) => /hauler|cart-1/i.test(machine.name));
    s.world.shutDownMachine(hauler.id);
    for (let i = 0; i < 6; i++) s.world.tick(0.05);
    s.world.hero.x = hauler.x + 1.8;
    s.world.hero.z = hauler.z;
    s.world.heroInteract({ kind: 'machine', id: hauler.id });
    s.world.hero.path = [];
    for (let i = 0; i < 80; i++) s.world.tick(0.05);
    if (hauler.name !== 'Cart-1') throw new Error('Chapter 3 did not advance to the repair lesson');
    s.world.dialogue.length = 0;
    window.captureActions.openCode(s.world, hauler.id);
    window.__reboot.setState({ codeTextMode: false, toasts: [] });
  });
  await ui('cards');
  if (wants('cards-fixed')) {
    const steps = page.getByRole('list', { name: 'Steps' }).getByRole('listitem');
    for (const row of [3, 2, 1, 3, 2, 3]) {
      await steps.nth(row).getByRole('button', { name: 'Move up' }).click();
    }
    const places = await page.getByRole('list', { name: 'Steps' }).getByRole('combobox', { name: 'Place' }).evaluateAll(
      (selects) => selects.map((select) => select.value),
    );
    if (places.join(',') !== 'scrap pile,hub') throw new Error(`Unexpected corrected card order: ${places}`);
    await ui('cards-fixed');
  }

  await chapter('free');
  await page.evaluate(() => {
    const store = window.__reboot;
    store.getState().world.setClockTo(16.8);
    store.getState().world.resume();
    store.setState({ offerDeferred: true });
  });
  await ui('gameplay');
  await page.evaluate(() => {
    const s = window.__reboot.getState();
    const hauler = s.world.machines.find((machine) => /hauler|cart-1/i.test(machine.name));
    const src = 'repeat forever:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all';
    const program = s.world.addProgram('Valley supply route', src, []);
    s.world.assignProgram(hauler.id, program.id);
    window.captureActions.openCode(s.world, hauler.id);
    window.__reboot.setState({ codeTextMode: true });
  });
  await ui('code');
  const run = page.getByRole('button', { name: /^run$/i }).first();
  if (await run.isEnabled().catch(() => false)) await run.click({ force: true, timeout: 3000 }).catch(() => {});
  await ui('code-run');
  await page.evaluate(() => {
    const s = window.__reboot.getState();
    window.captureActions.openLibrary([...s.world.library].find((key) => /repeat|loop/i.test(key)), false);
  });
  await ui('manual');
  await page.evaluate(() => window.__reboot.setState({ panel: 'programs' }));
  await ui('repo');
  await page.evaluate(() => window.__reboot.setState({ panel: 'build', buildHighlight: null }));
  await ui('build');
  await page.evaluate(() => window.__reboot.setState({ panel: 'report' }));
  await page.getByRole('tab', { name: /economy/i }).click({ timeout: 10_000 }).catch(() => {});
  await ui('economy');
  await page.getByRole('tab', { name: /fleet/i }).click({ timeout: 10_000 }).catch(() => {});
  await ui('fleet');
  await page.evaluate(() => window.__reboot.setState({ panel: null, consoleOpen: true }));
  await ui('logs');
  await page.evaluate(() => {
    window.__reboot.setState({ panel: null, consoleOpen: false, selection: null });
    window.__reboot.getState().world.setClockTo(16.8);
  });
  await motion('camp', 42, (t) => ({ shot: { target: 'camp', angle: 0.95 + t * 0.43, distance: 43 - 7 * t, height: 24 - 8 * t, across: -4, fov: 49 } }));
  await motion('solar', 31, (t) => ({ shot: { target: 'solar', angle: 0.14 + t * 0.58, distance: 13 - t * 2, height: 6.4 + t * 1.2, fov: 44, lift: 1.1 } }));
  if (wants('construction')) {
    await page.evaluate(() => {
      const w = window.__reboot.getState().world;
      const hub = w.buildings.find((building) => building.type === 'hub');
      for (const dx of [-11, -16, 14, 20, -22, 26]) {
        for (const dz of [13, 19, -20, 24, -32]) {
          const site = w.placeConstruction('solar', hub.x + dx, hub.z + dz, 90);
          if (site) {
            window.trailerConstruction = site.id;
            w.deliverTo(site, 'materials', site.required, 'hero');
            w.paused = true;
            window.__reboot.getState().bump();
            return;
          }
        }
      }
      throw new Error('No valid site near the Hub');
    });
    await motion('construction', 42, (t, frame) => ({
      shot: { target: 'construction', angle: 0.76 + t * 0.52, distance: 12 + t * 2.5, height: 5.8 + t * 1.4, fov: 52, lift: 1.6 },
      buildWork: frame > 5 && frame < 35 ? 0.5 : 0,
    }));
    await page.evaluate(() => window.__reboot.getState().world.resume());
  }
  await motion('hauler', 32, (t) => ({ shot: { target: 'hauler', angle: 0.04 + t * 0.62, distance: 8.7 + t * 1.3, height: 5.1 + t * 2.0, fov: 47, lift: 0.9 } }));
  await page.evaluate(() => {
    const w = window.__reboot.getState().world;
    w.rover.x = -47;
    w.rover.z = 14;
    w.rover.yaw = Math.atan2(-0.96, -0.22);
    w.hero.x = w.rover.x;
    w.hero.z = w.rover.z;
    w.toggleRover();
    w.rover.headlights = 'high';
    w.paused = true;
    w.setClockTo(17.1);
  });
  await motion('drive', 42, (t) => ({ shot: { target: 'rover', angle: 1.7 + t * 0.86, distance: 7.2 + t * 3, height: 4.0 + t * 2.2, fov: 51, lift: 1 }, drive: [-0.96, -0.22] }));
  await page.evaluate(() => {
    const w = window.__reboot.getState().world;
    w.toggleRover();
    w.setClockTo(18.55);
    w.paused = false;
  });
  await motion('hub', 40, (t) => ({ shot: { target: 'hub', angle: 0.90 + t * 0.45, distance: 17 + t * 12, height: 14 + t * 12, fov: 50, lift: 3.1 } }));
  if (wants('handoff')) {
    await page.evaluate(() => {
      window.trailerShot = undefined;
      const store = window.__reboot;
      const world = store.getState().world;
      world.setClockTo(16.7);
      store.setState({ panel: null, selection: null, toasts: [] });
      world.heroMoveTo(world.hero.x + 12, world.hero.z + 5);
    });
    await page.mouse.move(680, 414);
    const sequence = new URL('handoff/', folder);
    await mkdir(sequence, { recursive: true });
    for (let frame = 0; frame < 31; frame += 1) {
      await page.screenshot({
        path: join('trailer-montage', 'capture', 'handoff', String(frame).padStart(4, '0') + '.jpg'),
        type: 'jpeg',
        quality: 93,
        timeout: 30_000,
      });
    }
    console.log('Motion handoff 31');
  }
  }
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
