import { expect, test } from '@playwright/test';

test('REBOOT Asset Previewer loads, frames disposable test asset, and switches modes cleanly', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/');
  await expect(page).toHaveTitle(/REBOOT — 3D Asset Previewer/);
  await expect(page.getByText('Test Validation Crate').first()).toBeVisible();
  await expect(page.getByText('1.22 × 0.92 × 0.94 m')).toBeVisible();
  await expect(page.getByText('Anchor_pickup_top')).toBeVisible();

  await page.getByRole('button', { name: /Combined Scene/ }).click();
  await page.getByRole('button', { name: 'Single Asset' }).click();

  expect(errors).toEqual([]);
});
