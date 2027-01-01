import { test, expect } from '@playwright/test';

test('Veyra app shell and play route remain available after first load while offline', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'VEYRA CHESS ana menüsü' })).toBeVisible();

  await page.goto('/#/play');
  await expect(page.getByRole('navigation', { name: 'VEYRA CHESS ana menüsü' })).toBeVisible();

  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('Service Worker is unavailable');
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  await context.setOffline(true);
  await page.goto('/#/play');
  await expect(page.getByRole('navigation', { name: 'VEYRA CHESS ana menüsü' })).toBeVisible();
  await expect(page.locator('#root')).not.toBeEmpty();
});
