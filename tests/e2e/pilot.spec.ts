import { expect, test, type Page } from '@playwright/test';

test.use({ actionTimeout: 15000 });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('reboot-quality-preset', 'low'));
});

// Advance the real simulation after Run without depending on the browser's 3D frame rate.
async function waitForCompletion(page: Page, objective: string) {
  const result = await page.evaluate(async (id) => {
    const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
    const { world, director } = useGame.getState();
    const cart = world.machines.find((m: { name: string }) => m.name === 'Cart-1');
    for (let i = 0; i < 10000; i++) {
      world.dialogue = [];
      world.tick();
      if (director.s.done.includes(id) && !director.s.pendingLesson) break;
    }
    useGame.getState().bump();
    return {
      done: director.s.done.includes(id),
      current: director.view(world).objectives.find((o: { current: boolean }) => o.current)?.id,
      error: cart.runtime?.error?.message,
      source: world.program(cart.programId).source,
      caught: world.flags.has('caught_runtime_error'),
      recovered: world.flags.has('recovered_delivery'),
    };
  }, objective);
  expect(result, JSON.stringify(result)).toMatchObject({ done: true });
  return result;
}

test('Child can defer or accept a preview without unlocking text editors in Chapter 3', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { jumpToChapter } = await load('/src/game/session.ts');
    const { useGame } = await load('/src/game/store.ts');
    const { openCode } = await load('/src/game/ui/actions.ts');
    const { recordCompletion } = await load('/src/game/learningPath.ts');
    jumpToChapter('3');
    useGame.setState({ profile: { name: null, age_band: 'under_10', experience: 'blocks' } });
    const { world, director } = useGame.getState();
    // Seed Ch2 'order' as completed cleanly so completing Ch3 'loop' makes 2 consecutive >= 85 objectives.
    director.s.learningPath.evidence.order = {
      runs: 1,
      errors: 0,
      helped: false,
      helpClass: 'none',
      reused: true,
      completed: false,
    };
    recordCompletion(director.s.learningPath, 'order');
    world.dialogue = [];
    openCode(world, world.machines.find((m: { name: string }) => m.name === 'Cart-1').id);
  });
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await expect(tab('Blocks')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 });
  await page.locator('.cart-intro button').click({ timeout: 20000 });
  await page.getByText('Wrap route in Repeat', { exact: true }).click();
  const stack = page.locator('.blocklyWorkspace > .blocklyBlockCanvas').first();
  await stack.getByText('3', { exact: true }).click({ timeout: 10000 });
  await page.locator('.blocklyHtmlInput').fill('4', { timeout: 6000 });
  await page.keyboard.press('Enter');
  await expect(tab('Guided')).toHaveCount(0);
  await expect(tab('Code')).toHaveCount(0);
  await expect(page.locator('.code-peek')).toHaveCount(0);
  await expect(stack.getByText('4', { exact: true })).toBeVisible();
  await page.locator('.terminal .run-btn').click();
  expect((await waitForCompletion(page, 'loop')).current).toBe('variables');
  await expect(page.locator('.blocklyFlyout').getByText('set trips to')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.cart-intro')).toHaveCount(0);
  await expect(tab('Guided')).toHaveCount(0);
  await expect(tab('Code')).toHaveCount(0);
  await page.getByRole('button', { name: 'Maybe later' }).click({ timeout: 15000 });
  await expect(page.locator('.code-peek')).toHaveCount(0);
  await page.getByRole('button', { name: 'Review HUB suggestion' }).click();
  await page.getByRole('button', { name: 'Try it' }).click();
  await expect(page.locator('.code-peek')).toBeVisible();
  const snapBlock = async (label: string, target: string, after = false) => {
    const piece = page.locator('.blocklyFlyout').getByText(label, { exact: true }).first();
    const row = stack.getByText(target, { exact: true }).first();
    const from = await piece.boundingBox({ timeout: 8000 });
    const to = await row.boundingBox({ timeout: 8000 });
    if (!from || !to) throw Error('Missing block');
    await page.mouse.move(from.x + 3, from.y + 5);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 5);
    await page.mouse.move(to.x + 3, to.y + 5 + (after ? to.height + 13 : 0), { steps: 6 });
    await page.mouse.up();
  };
  await snapBlock('set trips to', 'repeat');
  await expect(page.locator('.cart-lab pre')).toContainText('set trips to 0');
  // The next lesson keeps the player's existing loop. Add speech after the drop.
  await snapBlock('say', 'drop all', true);
  await expect(page.locator('.cart-lab pre')).toContainText('say trips');
  await snapBlock('change trips by 1', 'say');
  await expect(page.locator('.cart-lab pre')).toContainText('set trips to trips + 1');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expect(page.locator('.cart-lab pre')).toContainText('say trips');
  await page.locator('.terminal .run-btn').click();
  expect((await waitForCompletion(page, 'variables')).current).toBe('conditions');
  await expect(page.locator('.cart-intro')).toHaveCount(0);
  // Rule 3: 'conditions' is a new concept, so it starts one rung easier (Blocks without live code preview).
  await expect(page.locator('.code-peek')).toHaveCount(0);
  await page.getByText('Wrap drop in If / Else', { exact: true }).click({ timeout: 10000 });
  const condSource = await page.evaluate(async () => {
    const path = '/src/game/store.ts';
    const { useGame } = await import(/* @vite-ignore */ path);
    const { world } = useGame.getState();
    const cart = world.machines.find((m: { name: string }) => m.name === 'Cart-1');
    return world.program(cart.programId).source;
  });
  expect(condSource).toContain('if hub is full:');
  expect(condSource).toContain('else:');
  await expect(tab('Guided')).toHaveCount(0);
  await expect(tab('Code')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Chapter 2 chooses Cards, Blocks or Code on the repaired hauler', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { jumpToChapter } = await load('/src/game/session.ts');
    const { useGame } = await load('/src/game/store.ts');
    const { openCode } = await load('/src/game/ui/actions.ts');
    jumpToChapter('2');
    useGame.setState({
      profile: { name: null, age_band: 'under_10', experience: 'first_time' },
      briefOpen: false,
    });
    const { world } = useGame.getState();
    const cart = world.machines.find((m: { name: string }) => m.name === 'Hauler');
    world.heroShutDown(cart.id);
    for (let i = 0; i < 3000 && cart.state !== 'broken'; i++) {
      world.dialogue = [];
      world.tick();
    }
    world.heroInteract({ kind: 'machine', id: cart.id });
    for (let i = 0; i < 3000 && cart.name !== 'Cart-1'; i++) {
      world.dialogue = [];
      world.tick();
    }
    if (cart.name !== 'Cart-1') throw Error('Hauler repair failed');
    openCode(world, cart.id);
  });
  const active = page.locator('.pilot-tabs [aria-selected=true]');
  await expect(active).toHaveText('Cards', { timeout: 15000 });
  await expect(
    page.locator('.pilot-tabs [role=tab]').filter({ hasText: /^(Blocks|Guided|Code)$/ }),
  ).toHaveCount(0);
  await expect(page.locator('.code-peek, .pilot-coach button')).toHaveCount(0);
  for (const [experience, expected] of [
    ['first_time', 'Blocks'],
    ['programmer', 'Code'],
  ]) {
    await page.evaluate(async (exp) => {
      const path = '/src/game/store.ts';
      const { useGame } = await import(/* @vite-ignore */ path);
      useGame.setState({ profile: { name: null, age_band: '14_17', experience: exp } });
    }, experience);
    await expect(active).toHaveText(expected);
  }
});

