import { test, expect } from '@playwright/test';

const promotionPgn = `[Event "Veyra browser promotion test"]
[SetUp "1"]
[FEN "7k/P7/8/8/8/8/8/7K w - - 0 1"]

1. a8=Q+ Kg7 *
`;

test('Game Review 2.0 imports a PGN and exposes all promotion choices in retry mode', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#/game-review');
  await expect(page.getByRole('heading', { name: /Game Review 2\.0/i })).toBeVisible();

  await page.getByLabel('PGN içeriği').fill(promotionPgn);
  await page.getByRole('button', { name: /İncelemeyi başlat/i }).click();

  await expect(page.getByText('Beyaz ve Siyah raporu')).toBeVisible({ timeout: 100_000 });
  await expect(page.getByText('Hamle öncesi en iyi oyun değerlendirmesi (oynayan taraf)')).toBeVisible();
  await expect(page.getByText('Oynanan hamle sonrası değerlendirme (aynı tarafın bakış açısından)')).toBeVisible();
  await expect(page.getByText('İki konum arasındaki motor farkı')).toBeVisible();

  await page.getByRole('button', { name: /Doğru hamleyi kendin bul/i }).click();
  const retryBoard = page.locator('.game-review-board').last();
  await retryBoard.locator('button[aria-label^="a7"]').click();
  await retryBoard.locator('button[aria-label^="a8"]').click();

  const promotionPicker = page.getByRole('group', { name: 'Terfi taşı seçimi' });
  await expect(promotionPicker).toBeVisible();
  for (const label of ['Vezir', 'Kale', 'Fil', 'At']) {
    await expect(promotionPicker.getByRole('button', { name: new RegExp(label) })).toBeVisible();
  }

  await promotionPicker.getByRole('button', { name: /At/ }).click();
  await expect(retryBoard.locator('button[aria-label="a8 w n"]')).toBeVisible();

  await page.getByRole('button', { name: /Tekrar başlat/i }).click();
  await retryBoard.locator('button[aria-label^="a7"]').dragTo(
    retryBoard.locator('button[aria-label^="a8"]')
  );
  const dragPromotionPicker = page.getByRole('group', { name: 'Terfi taşı seçimi' });
  await expect(dragPromotionPicker).toBeVisible();
  await dragPromotionPicker.getByRole('button', { name: /Fil/ }).click();
  await expect(retryBoard.locator('button[aria-label="a8 w b"]')).toBeVisible();
});
