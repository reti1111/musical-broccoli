import { test, expect, type BrowserContext } from '@playwright/test';

const whiteId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const blackId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const gameId = '20000000-0000-4000-8000-000000000010';
const initialFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const afterBothMovesFen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

function activeGame(whiteClock = 300_000, blackClock = 300_000) {
  return {
    id: gameId,
    white_player_id: whiteId,
    black_player_id: blackId,
    status: 'in_progress',
    current_fen: initialFen,
    pgn: '*',
    result: null,
    termination: null,
    draw_offer_by: null,
    rated: false,
    time_control_seconds: 300,
    increment_seconds: 0,
    white_clock_ms: whiteClock,
    black_clock_ms: blackClock,
    started_at: new Date().toISOString(),
    last_move_at: new Date().toISOString(),
  };
}

async function seedGuest(context: BrowserContext, userId: string, clockOffsetMs: number) {
  await context.addInitScript(({ id, offset }) => {
    const nativeNow = Date.now.bind(Date);
    Date.now = () => nativeNow() + offset;
    const now = Math.floor(Date.now() / 1000);
    localStorage.setItem('sb-rksfgxgrmcwsulkmmnmk-auth-token', JSON.stringify({
      access_token: 'clock-test-access-token',
      refresh_token: 'clock-test-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      user: {
        id, aud: 'authenticated', role: 'authenticated', is_anonymous: true,
        app_metadata: { provider: 'anonymous', providers: ['anonymous'] },
        user_metadata: { username: 'ClockGuest', display_name: 'ClockGuest', is_guest: true },
        created_at: new Date().toISOString(),
      },
    }));
  }, { id: userId, offset: clockOffsetMs });
}

async function mockLiveGame(context: BrowserContext, userId: string, game: () => ReturnType<typeof activeGame>) {
  await context.route('**/rest/v1/profiles?**', async route => {
    const url = new URL(route.request().url());
    const id = (url.searchParams.get('id') ?? '').replace('eq.', '') || userId;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{
        id, username: 'ClockGuest', display_name: id === userId ? 'Sen' : 'Rakip',
        rating_bullet: 1200, rating_blitz: 1200, rating_rapid: 1200, rating_classical: 1200,
      }]),
    });
  });
  await context.route('**/rest/v1/games?**', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([game()]) });
  });
}

