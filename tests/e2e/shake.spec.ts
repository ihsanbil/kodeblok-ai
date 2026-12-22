/* Shake on the micro:bit simulator (owner's report Dec 22: "Shake nya gk berfungsi"): the Shake button works
   like a real shake: the board on screen shakes, by mouse or by touch, a gesture block other than shake gets its own chip, and shaking the
   tablet itself shakes the board while a program runs. */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  Blockly: {
    getMainWorkspace(): { getBlocksByType(t: string, o: boolean): { setFieldValue(v: string, n: string): void }[] };
  };
  __test: {
    loadExample(k: string): void;
    run(): void;
    stopAll(): void;
    stats: { events: number };
    sim: { leds: number[] };
  };
};

const events = (page: Page) => page.evaluate(() => KB.__test.stats?.events ?? 0);
const lit = (page: Page) => page.evaluate(() => KB.__test.sim.leds.filter((v) => v > 0).length);

async function dice(page: Page) {
  await page.evaluate(() => KB.__test.loadExample('dice'));
  await page.waitForTimeout(800);
  await expect(page.locator('#chipT')).toHaveText('Ready');
}

test('Shake before Run shakes the board on screen, says to press Run, and does not start the program', async ({
  page
}) => {
  const errors = await boot(page);
  await dice(page);
  await page.locator('.simsense .simshake').click();
  await expect(page.locator('.simboard')).toHaveAttribute('data-move', 'shake');
  await expect(page.locator('#toast')).toContainText('Press Run');
  await page.waitForTimeout(800);
  await expect(page.locator('#chipT')).toHaveText('Ready');
  expect(await events(page)).toBe(0);
  /* after Run, a shake rolls the dice at once and the board shakes again */
  await page.evaluate(() => KB.__test.run());
  await page.locator('.simsense .simshake').click();
  await expect(page.locator('.simboard')).toHaveAttribute('data-move', 'shake');
  await expect.poll(() => events(page)).toBe(1);
  await expect.poll(() => lit(page)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Shake by touch works like a click', async ({ browser }) => {
  const ctx = await browser.newContext({ hasTouch: true, viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = await boot(page);
  await dice(page);
  await page.evaluate(() => KB.__test.run());
  await page.locator('.simsense .simshake').tap();
  await expect(page.locator('.simboard')).toHaveAttribute('data-move', 'shake');
  await expect.poll(() => events(page), { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('a gesture other than shake gets its own chip, and the chip fires it', async ({ page }) => {
  const errors = await boot(page);
  await dice(page);
  await expect(page.locator('#simGest')).toBeHidden();
  await page.evaluate(() =>
    KB.Blockly.getMainWorkspace().getBlocksByType('mb_ongesture', false)[0].setFieldValue('tilt left', 'G')
  );
  const chip = page.locator('#simGest .gest[data-gesture="tilt left"]');
  await expect(chip).toBeVisible();
  await expect(chip).toHaveText('Tilt left');
  /* the chip is back after a reload, with the saved project */
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await expect(chip).toBeVisible();
  await page.evaluate(() => KB.__test.run());
  /* Shake does nothing for "on tilt left"; the chip does */
  await page.locator('.simsense .simshake').click();
  await chip.click();
  await expect(page.locator('.simboard')).toHaveAttribute('data-move', 'tilt left');
  await expect.poll(() => events(page), { timeout: 20_000 }).toBe(1);
  expect(errors).toEqual([]);
});

test('shaking the tablet shakes the board while the program runs, and never starts it', async ({ page }) => {
  const errors = await boot(page);
  await dice(page);
  const jolt = () =>
    page.evaluate(() =>
      window.dispatchEvent(
        new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 28, y: 4, z: 9.8 } })
      )
    );
  await jolt();
  await page.waitForTimeout(500);
  await expect(page.locator('#chipT')).toHaveText('Ready');
  await page.evaluate(() => KB.__test.run());
  await page.waitForTimeout(900);
  await jolt();
  await expect.poll(() => events(page), { timeout: 20_000 }).toBe(1);
  expect(errors).toEqual([]);
});
