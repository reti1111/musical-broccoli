import { test, expect } from '@playwright/test';

test('Puzzle Streak starts an untimed three-life run from the shared validated puzzle pool', async ({ page }) => {
  await page.goto('/#/training');
  await expect(page.getByRole('heading', { name: /Eğitim/i })).toBeVisible();
  await page.locator('.training-tabs').getByRole('button', { name: 'Puzzle Streak' }).click();
  await expect(page.getByRole('heading', { name: 'Puzzle Streak' })).toBeVisible();
  await page.getByRole('button', { name: 'Seriyi başlat' }).click();
  await expect(page.getByRole('status')).toContainText('Seri başladı');
  await expect(page.locator('.rush-stats')).toContainText('KALAN CAN');
  await expect(page.locator('.rush-stats')).toContainText('♥ ♥ ♥');
  await expect(page.getByText(/doğrulanmış konum/)).toBeVisible();
  await expect(page.locator('.rush-stats')).not.toContainText('SÜRE');
});
