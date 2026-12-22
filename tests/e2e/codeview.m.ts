/* The code view on a phone: the switch fits, the code fills the screen, the keys row is there for touch. */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';

test('phone: Blocks / Python / JavaScript fit and the code can be typed', async ({ page }) => {
  const errors = await boot(page);
  const sw = await page.locator('#codeSwitch').boundingBox();
  const vw = page.viewportSize()?.width ?? 0;
  expect(sw && sw.x >= 0 && sw.x + sw.width <= vw).toBe(true);
  await page.click('#pyTab');
  await expect(page.locator('#pyCode .cm-content')).toHaveAttribute('contenteditable', 'true');
  await expect(page.locator('#codeKeys')).toBeVisible();
  await page.locator('#pyCode .cm-content').click();
  await page.click('#codeKeys [data-key="("]');
  await expect(page.locator('#pyCode')).toContainText('(');
  expect(errors).toEqual([]);
});
