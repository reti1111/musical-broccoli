import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  await page.goto('/#/analysis');
  await expect(page.getByRole('heading', { name: /Konumunu incele/i })).toBeVisible();
  await expect(page.getByRole('grid', { name: 'Analiz tahtası' })).toBeVisible();
  await expect(page.getByRole('grid', { name: 'Analiz tahtası' })).toHaveAttribute('data-board-model', '2');
});

test('analysis engine completes a real UCI search through the automatic Lite fallback', async ({ page }) => {
  await page.locator('label').filter({ hasText: 'Motor modeli' }).locator('select').selectOption('auto');
  await page.locator('label').filter({ hasText: 'Süre' }).locator('select').selectOption('2');
  await page.getByRole('button', { name: 'Analizi başlat' }).click();
  await expect(page.locator('.analysis-status')).toContainText('Analiz tamamlandı.', { timeout: 40_000 });
  await expect(page.locator('.analysis-candidate').first()).toBeVisible();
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

test('analysis board accepts a touch drag on a mobile-sized viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const from = page.locator('.analysis-square[aria-label^="e2"] .analysis-piece');
  const to = page.locator('.analysis-square[aria-label^="e4"]');
  const fromBox = await from.boundingBox();
  const toBox = await to.boundingBox();
  expect(fromBox).not.toBeNull();
  expect(toBox).not.toBeNull();
  await from.dispatchEvent('pointerdown', {
    pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0,
    clientX: fromBox!.x + fromBox!.width / 2, clientY: fromBox!.y + fromBox!.height / 2
  });
  await to.dispatchEvent('pointerup', {
    pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0,
    clientX: toBox!.x + toBox!.width / 2, clientY: toBox!.y + toBox!.height / 2
  });
  await expect(page.locator('.analysis-square[aria-label="e4 w p"]')).toBeVisible();
});

test('analysis board supports castling, en passant and promotion from FEN positions', async ({ page }) => {
  const loadFen = async (fen: string) => {
    await page.locator('textarea[aria-label="FEN kodu"]').fill(fen);
    await page.getByRole('button', { name: 'FEN yükle' }).click();
  };
  const tap = async (from: string, to: string) => {
    await page.locator('.analysis-square[aria-label^="' + from + '"]').click();
    await page.locator('.analysis-square[aria-label^="' + to + '"]').click();
  };

  await loadFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  await tap('e1', 'g1');
  await expect(page.locator('.analysis-square[aria-label="g1 w k"]')).toBeVisible();
  await expect(page.locator('.analysis-square[aria-label="f1 w r"]')).toBeVisible();
  await expect(page.locator('.analysis-move-tree')).toContainText('O-O');

  await loadFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
  await tap('e5', 'd6');
  await expect(page.locator('.analysis-square[aria-label="d6 w p"]')).toBeVisible();
  await expect(page.locator('.analysis-square[aria-label="d5 b p"]')).toHaveCount(0);

  await loadFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  await tap('a7', 'a8');
  await expect(page.locator('.analysis-promotion')).toBeVisible();
  await page.locator('.analysis-promotion button').first().click();
  await expect(page.locator('.analysis-square[aria-label="a8 w q"]')).toBeVisible();
  await expect(page.locator('.analysis-move-tree')).toContainText('a8=Q');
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

test('live game board accepts a touch drag on a mobile-sized viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/play');
  const board = page.locator('.board');
  const from = page.locator('.square[aria-label^="e2"] .piece');
  const to = page.locator('.square[aria-label^="e4"]');
  const fromBox = await from.boundingBox();
  const toBox = await to.boundingBox();
  expect(fromBox).not.toBeNull();
  expect(toBox).not.toBeNull();
  await from.dispatchEvent('pointerdown', {
    pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0,
    clientX: fromBox!.x + fromBox!.width / 2, clientY: fromBox!.y + fromBox!.height / 2
  });
  await board.dispatchEvent('pointerup', {
    pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0,
    clientX: toBox!.x + toBox!.width / 2, clientY: toBox!.y + toBox!.height / 2
  });
  await expect(page.locator('.square[aria-label^="e4"] .piece')).toBeVisible();
});

test('local game displays move feedback after a legal move on desktop', async ({ page }) => {
  await page.goto('/#/play');
  await page.locator('.square[aria-label^="e2"]').click();
  await page.locator('.square[aria-label^="e4"]').click();
  await expect(page.locator('.board-feedback-toast')).toBeVisible();
});

test('local board keeps its state through two moves, undo, restart and PGN import', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept());
  await page.goto('/#/play');

  const play = async (from: string, to: string) => {
    await page.locator('.square[aria-label^="' + from + '"]').click();
    await page.locator('.square[aria-label^="' + to + '"]').click();
  };

  await play('e2', 'e4');
  await play('e7', 'e5');
  const moveCount = page.locator('.moves-section .section-title span');
  await expect(moveCount).toHaveText('2 yarım hamle');
  await expect(page.locator('.square[aria-label^="e5"] .piece')).toBeVisible();

  await page.getByRole('button', { name: /Geri al/ }).first().click();
  await expect(moveCount).toHaveText('1 yarım hamle');
  await expect(page.locator('.square[aria-label^="e5"] .piece')).toHaveCount(0);

  await page.getByRole('button', { name: /Yeni oyun/ }).click();
  await expect(moveCount).toHaveText('0 yarım hamle');
  await expect(page.locator('.square[aria-label^="e2"] .piece')).toBeVisible();

  await page.getByRole('button', { name: /PGN içe aktar/ }).click();
  await page.locator('#pgn-input').fill('[Event "Veyra regression"]\n\n1. e4 e5 2. Nf3 Nc6 *');
  await page.getByRole('button', { name: /Oyunu yükle/ }).click();
  await expect(moveCount).toHaveText('4 yarım hamle');
  await expect(page.locator('.square[aria-label^="c6"] .piece')).toBeVisible();
});

