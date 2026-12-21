/* ESP8266 NodeMCU, Wemos D1 mini, Pico and Pico W over Web Serial (docs/adr/0013): Connect is active,
   the MicroPython tab shows each board's own pin code, and Run/Stop/Save go through the raw REPL.
   The board is a fake behind navigator.serial; the real boards are not yet tested (HARDWARE.md §6). */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';
import { fakeSerialBoard } from './serial.helpers';

declare const KB: { __test: { loadExample(k: string): void } };

const BOARDS = [
  { id: 'esp8266', name: 'ESP8266 NodeMCU', led: 'pin2 = Pin(2, Pin.OUT)' },
  { id: 'd1mini', name: 'Wemos D1 mini', led: 'pin2 = Pin(2, Pin.OUT)' },
  { id: 'pico', name: 'Raspberry Pi Pico', led: 'pin25 = Pin(25, Pin.OUT)' },
  { id: 'picow', name: 'Raspberry Pi Pico W', led: "pin_led = Pin('LED', Pin.OUT)" }
];

for (const b of BOARDS) {
  test(`${b.name}: Connect is active and the MicroPython tab shows its own LED code`, async ({ page }) => {
    await fakeSerialBoard(page);
    const errors = await boot(page);
    await page.evaluate(() => KB.__test.loadExample('blink'));
    await page.waitForTimeout(300);
    await page.selectOption('#boardSel', b.id);
    await page.waitForTimeout(300);
    await expect(page.locator('#connectBtn')).toBeEnabled();
    await expect(page.locator('#connectLbl')).toHaveText('Connect');
    await expect(page.locator('#consLbl')).toHaveText('Serial Monitor');
    await expect(page.locator('#boardNote')).toContainText(b.name);
    await expect(page.locator('#boardNote')).not.toContainText('later update');
    await expect(page.locator('#hexBtn')).toBeHidden();
    await expect(page.locator('#saveDevBtn')).toBeHidden();
    await expect(page.locator('#pyTab')).toBeVisible();
    await page.locator('#pyTab').click();
    await expect(page.locator('#pyCode')).toContainText(b.led);
    expect(errors).toEqual([]);
  });
}

test('ESP8266: MQ2 example Connect, Run, Stop, Save to board, Disconnect', async ({ page }) => {
  await fakeSerialBoard(page);
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('mq2led'));
  await page.waitForTimeout(300);
  await expect(page.locator('#connectBtn')).toBeEnabled();
  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Disconnect');
  await expect(page.locator('#saveDevBtn')).toBeVisible();
  await expect(page.locator('#chipT')).toHaveText('Board connected');

  await page.locator('#flagBtn').click();
  await expect(page.locator('#console')).toContainText('Blinking!');
  await expect(page.locator('#chipT')).toHaveText('Running on the board');
  const sent = await page.evaluate(() => window.__sent);
  expect(sent.startsWith('\r\x03\x03\x01')).toBe(true);
  expect(sent).toContain('adc0 = ADC(0)');
  expect(sent).toContain('pin5 = Pin(5, Pin.OUT)');
  expect(sent).not.toContain('atten');
  expect(sent).toContain('\x04\x02');

  await page.locator('#stopBtn').click();
  await expect(page.locator('#console')).toContainText('The program on the board was stopped.');
  await expect(page.locator('#chipT')).toHaveText('Board connected');

  await page.locator('#saveDevBtn').click();
  await expect(page.locator('#console')).toContainText('Saved.');
  expect(await page.evaluate(() => window.__sent)).toContain("f = open('main.py', 'w')");
  expect(await page.evaluate(() => window.__sent)).toContain('machine.reset()');

  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  await expect(page.locator('#saveDevBtn')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Pico: Connect, Run, Stop, Save to board, Disconnect', async ({ page }) => {
  await fakeSerialBoard(page);
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  await page.selectOption('#boardSel', 'pico');
  await page.waitForTimeout(300);
  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Disconnect');
  await expect(page.locator('#chipT')).toHaveText('Board connected');

  await page.locator('#flagBtn').click();
  await expect(page.locator('#console')).toContainText('Blinking!');
  const sent = await page.evaluate(() => window.__sent);
  expect(sent).toContain('pin25 = Pin(25, Pin.OUT)');
  expect(sent).toContain('pin25.value(1)');

  await page.locator('#stopBtn').click();
  await expect(page.locator('#console')).toContainText('The program on the board was stopped.');

  await page.locator('#saveDevBtn').click();
  await expect(page.locator('#console')).toContainText('Saved.');

  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  expect(errors).toEqual([]);
});

test('a cancelled port picker keeps Connect ready to try again', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'serial', {
      value: {
        requestPort: async () => {
          throw new DOMException('No port selected', 'NotFoundError');
        }
      },
      configurable: true
    })
  );
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'esp8266');
  await page.waitForTimeout(300);
  await page.locator('#connectBtn').click();
  await expect(page.locator('#connectLbl')).toHaveText('Connect');
  await expect(page.locator('#connectBtn')).toBeEnabled();
  expect(errors).toEqual([]);
});

for (const b of BOARDS) {
  test(`${b.name} in a browser without Web Serial gets a plain message and the code tab`, async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'serial', { value: undefined, configurable: true })
    );
    const errors = await boot(page);
    await page.evaluate(() => KB.__test.loadExample('blink'));
    await page.waitForTimeout(300);
    await page.selectOption('#boardSel', b.id);
    await page.waitForTimeout(300);
    await expect(page.locator('#boardNote')).toContainText('cannot connect to a board over a cable');
    await page.locator('#connectBtn').click();
    await expect(page.locator('#connectLbl')).toHaveText('Connect');
    await page.locator('#pyTab').click();
    await expect(page.locator('#pyCode')).toContainText(b.led);
    expect(errors).toEqual([]);
  });
}
