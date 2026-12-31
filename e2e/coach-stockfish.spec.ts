import { test, expect } from '@playwright/test';

test('Veyra Coach runs a real browser Stockfish Lite search through automatic fallback', async ({ page }) => {
  await page.goto('/#/coach');
  await expect(page.getByRole('heading', { name: /Daha iyi düşün/ })).toBeVisible();
  const status = page.locator('p[role="status"]');
  await page.getByRole('button', { name: /Stockfish ile analiz et/ }).click();
  await expect(status).toContainText('Lite Tek İş Parçacığı başlatıldı', { timeout: 20_000 });
  await expect(status).toContainText('Analiz tamamlandı.', { timeout: 45_000 });
  await expect(page.getByText(/Derinlik \d+ ·/).first()).toBeVisible();
});

test('Veyra Coach can cancel an active browser engine search without stale results', async ({ page }) => {
  await page.goto('/#/coach');
  const status = page.locator('p[role="status"]');
  await page.getByRole('button', { name: /Stockfish ile analiz et/ }).click();
  await expect(status).toContainText('Lite Tek İş Parçacığı başlatıldı', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Analizi durdur' }).click();
  await expect(status).toHaveText('Analiz durduruldu.');
  await page.waitForTimeout(500);
  await expect(status).toHaveText('Analiz durduruldu.');
});
