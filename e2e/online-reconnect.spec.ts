import { test, expect } from '@playwright/test';

const userId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const opponentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const gameId = '20000000-0000-4000-8000-000000000004';
const initialFen = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2';
const afterBlackMoveFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/6P1/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';

test('online mobile game blocks offline moves and reconciles authoritative state after reconnect', async ({ page, context }) => {
  let serverAdvanced = false;
  let moveSubmitted = false;
  let gameReads = 0;
  let submitRequests = 0;

  const activeGame = () => ({
    id: gameId,
    white_player_id: opponentId,
    black_player_id: userId,
    status: 'in_progress',
    current_fen: moveSubmitted ? afterBlackMoveFen : initialFen,
    pgn: moveSubmitted ? '1. f3 e5 2. g4 Nf6 *' : '1. f3 e5 2. g4 *',
    result: null,
    termination: null,
    draw_offer_by: serverAdvanced ? opponentId : null,
    rated: false,
    time_control_seconds: 180,
    increment_seconds: 2,
    white_clock_ms: serverAdvanced ? 171000 : 177000,
    black_clock_ms: serverAdvanced ? 172000 : 177000,
    started_at: new Date(Date.now() - 30_000).toISOString(),
    last_move_at: new Date(Date.now() - 2_000).toISOString(),
  });

  await page.addInitScript(({ id }) => {
    const now = Math.floor(Date.now() / 1000);
    localStorage.setItem('sb-rksfgxgrmcwsulkmmnmk-auth-token', JSON.stringify({
      access_token: 'test-access-token',
      refresh_token: 'test-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      user: {
        id,
        aud: 'authenticated',
        role: 'authenticated',
        is_anonymous: true,
        app_metadata: { provider: 'anonymous', providers: ['anonymous'] },
        user_metadata: { username: 'GuestTest', display_name: 'GuestTest', is_guest: true },
        created_at: new Date().toISOString(),
      },
    }));
  }, { id: userId });

  await page.route('**/rest/v1/profiles?**', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{
      id: userId, username: 'GuestTest', display_name: 'GuestTest',
      rating_bullet: 1200, rating_blitz: 1200, rating_rapid: 1200, rating_classical: 1200,
    }]) });
  });
  await page.route('**/rest/v1/games?**', async route => {
    gameReads += 1;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([activeGame()]) });
  });
  await page.route('**/functions/v1/veyra-game-api', async route => {
    const body = route.request().postDataJSON() as { action?: string };
    if (body.action === 'submit_move') {
      submitRequests += 1;
      moveSubmitted = true;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/online');
  await expect(page.getByRole('heading', { name: 'Çevrim içi satranç' })).toBeVisible();
  await expect(page.locator('.online-board')).toBeVisible();
  const g8 = page.locator('.online-square[aria-label="g8"]');
  await expect(g8).toBeEnabled();

  await context.setOffline(true);
  await expect(page.getByRole('status')).toContainText('İnternet bağlantısı kesildi');
  await expect(g8).toBeDisabled();
  await g8.dispatchEvent('click');
  await page.locator('.online-square[aria-label="e5"]').dispatchEvent('click');
  expect(submitRequests, 'offline board interactions must never submit a move').toBe(0);

  const readsBeforeReconnect = gameReads;
  serverAdvanced = true;
  await context.setOffline(false);
  await expect(page.getByText('Rakibin beraberlik teklif etti.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('status')).toContainText('güncel durumu eşitlendi');
  await expect.poll(() => gameReads).toBeGreaterThan(readsBeforeReconnect);
  await expect(g8).toBeEnabled();

  await page.locator('.online-square[aria-label="g8"]').click();
  await page.locator('.online-square[aria-label="f6"]').click();
  await expect.poll(() => submitRequests).toBe(1);
  await expect(page.locator('.online-square[aria-label="f6"] .black-piece')).toBeVisible();
});
