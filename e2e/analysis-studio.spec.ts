import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/#/analysis');
  await expect(page.getByRole('heading', { name: /Konumunu incele/i })).toBeVisible();
  await expect(page.getByRole('grid', { name: 'Analiz tahtası' })).toBeVisible();
  await expect(page.getByRole('grid', { name: 'Analiz tahtası' })).toHaveAttribute('data-board-model', '2');
});

test('analysis board accepts a legal move by square taps', async ({ page }) => {
  await page.locator('.analysis-square[aria-label^="e2"]').click();
  await page.locator('.analysis-square[aria-label^="e4"]').click();
  await expect(page.locator('.analysis-square[aria-label="e4 w p"]')).toBeVisible();
  await expect(page.locator('.analysis-square[aria-label="e2"]')).toBeVisible();
});

test('analysis board accepts a desktop drag-and-drop move', async ({ page }) => {
  const pawn = page.locator('.analysis-square[aria-label^="d2"] .analysis-piece');
  const destination = page.locator('.analysis-square[aria-label^="d4"]');
  await pawn.dragTo(destination);
  await expect(page.locator('.analysis-square[aria-label="d4 w p"]')).toBeVisible();
});

test('analysis board fits a compact desktop viewport without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  const board = page.getByRole('grid', { name: 'Analiz tahtası' });
  const box = await board.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(900);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
});


test('analysis board supports arrow-key navigation between squares', async ({ page }) => {
  const current = page.locator('.analysis-square[aria-label^="e2"]');
  const next = page.locator('.analysis-square[aria-label="e3"]');
  await current.focus();
  await page.keyboard.press('ArrowUp');
  await expect(next).toBeFocused();
});

test('live game board supports desktop drag-and-drop', async ({ page }) => {
  await page.goto('/#/play');
  const from = page.locator('.square[aria-label^="e2"] .piece');
  const to = page.locator('.square[aria-label^="e4"]');
  await expect(from).toBeVisible();
  await from.dragTo(to);
  await expect(page.locator('.square[aria-label^="e4"] .piece')).toBeVisible();
});

test('local game displays move feedback after a legal move on desktop', async ({ page }) => {
  await page.goto('/#/play');
  await page.locator('.square[aria-label^="e2"]').click();
  await page.locator('.square[aria-label^="e4"]').click();
  await expect(page.locator('.board-feedback-toast')).toBeVisible();
});
