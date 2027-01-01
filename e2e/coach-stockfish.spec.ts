import { test, expect } from '@playwright/test';

test('Veyra Coach starts Stockfish Dev with verified NNUE in an isolated browser and completes a search', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/#/coach');
  await expect(page.getByRole('heading', { name: /Daha iyi düşün/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => crossOriginIsolated)).toBe(true);
  const engineStatus = page.getByTestId('coach-engine-status');
  const notice = page.locator('p[role="status"]');
  await page.getByRole('button', { name: /Stockfish ile analiz et/ }).click();
  await expect(engineStatus).toContainText('Stockfish Dev dev-20261121-1c6f497a UCI ve NNUE hazır', { timeout: 150_000 });
  await expect(notice).toContainText('Analiz tamamlandı.', { timeout: 30_000 });
  await expect(page.getByText(/Derinlik \d+ ·/).first()).toBeVisible();
});

test('Veyra Coach can cancel Dev startup while the real NNUE request is pending', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route('**/api/stockfish-nnue/nn-bddd9d57eb87.nnue', async route => {
    // Hold the genuine same-origin NNUE request so the test can cancel the Worker deterministically.
    await new Promise(resolve => setTimeout(resolve, 5_000));
    try { await route.continue(); } catch { /* The Worker may have been terminated by the cancel action. */ }
  });
  await page.goto('/#/coach');
  await expect.poll(() => page.evaluate(() => crossOriginIsolated)).toBe(true);
  const notice = page.locator('p[role="status"]');
  const nnueRequest = page.waitForRequest(
    request => request.url().includes('/api/stockfish-nnue/nn-bddd9d57eb87.nnue'),
    { timeout: 60_000 },
  );
  await page.getByRole('button', { name: /Stockfish ile analiz et/ }).click();
  await nnueRequest;
  const stopButton = page.getByRole('button', { name: 'Analizi durdur' });
  await expect(stopButton).toBeVisible();
  await stopButton.click();
  await expect(notice).toHaveText('Analiz durduruldu.');
  await page.waitForTimeout(1_000);
  await expect(notice).toHaveText('Analiz durduruldu.');
});

test.describe('Stockfish Dev fallback', () => {
  test.use({ serviceWorkers: 'block' });

  test('falls back to Stockfish 19 Lite when the Dev module cannot load and completes analysis', async ({ page }) => {
    test.setTimeout(120_000);
    await page.route('**/stockfish/sf_dev.js', route => route.fulfill({
      status: 503,
      contentType: 'text/javascript',
      body: '/* simulated Stockfish Dev module outage */',
    }));

    await page.goto('/#/coach');
    await expect(page.getByRole('heading', { name: /Daha iyi düşün/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => crossOriginIsolated)).toBe(true);

    const engineStatus = page.getByTestId('coach-engine-status');
    const notice = page.locator('p[role="status"]');
    await page.getByRole('button', { name: /Stockfish ile analiz et/ }).click();

    await expect(engineStatus).toContainText('Lite Tek İş Parçacığı başlatıldı. Otomatik yedek.', { timeout: 30_000 });
    await expect(notice).toContainText('Analiz tamamlandı.', { timeout: 60_000 });
    await expect(page.getByText(/Derinlik \\d+ ·/).first()).toBeVisible();
  });
});

test('Vite NNUE proxy exposes only the pinned same-origin network with isolation headers', async ({ page, request }) => {
  const response = await request.head('/api/stockfish-nnue/nn-bddd9d57eb87.nnue', { timeout: 30_000 });
  expect(response.ok()).toBeTruthy();
  expect(response.headers()['content-type']).toContain('application/octet-stream');
  expect(response.headers()['content-length']).toBe('138360528');
  expect(response.headers()['cross-origin-resource-policy']).toBe('same-origin');
  expect(response.headers()['cross-origin-embedder-policy']).toBe('require-corp');
  const blocked = await request.get('/api/stockfish-nnue/not-the-pinned-model.nnue');
  expect(blocked.status()).toBe(404);
});
