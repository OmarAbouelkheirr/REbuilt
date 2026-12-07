import { expect, test } from '@playwright/test';

test('REBOOT Asset Previewer loads, frames disposable test asset, and switches modes cleanly', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/');
  await expect(page).toHaveTitle(/REBOOT — 3D Asset Previewer/);
  await expect(page.getByRole('button', { name: 'World Map' })).toHaveClass('active');
  await expect(page.getByRole('checkbox', { name: 'Reference Candidates' })).not.toBeChecked();
  await page.getByRole('button', { name: 'Single Asset', exact: true }).click();
  await page.getByText('Test Validation Crate', { exact: true }).click();
  await expect(page.getByText('1.22 × 0.92 × 0.94 m')).toBeVisible();
  await expect(page.getByText('Anchor_pickup_top')).toBeVisible();

  await page.getByRole('button', { name: /Combined Scene/ }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Single Asset' }).click();

  await expect(page.getByText('Anchor_pickup_top')).toBeVisible();
  expect(errors).toEqual([]);
});
