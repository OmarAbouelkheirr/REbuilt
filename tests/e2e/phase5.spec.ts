import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('reboot-quality-preset', 'low'));
});

test('Chapter 8 Comm Tower shows age-appropriate non-puzzle status and navigation', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });

  // Enter Chapter 8 via real Chapter Select UI
  await expect(page.locator('.title-loading')).toBeHidden({ timeout: 45000 });
  const ch8Btn = page.getByRole('button', { name: /Ch 8/i }).first();
  if (!(await ch8Btn.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: /Chapter select/i }).click({ noWaitAfter: true, timeout: 30000 });
  }
  await expect(ch8Btn).toBeVisible({ timeout: 30000 });
  await ch8Btn.click({ noWaitAfter: true, timeout: 30000 });
  await expect(page.locator('.topbar')).toBeVisible({ timeout: 30000 });
  const briefBtn8 = page
    .getByRole('dialog', { name: /Chapter 8 Brief/i })
    .getByRole('button', { name: 'Got it' });
  if (await briefBtn8.isVisible({ timeout: 5000 }).catch(() => false)) {
    await briefBtn8.click();
  }

  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { useGame } = await load('/src/game/store.ts');
    const { world } = useGame.getState();
    useGame.setState({ profile: { name: 'Maya', age_band: 'under_10', experience: 'first_time' } });
    world.dialogue = [];
    // Place an operational powered Comm Tower in daytime to inspect the non-puzzle UI strip
    const comms =
      world.buildings.find((b: { type: string }) => b.type === 'comms') ??
      world.addBuilding('comms', -14, -10, 0, 'operational');
    comms.powered = true;
    useGame.setState({ selection: { kind: 'building', id: comms.id } });
    useGame.getState().bump();
  });

  const towerStatus = page.locator('.tower-status');
  await expect(towerStatus).toBeVisible({ timeout: 15000 });
  await expect(towerStatus).toHaveAttribute('data-tower-audience', 'kid');
  await expect(towerStatus.locator('.tower-steps li[aria-current="step"]')).toBeVisible();
  await page.screenshot({ path: 'test-results/phase5-ch8-tower-kid.png' });

  // Switch to experienced profile and confirm wording adapts without leaking puzzle details
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    useGame.setState({ profile: { name: 'Sam', age_band: '18_plus', experience: 'programmer' } });
    useGame.getState().bump();
  });
  await expect(towerStatus).toHaveAttribute('data-tower-audience', 'experienced');
  await page.screenshot({ path: 'test-results/phase5-ch8-tower-experienced.png' });

  expect(errors).toEqual([]);
});

