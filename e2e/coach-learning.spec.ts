import { test, expect } from '@playwright/test';

test('Veyra Coach adapts its study plan to repeated Game Review signals without overclaiming', async ({ page }) => {
  await page.addInitScript(() => {
    const date = new Date().toISOString();
    const mistakes = [1, 2, 3].map((ply) => ({
      ply, san: 'Nf3', bestSan: 'Nxe5', loss: 120, phase: 'opening',
      category: 'missed-capture', date,
    }));
    localStorage.setItem('veyra:review-mistake-insights:v1', JSON.stringify([
      { key: 'coach-learning-fixture', date, mistakes },
    ]));
  });
  await page.goto('/#/coach');
  await expect(page.getByRole('heading', { name: 'Tekrarlanan çalışma sinyalleri' })).toBeVisible();
  await expect(page.getByText('Alış-veriş hesabını derinleştir')).toBeVisible();
  await expect(page.getByText(/Kişisel plan · 3\/3 kayıtlı hata sinyali/)).toBeVisible();
  await expect(page.getByText(/tek başına düşünme hatasının nedenini kanıtlamaz/i)).toBeVisible();
  await page.getByRole('button', { name: 'Hata hafızamı koça sor' }).click();
  await page.getByRole('button', { name: 'Gönder' }).click();
  await expect(page.getByText(/Kişisel hata hafızası:/)).toBeVisible();
  await expect(page.getByText(/psikolojik nedenini göstermez/)).toBeVisible();
});

test('Veyra Coach keeps a general plan when the saved sample is too small', async ({ page }) => {
  await page.addInitScript(() => {
    const date = new Date().toISOString();
    localStorage.setItem('veyra:review-mistake-insights:v1', JSON.stringify([
      { key: 'coach-learning-small-sample', date, mistakes: [{
        ply: 8, san: 'Nf3', bestSan: 'Nxe5', loss: 120, phase: 'opening',
        category: 'missed-capture', date,
      }] },
    ]));
  });
  await page.goto('/#/coach');
  await expect(page.getByText(/kişisel veri henüz güçlü bir odak seçmek için yetersiz/i)).toBeVisible();
  await expect(page.getByText(/Erken sinyal: Kaçan taş alma fırsatları/)).toBeVisible();
});
