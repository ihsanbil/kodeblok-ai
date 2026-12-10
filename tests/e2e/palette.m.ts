/* Phase 0B.2 on a phone: the palette opens when a category is tapped and closes after a block is dragged out. */
import { test, expect } from '@playwright/test';
import { boot, dragFromPalette, palette, tapCategory } from './palette.helpers';

test('phone: the palette opens on a category tap and closes after dragging a block out', async ({ page }) => {
  const errors = await boot(page);
  expect(await palette(page)).toMatchObject({ open: false, selected: null });
  await tapCategory(page, 'Motion');
  await page.waitForTimeout(500);
  expect(await palette(page)).toMatchObject({ open: true, selected: 'Motion' });
  const before = (await palette(page)).blocks;
  await dragFromPalette(page, 'mo_blocks');
  const after = await palette(page);
  expect(after.blocks).toBeGreaterThan(before);
  expect(after.open).toBe(false);
  expect(errors).toEqual([]);
});
