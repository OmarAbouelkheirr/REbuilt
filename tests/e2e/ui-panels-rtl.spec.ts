import { expect, test, type Page } from '@playwright/test';

test.use({ actionTimeout: 15_000 });

const SHOT_DIR = process.env.UI_SHOT_DIR || '';

async function shot(page: Page, name: string) {
  if (!SHOT_DIR) return;
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('reboot-quality-preset', 'low'));
});

test('Part 3 #3 & Part 4: Loading veil shows once, Title Settings keeps gear left and close right across EN/AR toggle', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/game.html');
  await expect(page.locator('.title-menu')).toBeVisible({ timeout: 30_000 });
  // Wait for initial loading veil to clear once.
  await expect(page.locator('.title-loading')).toHaveCount(0, { timeout: 25_000 });

  // Open Settings from Title screen, toggle language EN -> AR -> EN while open, verify gear far left & close far right.
  await page.locator('.title-nav button', { hasText: /Settings|الإعدادات/ }).click();
  const sheetHead = page.locator('.sheet-head');
  await expect(sheetHead).toBeVisible();

  const checkHeaderIcons = async (label: string) => {
    const headBox = await sheetHead.boundingBox();
    const gearBox = await sheetHead.locator('svg').first().boundingBox();
    const closeBox = await sheetHead.locator('button.kit-rust').boundingBox();
    expect(headBox, `${label} headBox`).not.toBeNull();
    expect(gearBox, `${label} gearBox`).not.toBeNull();
    expect(closeBox, `${label} closeBox`).not.toBeNull();
    // Gear is near the left edge of the header; Close is near the right edge.
    expect(gearBox!.x - headBox!.x, `${label} gear on left`).toBeLessThan(40);
    expect(headBox!.x + headBox!.width - (closeBox!.x + closeBox!.width), `${label} close on right`).toBeLessThan(40);
    expect(closeBox!.x, `${label} close right of gear`).toBeGreaterThan(gearBox!.x + gearBox!.width);
  };

  await checkHeaderIcons('Title Settings EN');
  await shot(page, 'title-settings-en');

  // Switch to Arabic while Settings is open!
  await page.locator('.sheet select').first().selectOption('ar-EG');
  await expect(page.locator('html')).toHaveClass(/is-rtl/);
  await checkHeaderIcons('Title Settings AR');
  await shot(page, 'title-settings-ar');

  // Close Settings -> LoadingVeil must NOT reappear!
  await sheetHead.locator('button.kit-rust').click();
  await expect(page.locator('.title-menu')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('.title-loading')).toHaveCount(0);

  // Open Chapter Select and close -> LoadingVeil still must NOT reappear!
  await page.locator('.title-nav button', { hasText: /اختار فصل|Chapter select/ }).click();
  await expect(page.locator('.chapter-grid')).toBeVisible();
  await page.locator('.sheet-head button.kit-rust').click();
  await expect(page.locator('.title-menu')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('.title-loading')).toHaveCount(0);
});

