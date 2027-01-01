import { test, expect } from '@playwright/test';

test('bot selection controls stay available in local play', async ({ page }) => {
  await page.goto('/#/play');
  const mode = page.getByLabel('OYUN MODU');
  await mode.selectOption('computer');
  await expect(page.locator('.bot-selector-heading')).toContainText('BOT ARENASI');
  await expect(page.getByLabel('EĞİTMEN PROFİLİ')).toBeVisible();

  await mode.selectOption('local');
  await expect(mode).toHaveValue('local');
});


test('Stockfish bot answers a human move with exactly one legal reply', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/#/play');
  await expect(page.getByRole('grid', { name: 'Satranç tahtası' })).toBeVisible();
  const mode = page.getByLabel('OYUN MODU');
  await mode.selectOption('computer');
  await expect(page.locator('.bot-selector-heading')).toContainText('BOT ARENASI');

  await page.locator('.square[aria-label^="e2"]').click();
  await page.locator('.square[aria-label^="e4"]').click();
  await expect(page.locator('.square[aria-label^="e4"] .piece')).toBeVisible();

  const firstMoveRow = page.locator('.moves-list tr').first();
  const moveCells = firstMoveRow.locator('td');
  await expect(moveCells).toHaveCount(3);
  await expect(moveCells.nth(1)).toHaveText('e4');
  // The move list displays an ellipsis while the engine is thinking. Waiting
  // only for a non-empty cell accidentally accepted that placeholder as a reply.
  await expect(moveCells.nth(2)).toHaveText(/^[a-hKQRBN]/, { timeout: 40000 });
  const botReply = (await moveCells.nth(2).innerText()).trim();
  expect(botReply).toMatch(/^[a-hKQRBN]/);

  // A stale bestmove or duplicate worker response must not append a second reply.
  const completedCells = await moveCells.allTextContents();
  await page.waitForTimeout(900);
  await expect(page.locator('.moves-list tr')).toHaveCount(1);
  await expect(moveCells).toHaveText(completedCells);
});
