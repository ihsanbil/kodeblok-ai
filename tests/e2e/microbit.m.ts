/* micro:bit on a phone: Connect and Download .hex are reachable by tap, no sideways scroll. */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';

test('phone: micro:bit Connect and Download .hex show on the board view', async ({ page }) => {
  const errors = await boot(page);
  await page.locator('.bnav button[data-v="board"]').click();
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  await expect(page.locator('#connectBtn')).toBeVisible();
  await expect(page.locator('#connectBtn')).toBeEnabled();
  await expect(page.locator('#hexBtn')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
});
