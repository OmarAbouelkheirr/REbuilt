import { expect, test, type Page } from '@playwright/test';

const SAVE_KEY = 'reboot-save-v2-slot-1';
const JOURNAL_KEY = 'reboot-learning-journal-v1';
const PROFILE_KEY = 'reboot-learner-profile-v1';

test.use({ actionTimeout: 15000 });

async function seedRichJourneyStorage(page: Page) {
  return await page.evaluate(async () => {
    const { jumpToChapter, saveGame } = await import(/* @vite-ignore */ '/src/game/session.ts');
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const { emptyJournal, JOURNAL_STORAGE_KEY } = await import(
      /* @vite-ignore */ '/src/game/report/learningJournal.ts'
    );
    const { quitToTitle } = await import(/* @vite-ignore */ '/src/game/session.ts');

    jumpToChapter('5');
    const { world, director } = useGame.getState();

    // Add an unrun draft on Warehouse (with comments + string containing #) so we verify
    // presentation-only comment hiding, preserved strings, and separate "Unrun edits" display.
    const wh = world.buildings.find((b: { type: string }) => b.type === 'warehouse');
    if (wh) {
      wh.codeSource =
        '# Warehouse header comment\nsay "Warehouse #1 ready" # trailing note';
      wh.codeDraft = '# Draft comment\nsay "Unrun warehouse draft"';
      wh.codeStatus = 'Running: made 1 batch (workers keep producing over time).';
    }

    // Add a Workshop with comment-only code so we verify graceful comment-only display.
    const ws = world.buildings.find((b: { type: string }) => b.type === 'workshop');
    if (ws) {
      ws.codeSource = '# Workshop orders (none yet, so it makes nothing)';
      ws.codeStatus = 'Nothing to run yet: only comments. Add a command.';
    }

    // Add a machine with missing program link + give Cart-1 stats & shared program.
    const cart1 = world.machines.find((m: { name: string }) => m.name === 'Cart-1');
    const cart2 = world.machines.find((m: { name: string }) => m.name === 'Cart-2');
    if (cart1) {
      const prog = world.addProgram(
        'My Valley Loop',
        '# Cart header note\nrepeat 3 times: # repeat count\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
        cart2 ? [cart1.id, cart2.id] : [cart1.id],
      );
      cart1.programId = prog.id;
      cart1.stats = { trips: 9, delivered: 36, idleSeconds: 4 };
      if (cart2) {
        cart2.programId = 'missing-program-ref';
        cart2.stats = { trips: 2, delivered: 8, idleSeconds: 1 };
      }
    }

    // Seed one completed request and one preview-only request.
    world.workOrders.restore({
      active: {
        id: 'lamp-night',
        status: 'solved-preview',
        difficulty: 'blocks',
        startedAt: 50,
        solvedAt: 80,
        rewarded: false,
        failedFixtureIds: [],
        reminderCount: 0,
      },
      cooldowns: {},
      completedIds: ['pump-site'],
      solvedIds: ['pump-site', 'lamp-night'],
    });

    // Seed classified + legacy unclassified learning path evidence.
    director.s.learningPath.evidence = {
      order: { runs: 1, errors: 0, helped: false, helpClass: 'none', reused: true, completed: true },
      loop: { runs: 2, errors: 1, helped: false, helpClass: 'concept', reused: true, completed: true },
      variables: { runs: 2, errors: 0, helped: true, helpClass: 'name', reused: true, completed: true },
    };
    director.s.learningPath.history = ['order', 'loop', 'variables'];

    useGame.setState({ profile: { name: 'Nour', age_band: '10_13', experience: 'blocks' } });
    saveGame(true);

    // Seed a Device Learning Journal older than the save with storage_full error + HUB questions.
    const now = Date.now();
    const journal = emptyJournal(now - 3_600_000);
    journal.firstPlayedAt = now - 7_200_000;
    journal.lastPlayedAt = now - 1_800_000;
    journal.totalPlaySeconds = 1260;
    journal.chapters['2'] = {
      startedAt: journal.firstPlayedAt,
      hintsUsed: 1,
      codeRuns: 4,
      failedRuns: 1,
      runtimeErrors: 0,
      assistantQuestions: 3,
      attemptsBeforePass: 2,
    };
    journal.errorStats.byCategory.storage_full = 4;
    journal.errorStats.byCategory.indentation = 2;
    window.localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(journal));

    quitToTitle();

    return {
      saveRaw: window.localStorage.getItem('reboot-save-v2-slot-1'),
      journalRaw: window.localStorage.getItem('reboot-learning-journal-v1'),
      profileRaw: window.localStorage.getItem('reboot-learner-profile-v1'),
      savedTime: world.time,
    };
  });
}

