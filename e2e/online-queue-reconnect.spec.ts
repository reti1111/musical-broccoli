import { test, expect } from '@playwright/test';

const userId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

test('queue reconnect coalesces overlapping heartbeats and rejoin requests', async ({ page }) => {
  let joinQueueCalls = 0;
  let heartbeatCalls = 0;
  let recoverQueue = false;

  await page.addInitScript(({ id }) => {
    const now = Math.floor(Date.now() / 1000);
    localStorage.setItem('sb-rksfgxgrmcwsulkmmnmk-auth-token', JSON.stringify({
      access_token: 'test-access-token',
      refresh_token: 'test-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      user: {
        id, aud: 'authenticated', role: 'authenticated', is_anonymous: true,
        app_metadata: { provider: 'anonymous', providers: ['anonymous'] },
        user_metadata: { username: 'QueueGuest', display_name: 'QueueGuest', is_guest: true },
        created_at: new Date().toISOString(),
      },
    }));
  }, { id: userId });

  await page.route('**/rest/v1/profiles?**', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{
      id: userId, username: 'QueueGuest', display_name: 'QueueGuest',
      rating_bullet: 1200, rating_blitz: 1200, rating_rapid: 1200, rating_classical: 1200,
    }]) });
  });
  await page.route('**/rest/v1/games?**', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.route('**/functions/v1/veyra-game-api', async route => {
    const body = route.request().postDataJSON() as { action?: string };
    if (body.action === 'join_queue') {
      joinQueueCalls += 1;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'waiting' }) });
      return;
    }
    if (body.action === 'heartbeat_queue') {
      heartbeatCalls += 1;
      if (recoverQueue) {
        await new Promise(resolve => setTimeout(resolve, 150));
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'not_waiting' }) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'waiting' }) });
      }
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok' }) });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/online');
  await expect(page.getByRole('heading', { name: 'Çevrim içi satranç' })).toBeVisible();
  await page.getByRole('button', { name: /Hızlı eşleştir/ }).click();
  await expect(page.getByText('Rakip aranıyor. Bu ekranı açık tut; eşleşme otomatik kontrol ediliyor.')).toBeVisible();
  await expect.poll(() => heartbeatCalls).toBeGreaterThan(0);
  expect(joinQueueCalls).toBe(1);

  recoverQueue = true;
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('online'));
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
  });

  await expect.poll(() => joinQueueCalls, { timeout: 5_000 }).toBe(2);
  await page.waitForTimeout(300);
  expect(heartbeatCalls).toBe(2);
  expect(joinQueueCalls).toBe(2);
});
