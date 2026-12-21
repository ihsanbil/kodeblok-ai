/* Guided components on a phone (R4.6, iPhone 13 in Chromium): adding parts is taps only, never a
   drag; the MQ2 starter runs from the bench slider; nothing scrolls sideways. */
import { test, expect, type Locator } from '@playwright/test';
import { existsSync } from 'node:fs';
import {
  benchItem,
  boot,
  card,
  chooseBoard,
  consoleLines,
  expectNoSidewaysScroll,
  loadMq2Example,
  openComponents,
  pickComponent,
  pinOption,
  setMq2Value,
  statusOf,
  tab
} from './components.helpers';

/** The main buttons a student taps are at least 40px tall (and wide enough to hit). */
async function expectTapTarget(loc: Locator): Promise<void> {
  const box = await loc.boundingBox();
  if (!box) throw new Error('tap target is not shown');
  expect(box.height).toBeGreaterThanOrEqual(40);
  expect(box.width).toBeGreaterThanOrEqual(40);
}

test('add an MQ2 and an LED with taps only, no sideways scroll', async ({ page }) => {
  const errors = await boot(page);
  await chooseBoard(page, 'esp8266');
  await expect(tab(page)).toBeVisible();
  await expectTapTarget(tab(page));

  await openComponents(page);
  await expectTapTarget(page.locator('[data-testid="component-add"]'));

  await pickComponent(page, 'mq2');
  await expect(pinOption(page, 'A0')).toHaveAttribute('data-pin-state', 'suggested');
  await expect(pinOption(page, 'A0')).toHaveAttribute('aria-pressed', 'true');
  await expectTapTarget(page.locator('[data-testid="component-confirm-add"]'));
  await page.locator('[data-testid="component-confirm-add"]').click();
  await expect(card(page, 'mq2')).toBeVisible();

  await pickComponent(page, 'led');
  await expect(pinOption(page, 'D1')).toHaveAttribute('data-pin-state', 'suggested');
  await expect(pinOption(page, 'D1')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-testid="component-confirm-add"]').click();
  await expect(card(page, 'led')).toBeVisible();
  await expect(page.locator('[data-testid="component-count"]')).toHaveText('2/12');
  await expect(page.locator('[data-testid="component-wire"][data-terminal-id="ao"]')).toHaveAttribute(
    'data-from-pin',
    'A0'
  );
  await expect(page.locator('[data-testid="component-wire"][data-terminal-id="signal"]')).toHaveAttribute(
    'data-from-pin',
    'D1'
  );
  await expectNoSidewaysScroll(page);
  expect(errors).toEqual([]);
});

test('the MQ2 example runs on a phone: slider 800 lights the LED', async ({ page }, testInfo) => {
  const errors = await boot(page);
  await loadMq2Example(page);
  await expectTapTarget(page.locator('#flagBtn'));

  await setMq2Value(page, 800);
  await page.locator('#flagBtn').click();
  await expect(statusOf(benchItem(page, 'led'))).toHaveAttribute('data-state', 'on', { timeout: 8000 });
  await expect(statusOf(card(page, 'led'))).toHaveAttribute('data-state', 'on');

  await page.locator('#consTab').click();
  await expect.poll(() => consoleLines(page), { timeout: 8000 }).toContain('800');
  await expect(page.locator('#console')).toContainText('800');
  await expect(benchItem(page, 'led')).toBeVisible();

  const shot = testInfo.outputPath('mq2-led-on-phone.png');
  await page.screenshot({ path: shot });
  expect(existsSync(shot)).toBe(true);
  console.log(`LED-on screenshot: ${shot}`);

  await page.locator('#stopBtn').click();
  await expect
    .poll(async () => statusOf(benchItem(page, 'led')).getAttribute('data-state'), { timeout: 8000 })
    .not.toBe('on');
  await expectNoSidewaysScroll(page);
  expect(errors).toEqual([]);
});
