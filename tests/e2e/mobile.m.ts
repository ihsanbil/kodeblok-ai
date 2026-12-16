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

test('the paint editor fits a phone and draws with a finger', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => localStorage.setItem('kb3-seen', '1'));
  await page.goto('./');
  await page.waitForFunction(() => 'KB' in window);
  await page.click('[data-tab=cost]');
  await expect(page.locator('#paint')).toBeVisible();
  const vw = page.viewportSize()?.width ?? 0;
  for (const sel of ['#costAdd', '#pUndo', '#pFlipH', '#pZin', '.ptools button', '#cTiles .csel']) {
    for (const b of await page
      .locator(sel)
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))) {
      expect(b.width, sel).toBeGreaterThanOrEqual(40);
      expect(b.height, sel).toBeGreaterThanOrEqual(40);
      expect(b.right, sel).toBeLessThanOrEqual(vw);
    }
  }
  const board = await page.locator('#pOver').boundingBox();
  if (!board) throw new Error('no drawing area');
  expect(board.x + board.width).toBeLessThanOrEqual(vw);
  await page.touchscreen.tap(board.x + board.width * 0.04, board.y + board.height * 0.04); /* picture point 13,13 */
  const alpha = await page.evaluate(
    () =>
      (document.getElementById('pCan') as HTMLCanvasElement).getContext('2d')?.getImageData(13, 13, 1, 1).data[3] ?? 0
  );
  expect(alpha).toBeGreaterThan(0);
  await expect(page.locator('#pUndo')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('full screen on a phone keeps Run and Stop and leads back out', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kb3-seen', '1'));
  await page.goto('./');
  await page.waitForFunction(() => 'KB' in window);
  await page.click('.bnav button[data-v=stage]');
  await page.click('#presentBtn');
  await expect(page.locator('#rightPane .stagehead #flagBtn')).toBeVisible();
  await expect(page.locator('#rightPane .stagehead #stopBtn')).toBeVisible();
  await page.click('#presentBtn');
  await expect(page.locator('body')).not.toHaveClass(/present/);
});
