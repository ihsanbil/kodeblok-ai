/* Menu bar: Settings, File and Edit menus with words, a project name box and a "Saved" note. */
import { test, expect } from '@playwright/test';
import { boot, dragFromPalette, tapCategory } from './palette.helpers';

declare const KB: { Blockly: { getMainWorkspace(): { getAllBlocks(o: boolean): unknown[] } } };
const count = (page: import('@playwright/test').Page) =>
  page.evaluate(() => KB.Blockly.getMainWorkspace().getAllBlocks(false).length);

test('menus open on click, close on Escape or a click outside, and only one is open', async ({ page }) => {
  const errors = await boot(page);
  for (const label of ['Settings', 'File', 'Edit', 'Help', 'Missions'])
    await expect(page.locator('.top').getByText(label, { exact: true })).toBeVisible();

  await page.click('#fileBtn');
  await expect(page.locator('#fileDD')).toBeVisible();
  await expect(page.locator('#fileBtn')).toHaveAttribute('aria-expanded', 'true');
  await page.click('#editBtn');
  await expect(page.locator('#editDD')).toBeVisible();
  await expect(page.locator('#fileDD')).toBeHidden();
  /* while a menu is open, pointing at another one opens it */
  await page.hover('#setBtn');
  await expect(page.locator('#setDD')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#setDD')).toBeHidden();
  await expect(page.locator('#setBtn')).toBeFocused();
  /* arrow keys move through the items */
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#setDD [data-lang=en]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#setDD [data-lang=id]')).toBeFocused();
  await page.mouse.click(700, 500);
  await expect(page.locator('#setDD')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Settings changes the colours; Edit undoes, redoes and tidies blocks; the project shows "Saved"', async ({
  page
}) => {
  const errors = await boot(page);
  await page.click('#setBtn');
  await page.click('[data-look=dark]');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await page.click('#setBtn');
  await expect(page.locator('[data-look=dark]')).toHaveAttribute('aria-checked', 'true');
  await page.click('[data-look=light]');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');

  const before = await count(page);
  await tapCategory(page, 'Motion');
  await dragFromPalette(page, 'mo_blocks');
  const after = await count(page);
  expect(after).toBeGreaterThan(before);
  await expect(page.locator('#saveState')).toHaveText('Saved');

  await page.click('#editBtn');
  await page.click('[data-edit=undo]');
  expect(await count(page)).toBe(before);
  await page.click('#editBtn');
  await page.click('[data-edit=redo]');
  expect(await count(page)).toBe(after);
  await page.click('#editBtn');
  await page.click('[data-edit=clean]');
  expect(await count(page)).toBe(after);

  await page.fill('#pname', 'Space game');
  await expect(page.locator('#saveState')).toHaveText('Saved');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kb3-project') ?? '{}').name)).toBe('Space game');
  expect(errors).toEqual([]);
});

test('zoom buttons in the code area make blocks bigger, smaller and back to normal', async ({ page }) => {
  const errors = await boot(page);
  const scale = () => page.evaluate(() => (KB.Blockly.getMainWorkspace() as unknown as { scale: number }).scale);
  const paletteBox = () => page.locator('.blocklyFlyout .mo_blocks').first().boundingBox();
  const tabFont = () =>
    page
      .locator('.etabs [role=tab]')
      .first()
      .evaluate((el) => getComputedStyle(el).fontSize);
  const start = await scale();
  expect(start).toBe(0.675); /* the same normal zoom as Scratch */
  const palette = await paletteBox(),
    font = await tabFont();
  if (!palette) throw new Error('palette block not found');
  const samePalette = async () => {
    const now = await paletteBox();
    expect(now && Math.round(now.width)).toBe(Math.round(palette.width));
    expect(now && Math.round(now.height)).toBe(Math.round(palette.height));
    expect(await tabFont()).toBe(font);
  };
  await page.click('#zIn');
  await expect.poll(scale).toBeGreaterThan(start);
  /* the palette and the tab labels keep their size: only the code canvas zooms */
  await samePalette();
  await page.click('#zReset');
  await expect.poll(scale).toBe(start);
  await samePalette();
  await page.click('#zOut');
  await expect.poll(scale).toBeLessThan(start);
  await samePalette();
  /* every tab says what it is */
  for (const name of ['Code', 'Costumes', 'Sounds'])
    await expect(page.locator('.etabs [role=tab]', { hasText: name })).toBeVisible();
  expect(errors).toEqual([]);
});
