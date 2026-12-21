/* Every board looks like itself (owner 2026-12-19: "Ya anehnya kamu kok board nya sama di project kita"): its own
   drawing, its name and facts above it, its own palette, and for the Uno a note that it needs compiling. */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

const categories = (page: Page) =>
  page.locator('#blocklyDiv .blocklyToolboxCategory .blocklyToolboxCategoryLabel').allTextContents();

test('each board has its own drawing, name, facts and palette', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  const seen = new Set<string>();
  for (const id of ['esp32', 'esp32s3', 'esp32c3', 'esp8266', 'd1mini', 'pico', 'picow', 'uno', 'nano', 'mega']) {
    await page.selectOption('#boardSel', id);
    await expect(page.locator(`#simHost svg[data-board="${id}"]`)).toBeVisible();
    await expect(page.locator(`#simHost .boardcap[data-board="${id}"]`)).toBeVisible();
    seen.add(await page.locator('#simHost svg.simgeneric').innerHTML());
  }
  expect(seen.size).toBe(10);

  await page.selectOption('#boardSel', 'esp32');
  await expect(page.locator('#simHost .boardcap')).toContainText('ESP32 DevKit');
  await expect(page.locator('#simHost .boardcap')).toContainText('3.3 V pins');
  await expect(page.locator('#simHost [data-pin="GPIO23"]')).toBeVisible();
  expect(await categories(page)).toEqual(expect.arrayContaining(['WiFi', 'Bluetooth']));

  await page.selectOption('#boardSel', 'uno');
  await expect(page.locator('#simHost .boardcap')).toContainText('5 V pins');
  await expect(page.locator('#simHost .boardcap')).not.toContainText('MicroPython');
  await expect(page.locator('#simHost [data-pin="D13"]')).toBeVisible();
  await expect(page.locator('#simHost [data-pin="A5"]')).toBeVisible();
  await expect(page.locator('#boardNote')).toContainText('USB cable');
  await expect(page.locator('#connectBtn')).toBeEnabled();
  await expect(page.locator('#installFwBtn')).toBeVisible();
  await expect(page.locator('#installFwLbl')).toHaveText('Install board program');
  await expect(page.locator('#inoBtn')).toBeVisible();
  const uno = await categories(page);
  for (const c of ['WiFi', 'Web', 'MQTT', 'Bluetooth', 'Touch']) expect(uno).not.toContain(c);
  await expect(page.locator('#pyTab')).toBeVisible();
  await expect(page.locator('#pyTab')).toHaveText('Arduino');
  expect(errors).toEqual([]);
});
