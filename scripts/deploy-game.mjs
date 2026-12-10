/**
 * Build the game so the published client talks to the hosted HUB assistant, then deploy it.
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = {
  ...process.env,
  VITE_ASSISTANT_WS_URL:
    process.env.VITE_ASSISTANT_WS_URL || 'wss://reboot-hub.3mora-tech.workers.dev/ws',
};

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', shell: true, env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run('npm', ['run', 'build:game']);
run('npx', ['wrangler', 'deploy']);
