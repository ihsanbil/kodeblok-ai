/* Extensions gallery (owner: "Extension maupun plug-in it fitur wajib") and a palette per board (owner: "Ketika saya
   pilih board esp32 ya otomatis menyesuaikan code codenya", "Berlaku untuk board lainnya"). */
import { test, expect, type Page } from '@playwright/test';
import { boot, tapCategory } from './palette.helpers';

declare const KB: {
  Blockly: {
    getMainWorkspace(): { getAllBlocks(o: boolean): { type: string; isEnabled(): boolean }[] };
  };
  __test: {
    run(): void;
    loadExample(k: string): void;
    serialize(): string;
    console: string[];
    board: { pinStates: Record<string, { mode: string; digital: number | null }> };
  };
};

const categories = (page: Page) =>
  page.locator('#blocklyDiv .blocklyToolboxCategory .blocklyToolboxCategoryLabel').allTextContents();
const disabled = (page: Page) =>
  page.evaluate(() =>
    KB.Blockly.getMainWorkspace()
      .getAllBlocks(false)
      .filter((b) => !b.isEnabled())
      .map((b) => b.type)
  );

test('the Extensions button opens the gallery; adding ZOOM:BIT adds its blocks to the palette', async ({ page }) => {
  const errors = await boot(page);
  await page.locator('#extBtn').click();
  const gallery = page.locator('#extModal');
  await expect(gallery).toBeVisible();
  for (const name of ['REKA:BIT', 'ZOOM:BIT', 'EDU:BIT', 'NeoPixel'])
    await expect(gallery.getByRole('heading', { name, exact: true })).toBeVisible();
  /* DHT does not work with the micro:bit: not listed */
  await expect(gallery.getByRole('heading', { name: 'Temperature & humidity' })).toHaveCount(0);
  await gallery.locator('button[data-ext="zoombit"]').click();
  await expect(gallery.locator('button[data-ext="zoombit"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#extClose').click();
  expect(await categories(page)).toContain('ZOOM:BIT');
  await tapCategory(page, 'ZOOM:BIT');
  await expect(page.locator('.blocklyFlyout:visible').getByText('brake', { exact: true }).first()).toBeVisible();
  expect(JSON.parse(await page.evaluate(() => KB.__test.serialize())).extensions).toEqual(['zoombit']);
  expect(errors).toEqual([]);
});

test('choosing ESP32 changes the palette; micro:bit-only blocks are switched off and come back', async ({ page }) => {
  const errors = await boot(page);
  expect(await categories(page)).toEqual(expect.arrayContaining(['Basic', 'LED', 'Radio']));
  await page.selectOption('#boardSel', 'esp32');
  await page.waitForTimeout(300);
  const esp = await categories(page);
  expect(esp).toEqual(expect.arrayContaining(['Pins', 'PWM', 'Touch', 'WiFi', 'Web', 'MQTT', 'Bluetooth', 'Time']));
  expect(esp).not.toContain('LED');
  expect(esp).not.toContain('Radio');
  /* the starter program's "show icon" blocks can't run on an ESP32 */
  expect(await disabled(page)).toContain('mb_showicon');
  await expect(page.locator('#toast')).toContainText('do not work on ESP32');
  await expect(page.locator('#simHost .simgeneric')).toBeVisible();
  await page.selectOption('#boardSel', 'uno');
  await page.waitForTimeout(300);
  expect(await categories(page)).not.toContain('WiFi');
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  expect(await disabled(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the ESP32 example blinks the built-in LED of the drawn board', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  await page.evaluate(() => KB.__test.run());
  await expect(page.locator('#simBoardLed.on')).toHaveCount(1, { timeout: 3000 });
  await expect.poll(() => page.evaluate(() => KB.__test.console)).toContain('Blinking!');
  expect(errors).toEqual([]);
});

test('Robot motors: the motor pins block starts with four different pins', async ({ page }) => {
  const errors = await boot(page);
  await page.locator('#extBtn').click();
  await page.locator('#extModal button[data-ext="motor"]').click();
  await page.locator('#extClose').click();
  await tapCategory(page, 'Robot motors');
  const block = page.locator('.blocklyFlyout:visible .blocklyDraggable').filter({ hasText: 'motor pins' }).first();
  await expect(block).toBeVisible();
  const pins = (await block.locator('.blocklyDropdownText').allTextContents()).map((s) => s.replace(/\W/g, ''));
  expect(pins).toHaveLength(4);
  expect(new Set(pins).size).toBe(4);
  expect(errors).toEqual([]);
});
