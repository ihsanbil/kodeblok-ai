/* Installing MicroPython on an ESP board from the browser (docs/adr/0014): the Install button
   shows for ESP8266 NodeMCU, Wemos D1 mini, ESP32, ESP32-S3 and ESP32-C3, erasing asks first, and a board without
   MicroPython is offered the install instead of being called connected. The flash itself is
   proven by unit tests with a fake loader; the real board is not yet tested (HARDWARE.md §6). */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';
import { fakeSerialBoard } from './serial.helpers';

for (const id of ['esp8266', 'd1mini', 'esp32', 'esp32s3', 'esp32c3']) {
  test(`${id} shows Install MicroPython next to Connect`, async ({ page }) => {
    await fakeSerialBoard(page);
    const errors = await boot(page);
    await page.selectOption('#boardSel', id);
    await page.waitForTimeout(300);
    await expect(page.locator('#installFwBtn')).toBeVisible();
    await expect(page.locator('#installFwBtn')).toBeEnabled();
    await expect(page.locator('#installFwLbl')).toHaveText('Install MicroPython');
    expect(errors).toEqual([]);
  });
}

for (const id of ['pico', 'picow', 'microbit', 'uno', 'nano', 'mega']) {
  test(`${id} does not show Install MicroPython`, async ({ page }) => {
    await fakeSerialBoard(page);
    const errors = await boot(page);
    await page.selectOption('#boardSel', id);
    await page.waitForTimeout(300);
    await expect(page.locator('#installFwBtn')).toBeHidden();
    expect(errors).toEqual([]);
  });
}

test('Install asks before erasing the old program, and Cancel touches nothing', async ({ page }) => {
  await fakeSerialBoard(page);
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'esp8266');
  await page.waitForTimeout(300);
  await page.locator('#installFwBtn').click();
  await expect(page.locator('#fwModal')).toHaveClass(/on/);
  await expect(page.locator('#fwTitle')).toContainText('ESP8266 NodeMCU');
  await expect(page.locator('#fwBody')).toContainText('backup');
  await expect(page.locator('#fwBody')).toContainText('erases the board');
  await page.locator('#fwCancel').click();
  await expect(page.locator('#fwModal')).not.toHaveClass(/on/);
  expect(await page.evaluate(() => window.__portRequests)).toBe(0);
  expect(await page.evaluate(() => window.__sent)).toBe('');
  await expect(page.locator('#installFwBtn')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('a board without MicroPython is offered Install, and its serial text is shown', async ({ page }) => {
  await fakeSerialBoard(page, 'serial-text');
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'esp8266');
  await page.waitForTimeout(300);
  await page.locator('#connectBtn').click();
  /* the handshake waits for the raw REPL, then says honestly what is wrong */
  await expect(page.locator('#chipT')).toHaveText('Board needs MicroPython', { timeout: 8000 });
  await expect(page.locator('#boardNote')).toContainText('does not have MicroPython yet');
  await expect(page.locator('#installFwBtn')).toBeVisible();
  await expect(page.locator('#installFwBtn')).toBeEnabled();
  await expect(page.locator('#saveDevBtn')).toBeHidden();
  await expect(page.locator('#connectLbl')).toHaveText('Disconnect');
  await expect(page.locator('#console')).toContainText('Level air: 2%');
  expect(errors).toEqual([]);
});

test('ESP8266 in a browser without Web Serial cannot install, and is told why', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'serial', { value: undefined, configurable: true }));
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'esp8266');
  await page.waitForTimeout(300);
  await expect(page.locator('#installFwBtn')).toBeVisible();
  await page.locator('#installFwBtn').click();
  await expect(page.locator('#fwModal')).not.toHaveClass(/on/);
  await expect(page.locator('#boardNote')).toContainText('cannot connect to a board over a cable');
  expect(errors).toEqual([]);
});
