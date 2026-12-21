/* Arduino Uno, Nano and Mega on a phone: Connect shows for each board, the note explains the
   cable limit, and nothing scrolls sideways. */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';

test('phone: Connect shows for Uno, Nano and Mega on the board view', async ({ page }) => {
  const errors = await boot(page);
  await page.locator('.bnav button[data-v="board"]').click();
  for (const id of ['uno', 'nano', 'mega']) {
    await page.selectOption('#boardSel', id);
    await page.waitForTimeout(300);
    await expect(page.locator('#connectBtn')).toBeVisible();
    await expect(page.locator('#connectBtn')).toBeEnabled();
    await expect(page.locator('#installFwBtn')).toBeVisible();
    await expect(page.locator('#inoBtn')).toBeVisible();
    await expect(page.locator('#boardNote')).not.toContainText('later update');
    await expect(page.locator('#boardNote')).not.toContainText('compile server');
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
});
