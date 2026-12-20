import { expect, test } from '@playwright/test';

test('Child can defer or accept a preview without unlocking text editors in Chapter 4', async ({ page }) => {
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
    jumpToChapter('4');
    useGame.setState({ profile: { name: null, age_band: 'under_10', experience: 'blocks' } });
    const { world, director } = useGame.getState();
    // Seed Ch3 'order' as completed cleanly so completing Ch4 'loop' makes 2 consecutive >= 85 objectives.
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
  await page.evaluate(async () => {
    const path = '/src/game/store.ts';
    const { useGame } = await import(/* @vite-ignore */ path);
    const { world, director } = useGame.getState();
    for (let i = 0; i < 10000; i++) {
      world.dialogue = [];
      world.tick();
      if (
        director.s.objectiveIndex === 1 &&
        !director.s.pendingLesson &&
        world.program(world.machines.find((m: { name: string }) => m.name === 'Cart-1').programId).name ===
          'Trip counter'
      )
        break;
    }
    useGame.getState().bump();
  });
  await expect(page.locator('.blocklyFlyout').getByText('set trips to')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Got it', exact: true }).click();
  await expect(tab('Guided')).toHaveCount(0);
  await expect(tab('Code')).toHaveCount(0);
  await page.getByRole('button', { name: 'Maybe later' }).click({ timeout: 15000 });
  await expect(page.locator('.code-peek')).toHaveCount(0);
  await page.getByRole('button', { name: 'Review HUB suggestion' }).click();
  await page.getByRole('button', { name: 'Try it' }).click();
  await expect(page.locator('.code-peek')).toBeVisible();
  const snapBefore = async (label: string, target: string) => {
    const piece = page.locator('.blocklyFlyout').getByText(label, { exact: true }).first();
    const row = stack.getByText(target, { exact: true }).first();
    const from = await piece.boundingBox({ timeout: 8000 });
    const to = await row.boundingBox({ timeout: 8000 });
    if (!from || !to) throw Error('Missing block');
    await page.mouse.move(from.x + 3, from.y + 5);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 5);
    await page.mouse.move(to.x + 3, to.y + 5, { steps: 6 });
    await page.mouse.up();
  };
  await snapBefore('set trips to', 'repeat');
  await expect(page.locator('.cart-lab pre')).toContainText('set trips to 0');
  await snapBefore('change trips by 1', 'say');
  await expect(page.locator('.cart-lab pre')).toContainText('set trips to trips + 1');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await stack.getByText('Trip done!', { exact: true }).click({ timeout: 8000 });
  await page.locator('.blocklyDropDownDiv').getByText('trips', { exact: true }).click({ timeout: 8000 });
  await expect(page.locator('.cart-lab pre')).toContainText('say trips');
  await page.locator('.terminal .run-btn').click();
  await page.evaluate(async () => {
    const path = '/src/game/store.ts';
    const { useGame } = await import(/* @vite-ignore */ path);
    const { world } = useGame.getState();
    for (let i = 0; i < 10000; i++) {
      world.dialogue = [];
      world.tick();
      if (
        world.program(world.machines.find((m: { name: string }) => m.name === 'Cart-1').programId).name ===
        'Hub route'
      )
        break;
    }
    useGame.getState().bump();
  });
  await page.getByRole('button', { name: 'Got it', exact: true }).click({ timeout: 10000 });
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

test('Chapter 3 chooses Cards, Blocks or Code on the repaired hauler', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/game.html');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { jumpToChapter } = await load('/src/game/session.ts');
    const { useGame } = await load('/src/game/store.ts');
    const { openCode } = await load('/src/game/ui/actions.ts');
    jumpToChapter('3');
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

test('Chapter 5 shows Cards with building site option for an under-10 first-time player on water', async ({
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
    jumpToChapter('5');
    useGame.setState({
      profile: { name: null, age_band: 'under_10', experience: 'first_time' },
      briefOpen: false,
    });
    const { world } = useGame.getState();
    world.dialogue = [];
    openCode(world, world.machines.find((m: { name: string }) => m.name === 'Cart-1').id);
  });
  const active = page.locator('.pilot-tabs [aria-selected=true]');
  await expect(active).toHaveText('Cards', { timeout: 15000 });
  await expect(
    page.locator('.pilot-tabs [role=tab]').filter({ hasText: /^(Blocks|Guided|Code)$/ }),
  ).toHaveCount(0);
  await expect(page.locator('.cards select[aria-label="Place"]').first()).toContainText('building site');
  expect(errors).toEqual([]);
});

test('Chapter 6 lets an under-10 first-time player build a function with blocks', async ({ page }) => {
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
    // Workshop and Cart-2 are done: start at the first function objective.
    director.s.done.push('program-workshop', 'fix-cart2');
    director.s.objectiveIndex = 2;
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
  await page.getByText('Turn route into a function', { exact: true }).click();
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
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
          return useGame.getState().director.s.objectiveIndex as number;
        }),
      { timeout: 120000 },
    )
    .toBeGreaterThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('Chapter 7 lets an under-10 first-time player loop over a list of piles with blocks', async ({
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
    jumpToChapter('7');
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
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
          return useGame.getState().director.s.objectiveIndex as number;
        }),
      { timeout: 120000 },
    )
    .toBeGreaterThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('Chapter 8 lets an under-10 first-time player handle empty-pile failure with try/on error blocks', async ({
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
    jumpToChapter('8');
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
  await stack.getByText('scrap pile, east scrap pile', { exact: true }).click({ timeout: 10000 });
  await page
    .locator('.blocklyHtmlInput')
    .fill('roadside scrap, scrap pile, east scrap pile', { timeout: 6000 });
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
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
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const { useGame } = await import(/* @vite-ignore */ '/src/game/store.ts');
          const { world, director } = useGame.getState();
          return {
            caught: world.flags.has('caught_runtime_error'),
            recovered: world.flags.has('recovered_delivery'),
            done: director.s.done.includes('catch-error') || director.mission?.id !== '8',
          };
        }),
      { timeout: 120000 },
    )
    .toEqual({ caught: true, recovered: true, done: true });
  expect(errors).toEqual([]);
});
