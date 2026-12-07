import { expect, test } from '@playwright/test';

test('REBOOT Playable Vertical Slice loads redesigned UI, boots Hub, opens Build Shop & Settings cleanly', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/?mode=game');
  await expect(page.getByRole('button', { name: /Goals/i })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('canvas')).toBeVisible();

  // Verify vertical resource bars (including Stone and Food)
  await expect(page.getByRole('button', { name: /Get more Metal/i }).or(page.getByRole('button', { name: /Get more Scrap/i }))).toBeVisible();
  await expect(page.getByRole('button', { name: /Get more Rock/i }).or(page.getByRole('button', { name: /Get more Stone/i }))).toBeVisible();
  await expect(page.getByRole('button', { name: /Get more Town food/i })).toBeVisible();

  // Open Goals popup and start the Main Hub using Camp Hero
  await page.getByRole('button', { name: /Goals/i }).click();
  await expect(page.getByRole('dialog', { name: 'GOALS' })).toBeVisible();
  await expect(page.getByText('Build 1 watered Farm for food')).toBeVisible();
  await page.getByRole('dialog', { name: 'GOALS' }).getByRole('button', { name: 'Start Hub' }).click();
  await page.getByRole('button', { name: /Goals/i }).click();
  await expect(page.getByText('Done', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Close popup' }).click();

  // Open Build popup, verify Farm & Granary cards, flip Power Plant card via "i" button, then select Build
  await page.getByRole('button', { name: /^Build(\s+\d+)?$/ }).click();
  await expect(page.getByRole('dialog', { name: 'BUILD' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Details for Farm' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Details for Granary' })).toBeVisible();
  await page.getByRole('button', { name: 'Details for Power Plant' }).click();
  await expect(page.getByText('Power Reach: 26m')).toBeVisible();
  await page.getByRole('button', { name: 'Build', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  // Open Settings popup and return cleanly to the Model Viewer
  await page.getByRole('button', { name: 'SETTINGS' }).click();
  await expect(page.getByRole('dialog', { name: 'SETTINGS' })).toBeVisible();
  await page.getByRole('button', { name: 'Model Viewer' }).click();
  await expect(page.getByRole('button', { name: 'World Map' })).toBeVisible();

  expect(errors).toEqual([]);
});
