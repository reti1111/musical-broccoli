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

test('production archive loads and saves more than one thousand games through IndexedDB', async ({ page }) => {
  const { Chess } = await import('chess.js');
  const entries = [];
  for (let index = 0; index < 1205; index += 1) {
    const game = new Chess();
    let seed = (0x73b9 + Math.imul(index + 1, 0x9e3779b1)) >>> 0;
    for (let ply = 0; ply < 16 && !game.isGameOver(); ply += 1) {
      const legal = game.moves();
      if (!legal.length) break;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      game.move(legal[seed % legal.length]);
    }
    game.setHeader('Event', 'Bulk archive ' + index);
    entries.push({
      id: index + 1,
      pgn: game.pgn(),
      result: game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : '*',
      date: '01.01.2027',
      moves: game.history().length,
    });
  }

  // Seed the same IndexedDB schema used by the application before its scripts run.
  // This avoids importing a Vite-only /src path and exercises the production UI.
  await page.goto('/manifest.webmanifest');
  await page.evaluate(async rows => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('veyra-chess-archive-v1', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('games')) {
          const games = db.createObjectStore('games', { keyPath: 'id' });
          games.createIndex('date', 'date', { unique: false });
          games.createIndex('provider', 'provider', { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = database.transaction(['games', 'meta'], 'readwrite');
    const store = transaction.objectStore('games');
    for (const row of rows) store.put(row);
    transaction.objectStore('meta').put({
      key: 'legacy-localstorage-migrated',
      value: true,
      migratedCount: 0,
      migratedAt: new Date().toISOString(),
    });
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    database.close();
  }, entries);

  await page.goto('/#/records');
  await expect(page.locator('.records-metrics > div').first().locator('b')).toHaveText('1205');
  await expect(page.locator('.study-version')).toContainText('IndexedDB');

  // Complete Fool's Mate to exercise the real application save path above the
  // former 1,000-game localStorage fallback limit.
  await page.goto('/#/play');
  await expect(page.locator('.board')).toBeVisible();
  for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) {
    await page.locator(`.square[aria-label^="${from}"]`).click();
    await page.locator(`.square[aria-label^="${to}"]`).click();
  }
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(async () => page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('veyra-chess-archive-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const count = await new Promise<number>((resolve, reject) => {
      const transaction = database.transaction('games', 'readonly');
      const request = transaction.objectStore('games').count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return count;
  })).toBe(1206);

  await page.goto('/#/records');
  await expect(page.locator('.records-metrics > div').first().locator('b')).toHaveText('1206');
});
