/* Tampilan ponsel (iPhone 13, mesin Chromium): dijalankan oleh proyek "ponsel" di playwright.config.ts */
import { test, expect } from '@playwright/test';

test('termuat tanpa error di layar ponsel, terang & gelap', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await page.waitForFunction(() => 'KB' in window);
  await expect(page.locator('.bnav')).toBeVisible();
  await page.click('#tipSkip').catch(() => {});
  await page.click('#themeBtn');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await page.click('.bnav button[data-v=stage]');
  await expect(page.locator('#stage')).toBeVisible();
  expect(errors).toEqual([]);
});