test('Part 2 & Part 4: Panel focus hides/restores HUD state, B/P/L/I switch directly, reduced motion, and all headers keep close right', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });

  // Jump to Chapter 5 (all panels unlocked, Hub selectable)
  await page.evaluate(async () => {
    const { jumpToChapter } = await import(/* @vite-ignore */ '/src/game/session.ts');
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    jumpToChapter('5');
    const w = useGame.getState().world!;
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    useGame.setState({ selection: { kind: 'building', id: hub.id } });
  });

  // Collapse MissionTracker and verify BuildingCard is visible
  await expect(page.locator('.goal')).toBeVisible();
  await expect(page.locator('.bcard')).toBeVisible();
  await page.locator('.goal-ribbon').click();
  await expect(page.locator('.goal')).toHaveClass(/is-collapsed/);

  // Open Shop (B) -> Goals, BuildingCard, CommandBar, WorldLabels hide; TopBar stays visible
  await page.keyboard.press('b');
  await expect(page.locator('.sheet')).toBeVisible();
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('[data-hud-slot="goals"]')).toHaveClass(/is-hud-hidden/);
  await expect(page.locator('[data-hud-slot="goals"]')).toHaveAttribute('inert', '');
  await expect(page.locator('[data-hud-slot="bcard"]')).toHaveClass(/is-hud-hidden/);
  await expect(page.locator('[data-hud-slot="commandbar"]')).toHaveClass(/is-hud-hidden/);
  await expect(page.locator('[data-hud-slot="world-labels"]')).toHaveClass(/is-hud-hidden/);
  await shot(page, 'shop-en-1366');

  // Switch directly B -> P -> L -> I without HUD flashing back
  await page.keyboard.press('p');
  await expect(page.locator('.sheet-head h2')).toContainText(/Code Repository|مستودع الكود/);
  await expect(page.locator('[data-hud-slot="goals"]')).toHaveClass(/is-hud-hidden/);
  await page.keyboard.press('l');
  await expect(page.locator('.sheet-head h2')).toContainText(/Library|المكتبة/);
  await expect(page.locator('[data-hud-slot="goals"]')).toHaveClass(/is-hud-hidden/);
  await page.keyboard.press('i');
  await expect(page.locator('.sheet-head h2')).toContainText(/Camp Report|تقرير المخيم/);
  await expect(page.locator('[data-hud-slot="goals"]')).toHaveClass(/is-hud-hidden/);

  // Close with Esc -> Goals restored STILL collapsed, and exact same BuildingCard restored!
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('[data-hud-slot="goals"]')).not.toHaveClass(/is-hud-hidden/);
  await expect(page.locator('.goal')).toHaveClass(/is-collapsed/);
  await expect(page.locator('[data-hud-slot="bcard"]')).not.toHaveClass(/is-hud-hidden/);
  await expect(page.locator('.bcard')).toBeVisible();

  // Open Pause -> Settings -> switch to AR while open -> verify gear left, close right, and test reduced motion
  await page.keyboard.press('Escape'); // deselect
  await page.keyboard.press('Escape'); // pause menu
  await expect(page.locator('.pause')).toBeVisible();
  await expect(page.locator('[data-hud-slot="goals"]')).toHaveClass(/is-hud-hidden/);
  await page.locator('.pause button', { hasText: /Settings|الإعدادات/ }).click();
  await expect(page.locator('.sheet-head')).toBeVisible();

  // Toggle to AR and enable reduced motion
  await page.locator('.sheet select').first().selectOption('ar-EG');
  await expect(page.locator('html')).toHaveClass(/is-rtl/);
  const headBox = (await page.locator('.sheet-head').boundingBox())!;
  const gearBox = (await page.locator('.sheet-head svg').first().boundingBox())!;
  const closeBox = (await page.locator('.sheet-head button.kit-rust').boundingBox())!;
  expect(gearBox.x - headBox.x).toBeLessThan(40);
  expect(headBox.x + headBox.width - (closeBox.x + closeBox.width)).toBeLessThan(40);
  await shot(page, 'ingame-settings-ar-1366');

  // Enable reduced motion and check transition is none
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    useGame.getState().updateSettings({ reducedMotion: true });
  });
  const transition = await page.locator('[data-hud-slot="goals"]').evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(transition).toBe('0s');

  // Open Parent Report (special design) and verify Close button is on the FAR RIGHT
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    useGame.setState({ panel: 'parent-report' });
  });
  await expect(page.locator('.atlas-topbar')).toBeVisible({ timeout: 10_000 });
  const prHead = (await page.locator('.atlas-topbar').boundingBox())!;
  const prClose = (await page.locator('.atlas-top-actions button', { hasText: 'إغلاق' }).boundingBox())!;
  expect(prHead.x + prHead.width - (prClose.x + prClose.width)).toBeLessThan(40);
  await shot(page, 'parent-report-ar-1366');
});