test('Chapter 4 shows Cards (no text editor) with building site option for an under-10 first-time player on water', async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { jumpToChapter } = await load('/src/game/session.ts');
    const { useGame } = await load('/src/game/store.ts');
    const { openCode } = await load('/src/game/ui/actions.ts');
    jumpToChapter('4');
    useGame.setState({
      profile: { name: null, age_band: 'under_10', experience: 'first_time' },
      briefOpen: false,
    });
    const { world } = useGame.getState();
    world.dialogue = [];
    openCode(world, world.machines.find((m: { name: string }) => m.name === 'Cart-1').id);
  });
  // Ch4's water step programs the pump, so Cart-1 is free editing: Cards, and no text editor for this learner.
  const tabs = page.locator('.mode-tabs [role=tab]');
  await expect(tabs.filter({ hasText: 'Cards' })).toHaveCount(1, { timeout: 15000 });
  await expect(tabs.filter({ hasText: /Edit as text|^\s*Code\s*$|Blocks|Guided/ })).toHaveCount(0);
  await expect(page.locator('.cards select[aria-label="Place"]').first()).toContainText('building site');
  expect(errors).toEqual([]);
});

test('Chapter 5 lets an under-10 first-time player build a function with blocks', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { jumpToChapter } = await load('/src/game/session.ts');
    const { useGame } = await load('/src/game/store.ts');
    const { openCode } = await load('/src/game/ui/actions.ts');
    jumpToChapter('5');
    useGame.setState({
      profile: { name: null, age_band: 'under_10', experience: 'first_time' },
      briefOpen: false,
    });
    const { world, director } = useGame.getState();
    // Workshop and Cart-2 are done: start at the first function objective.
    const objectives = director.mission.objectives;
    const index = objectives.findIndex((o: { id: string }) => o.id === 'func-define');
    if (index < 0) throw Error('Missing func-define objective');
    director.s.done = objectives.slice(0, index).map((o: { id: string }) => o.id);
    director.s.objectiveIndex = index;
    world.dialogue = [];
    openCode(world, world.machines.find((m: { name: string }) => m.name === 'Cart-1').id);
  });
  // Functions are new, so a Cards player starts on Blocks (one rung easier, never Cards).
  const active = page.locator('.pilot-tabs [aria-selected=true]');
  await expect(active).toHaveText('Blocks', { timeout: 20000 });
  await expect(
    page.locator('.pilot-tabs [role=tab]').filter({ hasText: /^(Cards|Guided|Code)$/ }),
  ).toHaveCount(0);
  await page.locator('.cart-intro button').click({ timeout: 20000 });
  // The helper only adds an empty define frame and a loose call: the player moves the route in.
  await page.getByText('Add a function block', { exact: true }).click();
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  const canvas = page.locator('.blocklyWorkspace > .blocklyBlockCanvas').first();
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 30, from.y + 5);
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();
  };
  // The route's first block is "drive to scrap pile": grab its "drive to" label on that row, near the left edge.
  const routeField = await canvas.getByText('scrap pile', { exact: true }).first().boundingBox({ timeout: 8000 });
  const defineLabel = await canvas.getByText('define', { exact: true }).first().boundingBox({ timeout: 8000 });
  if (!routeField || !defineLabel) throw Error('Missing route or define block');
  const driveLabels = await Promise.all(
    (await canvas.getByText('drive to', { exact: true }).all()).map((l) => l.boundingBox()),
  );
  const routeStart = driveLabels.find((b) => b && Math.abs(b.y + b.height / 2 - (routeField.y + routeField.height / 2)) < 8);
  if (!routeStart) throw Error('Missing first drive block');
  await drag(
    { x: routeStart.x + 3, y: routeStart.y + 5 },
    { x: defineLabel.x + 18, y: defineLabel.y + defineLabel.height + 18 },
  );
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  // Snap the loose "do bring_scrap()" under When Run, using the blocks' own outlines.
  const block = (text: string) =>
    canvas.locator('g.blocklyDraggable', { has: page.getByText(text, { exact: true }) }).last();
  const callBox = await block('do').boundingBox({ timeout: 8000 });
  const runBox = await canvas
    .locator(':scope > g', { has: page.getByText('When Run', { exact: true }) })
    .first()
    .boundingBox({ timeout: 8000 });
  if (!callBox || !runBox) throw Error('Missing call or When Run block');
  await drag({ x: callBox.x + 4, y: callBox.y + 8 }, { x: runBox.x + 4, y: runBox.y + runBox.height + 8 });
  const source = () =>
    page.evaluate(async () => {
      const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
      const { world } = useGame.getState();
      const cart = world.machines.find((m: { name: string }) => m.name === 'Cart-1');
      return world.program(cart.programId).source as string;
    });
  await expect
    .poll(source)
    .toBe(
      'function bring_scrap():\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all\n\nbring_scrap()',
    );
  await expect(page.locator('.cart-notice')).toHaveCount(0);
  await page.locator('.cart-lab').screenshot({ path: test.info().outputPath('function-blocks.png') });
  await page.locator('.terminal .run-btn').click();
  await expect(page.locator('.pilot-predict')).toBeVisible();
  await page.locator('.pilot-predict .snip-btn').first().click();
  await waitForCompletion(page, 'func-define');
  expect(errors).toEqual([]);
});

