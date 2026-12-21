/* A real ESP32 with MicroPython over Web Serial (owner's spec, 2026-12-19; docs/adr/0010-esp32-micropython.md).
   The board is a fake behind navigator.serial that answers the raw REPL like MicroPython does. */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';
import { fakeSerialBoard } from './serial.helpers';

declare const KB: { __test: { loadExample(k: string): void } };
test('ESP32: the MicroPython tab shows the blocks as code, and follows them', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  await expect(page.locator('#pyTab')).toBeVisible();
  await expect(page.locator('#consLbl')).toHaveText('Serial Monitor');
  await page.locator('#pyTab').click();
  const code = page.locator('#pyCode');
  await expect(code).toContainText('from machine import Pin');
  await expect(code).toContainText('pin2 = Pin(2, Pin.OUT)');
  await expect(code).toContainText('while True:');
  await expect(code).toContainText("print('Blinking!')");
  /* read only */
  expect(await code.getAttribute('contenteditable')).toBeNull();
  /* micro:bit: its own MicroPython tab, with micro:bit code */
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  await expect(page.locator('#pyTab')).toBeVisible();
  await page.locator('#pyTab').click();
  await expect(page.locator('#pyCode')).toContainText('from microbit import *');
  expect(errors).toEqual([]);
});

test('ESP32: Connect, Run on the board, Stop, Save to board, Disconnect', async ({ page }) => {
  await fakeSerialBoard(page);
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  const connect = page.locator('#connectBtn');
  await expect(connect).toBeEnabled();
  await connect.click();
  await expect(page.locator('#connectLbl')).toHaveText('Disconnect');
  await expect(page.locator('#saveDevBtn')).toBeVisible();
  await expect(page.locator('#chipT')).toHaveText('Board connected');

  await page.locator('#flagBtn').click();
  await expect(page.locator('#console')).toContainText('Blinking!');
  await expect(page.locator('#chipT')).toHaveText('Running on the board');
  const sent = await page.evaluate(() => window.__sent);
  expect(sent.startsWith('\r\x03\x03\x01')).toBe(true);
  expect(sent).toContain('pin2.value(1)');
  expect(sent).toContain('\x04\x02');
  /* the simulator stays still while the real board runs the program */
  await expect(page.locator('#simBoardLed.on')).toHaveCount(0);

  await page.locator('#stopBtn').click();
  await expect(page.locator('#console')).toContainText('The program on the board was stopped.');
  await expect(page.locator('#chipT')).toHaveText('Board connected');

  await page.locator('#saveDevBtn').click();
  await expect(page.locator('#console')).toContainText('Saved.');
  expect(await page.evaluate(() => window.__sent)).toContain("f = open('main.py', 'w')");
  expect(await page.evaluate(() => window.__sent)).toContain('machine.reset()');

  await connect.click();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  await expect(page.locator('#saveDevBtn')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a browser without Web Serial gets a plain message, and the simulator still runs', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'serial', { value: undefined, configurable: true }));
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  await expect(page.locator('#boardNote')).toContainText('cannot connect to a board over a cable');
  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  await page.locator('#flagBtn').click();
  await expect(page.locator('#simBoardLed.on')).toHaveCount(1, { timeout: 3000 });
  expect(errors).toEqual([]);
});