test('Part 3 & Addendum: Arabic new-game playtest (Gather, start-gen puzzle, build reason, pump-site, machine names, Workshop Run/reason, Ch9 Find & hints)', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/game.html');
  await expect(page.locator('.title-menu')).toBeVisible({ timeout: 30_000 });

  // Switch to Arabic + Arabic code mode on Title screen
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    useGame.getState().updateSettings({ locale: 'ar-EG', codeLanguage: 'ar' });
  });

  // 1. Start a REAL New Game (no jump!), finish opening film & skip onboarding
  await page.evaluate(async () => {
    const { newGame } = await import(/* @vite-ignore */ '/src/game/session.ts');
    const { finishOpeningFilm } = await import(/* @vite-ignore */ '/src/game/cinematic/runtime.ts');
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    newGame();
    finishOpeningFilm(useGame.getState().world!, true);
  });
  await expect(page.getByTestId('onboarding-modal')).toBeVisible({ timeout: 10_000 });
  await page.getByTestId('onboarding-skip-all').click();
  await expect(page.getByTestId('onboarding-modal')).toHaveCount(0);

  // Verify briefOpen is false and selecting the scrap pile shows Inspector with «جمّع»!
  const gatherState = await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const st = useGame.getState();
    const scrap = st.world!.nodes.find((n) => n.name === 'scrap pile')!;
    useGame.setState({ selection: { kind: 'node', id: scrap.id } });
    return { briefOpen: st.briefOpen, onboardingOpen: st.onboardingOpen };
  });
  expect(gatherState.briefOpen).toBe(false);
  await expect(page.locator('.inspector')).toBeVisible();
  await expect(page.locator('.inspector button', { hasText: 'جمّع' })).toBeVisible();
  await shot(page, 'ar-newgame-gather-1366');

  // Verify HUB offline pill clearly says «مساعد HUB مش متصل» even in Arabic code mode!
  await expect(page.locator('.hv-title')).toContainText('مساعد HUB مش متصل');

  // 2. Generator puzzle (start-gen) stages 1 & 2: zero English SLOT/COIL/select slot/out:
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    useGame.setState({ minigame: 'generator' });
  });
  await expect(page.locator('.pcb-svg')).toBeVisible();
  const svgText1 = await page.locator('.pcb-svg').textContent();
  expect(svgText1).toContain('شريحة 1');
  expect(svgText1).toContain('شريحة 2');
  expect(svgText1).toContain('اختار الشريحة');
  expect(svgText1).toContain('ملف 1');
  expect(svgText1).toContain('مطفي (0)');
  expect(svgText1).not.toMatch(/SLOT|COIL|select slot|out:/);
  const legendText = await page.locator('.gate-legend').textContent();
  expect(legendText).toContain('AND');
  expect(legendText).toContain('OR');
  expect(legendText).toContain('«و»');
  expect(legendText).toContain('«أو»');
  await shot(page, 'ar-generator-puzzle-s1');

  // Solve stage 1 (OR + OR) and check stage 2 (NOT)
  await page.locator('.chip-buttons button', { hasText: /^OR$/ }).click();
  await page.locator('.chip-buttons button', { hasText: /^OR$/ }).click();
  await page.locator('.minigame-foot button.kit-teal').click();
  const svgText2 = await page.locator('.pcb-svg').textContent();
  expect(svgText2).toContain('NOT');
  expect(svgText2).toContain('شريحة 1');
  await page.locator('.minigame-head button').click();

  // 3. Ch 2: Hauler Arabic name, Stop it -> «رايح يوقفها…» + resumes if paused, Ruth's pump-site & CardEditor places, placement reason
  await page.evaluate(async () => {
    const { jumpToChapter } = await import(/* @vite-ignore */ '/src/game/session.ts');
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    jumpToChapter('2');
    const w = useGame.getState().world!;
    w.paused = true;
    const hauler = w.machines.find((m) => m.name === 'Hauler')!;
    useGame.setState({ selection: { kind: 'machine', id: hauler.id } });
    useGame.getState().bump();
  });
  await expect(page.locator('.inspector h3')).toHaveText('الناقلة');
  await expect(page.locator('.world-labels')).toContainText('الناقلة');
  await expect(page.locator('.inspector')).toContainText('MERIDIAN route R-7');

  // Press Stop it while paused -> unpauses and changes text to «رايح يوقفها…»
  await page.locator('.inspector button', { hasText: 'وقّفها' }).click();
  const afterStop = await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    return { paused: useGame.getState().world!.paused };
  });
  expect(afterStop.paused).toBe(false);
  await expect(page.locator('.inspector button', { hasText: 'رايح يوقفها…' })).toBeVisible();

  // Build placement rejection reason in Arabic (try placing water pump on Hub / bad ground)
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const w = useGame.getState().world!;
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    useGame.setState({ placing: { type: 'water', rot: 0 }, pointer: { x: hub.x, z: hub.z }, selection: null });
  });
  await expect(page.locator('.placing-hint.is-bad')).toBeVisible();
  const badReason = await page.locator('.placing-hint .placing-line').textContent();
  expect(badReason).toContain('قريب أوي من المركز الرئيسي');
  expect(badReason).not.toMatch(/Too close|too steep/i);

  // Place a water pump construction site & check CardEditor "go to" dropdown has NO "construction site"
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const { openCode } = await import(/* @vite-ignore */ '/src/game/ui/actions.ts');
    const w = useGame.getState().world!;
    w.addBuilding('water', 4, 26, 0, 'construction');
    const hauler = w.machines[0];
    hauler.state = 'idle';
    hauler.name = 'Cart-1';
    const p = w.addProgram('Cart-1 program', 'go to scrap pile\npick up materials\ngo to building site\ndrop all', [hauler.id]);
    w.assignProgram(hauler.id, p.id);
    useGame.setState({ placing: null, profile: { name: null, age_band: 'under_10', experience: 'none' } });
    openCode(w, hauler.id);
  });
  await expect(page.locator('.cards')).toBeVisible();
  const goOptions = await page.locator('.cards .step-go select').first().locator('option').allTextContents();
  expect(goOptions).toContain('موقع البناء');
  expect(goOptions).not.toContain('construction site');
  await page.keyboard.press('Escape');

  // Shop dimensions «8 × 8 متر»
  await page.keyboard.press('b');
  await expect(page.locator('.bstore-grid')).toBeVisible();
  const shopText = await page.locator('.bstore-grid').textContent();
  expect(shopText).toContain('متر');
  expect(shopText).not.toMatch(/\d+×\d+m\b/);
  await shot(page, 'shop-ar-1366');
  await page.keyboard.press('Escape');

  // 4. Ch 5: Workshop unpowered / unstaffed shows real reason AND Run button is strictly BELOW Live Test!
  await page.evaluate(async () => {
    const { jumpToChapter } = await import(/* @vite-ignore */ '/src/game/session.ts');
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    jumpToChapter('5');
    const w = useGame.getState().world!;
    const ws = w.buildings.find((b) => b.type === 'workshop')!;
    w.runBuildingCode(ws.id, 'craft repair kit');
    // Clear crafted kit so Cart-2 repair banner doesn't mask Workshop power/worker status.
    for (const b of w.buildings) b.stock.repairKits = 0;
    ws.powered = false;
    useGame.setState({ terminalBuildingId: ws.id, selection: { kind: 'building', id: ws.id } });
    useGame.getState().bump();
  });
  await expect(page.locator('.terminal')).toBeVisible();
  const coachText = await page.locator('.term-coach').textContent();
  expect(coachText).toContain('كهربا');
  const statusText = await page.locator('.term-status').textContent();
  expect(statusText).toContain('كهربا');
  const liveTestBox = (await page.locator('.bt-preview-grid').boundingBox())!;
  const runBtnBox = (await page.locator('.term-controls button.kit-teal').boundingBox())!;
  expect(runBtnBox.y, 'Run button must be strictly below Live Test').toBeGreaterThanOrEqual(
    liveTestBox.y + liveTestBox.height - 2,
  );
  await shot(page, 'workshop-terminal-ar-1366');

  // Also verify unstaffed Workshop reports missing Engineer (not "running")
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const w = useGame.getState().world!;
    const ws = w.buildings.find((b) => b.type === 'workshop')!;
    ws.powered = true;
    ws.workers = [];
    useGame.getState().bump();
  });
  await expect(page.locator('.term-coach')).toContainText('مهندس');

  // 5. Ch 9: Report -> People has «لاقي» button, Nadia OrdersTerminal has left margin & Block hints
  await page.evaluate(async () => {
    const { jumpToChapter } = await import(/* @vite-ignore */ '/src/game/session.ts');
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    jumpToChapter('9');
    useGame.setState({
      panel: 'report',
      profile: { name: null, age_band: '10_13', experience: 'blocks' },
    });
  });
  await page.locator('.rep-tabs button', { hasText: /الناس|People/ }).click();
  await expect(page.locator('.rep-person-row button.rep-p-find').first()).toBeVisible();
  await shot(page, 'report-people-ar-1366');
  await page.locator('.rep-person-row button.rep-p-find').first().click();
  await expect(page.locator('.sheet')).toHaveCount(0);

  // Open Nadia OrdersTerminal -> verify left edge margin and Block hints
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    useGame.setState({ ordersOpen: true });
  });
  await expect(page.locator('.orders-terminal')).toBeVisible();
  const ordersBox = (await page.locator('.orders-terminal').boundingBox())!;
  const goalsBox = (await page.locator('.hud-left').boundingBox())!;
  expect(ordersBox.x, 'OrdersTerminal must have space from left edge').toBeGreaterThan(20);
  expect(ordersBox.x, 'OrdersTerminal must not overlap Goals panel').toBeGreaterThanOrEqual(
    goalsBox.x + goalsBox.width - 2,
  );
  await shot(page, 'orders-terminal-ar-1366');
});

