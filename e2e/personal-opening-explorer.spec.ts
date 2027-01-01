import { test, expect } from '@playwright/test';

test('personal opening explorer analyzes local PGNs and opens a saved opening on the analysis board', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('checkmate-arena-archive-v1', JSON.stringify([
      {
        id: 701,
        pgn: '[Event "Veyra E2E"]\\n[Opening "Italian Game"]\\n[ECO "C50"]\\n[Result "1-0"]\\n\\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0',
        result: 'Beyaz kazandı',
        date: '01.01.2027',
        moves: 6,
        outcome: 'win',
        mode: 'computer',
        color: 'w'
      },
      {
        id: 702,
        pgn: '[Event "Veyra E2E"]\\n[Opening "Italian Game"]\\n[ECO "C50"]\\n[Result "0-1"]\\n\\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 0-1',
        result: 'Kaybettin',
        date: '02.01.2027',
        moves: 6,
        outcome: 'loss',
        mode: 'computer',
        color: 'w'
      }
    ]));
  });

  await page.goto('/#/analysis');
  await expect(page.getByRole('heading', { name: 'Kişisel Açılış Gezgini' })).toBeVisible();
  await expect(page.locator('.personal-opening-metrics')).toContainText('2');
  await page.getByRole('button', { name: /Italian Game/ }).click();
  await expect(page.locator('.personal-opening-detail')).toContainText('1 Galibiyet');
  await expect(page.locator('.personal-opening-detail')).toContainText('1 Mağlubiyet');
  await page.getByRole('button', { name: 'Bu açılışı tahtada çalış' }).click();
  await expect(page.locator('.analysis-turn-label')).toContainText('BEYAZ OYNAR');
});
