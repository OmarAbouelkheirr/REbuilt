import { expect, test, type Page } from '@playwright/test';

function attachErrorCollector(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`http ${response.status()} ${response.url()}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  return errors;
}

async function jumpFromTitle(page: Page, chapterLabel: RegExp): Promise<void> {
  await page.goto('/game.html');
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
  // Open chapter selector on title screen (if collapsed behind a toggle, click it)
  const chapterBtn = page.getByRole('button', { name: chapterLabel }).first();
  if (!(await chapterBtn.isVisible().catch(() => false))) {
    const toggle = page.getByRole('button', { name: /Jump to Chapter|Chapters/i }).first();
    if (await toggle.isVisible().catch(() => false)) await toggle.click();
  }
  await expect(chapterBtn).toBeVisible({ timeout: 10_000 });
  await chapterBtn.click();
  // Dismiss brief modal if shown
  const startBtn = page.getByRole('button', { name: /Start Chapter|Got it|Begin/i }).first();
  if (await startBtn.isVisible({ timeout: 2_500 }).catch(() => false)) {
    await startBtn.click({ force: true });
  }
}

test.describe('REBOOT Full Game E2E Suite', () => {
  test.setTimeout(120_000);

  test('Ch 1 New Game boots cleanly with Hero label, HUD, and zero scrollbars or errors', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await page.goto('/game.html');
    await expect(page).toHaveTitle(/REBOOT/);
    await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: /New Game/i }).click();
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

  test('Ch 6B Logs & Monitoring: Camp Report (3 tabs + 3D card flip), Log Console, and Terminal live log capture', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await jumpFromTitle(page, /Ch 6B|Logs & Monitoring/i);

    // 1. Camp Report (I)
    await page.keyboard.press('KeyI');
    const reportDialog = page.getByRole('dialog', { name: /Camp Report/i });
    await expect(reportDialog).toBeVisible({ timeout: 8_000 });

    // Flip first building card and verify back-face details appear
    const firstCard = reportDialog.locator('.rep-flip-wrap').first();
    await expect(firstCard).toBeVisible();
    await firstCard.locator('.rep-bld-pic').click();
    await expect(firstCard).toHaveClass(/is-flipped/);
    await firstCard.locator('.rep-back-head').click();
    await expect(firstCard).not.toHaveClass(/is-flipped/);

    // Switch to Economy & Advisor tab
    await reportDialog.getByRole('tab', { name: /Economy & Advisor/i }).click();
    await expect(reportDialog.getByText(/What to Build \/ Fix Next/i)).toBeVisible();
    await expect(reportDialog.getByText(/Night Cap:/i)).toBeVisible();

    // Switch to Fleet & Code tab
    await reportDialog.getByRole('tab', { name: /Fleet & Code/i }).click();
    await expect(reportDialog.getByText(/Cart-1/i).first()).toBeVisible();

    // Close Report
    await reportDialog.getByRole('button', { name: /Close/i }).click();
    await expect(reportDialog).not.toBeVisible();

    // 2. Global Log Console (K)
    await page.keyboard.press('KeyK');
    const logConsole = page.getByRole('log', { name: /Log Console/i });
    await expect(logConsole).toBeVisible();
    await expect(logConsole.getByRole('button', { name: /^Trucks/i })).toBeVisible();
    await expect(logConsole.getByRole('button', { name: /^Buildings/i })).toBeVisible();
    await expect(logConsole.getByRole('button', { name: /^Errors/i })).toBeVisible();

    // 3. Open Code Repository (P) -> Active Devices -> Cart-1 Terminal, verify close button is not clipped, run say script
    await page.keyboard.press('KeyP');
    const repoDialog = page.getByRole('dialog', { name: /Code Repository/i });
    await expect(repoDialog).toBeVisible({ timeout: 8_000 });
    await repoDialog.getByRole('tab', { name: /Active Devices/i }).click();
    await repoDialog.getByRole('button', { name: /Open|Code|Program/i }).first().click();
    const term = page.locator('.terminal');
    await expect(term).toBeVisible({ timeout: 8_000 });

    // Ensure red close button is completely within the viewport
    const closeBox = await term.getByRole('button', { name: /Close/i }).boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.x + closeBox!.width).toBeLessThanOrEqual(1440);

    // Switch to text mode if needed, write a say command, and run it
    const textModeTab = term.getByRole('tab', { name: /Edit as text/i });
    if (await textModeTab.isVisible().catch(() => false)) {
      await textModeTab.click();
    }
    const editor = term.locator('textarea, .cm-content').first();
    await expect(editor).toBeVisible();
    await editor.fill('say "E2E log test"\n');
    await term.getByRole('button', { name: /^Run|Restart/i }).first().click();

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
    const buildDialog = page.getByRole('dialog', { name: /Build/i });
    await expect(buildDialog).toBeVisible();
    await expect(buildDialog.getByText(/Battery Bank/i)).toBeVisible();
    await expect(buildDialog.getByText(/Floodlight/i)).toBeVisible();
    await expect(buildDialog.getByText(/Solar Array/i)).toBeVisible();
    await buildDialog.getByRole('button', { name: /Close/i }).click();

    // 2. Library (L) has Camp visual docs
    await page.keyboard.press('KeyL');
    const libDialog = page.getByRole('dialog', { name: /Library/i });
    await expect(libDialog).toBeVisible();
    await libDialog.getByRole('button', { name: /Battery Bank/i }).click();
    await expect(libDialog.getByText(/200 kWh/i).first()).toBeVisible();
    await libDialog.getByRole('button', { name: /Close/i }).click();

    // 3. People (O)
    await page.keyboard.press('KeyO');
    const peopleDialog = page.getByRole('dialog', { name: /People/i });
    await expect(peopleDialog).toBeVisible();
    await peopleDialog.getByRole('button', { name: /Close/i }).click();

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
    await expect(page.locator('.topbar')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Chapter Jump smoke sweep across Ch 2, Ch 4, Ch 5, Ch 6, Ch 7, Ch 8 with zero errors', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    for (const label of [/Ch 2/i, /Ch 4/i, /Ch 5/i, /Ch 6 ·/i, /Ch 7/i, /Ch 8/i]) {
      await jumpFromTitle(page, label);
      await expect(page.locator('.topbar')).toBeVisible({ timeout: 10_000 });
      await expect(page.locator('.cmd').first()).toBeVisible({ timeout: 10_000 });
    }
    expect(errors).toEqual([]);
  });
});