test('computer and coach modes expose their opponent selectors', async ({ page }) => {
  await page.goto('/#/play');
  await page.locator('#opponent-mode').selectOption('computer');
  await expect(page.locator('#bot-profile')).toBeVisible();
  await page.locator('#opponent-mode').selectOption('coach');
  await expect(page.locator('#coach-profile')).toBeVisible();
});

test('analysis move history remains complete after four moves, preview navigation and undo', async ({ page }) => {
  await page.goto('/#/analysis');
  const tap = async (from: string, to: string) => {
    await page.locator('.analysis-square[aria-label^="' + from + '"]').click();
    await page.locator('.analysis-square[aria-label^="' + to + '"]').click();
  };
  await tap('e2', 'e4');
  await tap('e7', 'e5');
  await tap('g1', 'f3');
  await tap('b8', 'c6');

  const tree = page.locator('.analysis-move-tree');
  await expect(tree).toBeVisible();
  await expect(page.locator('.analysis-move-strip')).toContainText('4 yarım hamle');
  await expect(tree).toContainText('e4');
  await expect(tree).toContainText('e5');
  await expect(tree).toContainText('Nf3');
  await expect(tree).toContainText('Nc6');
  await expect(tree.locator('.analysis-move-pair')).toHaveCount(2);

  await tree.locator('.analysis-move-pair').nth(1).getByRole('button', { name: 'Nf3' }).click();
  await expect(page.locator('.analysis-move-strip')).toContainText('3. yarım hamle');
  await expect(page.locator('.analysis-square[aria-label="f3 w n"]')).toBeVisible();
  await expect(page.locator('.analysis-square[aria-label="c6 b n"]')).toHaveCount(0);

  await tree.getByRole('button', { name: 'Canlı konum' }).click();
  await page.getByRole('button', { name: '↶ Geri al' }).first().click();
  await expect(page.locator('.analysis-move-strip')).toContainText('3 yarım hamle');
  await expect(tree).toContainText('e4');
  await expect(tree).toContainText('e5');
  await expect(tree).toContainText('Nf3');
  await expect(tree).not.toContainText('Nc6');
  await expect(page.locator('.analysis-square[aria-label="c6"]')).toBeVisible();
  await expect(page.locator('.analysis-square[aria-label="b8 b n"]')).toBeVisible();
  await expect(page.locator('.analysis-square[aria-label="f3 w n"]')).toBeVisible();
});

test('analysis board arrow-key navigation does not move the game-history cursor', async ({ page }) => {
  const current = page.locator('.analysis-square[aria-label^="e2"]');
  await current.focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.analysis-square[aria-label="e3"]')).toBeFocused();
  await expect(page.locator('.analysis-move-strip')).toContainText('Canlı konum');
  await expect(page.locator('.analysis-move-strip')).toContainText('0 yarım hamle');
});

test('analysis board draws a manual arrow between two squares with right-click', async ({ page }) => {
  await page.goto('/#/analysis');
  await page.locator('.analysis-square[aria-label^="e2"]').click({ button: 'right' });
  await page.locator('.analysis-square[aria-label^="e4"]').click({ button: 'right' });
  await expect(page.locator('.analysis-engine-arrow line')).toHaveCount(1);
});