test('Chapter 9 under-10 drags real Blockly order, runs it, and receives async return', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });

  // Enter Chapter 9 via real Chapter Select UI
  await expect(page.locator('.title-loading')).toBeHidden({ timeout: 45000 });
  const ch9Btn = page.getByRole('button', { name: /Ch 9/i }).first();
  if (!(await ch9Btn.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: /Chapter select/i }).click({ noWaitAfter: true, timeout: 30000 });
  }
  await expect(ch9Btn).toBeVisible({ timeout: 30000 });
  await ch9Btn.click({ noWaitAfter: true, timeout: 30000 });
  await expect(page.locator('.topbar')).toBeVisible({ timeout: 30000 });
  const briefBtn9 = page
    .getByRole('dialog', { name: /Chapter 9 Brief/i })
    .getByRole('button', { name: 'Got it' });
  if (await briefBtn9.isVisible({ timeout: 5000 }).catch(() => false)) {
    await briefBtn9.click();
  }

  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const { world } = useGame.getState();
    useGame.setState({
      profile: { name: 'Maya', age_band: 'under_10', experience: 'first_time' },
      ordersOpen: true,
      terminalMachineId: null,
      terminalBuildingId: null,
    });
    world.dialogue = [];
    useGame.getState().bump();
  });

  // Under-10 first-time starts in Blocks without Code or Guided tabs
  await expect(page.locator('aside[aria-label="Nadia\'s orders"]')).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('tab', { name: 'Code', exact: true })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Guided', exact: true })).toHaveCount(0);

  // Dismiss lesson-specific onboarding
  await page.locator('.cart-intro button', { hasText: 'Got it' }).click({ timeout: 20000 });

  await expect(page.getByRole('button', { name: 'Run orders' })).toBeDisabled();

  // Drag the explore block from the flyout under When Run
  const stack = page.locator('.blocklyWorkspace > .blocklyBlockCanvas').first();
  const flyoutPiece = page
    .locator('.blocklyFlyout')
    .getByText('send nadia to explore', { exact: false })
    .first();
  const whenRun = stack.getByText('When Run', { exact: true }).first();
  const from = await flyoutPiece.boundingBox({ timeout: 10000 });
  const to = await whenRun.boundingBox({ timeout: 10000 });
  if (!from || !to) throw new Error('Missing Blockly explore or When Run block');

  await page.mouse.move(from.x + 12, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 8);
  await page.mouse.move(to.x + 20, to.y + 42, { steps: 10 });
  await page.mouse.up();

  await expect(page.getByRole('button', { name: 'Run orders' })).toBeEnabled();
  await page.screenshot({ path: 'test-results/phase5-ch9-blocks-kid.png' });

  // A loose copy must survive closing the editor, without being executed.
  await page.mouse.move(from.x + 12, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 8);
  await page.mouse.move(to.x + 20, to.y + 155, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('.cart-notice')).toContainText('Loose blocks');
  await page.locator('aside.terminal button[aria-label="Close"]').click();
  await expect(whenRun).toHaveCount(0);
  await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    useGame.setState({ ordersOpen: true });
  });
  await expect(page.locator('.cart-notice')).toContainText('Loose blocks');
  await expect(page.getByRole('button', { name: 'Run orders' })).toBeEnabled();
  // Run orders through the real button
  await page.getByRole('button', { name: 'Run orders' }).click();

  // Verify the block drag actually updated Nadia's script and triggered a real trip
  const tripStarted = await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const { world } = useGame.getState();
    world.tick();
    return { source: world.ordersSource, hasTrip: !!world.scoutTrip };
  });
  expect(tripStarted.source.trim()).toBe('# Orders for Nadia\nnadia.explore("rail yard")');
  expect(tripStarted.hasTrip).toBe(true);

  // Let Nadia finish her genuine async trip back to camp
  const returned = await page.evaluate(async () => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const { world } = useGame.getState();
    for (let i = 0; i < 6000; i++) {
      world.dialogue = [];
      world.tick();
      if (!world.scoutTrip) break;
    }
    useGame.getState().bump();
    return {
      tripDone: world.flags.has('nadia_trip_done'),
      found: world.scoutFound,
    };
  });
  expect(returned.tripDone).toBe(true);
  expect(returned.found).toBe('scrap');

  // A returning Blocks learner can use Guided after demonstrating delegation.
  const setExperience = async (experience: 'blocks' | 'programmer') => {
    await page.evaluate(async (exp) => {
      const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
      useGame.setState({ profile: { name: 'Sam', age_band: '18_plus', experience: exp } });
    }, experience);
  };
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await setExperience('blocks');
  await expect(tab('Guided')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.orders-guided')).toBeVisible();
  await expect(page.locator('.orders-guided select').first()).toHaveValue('nadia.explore("rail yard")');
  await page.screenshot({ path: 'test-results/phase5-ch9-guided-exp.png' });

  // Experts start directly in Code with the same program.
  await setExperience('programmer');
  await expect(tab('Blocks')).toHaveCount(0);
  await expect(tab('Guided')).toHaveCount(0);
  await expect(tab('Code')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.cm-editor')).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('nadia.explore("rail yard")');
  await page.screenshot({ path: 'test-results/phase5-ch9-code-exp.png' });

  expect(errors).toEqual([]);
});
