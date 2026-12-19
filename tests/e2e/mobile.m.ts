/* Phone layout (iPhone 13, Chromium engine): run by the "phone" project in playwright.config.ts */
import { test, expect } from '@playwright/test';

test('loads without errors on a phone screen, light & dark; the board view shows the simulator', async ({ page }) => {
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
  await page.click('.bnav button[data-v=board]');
  await expect(page.locator('#simHost svg.simboard')).toBeVisible();
  await expect(page.locator('#boardSel')).toBeVisible();
  const vw = page.viewportSize()?.width ?? 0;
  const sim = await page.locator('#simHost svg').boundingBox();
  expect(sim && sim.x + sim.width).toBeLessThanOrEqual(vw);
  /* the simulator buttons are big enough to tap */
  for (const b of await page
    .locator('#simHost .simbtn')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))) {
    expect(b.width).toBeGreaterThanOrEqual(40);
    expect(b.height).toBeGreaterThanOrEqual(40);
  }
  /* Run from the phone: the program prints in the Console */
  await page.click('.bnav button[data-v=code]');
  await page.locator('.mobile-run .flagBtn').click();
  await expect(page.locator('#console .cline').first()).toHaveText('Hello, World!');
  expect(errors).toEqual([]);
});
