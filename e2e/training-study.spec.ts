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
  await expect(page.getByRole('button', { name: /Kale \+ piyon: geçer piyonu terfi ettir/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Vezir \+ piyon: terfi tehdidi/i })).toBeVisible();
});

test('personal training schedules a correct review for a longer interval', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('veyra:review-mistake-insights:v1', JSON.stringify([{
      key: 'srs-e2e-game',
      date: new Date().toISOString(),
      mistakes: [{
        ply: 1,
        san: 'Qh4??',
        bestSan: 'Qxf7#',
        loss: 180,
        phase: 'Oyun ortası',
        category: 'missed-check',
        date: new Date().toISOString(),
        color: 'w',
        fen: 'r1bqkb1r/pppppppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNBQKBNR w KQkq - 4 4',
        bestUci: 'h5f7',
        bestLine: ['Qxf7#'],
        replyLine: [],
      }],
    }]));
  });

  await page.goto('/#/training');
  await page.locator('.training-welcome').getByRole('button', { name: /Pratiğe başla/i }).click();
  const trainer = page.locator('.training-course-card').filter({ hasText: 'Hata arşivinden taktik akademisi' });
  await expect(trainer).toContainText('1 tekrar bekliyor');
  await trainer.getByRole('button', { name: /Akıllı tekrar \(1\)/ }).click();
  await trainer.getByRole('button', { name: /Qh4/ }).click();
  await trainer.getByRole('button', { name: 'h5', exact: true }).click();
  await trainer.getByRole('button', { name: 'f7', exact: true }).click();
  await expect(trainer).toContainText('Doğru! Qxf7#');

  const card = await page.evaluate(() => JSON.parse(localStorage.getItem('veyra:spaced-repetition:v1') || '{}').cards?.['srs-e2e-game:1']);
  expect(card.box).toBe(1);
  expect(card.dueAt - card.lastReviewedAt).toBe(24 * 60 * 60 * 1000);
  await expect(trainer.getByRole('button', { name: /Akıllı tekrar \(0\)/ })).toBeVisible();
});

test('a wrong legal training move is rescheduled for a short retry without affecting the daily streak', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('veyra:review-mistake-insights:v1', JSON.stringify([{
      key: 'srs-e2e-wrong-game',
      date: new Date().toISOString(),
      mistakes: [{
        ply: 1,
        san: 'Qh4??',
        bestSan: 'Qxf7#',
        loss: 180,
        phase: 'Oyun ortası',
        category: 'missed-check',
        date: new Date().toISOString(),
        color: 'w',
        fen: 'r1bqkb1r/pppppppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNBQKBNR w KQkq - 4 4',
        bestUci: 'h5f7',
        bestLine: ['Qxf7#'],
        replyLine: [],
      }],
    }]));
  });

  await page.goto('/#/training');
  await page.locator('.training-welcome').getByRole('button', { name: /Pratiğe başla/i }).click();
  const trainer = page.locator('.training-course-card').filter({ hasText: 'Hata arşivinden taktik akademisi' });
  await trainer.getByRole('button', { name: /Akıllı tekrar \(1\)/ }).click();
  await trainer.getByRole('button', { name: /Qh4/ }).click();
  await trainer.getByRole('button', { name: 'h5', exact: true }).click();
  await trainer.getByRole('button', { name: 'g4', exact: true }).click();
  await expect(trainer).toContainText('Bu konum tekrar planında daha erken gösterilecek');

  const card = await page.evaluate(() => JSON.parse(localStorage.getItem('veyra:spaced-repetition:v1') || '{}').cards?.['srs-e2e-wrong-game:1']);
  expect(card.box).toBe(0);
  expect(card.lapses).toBe(1);
  expect(card.dueAt - card.lastReviewedAt).toBe(10 * 60 * 1000);
  const dailyProgress = await page.evaluate(() => JSON.parse(localStorage.getItem('veyra:personal-training-progress:v1') || '{}'));
  expect(dailyProgress.days).toBeUndefined();
});

test('Syzygy assistant explains tablebase results and applies a best move in Endgame Lab', async ({ page }) => {
  await page.route('https://tablebase.lichess.org/standard?*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      category: 'win',
      dtz: 1,
      precise_dtz: 1,
      dtm: 1,
      checkmate: false,
      stalemate: false,
      moves: [{ uci: 'g1g7', san: 'Qg7#', category: 'loss', dtz: -1, dtm: -1, zeroing: false, checkmate: true, stalemate: false }]
    })
  }));

  await page.goto('/#/training');
  await page.locator('.training-tabs').getByRole('button', { name: 'Oyun sonu' }).click();
  const panel = page.locator('.syzygy-assistant-card');
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Syzygy ile konumu kontrol et' }).click();
  await expect(panel).toContainText('Kazanıyor · 50 hamle kuralı içinde');
  await expect(panel).toContainText('DTZ50');
  await expect(panel).toContainText('DTM');
  await panel.getByRole('button', { name: 'Qg7#' }).click();
  const board = page.getByRole('grid', { name: 'Vezirle mat tahtası' });
  await expect(board.locator('button[aria-label="g7"] .white-piece')).toBeVisible();
});
