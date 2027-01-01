import { test, expect } from '@playwright/test';

test('Lichess live board reopens its persisted game after the NDJSON stream closes', async ({ page }) => {
  test.setTimeout(30_000);
  let streamRequests = 0;
  await page.addInitScript(() => {
    sessionStorage.setItem('checkmate-arena-lichess-session-token-v1', 'test-board-api-token');
    localStorage.setItem('veyra-lichess-live-game-id', 'reconnect-fixture');
  });
  await page.route('https://lichess.org/api/account', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ id: 'tester', username: 'Tester' }),
  }));
  await page.route('https://lichess.org/api/board/game/stream/reconnect-fixture', async route => {
    streamRequests += 1;
    const event = {
      type: 'gameFull',
      id: 'reconnect-fixture',
      white: { id: 'tester', name: 'Tester' },
      black: { id: 'opponent', name: 'Opponent' },
      initialFen: 'startpos',
      rated: false,
      state: { moves: '', status: 'started', wtime: 300000, btime: 300000, winc: 0, binc: 0 },
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: JSON.stringify(event) + '\n',
    });
  });
  await page.goto('/#/online');
  await expect(page.getByText('reconnect-fixture')).toBeVisible();
  await expect.poll(() => streamRequests, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
});
