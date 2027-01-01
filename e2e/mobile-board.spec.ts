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
      const recordLongTask = (entry: PerformanceEntry) => {
        const attribution = Array.from(((entry as any).attribution ?? []) as Array<any>).map((item: any) => ({
          containerType: item.containerType ?? null,
          containerName: item.containerName ?? null,
          containerId: item.containerId ?? null,
        }));
        (window as any).__veyraLongTasks.push({
          duration: Math.round(entry.duration * 100) / 100,
          startTime: Math.round(entry.startTime * 100) / 100,
          name: entry.name,
          attribution,
        });
      };
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) recordLongTask(entry);
      });
      (window as any).__veyraLongTaskObserver = observer;
      (window as any).__veyraFlushLongTasks = () => {
        for (const entry of observer.takeRecords()) recordLongTask(entry);
      };
      observer.observe({ type: 'longtask', buffered: true });
    } catch { /* Long Task API is optional on some mobile engines. */ }
  });
  try {
    // beforeEach visits Analysis Studio; clear that page so this budget measures only the live-board startup.
    await page.goto('about:blank');
    await page.setViewportSize({ width: 390, height: 844 });
    const started = Date.now();
    await page.goto('/#/play');
    await expect(page.locator('.board')).toBeVisible();
    await expect(page.locator('.square[aria-label^="e2"] .piece')).toBeVisible();
    const readyMs = Date.now() - started;
    expect(readyMs, 'mobile board should become interactive within 6 seconds on a 4x-throttled CI device').toBeLessThan(6000);

    // Measure the board's actual input-to-commit latency, not Playwright's
    // touch-action scheduling/automation overhead. Real touch gestures are
    // covered independently by the CDP drag and tap tests above.
    const moveMs = await page.evaluate(async () => {
      const board = document.querySelector('.board');
      const from = document.querySelector('.square[aria-label^="e2"]') as HTMLButtonElement | null;
      const to = document.querySelector('.square[aria-label^="e4"]') as HTMLButtonElement | null;
      if (!board || !from || !to) throw new Error('Live board squares are missing');
      const startedAt = performance.now();
      const committed = new Promise<number>((resolve, reject) => {
        const observer = new MutationObserver(() => {
          if (to.querySelector('.piece')) {
            observer.disconnect();
            resolve(performance.now() - startedAt);
          }
        });
        observer.observe(board, { childList: true, subtree: true });
        window.setTimeout(() => {
          observer.disconnect();
          reject(new Error('Board did not commit the move within 5 seconds'));
        }, 5000);
      });
      from.click();
      // Let React commit the source-square selection before dispatching the
      // destination click; two programmatic clicks in one JS task can batch.
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      to.click();
      return committed;
    });
    expect(moveMs, 'board input-to-render latency should stay below 900ms on a 4x-throttled CI device').toBeLessThan(900);

    const metrics = await page.evaluate(() => ({
      longTasks: window.__veyraBoardRuntime?.longTasks ?? [],
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      boardWidth: document.querySelector('.board')?.getBoundingClientRect().width ?? 0,
    }));
    expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth + 1);
    const taskDiagnostics = await page.evaluate(() => {
      (window as any).__veyraFlushLongTasks?.();
      return (window as any).__veyraLongTasks ?? [];
    });
    console.log('Mobile long-task diagnostic probe:', JSON.stringify(taskDiagnostics));
    expect(taskDiagnostics.length, 'the mobile performance probe should capture long-task entries').toBeGreaterThan(0);
    expect(taskDiagnostics.every((entry: any) => entry && typeof entry === 'object' && Number.isFinite(entry.duration) && Number.isFinite(entry.startTime) && typeof entry.name === 'string'),
      'long-task samples should include duration, start time and entry name').toBeTruthy();
    expect(metrics.boardWidth).toBeGreaterThan(250);
    const overBudgetLongTasks = taskDiagnostics.filter((entry: any) => entry.duration > 250).length;
    expect(overBudgetLongTasks,
      'the initial board experience should not contain repeated >250ms main-thread stalls').toBeLessThanOrEqual(2);
    console.log('Mobile performance sample:', JSON.stringify({ readyMs, moveMs, ...metrics, longTaskDiagnostics: taskDiagnostics }));
  } finally {
    await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await session.detach();
  }
});


test('rapid consecutive mobile moves keep square input responsive', async ({ page }) => {
  await page.goto('/#/play');
  const line = [['e2','e4'],['e7','e5'],['g1','f3'],['b8','c6'],['f1','b5']];
  for (const [from,to] of line) {
    await page.locator(`.square[aria-label^="${from}"]`).tap();
    await page.locator(`.square[aria-label^="${to}"]`).tap();
  }
  await expect(page.locator('.square[aria-label="e4 beyaz p"] .piece')).toBeVisible();
  await expect(page.locator('.square[aria-label="e5 siyah p"] .piece')).toBeVisible();
  await expect(page.locator('.square[aria-label="f3 beyaz n"] .piece')).toBeVisible();
  await expect(page.locator('.square[aria-label="c6 siyah n"] .piece')).toBeVisible();
  await expect(page.locator('.square[aria-label="b5 beyaz b"] .piece')).toBeVisible();
  await expect(page.locator('.moves-list tr')).toHaveCount(3);
});

