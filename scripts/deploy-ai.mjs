/**
 * Deploy the HUB assistant as a Cloudflare Python Worker and upload provider keys
 * from ai-server/.env as Worker secrets. Secret values are never printed.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** pywrangler splits paths that contain spaces, so stage the Worker sources in a path without them. */
function deployRoot() {
  if (process.platform !== 'win32' || !/\s/.test(root)) return root;
  const staged = resolve(homedir(), 'reboot-ai-deploy');
  rmSync(staged, { recursive: true, force: true });
  mkdirSync(resolve(staged, 'ai-server'), { recursive: true });
  mkdirSync(resolve(staged, 'shared'), { recursive: true });
  mkdirSync(resolve(staged, 'node_modules'), { recursive: true });
  cpSync(resolve(root, 'shared', 'assistant-tools.json'), resolve(staged, 'shared', 'assistant-tools.json'));
  cpSync(resolve(root, 'ai-server', 'app'), resolve(staged, 'ai-server', 'app'), { recursive: true });
  for (const name of ['pyproject.toml', 'uv.lock', 'wrangler.jsonc', '.env', 'worker.py']) {
    const source = resolve(root, 'ai-server', name);
    if (name === '.env' && !existsSync(source)) continue;
    cpSync(source, resolve(staged, 'ai-server', name));
  }
  cpSync(resolve(root, 'node_modules', 'wrangler'), resolve(staged, 'node_modules', 'wrangler'), {
    recursive: true,
  });
  return staged;
}

const workRoot = deployRoot();
const serverDir = resolve(workRoot, 'ai-server');
const secretNames = ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_4', 'GROQ_API_KEY', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3', 'GROQ_API_KEY_4', 'GROQ_API_KEY_5', 'GROQ_API_KEY_6', 'VERTEXAI_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY'];

function run(command, args, cwd = root) {
  const quoted = args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg));
  const env = {
    ...process.env,
    PATH: `${resolve(root, 'node_modules', '.bin')}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? ''}`,
    UV_PROJECT_ENVIRONMENT: resolve(homedir(), 'reboot-ai-venv'),
  };
  const result = spawnSync(command, quoted, { cwd, stdio: 'inherit', shell: true, env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function readEnvFile(path) {
  const values = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (value) values[key] = value;
  }
  return values;
}

copyFileSync(resolve(workRoot, 'shared', 'assistant-tools.json'), resolve(serverDir, 'app', 'assistant-tools.json'));

/** Python Workers upload .py modules only, so bake prompts and the tool contract into a module. */
function writeBundledText() {
  const promptsDir = resolve(serverDir, 'app', 'prompts');
  const prompts = {};
  for (const name of readdirSync(promptsDir)) {
    if (name.endsWith('.md')) prompts[name] = readFileSync(resolve(promptsDir, name), 'utf8');
  }
  const contractText = readFileSync(resolve(workRoot, 'shared', 'assistant-tools.json'), 'utf8');
  const source = [
    'import json',
    `CONTRACT = json.loads(${JSON.stringify(contractText)})`,
    `PROMPTS = json.loads(${JSON.stringify(JSON.stringify(prompts))})`,
    '',
  ].join('\n');
  writeFileSync(resolve(serverDir, 'app', 'bundled_text.py'), source);
}

writeBundledText();

if (spawnSync('uv', ['--version'], { shell: true, stdio: 'ignore' }).status !== 0) {
  if (process.platform === 'win32') {
    console.error('uv is not installed.');
    process.exit(1);
  }
  run('sh', ['-c', 'curl -LsSf https://astral.sh/uv/install.sh | sh']);
  process.env.PATH = `${resolve(homedir(), '.local', 'bin')}${delimiter}${process.env.PATH ?? ''}`;
}

run('uv', ['sync', '--no-group', 'local'], serverDir);
run('uv', ['run', 'pywrangler', 'deploy'], serverDir);

const envPath = resolve(serverDir, '.env');
if (!existsSync(envPath)) {
  console.log('No ai-server/.env; Worker secrets were left unchanged.');
  console.log('HUB assistant deployed.');
  process.exit(0);
}

const envValues = readEnvFile(envPath);
const secrets = {};
for (const name of secretNames) {
  if (envValues[name]) secrets[name] = envValues[name];
}
if (!secrets.GEMINI_API_KEY) {
  console.error('GEMINI_API_KEY is missing from ai-server/.env');
  process.exit(1);
}

const tempDir = mkdtempSync(resolve(tmpdir(), 'reboot-hub-'));
const secretFile = resolve(tempDir, 'secrets.json');
try {
  writeFileSync(secretFile, JSON.stringify(secrets), { mode: 0o600 });
  run('npx', ['wrangler', 'secret', 'bulk', secretFile, '--config', resolve(root, 'ai-server', 'wrangler.jsonc')], root);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

console.log('HUB assistant deployed.');
