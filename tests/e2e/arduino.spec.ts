/* Arduino Uno, Nano and Mega live over Firmata (docs/adr/0015): Connect is active, the Arduino
   tab shows the sketch, Install board program and Download .ino show, and Run drives pin 13 of a
   fake board. The real boards are not yet tested (HARDWARE.md section 6). */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';
import { fakeFirmataBoard, fakeSerialBoard } from './serial.helpers';

declare const KB: { __test: { loadExample(k: string): void } };

const BOARDS = [
  { id: 'uno', name: 'Arduino Uno', pins: 20, analog: 6 },
  { id: 'nano', name: 'Arduino Nano', pins: 22, analog: 8 },
  { id: 'mega', name: 'Arduino Mega', pins: 70, analog: 16 }
];

for (const b of BOARDS) {
  test(`${b.name}: Connect, Install board program, Download .ino and the Arduino tab`, async ({ page }) => {
    await fakeFirmataBoard(page, b.pins, b.analog);
    const errors = await boot(page);
    await page.evaluate(() => KB.__test.loadExample('blink'));
    await page.waitForTimeout(300);
    await page.selectOption('#boardSel', b.id);
    await page.waitForTimeout(300);
    await expect(page.locator('#connectBtn')).toBeEnabled();
    await expect(page.locator('#installFwBtn')).toBeVisible();
    await expect(page.locator('#installFwLbl')).toHaveText('Install board program');
    await expect(page.locator('#inoBtn')).toBeVisible();
    await expect(page.locator('#saveDevBtn')).toBeHidden();
    await expect(page.locator('#pyTab')).toHaveText('Arduino');
    await page.locator('#pyTab').click();
    await expect(page.locator('#pyCode')).toContainText('void setup()');
    await expect(page.locator('#pyCode')).toContainText('digitalWrite(13');
    expect(errors).toEqual([]);
  });
}

test('Uno: Connect, Run drives pin 13 live, Stop turns outputs off, Disconnect', async ({ page }) => {
  await fakeFirmataBoard(page);
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  await page.selectOption('#boardSel', 'uno');
  await page.waitForTimeout(300);
  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Disconnect', { timeout: 10000 });
  await expect(page.locator('#chipT')).toHaveText('Board connected', { timeout: 10000 });
  await expect(page.locator('#installFwBtn')).toBeHidden();

  await page.locator('#flagBtn').click();
  await expect(page.locator('#chipT')).toHaveText('Running live on the board');
  await page.waitForFunction(() => {
    const b = window.__bytes;
    for (let i = 0; i + 2 < b.length; i++)
      if (b[i] === 0x91 && b[i + 1] === 0x20) return true; /* port 1, bit 5: pin 13 on */
    return false;
  });

  await page.locator('#stopBtn').click();
  await expect(page.locator('#chipT')).toHaveText('Board connected');
  const bytes = await page.evaluate(() => window.__bytes);
  expect(bytes).toContain(0x91); /* port 1 written back to zero: pin 13 off */

  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  expect(errors).toEqual([]);
});

test('Uno with another program: Connect is honest and points at Install board program', async ({ page }) => {
  await fakeSerialBoard(page, 'serial-text');
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'uno');
  await page.waitForTimeout(300);
  await page.locator('#connectBtn').click();
  await expect(page.locator('#chipT')).toHaveText('Board needs its program', { timeout: 15000 });
  await expect(page.locator('#boardNote')).toContainText('Install board program');
  await expect(page.locator('#installFwBtn')).toBeVisible();
  expect(errors).toEqual([]);
});
