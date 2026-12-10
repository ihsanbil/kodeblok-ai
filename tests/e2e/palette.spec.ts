/* Phase 0B.2: an always-open palette like the one block coders know; clicking a category scrolls to its blocks. */
import { test, expect } from '@playwright/test';
import { boot, dragFromPalette, palette, tapCategory } from './palette.helpers';

test('desktop: the palette is always open, categories scroll to their blocks, blocks drag into the workspace', async ({
  page
}) => {
  const errors = await boot(page);
  expect(await palette(page)).toMatchObject({ open: true });
  await tapCategory(page, 'Variables');
  await page.waitForTimeout(500);
  expect(await palette(page)).toMatchObject({ open: true, selected: 'Variables' });
  await tapCategory(page, 'Motion');
  await page.waitForTimeout(500);
  const before = (await palette(page)).blocks;
  await dragFromPalette(page, 'mo_blocks');
  const after = await palette(page);
  expect(after.blocks).toBeGreaterThan(before);
  expect(after.open).toBe(true);
  expect(errors).toEqual([]);
});

test('broadcast and "when I receive" offer the project\'s messages and "New message…"', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=duet]');
  await page.waitForTimeout(400);
  await tapCategory(page, 'Events');
  await page.waitForTimeout(500);
  /* the message menu of the palette's broadcast block */
  await page.locator('.blocklyFlyout .ev_blocks .blocklyDropdownField', { hasText: 'hello' }).first().click();
  const menu = page.locator('.blocklyDropdownMenu .blocklyMenuItem');
  await expect(menu.filter({ hasText: 'hello' })).toHaveCount(1);
  await expect(menu.filter({ hasText: 'New message…' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('Pen is an extension: a new project has no Pen until it is added', async ({ page }) => {
  const errors = await boot(page);
  const penCat = page.locator('#blocklyDiv .blocklyToolboxCategory', { hasText: /^\s*Pen\s*$/ });
  /* the first example draws a square, so it has Pen */
  await expect(penCat).toBeVisible();
  await page.click('#fileBtn');
  await page.click('[data-ex=blank]');
  await expect(penCat).toHaveCount(0);
  await page.click('#extBtn');
  await page.locator('#extGrid .ext', { hasText: 'Pen' }).click();
  await page.click('#extClose');
  await expect(penCat).toBeVisible();
  expect(errors).toEqual([]);
});

test('the "code area is empty" hint is not hidden behind the open palette', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=blank]');
  const hint = page.locator('#emptyHint b').first();
  await expect(hint).toBeVisible();
  await expect
    .poll(async () => {
      const h = await hint.boundingBox();
      const f = await page.locator('.blocklyFlyout:visible').first().boundingBox();
      return !!h && !!f && h.x >= f.x + f.width;
    })
    .toBe(true);
  expect(errors).toEqual([]);
});

test("blocks are slim: stack blocks, C blocks and reporters are lower than Blockly's default shapes", async ({
  page
}) => {
  const errors = await boot(page);
  await tapCategory(page, 'Control');
  await page.waitForTimeout(600);
  const box = async (sel: string) =>
    (await page.locator(`.blocklyFlyout ${sel} > path.blocklyPath`).first().boundingBox()) ?? { height: NaN };
  /* Blockly's zelos shapes at 100%: wait 60 px, its number bubble 34 px, empty repeat 116 px, forever 100 px */
  expect((await box('g.ct_wait')).height).toBeLessThanOrEqual(48);
  expect((await box('g.ct_wait g.math_number')).height).toBeLessThanOrEqual(30);
  expect((await box('g.controls_repeat_ext')).height).toBeLessThanOrEqual(92);
  const forever = (await box('g.ct_forever')).height;
  expect(forever).toBeLessThanOrEqual(86);
  /* forever: word on top, mouth on its own row (not beside the word) */
  expect(forever).toBeGreaterThan((await box('g.ct_wait')).height * 1.5);
  await expect(page.locator('.blocklyFlyout g.controls_if .blocklyIconGroup')).toHaveCount(0);
  expect(errors).toEqual([]);
});
