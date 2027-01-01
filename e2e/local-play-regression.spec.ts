import { test, expect } from '@playwright/test';

test('local play preserves both moves, undo, new game, PGN import and opponent mode selection', async ({ page }) => {
  await page.goto('/#/play');
  await expect(page.getByRole('grid', { name: 'Satranç tahtası' })).toBeVisible();

  // Accept the app's optional confirmation dialogs so the test exercises
  // the actual state transitions rather than browser dialog handling.
  page.on('dialog', async dialog => {
    if (dialog.type() === 'confirm') await dialog.accept();
    else await dialog.dismiss();
  });

  // Reproduce the exact e4/e5 sequence from the live TinyFish report.
  await page.locator('.square[aria-label^="e2"]').click();
  await page.locator('.square[aria-label^="e4"]').click();
  await expect(page.locator('.square[aria-label^="e4"] .piece')).toBeVisible();

  await page.locator('.square[aria-label^="e7"]').click();
  await page.locator('.square[aria-label^="e5"]').click();
  await expect(page.locator('.square[aria-label^="e5"] .piece')).toBeVisible();

  const moveRows = page.locator('.moves-list tr');
  await expect(moveRows).toHaveCount(1);
  await expect(moveRows.first()).toContainText('e4');
  await expect(moveRows.first()).toContainText('e5');

  // Undo must restore the last half-move and keep the first move in history.
  await page.getByRole('button', { name: /Geri al/i }).first().click();
  await expect(page.locator('.square[aria-label^="e7"] .piece')).toBeVisible();
  await expect(page.locator('.square[aria-label^="e5"] .piece')).toHaveCount(0);
  await expect(moveRows).toHaveCount(1);
  await expect(moveRows.first()).toContainText('e4');

  // New Game must reset board and notation, not merely dismiss a panel.
  await page.getByRole('button', { name: /Yeni oyun/i }).click();
  await expect(page.locator('.square[aria-label^="e2"] .piece')).toBeVisible();
  await expect(page.locator('.square[aria-label^="e7"] .piece')).toBeVisible();
  await expect(page.locator('.moves-list tr')).toHaveCount(0);

  // PGN import must load a valid mainline into both board and move history.
  await page.getByRole('button', { name: /PGN içe aktar/i }).click();
  await page.locator('#pgn-input').fill('[Event "Veyra regression"]\n\n1. e4 e5 *');
  await page.getByRole('button', { name: /Oyunu yükle/i }).click();
  await expect(page.locator('.square[aria-label^="e4"] .piece')).toBeVisible();
  await expect(page.locator('.square[aria-label^="e5"] .piece')).toBeVisible();
  await expect(page.locator('.moves-list tr')).toHaveCount(1);
  await expect(page.locator('.moves-list tr').first()).toContainText('e4');
  await expect(page.locator('.moves-list tr').first()).toContainText('e5');

  // The local/computer/coach selector must commit each selection.
  const mode = page.getByLabel('OYUN MODU');
  await mode.selectOption('computer');
  await expect(mode).toHaveValue('computer');
  await expect(page.locator('.bot-selector-heading')).toContainText('BOT ARENASI');

  await mode.selectOption('coach');
  await expect(mode).toHaveValue('coach');
  await expect(page.locator('.bot-selector-heading')).toContainText('VEYRA COACHES');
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
  // The move list displays an ellipsis while the engine is thinking. Wait for SAN, not merely non-empty text.
  await expect(moveCells.nth(2)).toHaveText(/^[a-hKQRBN]/, { timeout: 40000 });
  const botReply = (await moveCells.nth(2).innerText()).trim();
  expect(botReply).toMatch(/^[a-hKQRBN]/);

  // A stale bestmove or duplicate worker response must not append a second reply.
  const completedCells = await moveCells.allTextContents();
  await page.waitForTimeout(900);
  await expect(page.locator('.moves-list tr')).toHaveCount(1);
  await expect(moveCells).toHaveText(completedCells);
});
