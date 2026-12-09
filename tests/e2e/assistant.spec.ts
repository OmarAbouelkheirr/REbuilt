import { spawn, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const TEST_PORT = 8789;
const AI_SERVER_DIR = resolve(process.cwd(), 'ai-server');

async function waitForHealth(url: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // server still starting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`ai-server did not become healthy at ${url} within ${timeoutMs}ms`);
}

function startFakeAiServer(port: number): ChildProcess {
  const env = { ...process.env, ASSISTANT_MODEL: 'fake' };
  const cmd = process.platform === 'win32' ? 'uv.exe' : 'uv';
  return spawn(
    cmd,
    ['run', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(port)],
    {
      cwd: AI_SERVER_DIR,
      env,
      stdio: 'pipe',
    },
  );
}

async function startNewGame(
  page: import('@playwright/test').Page,
  wsUrl: string,
  opts?: { playerName?: string },
): Promise<void> {
  await page.goto(`/game.html?assistantWs=${encodeURIComponent(wsUrl)}`);
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /New game/i }).click();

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

test.describe('AI Assistant E2E (GAME-1 & GAME-2)', () => {
  test.setTimeout(60_000);

  test('onboarding sets hero name, connects to ai-server (ASSISTANT_MODEL=fake), runs get_current_objective, and streams reply', async ({
    page,
  }) => {
    const proc = startFakeAiServer(TEST_PORT);
    try {
      await waitForHealth(`http://127.0.0.1:${TEST_PORT}/health`);
      await startNewGame(page, `ws://127.0.0.1:${TEST_PORT}/ws`, { playerName: 'Tarek' });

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
      await expect(messages).toContainText(/objective|Gather|Hub|materials/i, { timeout: 10_000 });
    } finally {
      proc.kill();
    }
  });

  test('keeps game playable with disabled assistant button when ai-server is offline', async ({
    page,
  }) => {
    await startNewGame(page, 'ws://127.0.0.1:18789/ws');

    const toggle = page.getByTestId('assistant-toggle');
    await expect(toggle).toBeVisible({ timeout: 10_000 });
    await expect(toggle).toBeDisabled();
    await expect(toggle).toContainText(/Offline/i);
    await expect(page.getByTestId('assistant-panel')).toHaveCount(0);
  });
});