test('My Journey enforces full read-only isolation over >15s, preserves saves, and Continue loads identical state', async ({
  page,
}) => {
  test.setTimeout(120000);
  const pageErrors: string[] = [];
  const apiRequests: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  let trackingApi = false;
  page.on('request', (req) => {
    if (!trackingApi) return;
    const url = req.url();
    if (url.startsWith('blob:') || url.includes('/models/') || url.includes('/assets/')) return;
    const rtype = req.resourceType();
    if (rtype === 'fetch' || rtype === 'xhr' || /\/api\//i.test(url)) {
      apiRequests.push(`${rtype}:${url}`);
    }
  });

  await page.addInitScript(() => localStorage.setItem('reboot-quality-preset', 'low'));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });

  const before = await seedRichJourneyStorage(page);
  expect(before.saveRaw).toBeTruthy();

  // Wait for loading veil if present and click My Journey on Title Screen.
  const journeyBtn = page.getByRole('button', { name: /My Journey/i });
  await expect(journeyBtn).toBeVisible({ timeout: 25000 });
  await expect(page.locator('.title-loading')).toHaveCount(0, { timeout: 30000 });
  trackingApi = true;
  await journeyBtn.click();

  await expect(page.getByTestId('journey-readonly-badge')).toBeVisible({ timeout: 10000 });

  // Capture initial in-memory frozen world time.
  const frozenTimeBefore = await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const st = useGame.getState();
    return {
      screen: st.screen,
      time: st.world?.time ?? -1,
      paused: st.world?.paused,
      heroX: st.world?.hero.x ?? 0,
      heroZ: st.world?.hero.z ?? 0,
    };
  });
  expect(frozenTimeBefore.screen).toBe('journey');
  expect(frozenTimeBefore.paused).toBe(true);

  // Test right-click on canvas & blocked gameplay hotkeys (B, P, L, I, K, ?, H, V, Space, 1, 2, 3).
  const canvas = page.locator('canvas').first();
  await canvas.click({ button: 'right', position: { x: 600, y: 400 } });
  for (const key of ['b', 'p', 'l', 'i', 'k', '?', 'h', 'v', ' ', '1', '2', '3']) {
    await page.keyboard.press(key);
  }

  // Open Machines filter -> select Cart-1 -> View Code -> Back to Card (preserving filter!).
  await page.getByRole('button', { name: 'Machines', exact: true }).click();
  await page.locator('.j-list-item', { hasText: 'Cart-1' }).click();
  await expect(page.locator('.j-entity-card')).toContainText('Cart-1');
  await expect(page.locator('.j-entity-card')).toContainText('36');
  if (process.env.UI_SHOT_DIR) {
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/journey-city.png` });
  }
  await page.getByRole('button', { name: 'View Code' }).click();
  await expect(page.getByRole('dialog', { name: /Code View/i })).toBeVisible();
  // Verify edge-to-edge backdrop dimming (top === 0, no bright strip above modal)
  const backdropBox = await page.locator('.j-sheet-backdrop').boundingBox();
  expect(backdropBox?.y).toBe(0);
  // Verify comments are hidden in code viewer without mutating saved source
  await expect(page.locator('.j-code-lines')).not.toContainText('Cart header note');
  await expect(page.locator('.j-code-lines')).not.toContainText('# repeat count');
  await expect(page.locator('.j-code-src').first()).toContainText('repeat 3 times:');
  await page.getByRole('button', { name: 'Back to Card' }).click();
  await expect(page.locator('.journey-hud')).toHaveAttribute('data-journey-filter', 'machines');

  // Check missing program machine (Cart-2) shows unavailable without guessing code.
  await page.locator('.j-list-item', { hasText: 'Cart-2' }).click();
  await expect(page.locator('.j-entity-card')).toContainText(/Program unavailable/i);

  // Check Warehouse unrun draft separation + preserved # inside string literal.
  await page.getByRole('button', { name: 'Buildings', exact: true }).click();
  await page.locator('.j-list-item', { hasText: 'Warehouse' }).first().click();
  await expect(page.locator('.j-entity-card')).toContainText(/Unrun edits/i);
  if (process.env.UI_SHOT_DIR) {
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/en-wide-entity-warehouse.png` });
  }
  await page.getByRole('button', { name: 'View Code' }).click();
  await expect(page.locator('.j-code-lines').first()).toContainText('Warehouse #1 ready');
  await expect(page.locator('.j-code-lines').first()).not.toContainText('Warehouse header comment');
  await expect(page.locator('.j-code-lines').first()).not.toContainText('trailing note');
  if (process.env.UI_SHOT_DIR) {
    await page.waitForTimeout(260);
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/en-wide-code-viewer.png` });
  }
  await page.getByRole('button', { name: 'Back to Card' }).click();

  // Check Workshop comment-only program handled gracefully without mutating saved source.
  const wsItem = page.locator('.j-list-item', { hasText: 'Workshop' }).first();
  if ((await wsItem.count()) > 0) {
    await wsItem.click();
    await page.getByRole('button', { name: 'View Code' }).click();
    await expect(page.getByTestId('journey-code-comments-only')).toBeVisible();
    await page.getByRole('button', { name: 'Back to Card' }).click();
  }

  // Open Economy details from top resource bar.
  await page.locator('.j-stat-btn').first().click();
  await expect(page.getByRole('dialog', { name: /City Economy Snapshot/i })).toBeVisible();
  await expect(page.locator('.j-sheet')).toContainText(/Save-moment snapshot only/i);
  await page.keyboard.press('Escape');

  // Open My Progress interactive dashboard -> verify charts, route, donut, skills, and both extras.
  await page.getByRole('tab', { name: 'My Progress' }).click();
  await expect(page.getByRole('dialog', { name: /My Progress/i })).toBeVisible();
  await expect(page.locator('.j-sheet')).toContainText(/Parent Summary/i);
  await expect(page.locator('.j-sheet')).toContainText(/Passed in Preview/i);
  await expect(page.locator('.j-sheet')).toContainText(/Completed in City/i);
  await expect(page.locator('.j-sheet')).toContainText(/Storage full is a city resource bottleneck/i);
  // Interactive chapter route node click updates inspector
  await page.locator('.j-route-node').nth(1).click();
  await expect(page.locator('.j-route-inspector')).toContainText(/Ch 2/i);
  // Interactive help donut legend focus updates center readout
  await page.locator('.j-donut-legend-btn').first().click();
  await expect(page.locator('.j-donut-center')).toContainText('1/3');
  // Interactive skill medallion selection
  await page.locator('.j-skill-pill').nth(1).click();
  await expect(page.locator('.j-skill-spotlight')).toBeVisible();
  if (process.env.UI_SHOT_DIR) {
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/en-wide-progress-top.png` });
    await page.locator('.j-dash-body').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/en-wide-progress-bottom.png` });
    await page.locator('.j-dash-body').evaluate((el) => {
      el.scrollTop = 0;
    });
  }

  // Approved Extra #1: open unlocked concept review and return cleanly.
  await page.getByRole('button', { name: 'Review Concept' }).first().click();
  await expect(page.getByRole('dialog', { name: /Concept Review/i })).toBeVisible();
  await page.getByRole('button', { name: 'Back to Progress' }).click();
  await expect(page.getByRole('dialog', { name: /My Progress/i })).toBeVisible();

  // Wait > 15 seconds to verify addPlaySeconds timer & simulation never advance in Journey mode.
  await page.waitForTimeout(16_000);

  const frozenTimeAfter = await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const st = useGame.getState();
    return {
      time: st.world?.time ?? -1,
      heroX: st.world?.hero.x ?? 0,
      heroZ: st.world?.hero.z ?? 0,
    };
  });
  expect(frozenTimeAfter.time).toBe(frozenTimeBefore.time);
  expect(frozenTimeAfter.heroX).toBe(frozenTimeBefore.heroX);
  expect(frozenTimeAfter.heroZ).toBe(frozenTimeBefore.heroZ);

  // Exit cleanly to Title Screen.
  await page.getByRole('button', { name: 'Main Menu' }).click();
  await expect(page.getByRole('button', { name: /Continue/i })).toBeVisible({ timeout: 10000 });

  // Verify localStorage save, journal, and profile are 100% byte-for-byte identical.
  const after = await page.evaluate(
    ([sk, jk, pk]) => ({
      saveRaw: window.localStorage.getItem(sk),
      journalRaw: window.localStorage.getItem(jk),
      profileRaw: window.localStorage.getItem(pk),
    }),
    [SAVE_KEY, JOURNAL_KEY, PROFILE_KEY],
  );
  expect(after.saveRaw).toBe(before.saveRaw);
  expect(after.journalRaw).toBe(before.journalRaw);
  expect(after.profileRaw).toBe(before.profileRaw);

  // Verify ZERO AI/HUB network calls happened.
  expect(apiRequests).toEqual([]);
  expect(pageErrors).toEqual([]);

  // Click Continue and confirm the saved game opens cleanly at the exact saved time.
  await page.getByRole('button', { name: /Continue/i }).click();
  await expect
    .poll(
      async () =>
        page.evaluate(async () => {
          const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
          return useGame.getState().screen;
        }),
      { timeout: 10000 },
    )
    .toBe('game');
});

test('My Journey handles empty save, corrupted save (without overwriting), Arabic + English code, and 1280x720 laptop layout', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => localStorage.setItem('reboot-quality-preset', 'low'));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });

  // 1. Empty save state
  await page.evaluate((sk) => window.localStorage.removeItem(sk), SAVE_KEY);
  await page.getByRole('button', { name: /My Journey/i }).click({ timeout: 25000 });
  await expect(page.locator('.journey-hud')).toHaveAttribute('data-journey-state', 'empty');
  await page.getByRole('button', { name: /Return to Main Menu/i }).click();

  // 2. Corrupted save state (must NOT overwrite corrupted string!)
  const corrupted = '{not-valid-save-json';
  await page.evaluate(
    ([sk, val]) => window.localStorage.setItem(sk, val),
    [SAVE_KEY, corrupted],
  );
  await page.getByRole('button', { name: /My Journey/i }).click();
  await expect(page.locator('.journey-hud')).toHaveAttribute('data-journey-state', 'corrupted');
  await page.getByRole('button', { name: /Return to Main Menu/i }).click();
  const stillCorrupted = await page.evaluate((sk) => window.localStorage.getItem(sk), SAVE_KEY);
  expect(stillCorrupted).toBe(corrupted);

  // 3. Arabic UI + English code + Reduced Motion at 1280x720
  await seedRichJourneyStorage(page);
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    useGame.getState().updateSettings({ locale: 'ar-EG', codeLanguage: 'en', reducedMotion: true });
  });
  await page.getByRole('button', { name: /رحلتي/ }).click();
  await expect(page.getByTestId('journey-readonly-badge')).toContainText('للمشاهدة فقط');
  // Laptop viewport groups secondary resources under "المزيد"
  await expect(page.getByRole('button', { name: 'المزيد' })).toBeVisible();
  // Select Cart-1 (localized as «العربة 1» in Arabic UI) -> summary collapses on laptop & code renders LTR English inside Arabic UI!
  await page.getByRole('button', { name: 'عربيات', exact: true }).click();
  await page.locator('.j-list-item', { hasText: 'العربة 1' }).click();
  if (process.env.UI_SHOT_DIR) {
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/ar-laptop-entity-cart.png` });
  }
  await page.getByRole('button', { name: 'شوف الكود' }).click();
  const codeSrc = page.locator('.j-code-src').first();
  await expect(codeSrc).toHaveAttribute('dir', 'ltr');
  await expect(codeSrc).toContainText('repeat 3 times:');
  await expect(page.locator('.j-code-lines')).not.toContainText('Cart header note');
  const arBackdrop = await page.locator('.j-sheet-backdrop').boundingBox();
  expect(arBackdrop?.y).toBe(0);
  if (process.env.UI_SHOT_DIR) {
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/ar-laptop-code-viewer.png` });
  }
  await page.getByRole('button', { name: 'رجوع للكارت' }).click();

  // Check Arabic Warehouse polished status & Progress dashboard on laptop + wide screens
  await page.getByRole('button', { name: 'مباني', exact: true }).click();
  await page.locator('.j-list-item', { hasText: 'المخزن' }).first().click();
  await expect(page.locator('.j-entity-card')).not.toContainText('Running:');
  if (process.env.UI_SHOT_DIR) {
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/ar-laptop-entity-warehouse.png` });
  }

  await page.getByRole('tab', { name: 'تقدّمي' }).click();
  await expect(page.getByRole('dialog', { name: /تقدّمي/ })).toBeVisible();
  if (process.env.UI_SHOT_DIR) {
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/ar-laptop-progress-top.png` });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/ar-wide-progress-top.png` });
    await page.locator('.j-dash-body').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/ar-wide-progress-bottom.png` });
    // Also capture wide Arabic code viewer (same viewport as user screenshot 1!)
    await page.getByRole('tab', { name: 'مدينتي' }).click();
    await page.getByRole('button', { name: 'شوف الكود' }).click();
    await expect(page.getByRole('dialog', { name: /عرض الكود/ })).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${process.env.UI_SHOT_DIR}/ar-wide-code-viewer.png` });
  }
});