test('Chapter 6 lets an under-10 first-time player loop over a list of piles with blocks', async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { jumpToChapter } = await load('/src/game/session.ts');
    const { useGame } = await load('/src/game/store.ts');
    const { openCode } = await load('/src/game/ui/actions.ts');
    jumpToChapter('6');
    useGame.setState({
      profile: { name: null, age_band: 'under_10', experience: 'first_time' },
      briefOpen: false,
    });
    const { world, director } = useGame.getState();
    director.s.objectiveIndex = 0;
    world.dialogue = [];
    openCode(world, world.machines.find((m: { name: string }) => m.name === 'Cart-1').id);
  });
  const active = page.locator('.pilot-tabs [aria-selected=true]');
  await expect(active).toHaveText('Blocks', { timeout: 20000 });
  await expect(
    page.locator('.pilot-tabs [role=tab]').filter({ hasText: /^(Cards|Guided|Code)$/ }),
  ).toHaveCount(0);
  await page.locator('.cart-intro button').click({ timeout: 20000 });
  await page.getByText('Loop over a list of piles', { exact: true }).click();
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  const stack = page.locator('.blocklyWorkspace > .blocklyBlockCanvas').first();
  await stack.getByText('scrap pile', { exact: true }).click({ timeout: 10000 });
  await page.locator('.blocklyDropDownDiv').getByText('(pile)', { exact: true }).click({ timeout: 10000 });
  const source = () =>
    page.evaluate(async () => {
      const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
      const { world } = useGame.getState();
      const cart = world.machines.find((m: { name: string }) => m.name === 'Cart-1');
      return world.program(cart.programId).source as string;
    });
  await expect
    .poll(source)
    .toBe(
      'set piles to ["scrap pile", "east scrap pile"]\nfor each pile in piles:\n    go to pile\n    pick up materials\n    go to hub\n    drop all',
    );
  await expect(page.locator('.cart-notice')).toHaveCount(0);
  await page.locator('.cart-lab').screenshot({ path: test.info().outputPath('list-blocks.png') });
  await page.locator('.terminal .run-btn').click();
  await expect(page.locator('.pilot-predict')).toBeVisible();
  await page.locator('.pilot-predict .snip-btn').first().click();
  await waitForCompletion(page, 'use-lists');
  expect(errors).toEqual([]);
});

