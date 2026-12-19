/* On a phone: the palette opens when a category is tapped and closes after a block is dragged out. */
import { test, expect } from '@playwright/test';
import { boot, dragFromPalette, dragIntoMouth, fieldCenter, palette, tapCategory } from './palette.helpers';

test('phone: the palette opens on a category tap and closes after dragging a block out', async ({ page }) => {
  const errors = await boot(page);
  expect(await palette(page)).toMatchObject({ open: false, selected: null });
  await tapCategory(page, 'Basic');
  await page.waitForTimeout(500);
  expect(await palette(page)).toMatchObject({ open: true, selected: 'Basic' });
  const before = (await palette(page)).blocks;
  await dragFromPalette(page, 'basic_blocks');
  const after = await palette(page);
  expect(after.blocks).toBeGreaterThan(before);
  expect(after.open).toBe(false);
  expect(errors).toEqual([]);
});

for (const lang of ['en', 'id'])
  test(`phone: the menu bar fits the screen and its menus stay inside it (${lang})`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem('kb3-lang', l), lang);
    await menuBarFits(page);
  });
async function menuBarFits(page: import('@playwright/test').Page) {
  const errors = await boot(page);
  const width = page.viewportSize()?.width ?? 0;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for (const id of [
    '#setBtn',
    '#fileBtn',
    '#editBtn',
    '#helpMenuBtn',
    '#missionBtn',
    '.top .flagBtn',
    '.top .stopBtn',
    '#zIn',
    '#zOut',
    '#zReset'
  ]) {
    const b = await page.locator(id).boundingBox();
    expect(b && b.x + b.width).toBeLessThanOrEqual(width);
    expect(b?.height).toBeGreaterThanOrEqual(40);
  }
  await page.click('#editBtn');
  const dd = await page.locator('#editDD').boundingBox();
  expect(dd && dd.x >= 0 && dd.x + dd.width <= width).toBe(true);
  await page.click('[data-edit=clean]');
  await expect(page.locator('#editDD')).toBeHidden();
  expect(errors).toEqual([]);
}

test('phone: the code is not hidden under the palette when a project opens', async ({ page }) => {
  const errors = await boot(page);
  /* the left edge of the first script is right of the category column */
  await expect
    .poll(() =>
      page.evaluate(() => {
        const ws = KB.Blockly.getMainWorkspace() as unknown as {
          getTopBlocks(o: boolean): { getSvgRoot(): SVGElement }[];
        };
        const first = ws.getTopBlocks(false)[0]?.getSvgRoot().getBoundingClientRect();
        const box = document.querySelector('#blocklyDiv .blocklyToolbox')?.getBoundingClientRect();
        return !!first && !!box && first.width > 0 && first.left >= box.right;
      })
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test('phone: the first tap on a lower category scrolls the palette to it (regression)', async ({ page }) => {
  const errors = await boot(page);
  await tapCategory(page, 'Functions');
  await expect(page.locator('.blocklyFlyout:visible').getByText('Make a Function...')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('phone: blocks stay big enough to tap (≥ 40 px), a little bigger than on a desktop', async ({ page }) => {
  const errors = await boot(page);
  await tapCategory(page, 'Basic');
  await page.waitForTimeout(600);
  const move = await page.locator('.blocklyFlyout g.mb_pause > path.blocklyPath').first().boundingBox();
  expect(move?.height ?? 0).toBeGreaterThanOrEqual(40);
  expect(errors).toEqual([]);
});

test('phone: a block dragged into "on start" runs; the board view shows it on the simulator', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=blank]');
  await page.waitForTimeout(300);
  await tapCategory(page, 'Basic');
  await dragIntoMouth(page, 'mb_showicon', 'mb_onstart');
  await page.locator('.mobile-run .flagBtn').click();
  await expect(page.locator('#simHost svg')).toBeVisible();
  await expect(page.locator('#simLeds .led.on')).toHaveCount(16);
  expect(errors).toEqual([]);
});

test('phone: tapping the LEDs of "show leds" turns them on and off, and Run shows them on the simulator', async ({
  page
}) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=blank]');
  await page.waitForTimeout(300);
  await tapCategory(page, 'Basic');
  await dragIntoMouth(page, 'mb_showleds', 'mb_onstart');
  const middle = await fieldCenter(page, 'mb_showleds', 'L22');
  if (!middle) throw new Error('no LED');
  /* big enough for a finger */
  expect(middle.w).toBeGreaterThanOrEqual(24);
  const value = () =>
    page.evaluate(() =>
      (
        window as unknown as {
          KB: {
            Blockly: {
              getMainWorkspace(): { getBlocksByType(t: string, o: boolean): { getFieldValue(f: string): unknown }[] };
            };
          };
        }
      ).KB.Blockly.getMainWorkspace()
        .getBlocksByType('mb_showleds', false)[0]
        ?.getFieldValue('L22')
    );
  /* what the student sees in the block: a lit cell is red, an unlit one is dark (not white) */
  const fillAt = (x: number, y: number) =>
    page.evaluate(
      ([x, y]) => {
        const el = document.elementFromPoint(x as number, y as number);
        return el ? getComputedStyle(el).fill : '';
      },
      [x, y]
    );
  const off = await fillAt(middle.x, middle.y);
  expect(off).not.toBe('rgb(255, 255, 255)');
  expect(off).not.toBe('rgb(255, 59, 48)');
  await page.touchscreen.tap(middle.x, middle.y);
  await expect.poll(value).toBe(true);
  await expect.poll(() => fillAt(middle.x, middle.y)).toBe('rgb(255, 59, 48)');
  const corner = await fieldCenter(page, 'mb_showleds', 'L00');
  if (!corner) throw new Error('no LED');
  await page.touchscreen.tap(corner.x, corner.y);
  await page.touchscreen.tap(middle.x, middle.y);
  await expect.poll(value).toBe(false);
  await page.locator('.mobile-run .flagBtn').click();
  await expect(page.locator('#simLeds .led.on')).toHaveCount(1);
  await expect(page.locator('#simLeds [data-i="0"]')).toHaveClass(/on/);
  expect(errors).toEqual([]);
});
