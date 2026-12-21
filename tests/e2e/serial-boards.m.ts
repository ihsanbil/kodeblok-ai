/* ESP8266, D1 mini, Pico and Pico W on a phone: Connect shows for each board, the note explains the
   cable limit, and nothing scrolls sideways. A phone cannot open the board over USB here. */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';

test('phone: Connect shows for ESP8266, D1 mini, Pico and Pico W on the board view', async ({ page }) => {
  const errors = await boot(page);
  await page.locator('.bnav button[data-v="board"]').click();
  for (const id of ['esp8266', 'd1mini', 'pico', 'picow']) {
    await page.selectOption('#boardSel', id);
    await page.waitForTimeout(300);
    await expect(page.locator('#connectBtn')).toBeVisible();
    await expect(page.locator('#connectBtn')).toBeEnabled();
    await expect(page.locator('#connectLbl')).toHaveText('Connect');
    await expect(page.locator('#hexBtn')).toBeHidden();
    if (['esp8266', 'd1mini', 'esp32', 'esp32s3', 'esp32c3'].includes(id))
      await expect(page.locator('#installFwBtn')).toBeVisible();
    else await expect(page.locator('#installFwBtn')).toBeHidden();
    await expect(page.locator('#boardNote')).not.toContainText('later update');
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
});