test('Chapter 7 lets an under-10 first-time player handle empty-pile failure with try/on error blocks', async ({
  page,
}) => {
  test.setTimeout(300000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { jumpToChapter } = await load('/src/game/session.ts');
    const { useGame } = await load('/src/game/store.ts');
    const { openCode } = await load('/src/game/ui/actions.ts');
    jumpToChapter('7');
    useGame.setState({
      profile: { name: null, age_band: 'under_10', experience: 'first_time' },
      briefOpen: false,
    });
    const { world } = useGame.getState();
    const cart = world.machines.find((m: { name: string }) => m.name === 'Cart-1');
    world.dialogue = [];
    openCode(world, cart.id);
  });
  const active = page.locator('.pilot-tabs [aria-selected=true]');
  await expect(active).toHaveText('Blocks', { timeout: 20000 });
  await expect(
    page.locator('.pilot-tabs [role=tab]').filter({ hasText: /^(Cards|Guided|Code)$/ }),
  ).toHaveCount(0);
  await page.locator('.cart-intro button').click({ timeout: 20000 });
  await page.getByText('Wrap in try / on error', { exact: true }).click();
  // Wrapping leaves the recovery action to the player.
  await expect(page.locator('.terminal .run-btn')).toBeDisabled();
  await expect(page.locator('.cart-notice')).toContainText('Fill the empty slots before running.');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  const stack = page.locator('.blocklyWorkspace > .blocklyBlockCanvas').first();
  // Chapter 7 starts with roadside scrap (soon empty) first in the list.
  await expect(stack.getByText('roadside scrap, scrap pile, east scrap pile', { exact: true })).toBeVisible();
  const sayPiece = page.locator('.blocklyFlyout').getByText('say', { exact: true }).first();
  const onErrorLabel = stack.getByText('on error', { exact: true }).first();
  const from = await sayPiece.boundingBox({ timeout: 8000 });
  const to = await onErrorLabel.boundingBox({ timeout: 8000 });
  if (!from || !to) throw Error('Missing try/on error or say block');
  await page.mouse.move(from.x + 3, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(from.x + 50, from.y + 5);
  await page.mouse.move(to.x + 18, to.y + to.height + 18, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await stack.getByText('trips', { exact: true }).click({ timeout: 8000 });
  await page
    .locator('.blocklyDropDownDiv')
    .getByText('Skipping empty pile', { exact: true })
    .click({ timeout: 8000 });
  const source = () =>
    page.evaluate(async () => {
      const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
      const { world } = useGame.getState();
      const cart = world.machines.find((m: { name: string }) => m.name === 'Cart-1');
      return world.program(cart.programId).source as string;
    });
  await expect
    .poll(source)
    .toBe(
      'set piles to ["roadside scrap", "scrap pile", "east scrap pile"]\nfor each pile in piles:\n    try:\n        go to pile\n        pick up materials\n        go to hub\n        drop all\n    on error:\n        say "Skipping empty pile"',
    );
  await expect(page.locator('.cart-notice')).toHaveCount(0);
  await page.locator('.cart-lab').screenshot({ path: test.info().outputPath('error-blocks.png') });
  await page.locator('.terminal .run-btn').click();
  await expect(page.locator('.pilot-predict')).toBeVisible();
  await page.locator('.pilot-predict .snip-btn').first().click();
  expect(await waitForCompletion(page, 'catch-error')).toMatchObject({ caught: true, recovered: true });
  expect(errors).toEqual([]);
});
