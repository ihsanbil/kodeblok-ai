/* Phone layout (iPhone 13, Chromium engine): run by the "phone" project in playwright.config.ts */
import { test, expect } from '@playwright/test';

test('loads without errors on a phone screen, light & dark', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await page.waitForFunction(() => 'KB' in window);
  await expect(page.locator('.bnav')).toBeVisible();
  await page.click('#tipSkip').catch(() => {});
  await page.click('#setBtn');
  await page.click('[data-look=dark]');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await page.click('.bnav button[data-v=stage]');
  await expect(page.locator('#stage')).toBeVisible();
  expect(errors).toEqual([]);
});
