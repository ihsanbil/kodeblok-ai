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
