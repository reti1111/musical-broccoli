import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/#/analysis');
  await expect(page.getByRole('heading', { name: /Konumunu incele/i })).toBeVisible();
  await expect(page.getByRole('grid', { name: 'Analiz tahtası' })).toBeVisible();
});

test('mobile board supports tap-to-move and stays inside portrait viewport', async ({ page }) => {
  await page.locator('.analysis-square[aria-label^="e2"]').tap();
  await page.locator('.analysis-square[aria-label^="e4"]').tap();
  await expect(page.locator('.analysis-square[aria-label="e4 w p"]')).toBeVisible();
  const board = page.getByRole('grid', { name: 'Analiz tahtası' });
  const box = await board.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(412);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
});

test('mobile touch drag moves a piece to the destination square', async ({ page, context }) => {
  const from = page.locator('.analysis-square[aria-label^="c2"] .analysis-piece');
  const to = page.locator('.analysis-square[aria-label^="c4"]');
  // CDP touch coordinates are viewport-relative. Scroll the board into view
  // before reading bounding boxes so the gesture cannot start off-screen.
  await from.scrollIntoViewIfNeeded();
  const fromBox = await from.boundingBox();
  const toBox = await to.boundingBox();
  expect(fromBox).not.toBeNull();
  expect(toBox).not.toBeNull();

  const session = await context.newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: fromBox!.x + fromBox!.width / 2, y: fromBox!.y + fromBox!.height / 2, id: 1 }],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: toBox!.x + toBox!.width / 2, y: toBox!.y + toBox!.height / 2, id: 1 }],
  });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('.analysis-square[aria-label="c4 w p"]')).toBeVisible();
  await session.detach();
});


test('live game board supports mobile touch drag-and-drop', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/play');
  const from = page.locator('.square[aria-label^="e2"] .piece');
  const to = page.locator('.square[aria-label^="e4"]');
  await from.scrollIntoViewIfNeeded();
  const fromBox = await from.boundingBox();
  const toBox = await to.boundingBox();
  expect(fromBox).not.toBeNull();
  expect(toBox).not.toBeNull();
  const session = await context.newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: fromBox!.x + fromBox!.width / 2, y: fromBox!.y + fromBox!.height / 2, id: 2 }],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: toBox!.x + toBox!.width / 2, y: toBox!.y + toBox!.height / 2, id: 2 }],
  });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('.square[aria-label^="e4"] .piece')).toBeVisible();
  await session.detach();
});


test('local game displays move feedback after a legal move', async ({ page }) => {
  await page.goto('/#/play');
  await page.locator('.square[aria-label^="e2"]').click();
  await page.locator('.square[aria-label^="e4"]').click();
  await expect(page.locator('.board-feedback-toast')).toBeVisible();
});

test('training hub reveals daily puzzle hints progressively', async ({ page }) => {
  await page.goto('/#/training');
  await expect(page.getByRole('heading', { name: /Eğitim/i })).toBeVisible();
  const hint = page.getByRole('button', { name: /İpucu al/i });
  await expect(hint).toBeVisible();
  await hint.click();
  await expect(page.locator('.daily-puzzle-board .hint-from')).toHaveCount(1);
  await page.getByRole('button', { name: /Hedefi göster/i }).click();
  await expect(page.locator('.daily-puzzle-board .hint-to')).toHaveCount(1);
});


test('mobile live board stays responsive under 4x CPU throttling', async ({ page, context }) => {
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => {
    (window as any).__veyraLongTasks = [];
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          (window as any).__veyraLongTasks.push(entry.duration);
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch { /* Long Task API is optional on some mobile engines. */ }
  });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const started = Date.now();
    await page.goto('/#/play');
    await expect(page.locator('.board')).toBeVisible();
    await expect(page.locator('.square[aria-label^="e2"] .piece')).toBeVisible();
    const readyMs = Date.now() - started;
    expect(readyMs, 'mobile board should become interactive within 6 seconds on a 4x-throttled CI device').toBeLessThan(6000);

    const moveStarted = Date.now();
    await page.locator('.square[aria-label^="e2"]').tap();
    await page.locator('.square[aria-label^="e4"]').tap();
    await expect(page.locator('.square[aria-label^="e4"] .piece')).toBeVisible();
    const moveMs = Date.now() - moveStarted;
    expect(moveMs, 'a tap-to-move interaction should complete within 900ms on a 4x-throttled CI device').toBeLessThan(900);

    const metrics = await page.evaluate(() => ({
      longTasks: (window as any).__veyraLongTasks as number[],
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      boardWidth: document.querySelector('.board')?.getBoundingClientRect().width ?? 0,
    }));
    expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth + 1);
    expect(metrics.boardWidth).toBeGreaterThan(250);
    expect(metrics.longTasks.filter((duration) => duration > 250).length,
      'the initial board experience should not contain repeated >250ms main-thread stalls').toBeLessThanOrEqual(2);
    console.log('Mobile performance sample:', JSON.stringify({ readyMs, moveMs, ...metrics }));
  } finally {
    await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await session.detach();
  }
});