test('two independent clients measure RTT and correct opposite device-clock drift', async ({ browser }) => {
  const whiteContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const blackContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    await seedGuest(whiteContext, whiteId, 120_000);
    await seedGuest(blackContext, blackId, -90_000);
    await mockLiveGame(whiteContext, whiteId, () => activeGame());
    await mockLiveGame(blackContext, blackId, () => activeGame());

    for (const context of [whiteContext, blackContext]) {
      await context.route('**/functions/v1/veyra-game-api', async route => {
        const body = route.request().postDataJSON() as { action?: string };
        if (body.action === 'clock_sync') {
          const serverNow = Date.now();
          await new Promise(resolve => setTimeout(resolve, 70));
          await route.fulfill({
            status: 200, contentType: 'application/json',
            body: JSON.stringify({ server_now_ms: serverNow, server_time: new Date(serverNow).toISOString() }),
          });
          return;
        }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
      });
    }

    const whitePage = await whiteContext.newPage();
    const blackPage = await blackContext.newPage();
    await Promise.all([whitePage.goto('/#/online'), blackPage.goto('/#/online')]);
    await Promise.all([
      expect(whitePage.locator('.online-board')).toBeVisible(),
      expect(blackPage.locator('.online-board')).toBeVisible(),
      expect(whitePage.getByTestId('online-connection-health')).toContainText('Bağlı', { timeout: 10_000 }),
      expect(blackPage.getByTestId('online-connection-health')).toContainText('Bağlı', { timeout: 10_000 }),
    ]);

    const whiteOffsetText = await whitePage.getByTestId('clock-offset').textContent();
    const blackOffsetText = await blackPage.getByTestId('clock-offset').textContent();
    const whiteOffset = Number(whiteOffsetText?.match(/[+-]?\d+/)?.[0]);
    const blackOffset = Number(blackOffsetText?.match(/[+-]?\d+/)?.[0]);
    expect(whiteOffset).toBeLessThan(-110_000);
    expect(whiteOffset).toBeGreaterThan(-130_000);
    expect(blackOffset).toBeGreaterThan(80_000);
    expect(blackOffset).toBeLessThan(100_000);

    await whitePage.getByTestId('focus-mode-toggle').click();
    await expect(whitePage.locator('.online-content')).toHaveClass(/online-focus-mode/);
    await expect(whitePage.locator('.online-header')).toBeHidden();
    await expect(whitePage.locator('.online-board')).toBeVisible();
    await expect(whitePage.getByRole('button', { name: 'Beraberlik teklif et' })).toBeVisible();
    await expect(whitePage.getByRole('button', { name: 'Maçı terk et' })).toBeVisible();
    await whitePage.getByTestId('focus-mode-toggle').click();
    await expect(whitePage.locator('.online-content')).not.toHaveClass(/online-focus-mode/);

    await whitePage.getByTestId('fullscreen-toggle').click();
    await expect.poll(() => whitePage.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    await whitePage.evaluate(() => document.exitFullscreen());
    await expect.poll(() => whitePage.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  } finally {
    await whiteContext.close();
    await blackContext.close();
  }
});

test('an opponent reply arriving during a submitted move is reconciled from the server', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  let opponentReplied = false;
  let submittedMoves = 0;
  try {
    await seedGuest(context, whiteId, 0);
    await mockLiveGame(context, whiteId, () => ({
      ...activeGame(),
      current_fen: opponentReplied ? afterBothMovesFen : initialFen,
      pgn: opponentReplied ? '1. e4 e5 *' : '*',
    }));
    await context.route('**/functions/v1/veyra-game-api', async route => {
      const body = route.request().postDataJSON() as { action?: string };
      if (body.action === 'clock_sync') {
        const serverNow = Date.now();
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ server_now_ms: serverNow }) });
        return;
      }
      if (body.action === 'submit_move') {
        submittedMoves += 1;
        opponentReplied = true;
        await new Promise(resolve => setTimeout(resolve, 120));
        await route.fulfill({
          status: 409, contentType: 'application/json',
          body: JSON.stringify({ error: 'Move rejected; refresh the game state.' }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
    });

    const page = await context.newPage();
    await page.goto('/#/online');
    await expect(page.locator('.online-board')).toBeVisible();
    await page.locator('.online-square[aria-label="e2"]').click();
    await page.locator('.online-square[aria-label="e4"]').click();
    await expect.poll(() => submittedMoves).toBe(1);
    await expect(page.locator('.online-square[aria-label="e5"] .black-piece')).toBeVisible();
    await expect(page.locator('.online-game-info')).toContainText('2');
  } finally {
    await context.close();
  }
});