test('analysis position notes persist and reload with their exact FEN position', async ({ page }) => {
  await page.goto('/#/analysis');
  const noteCard = page.locator('.analysis-card').filter({ hasText: 'Kendi yorumun' });
  const note = noteCard.locator('textarea');
  await note.fill('Bu konumda merkez kontrolünü koru.');
  await noteCard.getByRole('button', { name: 'Notu kaydet' }).click();
  await expect(page.getByText('Bu pozisyonun notu yerel olarak kaydedildi.')).toBeVisible();

  await page.locator('.analysis-square[aria-label^="e2"]').click();
  await page.locator('.analysis-square[aria-label^="e4"]').click();
  await expect(note).toHaveValue('');

  await page.getByRole('button', { name: 'Başlangıç konumu' }).first().click();
  await expect(note).toHaveValue('Bu konumda merkez kontrolünü koru.');

  await page.reload();
  const reloadedNote = page.locator('.analysis-card').filter({ hasText: 'Kendi yorumun' }).locator('textarea');
  await expect(reloadedNote).toHaveValue('Bu konumda merkez kontrolünü koru.');
});


test('analysis PGN export retains the complete four-ply mainline after navigation and undo', async ({ page }) => {
  await page.goto('/#/analysis');
  const tap = async (from: string, to: string) => {
    await page.locator('.analysis-square[aria-label^="' + from + '"]').click();
    await page.locator('.analysis-square[aria-label^="' + to + '"]').click();
  };
  await tap('e2', 'e4');
  await tap('e7', 'e5');
  await tap('g1', 'f3');
  await tap('b8', 'c6');
  await page.locator('.analysis-move-tree').getByRole('button', { name: 'e4' }).click();
  await page.locator('.analysis-move-tree').getByRole('button', { name: 'Canlı konum' }).click();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PGN dışa aktar' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).not.toBeNull();
  const pgn = await readFile(path!, 'utf8');
  expect(pgn).toContain('1. e4 e5 2. Nf3 Nc6');
});

test('analysis keyboard shortcuts do not fire while typing in notes or using modifier keys', async ({ page }) => {
  const firstSquare = page.locator('.analysis-square').first();
  await expect(firstSquare).toHaveAttribute('aria-label', 'a8 b r');
  const note = page.locator('.analysis-card').filter({ hasText: 'Kendi yorumun' }).locator('textarea');
  await note.focus();
  await page.keyboard.press('f');
  await expect(page.locator('.analysis-square').first()).toHaveAttribute('aria-label', 'a8 b r');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+f');
  await expect(page.locator('.analysis-square').first()).toHaveAttribute('aria-label', 'a8 b r');
});

test('analysis board captures a legal pawn capture by click and drag', async ({ page }) => {
  await page.locator('textarea[aria-label="FEN kodu"]').fill('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1');
  await page.getByRole('button', { name: 'FEN yükle' }).click();
  await page.locator('.analysis-square[aria-label^="e4"]').click();
  await page.locator('.analysis-square[aria-label^="d5"]').click();
  await expect(page.locator('.analysis-square[aria-label="d5 w p"]')).toBeVisible();
  await expect(page.locator('.analysis-square[aria-label="d5 b p"]')).toHaveCount(0);
  await page.getByRole('button', { name: '↶ Geri al' }).first().click();
  await expect(page.locator('.analysis-square[aria-label="e4 w p"]')).toBeVisible();
  await page.locator('.analysis-square[aria-label^="e4"] .analysis-piece').dragTo(page.locator('.analysis-square[aria-label^="d5"]'));
  await expect(page.locator('.analysis-square[aria-label="d5 w p"]')).toBeVisible();
});

test('analysis board promotes a dragged pawn and records the promotion in PGN history', async ({ page }) => {
  await page.locator('textarea[aria-label="FEN kodu"]').fill('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  await page.getByRole('button', { name: 'FEN yükle' }).click();
  await page.locator('.analysis-square[aria-label^="a7"] .analysis-piece').dragTo(page.locator('.analysis-square[aria-label^="a8"]'));
  await expect(page.locator('.analysis-promotion')).toBeVisible();
  await page.locator('.analysis-promotion button').filter({ hasText: '♕' }).click();
  await expect(page.locator('.analysis-square[aria-label="a8 w q"]')).toBeVisible();
  await expect(page.locator('.analysis-move-tree')).toContainText('a8=Q');
});
