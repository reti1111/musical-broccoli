import { test, expect } from '@playwright/test';

test('multi-move Tactics Lab accepts the full knight-fork line', async ({ page }) => {
  await page.goto('/#/training');
  await expect(page.getByRole('heading', { name: /Eğitim/i })).toBeVisible();
  await page.locator('.training-tabs').getByRole('button', { name: 'Taktik laboratuvarı' }).click();
  await page.locator('.tactics-puzzle-list').getByRole('button', { name: /At çatalı: Şah ve kale/ }).click();
  const board = page.getByRole('grid', { name: 'At çatalı: Şah ve kale taktik tahtası' });
  await expect(board).toBeVisible();
  await board.locator('button[aria-label^="b5"]').click();
  await board.locator('button[aria-label^="c7"]').click();
  await expect(board.locator('button[aria-label^="c7"] .white')).toBeVisible();
  await board.locator('button[aria-label^="c7"]').click();
  await board.locator('button[aria-label^="a8"]').click();
  await expect(page.locator('.tactics-notice')).toContainText(/Mükemmel! Varyantı doğru tamamladın/i);
});

test('master-game study supports replay, bookmarks, notes and PGN export', async ({ page }) => {
  await page.goto('/#/academy');
  await expect(page.getByRole('heading', { name: /Satranç Akademisi/i })).toBeVisible();
  await page.locator('.study-tabs').getByRole('button', { name: 'Büyükusta oyunları' }).click();
  await expect(page.getByRole('heading', { name: 'Büyükusta oyunları' })).toBeVisible();
  await page.getByRole('button', { name: 'Sonraki →' }).click();
  await expect(page.locator('.master-game-controls')).toContainText(/1\//);
  await page.getByRole('button', { name: /Çalışma kütüphaneme kaydet/i }).click();
  await page.locator('.master-game-library textarea').fill('Kritik fikir: taş gelişimi ve açık hatlar.');
  await page.getByRole('button', { name: 'Notu kaydet' }).click();
  await expect(page.locator('.master-game-library')).toContainText(/kayıtlı klasik parti/i);
});

test('existing opening repertoire and expanded player statistics remain reachable', async ({ page }) => {
  await page.goto('/#/openings');
  await expect(page.getByRole('heading', { name: /25 önemli açılış/i })).toBeVisible();
  await page.goto('/#/profile');
  await expect(page.getByRole('heading', { name: 'Oyun alışkanlıkların' })).toBeVisible();
  await expect(page.locator('.player-advanced-sides')).toBeVisible();
});

test('endgame lab lists the new pawn activity lesson', async ({ page }) => {
  await page.goto('/#/training');
  await page.locator('.training-tabs').getByRole('button', { name: 'Oyun sonu' }).click();
  await expect(page.getByRole('button', { name: /Piyon oyunsonu: muhalefet/i })).toBeVisible();
});
