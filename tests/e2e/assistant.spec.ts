import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { expect, test } from '@playwright/test';

const AI_SERVER_DIR = resolve(process.cwd(), 'ai-server');

function startFakeAiServer() {
  const venvPython = resolve(
    AI_SERVER_DIR,
    process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python',
  );
  const useVenv = existsSync(venvPython);
  const cmd = useVenv ? venvPython : process.platform === 'win32' ? 'uv.exe' : 'uv';
  const args = useVenv
    ? ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '0', '--no-use-colors']
    : ['run', '--no-sync', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '0', '--no-use-colors'];
  return spawn(cmd, args, {
    cwd: AI_SERVER_DIR,
    env: {
      ...process.env,
      PYTHONUNBUFFERED: '1',
      ASSISTANT_MODEL: 'fake',
      ASSISTANT_MEMORY_DB_PATH: test.info().outputPath('assistant.sqlite3'),
    },
  });
}

// Only trust the socket bound by this test's server. An older checkout may still be listening.
async function serverUrl(proc: ChildProcessWithoutNullStreams): Promise<string> {
  const lines = createInterface({ input: proc.stderr });
  const recent: string[] = [];
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    lines.close();
  }, 30_000);
  try {
    for await (const line of lines) {
      recent.push(line);
      if (recent.length > 20) recent.shift();
      const match = /Uvicorn running on http:\/\/127\.0\.0\.1:(\d+)/.exec(line);
      if (match) return 'ws://127.0.0.1:' + match[1] + '/ws';
    }
    throw new Error(
      `The test AI server did not announce a listening port (${timedOut ? 'timeout 30s' : `exit=${proc.exitCode}`}). Stderr:\n${recent.join('\n')}`,
    );
  } finally {
    clearTimeout(timer);
    lines.close();
  }
}

function stopFakeAiServer(proc: ChildProcessWithoutNullStreams) {
  if (proc.exitCode !== null || !proc.pid) return;
  // On Windows killing uv alone leaves its Python workers alive.
  if (process.platform === 'win32') {
    const result = spawnSync('taskkill.exe', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true });
    // 128 = the process already exited (uv/python can end before teardown): nothing left to stop.
    if (result.status !== 0 && result.status !== 128) throw new Error('Could not stop the test AI server');
  } else {
    proc.kill();
  }
}

async function startNewGame(
  page: import('@playwright/test').Page,
  wsUrl: string,
  opts?: { playerName?: string },
): Promise<void> {
  await page.goto(`/game.html?assistantWs=${encodeURIComponent(wsUrl)}`);
  await expect(page.locator('.title-menu')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.title-loading')).toHaveCount(0, { timeout: 25_000 });
  await page.getByRole('button', { name: /New game/i }).click();

  // Hold Space to skip the opening film.
  await expect(page.getByTestId('opening-film')).toBeVisible({ timeout: 60_000 });
  await page.keyboard.down('Space');
  await page.waitForTimeout(1_100);
  await page.keyboard.up('Space');
  await expect(page.getByTestId('opening-film')).toHaveCount(0, { timeout: 5_000 });

  // Onboarding appears first (before ChapterBriefCard) after the opening cinematic
  const onboarding = page.getByTestId('onboarding-modal');
  const onboardingShown = await onboarding
    .waitFor({ state: 'visible', timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  if (onboardingShown) {
    if (opts?.playerName) {
      await page.getByTestId('onboarding-name-input').fill(opts.playerName);
      await page.getByTestId('onboarding-next').click();
      await page.getByTestId('onboarding-age-14_17').click();
      await page.getByTestId('onboarding-exp-knows_language').click();
    } else {
      await page.getByTestId('onboarding-skip-all').click();
    }
    await expect(onboarding).toHaveCount(0, { timeout: 5_000 });
  }

  // Chapter Brief modal appears right after Onboarding; dismiss it
  const briefCard = page.locator('.brief-card');
  const shown = await briefCard
    .waitFor({ state: 'visible', timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (shown) {
    await briefCard.locator('button').last().click();
    await expect(briefCard).toHaveCount(0, { timeout: 5_000 });
  }
}

test.describe('AI Assistant E2E (GAME-1, GAME-2 & GAME-4)', () => {
  // Each test cold-loads the full 3D scene.
  test.setTimeout(240_000);

  test('onboarding sets hero name, connects to ai-server (ASSISTANT_MODEL=fake), runs get_current_objective, and streams reply', async ({
    page,
  }) => {
    const proc = startFakeAiServer();
    try {
      await startNewGame(page, await serverUrl(proc), { playerName: 'Tarek' });

      // Hero name appears in CommandBar and world label (GAME-2)
      await expect(page.getByTestId('hero-cmd-label')).toHaveText('Tarek');

      const toggle = page.getByTestId('assistant-toggle');
      await expect(toggle).toBeVisible({ timeout: 10_000 });
      await expect(toggle).toBeEnabled({ timeout: 10_000 });
      await toggle.click();

      const panel = page.getByTestId('assistant-panel');
      await expect(panel).toBeVisible();

      // Verify dev snapshot helper works in dev build
      const snap = await page.evaluate(() => {
        const fn = (window as unknown as { __rebootCaptureAssistantSnapshot?: () => unknown })
          .__rebootCaptureAssistantSnapshot;
        return fn ? fn() : null;
      });
      expect(snap).not.toBeNull();
      expect((snap as { tools?: Record<string, unknown> }).tools?.get_current_objective).toBeDefined();

      // Send a question and verify fake model calls get_current_objective and responds
      await page.getByTestId('assistant-quick-what-now').click();
      const messages = page.getByTestId('assistant-messages');
      await expect(messages).toContainText('Gather scrap and carry it to the Central Hub', { timeout: 10_000 });
    } finally {
      stopFakeAiServer(proc);
    }
  });

  test('keeps game playable with disabled assistant button when ai-server is offline', async ({ page }) => {
    await startNewGame(page, 'ws://127.0.0.1:18789/ws');

    const toggle = page.getByTestId('assistant-toggle');
    await expect(toggle).toBeVisible({ timeout: 10_000 });
    await expect(toggle).toBeDisabled();
    await expect(toggle).toContainText(/Offline/i);
    await expect(page.getByTestId('assistant-panel')).toHaveCount(0);
  });

  test('Clear Assistant Memory sends forget_me and shows the server confirmation', async ({ page }) => {
    const proc = startFakeAiServer();
    try {
      await startNewGame(page, await serverUrl(proc));
      await expect(page.getByTestId('assistant-toggle')).toBeEnabled({ timeout: 10_000 });

      // Speech sits above the pause menu, so dismiss it before opening Settings.
      for (let i = 0; i < 6; i += 1) {
        const gotIt = page.getByRole('button', { name: 'Got it' });
        if ((await gotIt.count()) === 0) break;
        if (
          !(await gotIt
            .first()
            .isVisible()
            .catch(() => false))
        )
          break;
        await gotIt.first().click();
      }

      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: 'Settings' }).click();
      await expect(page.getByTestId('settings-profile')).toContainText(/short summary of how you play/i);

      const forget = page.getByTestId('settings-forget-memory');
      await expect(forget).toBeEnabled();
      await forget.click();
      await expect(page.getByTestId('settings-memory-cleared')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId('settings-memory-cleared')).toHaveText(/Assistant memory cleared/i);
    } finally {
      stopFakeAiServer(proc);
    }
  });
});
