import { expect, test, type Page } from '@playwright/test';

function attachErrorCollector(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`http ${response.status()} ${response.url()}`);
  });
  page.on('console', (msg) => {
    // No assistant server runs in these tests; its offline state is covered by assistant.spec.ts.
    if (msg.type() === 'error' && !msg.text().includes("WebSocket connection to 'ws://127.0.0.1:8787")) {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  return errors;
}

/** Holds Space to skip the opening film when it plays (New game and Chapter 1). */
async function skipOpening(page: Page): Promise<void> {
  const film = page.getByTestId('opening-film');
  // Wait for whichever comes first: the film, or the live HUD topbar (only when not hidden behind cinematic).
  const liveTopbar = page.locator('.hud:not(.is-cinematic) .topbar');
  await expect(film.or(liveTopbar)).toBeVisible({ timeout: 60_000 });
  if (!(await film.isVisible())) return;
  await page.keyboard.down('Space');
  await page.waitForTimeout(1_100);
  await page.keyboard.up('Space');
  await expect(film).toHaveCount(0, { timeout: 5_000 });
}

async function jumpFromTitle(page: Page, chapterLabel: RegExp): Promise<void> {
  await page.goto('/game.html');
  await expect(page.locator('.title-menu')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.title-loading')).toHaveCount(0, { timeout: 25_000 });
  // Open chapter selector on title screen (if collapsed behind a toggle, click it)
  const chapterBtn = page.getByRole('button', { name: chapterLabel }).first();
  if (!(await chapterBtn.isVisible().catch(() => false))) {
    const toggle = page.getByRole('button', { name: /Chapter select|Jump to Chapter|Chapters/i }).first();
    if (await toggle.isVisible().catch(() => false)) await toggle.click();
  }
  await expect(chapterBtn).toBeVisible({ timeout: 10_000 });
  await chapterBtn.click();
  await skipOpening(page);
  // Dismiss brief modal if shown
  const startBtn = page.getByRole('button', { name: /Start Chapter|Got it|Begin/i }).first();
  if (await startBtn.isVisible({ timeout: 2_500 }).catch(() => false)) {
    await startBtn.click({ force: true });
  }
}

test.describe('REBOOT Full Game E2E Suite', () => {
  // Every test cold-loads the full 3D scene in headless software WebGL.
  test.setTimeout(300_000);

  test('Ch 1 New Game boots cleanly with Hero label, HUD, and zero scrollbars or errors', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await page.goto('/game.html');
    await expect(page).toHaveTitle(/REBOOT/);
    await expect(page.locator('.title-menu')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.title-loading')).toHaveCount(0, { timeout: 25_000 });

    await page.getByRole('button', { name: /New Game/i }).click();
    await skipOpening(page);
    const onboarding = page.getByTestId('onboarding-modal');
    const onboardingShown = await onboarding
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
    if (onboardingShown) {
      await page.getByTestId('onboarding-skip-all').click();
      await expect(onboarding).toHaveCount(0, { timeout: 5_000 });
    }
    const startBtn = page.getByRole('button', { name: /Start Chapter|Got it|Begin/i }).first();
    if (await startBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await startBtn.click();
    }

    // Core HUD elements visible
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.cmd').first()).toBeVisible();
    await expect(page.locator('.wl-hero')).toBeVisible({ timeout: 10_000 });

    // Verify no horizontal overflow on left HUD column
    const leftOverflow = await page.evaluate(() => {
      const el = document.querySelector('.hud-left');
      return el ? el.scrollWidth > el.clientWidth + 2 : false;
    });
    expect(leftOverflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test('Ch 5 Logs & Monitoring: Camp Report (3 tabs + 3D card flip), Log Console, and Terminal live log capture', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await jumpFromTitle(page, /Ch 5|Logs & Monitoring/i);
    // Use programmer profile so the terminal opens directly in Code mode.
    await page.evaluate(async () => {
      const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
      useGame.getState().updateProfile({ age_band: '18_plus', experience: 'programmer' });
    });

    // 1. Camp Report (I)
    await page.keyboard.press('KeyI');
    const reportDialog = page.getByRole('dialog', { name: /Camp Report/i });
    await expect(reportDialog).toBeVisible({ timeout: 8_000 });

    // Flip first building card and verify back-face details appear
    const firstCard = reportDialog.locator('.rep-flip-wrap').first();
    await expect(firstCard).toBeVisible({ timeout: 8_000 });
    await firstCard.locator('.rep-bld-pic').click({ timeout: 8_000 });
    await expect(firstCard).toHaveClass(/is-flipped/, { timeout: 5_000 });
    await firstCard.locator('.rep-back-head').click({ timeout: 8_000 });
    await expect(firstCard).not.toHaveClass(/is-flipped/, { timeout: 5_000 });

    // Switch to Economy & Advisor tab
    await reportDialog.getByRole('tab', { name: /Economy & Advisor/i }).click({ timeout: 8_000 });
    await expect(reportDialog.getByText(/What to Build \/ Fix Next/i)).toBeVisible({ timeout: 5_000 });
    await expect(reportDialog.getByText(/Night Cap:/i)).toBeVisible({ timeout: 5_000 });

    // Switch to Fleet & Code tab
    await reportDialog.getByRole('tab', { name: /Fleet & Code/i }).click({ timeout: 8_000 });
    await expect(reportDialog.getByText(/Cart-1/i).first()).toBeVisible({ timeout: 5_000 });

    // Close Report
    await reportDialog.getByRole('button', { name: /Close/i }).click({ timeout: 8_000 });
    await expect(reportDialog).not.toBeVisible({ timeout: 5_000 });

    // 2. Global Log Console (K)
    await page.keyboard.press('KeyK');
    const logConsole = page.getByRole('log', { name: /Log Console/i });
    await expect(logConsole).toBeVisible({ timeout: 8_000 });
    await expect(logConsole.getByRole('button', { name: /^Trucks/i })).toBeVisible({ timeout: 5_000 });
    await expect(logConsole.getByRole('button', { name: /^Buildings/i })).toBeVisible({ timeout: 5_000 });
    await expect(logConsole.getByRole('button', { name: /^Errors/i })).toBeVisible({ timeout: 5_000 });

    // 3. Open Code Repository (P) -> Active Devices -> Cart-1 Terminal, verify close button is not clipped, run say script
    await page.keyboard.press('KeyP');
    const repoDialog = page.getByRole('dialog', { name: /Code Repository/i });
    await expect(repoDialog).toBeVisible({ timeout: 8_000 });
    await repoDialog.getByRole('tab', { name: /Active Devices/i }).click({ timeout: 8_000 });
    await repoDialog
      .getByRole('button', { name: /Open|Code|Program/i })
      .first()
      .click({ timeout: 8_000 });
    const term = page.locator('.terminal');
    await expect(term).toBeVisible({ timeout: 8_000 });

    // Ensure red close button is completely within the viewport
    const closeBox = await term.getByRole('button', { name: /Close/i }).boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.x + closeBox!.width).toBeLessThanOrEqual(1440);

    // Switch to text mode if needed, write a say command, and run it
    const textModeTab = term.getByRole('tab', { name: /Edit as text/i });
    if (await textModeTab.isVisible().catch(() => false)) {
      await textModeTab.click({ timeout: 5_000 });
    }
    const editor = term.locator('textarea, .cm-content').first();
    await expect(editor).toBeVisible({ timeout: 8_000 });
    await editor.fill('say "E2E log test"\n', { timeout: 8_000 });
    await term
      .getByRole('button', { name: /^(?:▶\s*)?(?:Run|Restart)/i })
      .first()
      .click({ timeout: 8_000 });

    // Verify the live message appears in the Global Log Console!
    await expect(logConsole.getByText(/E2E log test/i)).toBeVisible({ timeout: 8_000 });

    expect(errors).toEqual([]);
  });

  test('Free Play: Build menu (Floodlight & Battery Bank), Library, People, and Save/Reload persistence', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await jumpFromTitle(page, /Free Play/i);

    // 1. Build menu (B) has Battery Bank & Floodlight
    await page.keyboard.press('KeyB');
    const buildDialog = page.getByRole('dialog', { name: /Camp Shop|Build/i });
    await expect(buildDialog).toBeVisible();
    await expect(buildDialog.getByText(/Battery Bank/i).first()).toBeVisible();
    await expect(buildDialog.getByText(/Floodlight/i).first()).toBeVisible();
    await expect(buildDialog.getByText(/Solar Array/i).first()).toBeVisible();
    await buildDialog.getByRole('button', { name: /Close/i }).click();

    // 2. Library (L) has Camp visual docs
    await page.keyboard.press('KeyL');
    const libDialog = page.getByRole('dialog', { name: /Library/i });
    await expect(libDialog).toBeVisible();
    await libDialog.getByRole('button', { name: /Battery Bank/i }).click();
    await expect(libDialog.getByText(/200 kWh/i).first()).toBeVisible();
    await libDialog.getByRole('button', { name: /Close/i }).click();

    // 3. People: a tab of the Camp Shop (B)
    await page.keyboard.press('KeyB');
    const shopDialog = page.getByRole('dialog', { name: /Camp Shop/i });
    await expect(shopDialog).toBeVisible();
    await shopDialog.getByRole('tab', { name: /People/i }).click();
    await expect(shopDialog.getByRole('tab', { name: /People/i })).toHaveAttribute('aria-selected', 'true');
    await shopDialog.getByRole('button', { name: /Close/i }).click();

    // 4. Pause Menu -> Save -> Reload -> Continue
    await page.keyboard.press('Escape');
    const pauseDialog = page.getByRole('dialog', { name: /Paused/i });
    await expect(pauseDialog).toBeVisible();
    await pauseDialog.getByRole('button', { name: /Save/i }).first().click();

    await page.reload();
    await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
    const continueBtn = page.getByRole('button', { name: /Continue/i });
    await expect(continueBtn).toBeVisible({ timeout: 10_000 });
    await continueBtn.click();
    await expect(page.locator('.topbar')).toBeVisible({ timeout: 30_000 });

    expect(errors).toEqual([]);
  });

  // One test per chapter: each cold-loads the full scene, so each gets its own time budget.
  for (const [name, label] of [
    ['Ch 2', /Ch 2/i],
    ['Ch 4', /Ch 4/i],
    ['Ch 5', /Ch 5/i],
    ['Ch 6', /Ch 6 ·/i],
    ['Ch 7', /Ch 7/i],
    ['Ch 8', /Ch 8/i],
  ] as const) {
    test(`Chapter Jump smoke: ${name} loads with zero errors`, async ({ page }) => {
      const errors = attachErrorCollector(page);
      await jumpFromTitle(page, label);
      await expect(page.locator('.topbar')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('.cmd').first()).toBeVisible({ timeout: 10_000 });
      expect(errors).toEqual([]);
    });
  }
});
