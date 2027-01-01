import { test, expect } from '@playwright/test';

test('advanced archive migrates legacy PGNs, deduplicates, filters, exports and opens review', async ({ page }) => {
  const basic = '[Event "Archive A"]\n[White "VeyraUser"]\n[Black "Ada"]\n[ECO "C50"]\n[Opening "Italian Game"]\n[Date "2027.01.01"]\n[TimeControl "180+2"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0';
  const annotated = '[Event "Annotated Archive A"]\n[White "VeyraUser"]\n[Black "Ada"]\n[ECO "C50"]\n[Opening "Italian Game"]\n[Date "2027.01.01"]\n[TimeControl "180+2"]\n[Result "1-0"]\n\n1. e4 {central control} e5 $1 (1... c5 2. Nf3) 2. Nf3 Nc6 1-0';
  const second = '[Event "Archive B"]\n[White "VeyraUser"]\n[Black "Bora"]\n[ECO "C00"]\n[Opening "French Defense"]\n[Date "2026.12.01"]\n[TimeControl "600"]\n[Result "0-1"]\n\n1. e4 e6 2. d4 d5 0-1';
  await page.addInitScript(({ basicPgn, annotatedPgn, secondPgn }) => {
    localStorage.setItem('checkmate-arena-archive-v1', JSON.stringify([
      { id: 10, pgn: basicPgn, result: 'Beyaz kazandı', date: '01.01.2027', moves: 4, outcome: 'win', mode: 'computer', color: 'w', opponent: 'Ada', timeControl: '180+2' },
      { id: 11, pgn: annotatedPgn, result: 'Beyaz kazandı', date: '01.01.2027', moves: 4, outcome: 'win', mode: 'computer', color: 'w', opponent: 'Ada', timeControl: '180+2' },
      { id: 12, pgn: secondPgn, result: 'Kaybettin', date: '01.12.2026', moves: 4, outcome: 'loss', mode: 'external', color: 'w', opponent: 'Bora', timeControl: '600', provider: 'lichess' }
    ]));
  }, { basicPgn: basic, annotatedPgn: annotated, secondPgn: second });

  await page.goto('/#/records');
  await expect(page.locator('.records-metrics > div').first().locator('b')).toHaveText('2');
  await expect(page.locator('.study-version')).toContainText('IndexedDB');
  await expect(page.locator('.records-item')).toHaveCount(2);
  await expect(page.locator('.records-item').filter({ hasText: 'Ada' })).toContainText('1 yorum');
  await expect(page.locator('.records-item').filter({ hasText: 'Ada' })).toContainText('1 NAG');
  await expect(page.locator('.records-item').filter({ hasText: 'Ada' })).toContainText('1 varyant');

  await page.getByLabel('Görünen 2 oyunu seç').check();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Seçilenleri PGN indir' }).click()
  ]);
  expect(download.suggestedFilename()).toBe('veyra-secili-oyunlar.pgn');

  await page.getByRole('button', { name: /Galibiyetler/ }).click();
  await expect(page.locator('.records-item')).toHaveCount(1);
  await expect(page.locator('.records-item')).toContainText('Ada');
  await page.getByRole('button', { name: 'Antrenman için analiz et' }).click();
  await expect(page.getByRole('heading', { name: 'Veyra Game Review 2.0.' })).toBeVisible();
  await expect(page.locator('#review-pgn')).toHaveValue(annotated);
});

test('IndexedDB archive repository retains more than one thousand games', async ({ page }) => {
  await page.goto('/#/records');
  const result = await page.evaluate(async () => {
    const { createArchiveRepository } = await import('/src/archiveDatabase.mjs');
    const repository = createArchiveRepository({
      indexedDBFactory: window.indexedDB,
      storage: window.localStorage,
      key: 'checkmate-arena-archive-v1'
    });
    const entries = Array.from({ length: 1205 }, (_, index) => {
      const fullmove = index + 1;
      const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 ' + fullmove;
      return {
        id: fullmove,
        pgn: '[Event "Bulk ' + fullmove + '"]\n[SetUp "1"]\n[FEN "' + fen + '"]\n[Result "*"]\n\n' + fullmove + '. e4 *',
        result: 'Devam ediyor',
        date: '01.01.2027',
        moves: 1
      };
    });
    const saved = await repository.save(entries);
    const loaded = await repository.load();
    return { saved: saved.entries.length, count: loaded.entries.length, mode: loaded.mode, truncated: saved.truncated };
  });
  expect(result.mode).toBe('indexedDB');
  expect(result.saved).toBe(1205);
  expect(result.count).toBe(1205);
  expect(result.truncated).toBe(false);
});