test('board rotation and viewport resizing preserve square geometry', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/play');
  const board = page.locator('.board');
  await expect(board).toBeVisible();
  await expect(board.locator('.square')).toHaveCount(64);
  await page.getByRole('button', { name: /Tahtayı çevir/i }).click();
  await expect(board.locator('.square').first()).toHaveAttribute('aria-label', /^h1/);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await board.boundingBox())?.width ?? 0).toBeGreaterThan(250);
  await page.setViewportSize({ width: 390, height: 844 });
  const box = await board.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
});

test('all live board palettes retain distinguishable squares and outlined pieces', async ({ page }) => {
  await page.goto('/#/play');
  const themes = ['forest','classic','blue','walnut','marble','royal','dusk'];
  for (const theme of themes) {
    await page.locator('#board-theme').selectOption(theme);
    const appearance = await page.locator('.board').evaluate(board => {
      const light = getComputedStyle(board.querySelector('.square.light')!);
      const dark = getComputedStyle(board.querySelector('.square.dark')!);
      const whitePiece = getComputedStyle(board.querySelector('.white-piece')!);
      const blackPiece = getComputedStyle(board.querySelector('.black-piece')!);
      return {
        light: light.backgroundColor,
        dark: dark.backgroundColor,
        whiteStroke: whitePiece.webkitTextStrokeColor,
        blackStroke: blackPiece.webkitTextStrokeColor,
      };
    });
    expect(appearance.light, theme + ' light squares should be painted').not.toBe(appearance.dark);
    expect(appearance.whiteStroke, theme + ' white pieces need an outline').not.toBe('rgba(0, 0, 0, 0)');
    expect(appearance.blackStroke, theme + ' black pieces need an outline').not.toBe('rgba(0, 0, 0, 0)');
  }
});

test('long imported games keep the board usable and move list paint-contained', async ({ page }) => {
  const { Chess } = await import('chess.js');
  const game = new Chess();
  let seed = 0x51a7;
  for (let ply = 0; ply < 160 && !game.isGameOver(); ply += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const legal = game.moves();
    if (!legal.length) break;
    game.move(legal[seed % legal.length]);
  }
  expect(game.history().length).toBeGreaterThan(60);
  await page.goto('/#/play');
  await page.getByRole('button', { name: /PGN içe aktar/i }).click();
  await page.locator('#pgn-input').fill(game.pgn());
  await page.getByRole('button', { name: /Oyunu yükle/i }).click();
  await expect(page.locator('.board .square')).toHaveCount(64);
  await expect(page.locator('.moves-list tr').first()).toBeVisible();
  const rows = await page.locator('.moves-list tr').count();
  expect(rows).toBeGreaterThan(30);
  const containment = await page.locator('.moves-list tr').first().evaluate(row => getComputedStyle(row).contentVisibility);
  expect(containment).toBe('auto');
});


test('repeated long-game imports do not cause unbounded browser heap growth', async ({ page, context }) => {
  // Eight complete PGN imports exercise React state replacement and browser
  // retention; this is intentionally slower than the interaction smoke tests.
  test.setTimeout(90_000);
  const { Chess } = await import('chess.js');
  const game = new Chess();
  let seed = 0x73b9;
  for (let ply = 0; ply < 150 && !game.isGameOver(); ply += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const legal = game.moves();
    if (!legal.length) break;
    game.move(legal[seed % legal.length]);
  }
  expect(game.history().length).toBeGreaterThan(60);

  await page.goto('/#/play');
  const session = await context.newCDPSession(page);
  const heap = async () => {
    await session.send('HeapProfiler.collectGarbage');
    const usage = await session.send('Runtime.getHeapUsage');
    return usage.usedSize as number;
  };
  try {
    const before = await heap();
    // Replacing an already imported game opens the app's confirmation dialog.
    // Accept it so the next iteration can continue exercising the import flow.
    page.on('dialog', async dialog => {
      if (dialog.type() === 'confirm') await dialog.accept();
      else await dialog.dismiss();
    });
    for (let iteration = 0; iteration < 8; iteration += 1) {
      await page.getByRole('button', { name: /PGN içe aktar/i }).click();
      await expect(page.locator('#pgn-input')).toBeVisible();
      await page.locator('#pgn-input').fill(game.pgn());
      await page.getByRole('button', { name: /Oyunu yükle/i }).click();
      await expect(page.locator('.board .square')).toHaveCount(64);
      await expect(page.locator('.moves-list tr').first()).toBeVisible();
    }
    const after = await heap();
    const retainedGrowth = after - before;
    // Allow normal React/Vite/browser caches, but catch retained game trees,
    // duplicate listeners and per-import allocations that grow without bound.
    expect(retainedGrowth, 'eight long-game imports should not retain more than 20 MiB after forced GC')
      .toBeLessThan(20 * 1024 * 1024);
    expect(await page.locator('.board .square').count()).toBe(64);
    console.log('Long-game retained heap sample:', JSON.stringify({
      beforeBytes: before,
      afterBytes: after,
      retainedGrowthBytes: retainedGrowth,
      importedPlies: game.history().length,
      imports: 8,
    }));
  } finally {
    // A timed-out/closed page also closes its CDP session; don't mask the
    // original assertion or timeout with a secondary detach exception.
    await session.detach().catch(() => undefined);
  }
});
