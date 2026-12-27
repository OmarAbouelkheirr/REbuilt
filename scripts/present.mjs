/**
 * Starts the presentation: a local server and a browser window set up for the talk.
 * The browser keeps its own profile, so nothing touches the player's saves in the normal browser.
 *
 * `--built` builds the deck first and serves that copy on port 5191: it opens faster and leaves the
 * development server's work out of the talk. Without it, the development server runs on port 5190.
 *
 * `--short` opens the short talk instead of the full one. It works with both.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const BUILT = process.argv.includes('--built');
const PORT = BUILT ? 5191 : 5190;
const URL = `http://localhost:${PORT}/presentation.html${process.argv.includes('--short') ? '?short' : ''}`;
const up = () =>
  fetch(URL)
    .then((r) => r.ok)
    .catch(() => false);

// HUB answers live through the hosted server, the same one the published game uses.
const hub = /^VITE_ASSISTANT_WS_URL=(.+)$/m.exec(readFileSync('.env.game', 'utf8'))?.[1]?.trim();

const vite = 'node_modules/vite/bin/vite.js';
const env = { VITE_ASSISTANT_WS_URL: hub, ...process.env };

if (BUILT) {
  const built = spawnSync(process.execPath, [vite, 'build', '--configLoader', 'native'], {
    stdio: 'inherit',
    env,
  });
  if (built.status !== 0) process.exit(built.status ?? 1);
}

if (!(await up())) {
  const serve = BUILT ? [vite, 'preview', '--configLoader', 'native'] : [vite, '--configLoader', 'native'];
  spawn(process.execPath, [...serve, '--port', String(PORT), '--strictPort'], { stdio: 'inherit', env });
  for (let i = 0; i < 100 && !(await up()); i++) await wait(200);
}

const browser = [
  `${process.env.ProgramFiles}/Google/Chrome/Application/chrome.exe`,
  `${process.env['ProgramFiles(x86)']}/Google/Chrome/Application/chrome.exe`,
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  `${process.env['ProgramFiles(x86)']}/Microsoft/Edge/Application/msedge.exe`,
].find((p) => existsSync(p));

if (browser) {
  // Temporary files go beside the project: a full system drive makes the browser lose 3D.
  const temp = resolve('.kiln/tmp/present-temp');
  mkdirSync(temp, { recursive: true });
  spawn(
    browser,
    [
      `--user-data-dir=${resolve('.kiln/tmp/present-profile')}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--start-maximized',
      '--force_high_performance_gpu',
      '--autoplay-policy=no-user-gesture-required',
      // If the graphics driver resets mid-talk, the page may start 3D again at once.
      '--disable-domain-blocking-for-3d-apis',
      `--app=${URL}`,
    ],
    { detached: true, stdio: 'ignore', env: { ...process.env, TEMP: temp, TMP: temp } },
  ).unref();
} else console.log(`Open ${URL} in Chrome.`);
