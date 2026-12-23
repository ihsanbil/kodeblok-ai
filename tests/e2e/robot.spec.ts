/* Virtual Robot extension: the light can be switched off and the distance sensor drives the "avoid obstacles" example. */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';

test('"Robot avoids obstacles": the light goes red near the tree and switches off again', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=sensor]');
  await page.waitForTimeout(400);
  await page.click('#flagBtn');
  const led = () => page.$eval('#led', (e) => getComputedStyle(e).backgroundColor);
  const seen = new Set<string>();
  for (let i = 0; i < 40 && !(seen.has('rgb(255, 59, 48)') && seen.size > 1); i++) {
    seen.add(await led());
    await page.waitForTimeout(100);
  }
  expect(seen).toContain('rgb(255, 59, 48)'); /* red: the tree is close */
  expect(seen).toContain('rgb(221, 221, 221)'); /* off */
  await page.click('#stopBtn');
  expect(errors).toEqual([]);
});

test('the robot palette shows "light off" and the distance sensor, in English and Indonesian', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=sensor]');
  await page.waitForTimeout(400);
  const flyout = page.locator('.blocklyFlyout');
  await expect(flyout.getByText('robot: light off')).toBeAttached();
  await expect(flyout.getByText('robot: distance to obstacle')).toBeAttached();
  await page.click('#setBtn');
  await page.click('[data-lang=id]');
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  await expect(page.locator('.blocklyFlyout').getByText('robot: matikan lampu')).toBeAttached();
  await expect(page.locator('.blocklyFlyout').getByText('robot: jarak ke halangan')).toBeAttached();
  expect(errors).toEqual([]);
});
