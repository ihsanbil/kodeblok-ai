/* A real micro:bit over WebUSB (docs/adr/0012): the Connect button is live, the .hex download works in
   any browser, and a cancelled picker explains the cable. Flashing itself is tested with a fake
   connection in tests/unit/microbit-usb.test.ts; the physical board test is the owner's (HARDWARE.md §6). */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';

test('micro:bit: Connect is enabled, Download .hex shows, MicroPython tab follows the blocks', async ({ page }) => {
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  await expect(page.locator('#connectBtn')).toBeEnabled();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  await expect(page.locator('#hexBtn')).toBeVisible();
  await expect(page.locator('#saveDevBtn')).toBeHidden();
  await expect(page.locator('#boardNote')).toContainText('Connect your micro:bit with a USB cable');
  await expect(page.locator('#consLbl')).toHaveText('Serial Monitor');
  await page.locator('#pyTab').click();
  await expect(page.locator('#pyCode')).toContainText('from microbit import *');
  expect(errors).toEqual([]);
});

test('micro:bit: Download .hex gives a universal hex file', async ({ page }) => {
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  const waiting = page.waitForEvent('download');
  await page.locator('#hexBtn').click();
  const download = await waiting;
  expect(download.suggestedFilename()).toMatch(/\.hex$/);
  const path = await download.path();
  expect(path).toBeTruthy();
  const { readFileSync } = await import('node:fs');
  const hex = readFileSync(path as string, 'utf8');
  expect(hex.startsWith(':')).toBe(true);
  expect(hex.length).toBeGreaterThan(1_000_000);
  await expect(page.locator('#boardNote')).toContainText('Drag it onto the MICROBIT drive');
  expect(errors).toEqual([]);
});

test('micro:bit: a cancelled picker explains the cable, and Connect can be tried again', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'usb', {
      value: {
        requestDevice: async () => {
          throw new DOMException('No device selected', 'NotFoundError');
        },
        getDevices: async () => [],
        addEventListener: () => {},
        removeEventListener: () => {}
      },
      configurable: true
    });
  });
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  await page.locator('#connectBtn').click();
  await expect(page.locator('#boardNote')).toContainText('Some cables only charge');
  await expect(page.locator('#connectBtn')).toBeEnabled();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  expect(errors).toEqual([]);
});

test('micro:bit: a browser without WebUSB gets a plain message and can still download the .hex', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'usb', { value: undefined, configurable: true }));
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  await expect(page.locator('#boardNote')).toContainText('cannot connect to a micro:bit over a cable');
  await expect(page.locator('#hexBtn')).toBeVisible();
  await expect(page.locator('#hexBtn')).toBeEnabled();
  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  expect(errors).toEqual([]);
});