test('a near-zero clock asks the server to decide timeout instead of ending locally', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  let timeoutClaims = 0;
  let finished = false;
  let lastMoveAt = Date.now();
  try {
    await seedGuest(context, whiteId, 0);
    lastMoveAt = Date.now();
    await mockLiveGame(context, whiteId, () => ({
      ...activeGame(2_000, 300_000),
      status: finished ? 'completed' : 'in_progress',
      result: finished ? '0-1' : null,
      termination: finished ? 'timeout' : null,
      white_clock_ms: 2_000,
      last_move_at: new Date(lastMoveAt).toISOString(),
    }));
    await context.route('**/functions/v1/veyra-game-api', async route => {
      const body = route.request().postDataJSON() as { action?: string };
      if (body.action === 'clock_sync') {
        const serverNow = Date.now();
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ server_now_ms: serverNow }) });
        return;
      }
      if (body.action === 'claim_timeout') {
        timeoutClaims += 1;
        const remaining = 2_000 - (Date.now() - lastMoveAt);
        if (remaining > 0) {
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'active', remaining_ms: remaining }) });
        } else {
          finished = true;
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'completed', result: '0-1' }) });
        }
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
    });

    const page = await context.newPage();
    await page.goto('/#/online');
    await expect(page.locator('.online-board')).toBeVisible();
    await expect.poll(() => timeoutClaims, { timeout: 5_000 }).toBeGreaterThan(0);
    await expect(page.getByRole('heading', { name: /Siyah kazandı|Berabere/ })).toBeVisible({ timeout: 5_000 });
    expect(finished).toBe(true);
  } finally {
    await context.close();
  }
});

test('online move count and last move use the authoritative move log and survive reload', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const twoPlyGame = {
    ...activeGame(),
    current_fen: afterBothMovesFen,
    pgn: '[Event "Veyra QA"]\n[Site "Veyra"]\n[Result "*"]\n\n1. e4 e5 *',
  };
  const moveRows = [
    { ply: 1, san: 'e4' },
    { ply: 2, san: 'e5' },
  ];
  try {
    await seedGuest(context, whiteId, 0);
    await mockLiveGame(context, whiteId, () => twoPlyGame);
    await context.route('**/rest/v1/game_moves?**', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(moveRows),
      });
    });
    await context.route('**/functions/v1/veyra-game-api', async route => {
      const body = route.request().postDataJSON() as { action?: string };
      if (body.action === 'clock_sync') {
        const serverNow = Date.now();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ server_now_ms: serverNow, server_time: new Date(serverNow).toISOString() }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
    });

    const page = await context.newPage();
    await page.goto('/#/online');
    const moveInfo = page.locator('.online-game-info');
    await expect(page.locator('.online-square[aria-label="e4"] .white-piece')).toBeVisible();
    await expect(page.locator('.online-square[aria-label="e5"] .black-piece')).toBeVisible();
    await expect(moveInfo.locator('div').nth(1).locator('b')).toHaveText('2');
    await expect(moveInfo.locator('div').nth(2).locator('b')).toHaveText('e5');

    await page.reload();
    await expect(page.locator('.online-square[aria-label="e4"] .white-piece')).toBeVisible();
    await expect(page.locator('.online-square[aria-label="e5"] .black-piece')).toBeVisible();
    await expect(moveInfo.locator('div').nth(1).locator('b')).toHaveText('2');
    await expect(moveInfo.locator('div').nth(2).locator('b')).toHaveText('e5');
  } finally {
    await context.close();
  }
});