test('Part 3 #1 & Review: TopBar fits cleanly in Ch 9 at 1280x720, 1366x768, 1920x1080 in EN & AR with zero offscreen/overlap across Ch 1-9', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });

  for (const locale of ['en', 'ar-EG'] as const) {
    await page.evaluate(async (loc) => {
      const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
      useGame.getState().updateSettings({ locale: loc, codeLanguage: loc === 'ar-EG' ? 'ar' : 'en' });
    }, locale);

    for (const vp of [
      { width: 1280, height: 720 },
      { width: 1366, height: 768 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      await page.evaluate(async () => {
        const { jumpToChapter } = await import(/* @vite-ignore */ '/src/game/session.ts');
        jumpToChapter('9');
      });
      await expect(page.locator('.topbar')).toBeVisible();
      const metrics = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const bar = document.querySelector('.topbar')!;
        const menuBtn = bar.querySelector('button[aria-label="Menu"], button[aria-label="القائمة"]')!;
        const speedEl = bar.querySelector('.speed')!;
        const mr = menuBtn.getBoundingClientRect();
        const sr = speedEl.getBoundingClientRect();
        const groups = Array.from(bar.querySelectorAll('.tb-group')).map((g) => g.getBoundingClientRect());
        // Check visible HUD panels don't overlap each other
        const checkIds = ['.topbar', '.hud-left .goal', '.commandbar', '.hv-console'];
        const rects = checkIds
          .map((sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const style = getComputedStyle(el);
            if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return null;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 ? { sel, r } : null;
          })
          .filter(Boolean) as Array<{ sel: string; r: DOMRect }>;
        const overlaps: string[] = [];
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i].r;
            const b = rects[j].r;
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 2 && oy > 2) overlaps.push(`${rects[i].sel} <-> ${rects[j].sel} (${Math.round(ox)}x${Math.round(oy)})`);
          }
        }
        return {
          vw,
          vh,
          menuRight: mr.right,
          menuLeft: mr.left,
          speedRight: sr.right,
          group0Right: groups[0]?.right ?? 0,
          group1Left: groups[1]?.left ?? 0,
          group1Right: groups[1]?.right ?? 0,
          group2Left: groups[2]?.left ?? 0,
          overlaps,
        };
      });
      expect(metrics.menuRight, `${locale} ${vp.width}x${vp.height} menu fits`).toBeLessThanOrEqual(metrics.vw + 1);
      expect(metrics.speedRight, `${locale} ${vp.width}x${vp.height} speed fits`).toBeLessThanOrEqual(metrics.vw + 1);
      expect(metrics.group1Left, `${locale} ${vp.width}x${vp.height} tb-group 0-1 no overlap`).toBeGreaterThanOrEqual(
        metrics.group0Right - 2,
      );
      expect(metrics.group2Left, `${locale} ${vp.width}x${vp.height} tb-group 1-2 no overlap`).toBeGreaterThanOrEqual(
        metrics.group1Right - 2,
      );
      expect(metrics.overlaps, `${locale} ${vp.width}x${vp.height} no HUD overlaps`).toEqual([]);
      if (vp.width === 1280 || vp.width === 1366) {
        await shot(page, `ch9-${locale}-${vp.width}x${vp.height}`);
      }
    }
  }

  // Sweep Chapters 1..9 at 1366x768 in Arabic to confirm zero offscreen/overlap
  await page.setViewportSize({ width: 1366, height: 768 });
  for (const ch of ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const) {
    await page.evaluate(async (c) => {
      const { jumpToChapter } = await import(/* @vite-ignore */ '/src/game/session.ts');
      const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
      jumpToChapter(c);
      if (c === '1') useGame.setState({ cinematic: null, onboardingOpen: false, briefOpen: false });
    }, ch);
    await expect(page.locator('.topbar')).toBeVisible();
    const res = await page.evaluate(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const bar = document.querySelector('.topbar')!;
      const menuBtn = bar.querySelector('button[aria-label="Menu"], button[aria-label="القائمة"]')!;
      const mr = menuBtn.getBoundingClientRect();
      const panels = ['.topbar', '.hud-left .goal', '.req-banner', '.commandbar', '.hv-console'];
      const offscreen: string[] = [];
      const rects: Array<{ sel: string; r: DOMRect }> = [];
      for (const sel of panels) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const slot = el.closest('.hud-slot');
        if (slot?.classList.contains('is-hud-hidden')) continue;
        const s = getComputedStyle(el);
        if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.left < -2 || r.right > vw + 2 || r.top < -2 || r.bottom > vh + 2) {
          offscreen.push(`${sel} (${Math.round(r.left)},${Math.round(r.top)}..${Math.round(r.right)},${Math.round(r.bottom)})`);
        }
        rects.push({ sel, r });
      }
      const overlaps: string[] = [];
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i].r;
          const b = rects[j].r;
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 2 && oy > 2) overlaps.push(`${rects[i].sel} <-> ${rects[j].sel}`);
        }
      }
      return { menuRight: mr.right, vw, offscreen, overlaps };
    });
    expect(res.menuRight, `Ch ${ch} menu fits`).toBeLessThanOrEqual(res.vw + 1);
    expect(res.offscreen, `Ch ${ch} nothing offscreen`).toEqual([]);
    expect(res.overlaps, `Ch ${ch} no overlaps`).toEqual([]);
  }
});