test('live Guest move history falls back to matching authoritative PGN when RLS returns no move rows', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const twoPlyGame = {
    ...activeGame(),
    current_fen: afterBothMovesFen,
    pgn: '[Event "Veyra QA"]\n[Site "Veyra"]\n[Result "*"]\n\n1. e4 e5 *',
  };
  try {
    await seedGuest(context, whiteId, 0);
    await mockLiveGame(context, whiteId, () => twoPlyGame);
    // Simulate the production symptom: the player can read the game row but
    // the RLS-filtered move-log query returns an empty array without an error.
    await context.route('**/rest/v1/game_moves?**', async route => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await context.route('**/functions/v1/veyra-game-api', async route => {
      const body = route.request().postDataJSON() as { action?: string };
      if (body.action === 'clock_sync') {
        const serverNow = Date.now();
        await route.fulfill({
          status: 200, contentType: 'application/json',
          body: JSON.stringify({ server_now_ms: serverNow, server_time: new Date(serverNow).toISOString() }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
    });

    const page = await context.newPage();
    await page.goto('/#/online');
    const moveInfo = page.locator('.online-game-info');
    await expect(page.locator('.online-square[aria-label="e4"] .white-piece')).toBeVisible();
    await expect(page.locator('.online-square[aria-label="e5"] .black-piece')).toBeVisible();
    await expect(moveInfo.locator('div').nth(1).locator('b')).toHaveText('2');
    await expect(moveInfo.locator('div').nth(2).locator('b')).toHaveText('e5');

    await page.reload();
    await expect(page.locator('.online-square[aria-label="e4"] .white-piece')).toBeVisible();
    await expect(page.locator('.online-square[aria-label="e5"] .black-piece')).toBeVisible();
    await expect(moveInfo.locator('div').nth(1).locator('b')).toHaveText('2');
    await expect(moveInfo.locator('div').nth(2).locator('b')).toHaveText('e5');
  } finally {
    await context.close();
  }
});

test('two Guests can offer and decline a draw, then resign with the result shown', async ({ browser }) => {
  const whiteContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const blackContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let game = activeGame();
  let drawOffers = 0;
  let drawResponses = 0;
  let resignations = 0;
  try {
    await seedGuest(whiteContext, whiteId, 0);
    await seedGuest(blackContext, blackId, 0);
    await mockLiveGame(whiteContext, whiteId, () => game);
    await mockLiveGame(blackContext, blackId, () => game);

    const installGameApi = async (context: BrowserContext, userId: string) => {
      await context.route('**/rest/v1/game_moves?**', async route => {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      });
      await context.route('**/functions/v1/veyra-game-api', async route => {
        const body = route.request().postDataJSON() as { action?: string; accept?: boolean };
        if (body.action === 'clock_sync') {
          const serverNow = Date.now();
          await route.fulfill({
            status: 200, contentType: 'application/json',
            body: JSON.stringify({ server_now_ms: serverNow, server_time: new Date(serverNow).toISOString() }),
          });
          return;
        }
        if (body.action === 'offer_draw') {
          drawOffers += 1;
          game = { ...game, draw_offer_by: userId };
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ offered: true }) });
          return;
        }
        if (body.action === 'respond_draw') {
          drawResponses += 1;
          game = { ...game, draw_offer_by: null };
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ updated: true, accepted: body.accept === true }) });
          return;
        }
        if (body.action === 'resign_game') {
          resignations += 1;
          game = {
            ...game, status: 'completed', result: userId === whiteId ? '0-1' : '1-0',
            termination: 'resignation',
          };
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ completed: true }) });
          return;
        }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
      });
    };
    await Promise.all([
      installGameApi(whiteContext, whiteId),
      installGameApi(blackContext, blackId),
    ]);

    const whitePage = await whiteContext.newPage();
    const blackPage = await blackContext.newPage();
    await Promise.all([whitePage.goto('/#/online'), blackPage.goto('/#/online')]);
    await expect(whitePage.locator('.online-board')).toBeVisible();
    await expect(blackPage.locator('.online-board')).toBeVisible();

    await whitePage.getByRole('button', { name: 'Beraberlik teklif et' }).click();
    await expect(whitePage.locator('.online-draw-pending')).toContainText('yanıtını bekliyor');
    expect(drawOffers).toBe(1);

    await blackPage.reload();
    await expect(blackPage.locator('.online-draw-response')).toBeVisible();
    await blackPage.getByRole('button', { name: 'Reddet' }).click();
    await expect(blackPage.getByRole('status')).toContainText('Beraberlik teklifi reddedildi');
    expect(drawResponses).toBe(1);

    blackPage.on('dialog', dialog => dialog.accept());
    await blackPage.getByRole('button', { name: 'Maçı terk et' }).click();
    await expect(blackPage.getByRole('heading', { name: 'Beyaz kazandı' })).toBeVisible();
    expect(resignations).toBe(1);
    expect(game.status).toBe('completed');
    expect(game.result).toBe('1-0');
  } finally {
    await whiteContext.close();
    await blackContext.close();
  }
});
