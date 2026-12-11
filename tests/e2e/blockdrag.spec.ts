/* Drag a script onto another sprite's tile to move it there, like in Scratch. */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      getTopBlocks(o: boolean): { type: string; getSvgRoot(): SVGGraphicsElement }[];
    };
  };
  __test: { proj: { sprites: { name: string; xml: string }[] } };
};

const blockBox = (page: Page) =>
  page.evaluate(() => {
    const b = KB.Blockly.getMainWorkspace().getTopBlocks(false)[0];
    if (!b) return null;
    const r = b.getSvgRoot().getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, type: b.type };
  });

const types = (page: Page) =>
  page.evaluate(() =>
    KB.Blockly.getMainWorkspace()
      .getTopBlocks(false)
      .map((b) => b.type)
  );

const spriteXml = (page: Page, i: number) => page.evaluate((i) => KB.__test.proj.sprites[i].xml, i);

async function dragScriptToTile(page: Page, tile: Locator): Promise<void> {
  const from = await blockBox(page),
    to = await tile.boundingBox();
  if (!from || !to) throw new Error('block or sprite tile not found');
  await page.mouse.move(from.x + 18, from.y + 18);
  await page.mouse.down();
  await page.mouse.move(from.x + 120, from.y + 80, { steps: 6 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await expect(tile).toHaveClass(/droptarget/);
  await page.mouse.up();
}

test('a script dropped on another sprite tile moves there, and Undo brings it back', async ({ page }) => {
  const errors = await boot(page);
  expect(await types(page)).toContain('ev_start');
  await page.click('#fabMain');
  await page.click('[data-f=surprise]');
  const tiles = page.locator('#spriteList .stile');
  await expect(tiles).toHaveCount(2);
  await tiles.nth(0).locator('.sth').click();

  await dragScriptToTile(page, tiles.nth(1));
  await expect.poll(() => types(page)).toEqual([]);
  await expect(page.locator('#toast')).toContainText('Script moved to');

  /* Undo moves the same script back, with the source selected again */
  await page.locator('#toast button').click();
  await expect.poll(() => types(page)).toContain('ev_start');
  expect(await spriteXml(page, 0)).toContain('ev_start');
  expect(await spriteXml(page, 1)).not.toContain('ev_start');

  /* dropping it on its own tile is a no-op: the script stays where it was */
  const before = await blockBox(page);
  await dragScriptToTile(page, tiles.nth(0));
  await expect.poll(() => types(page)).toContain('ev_start');
  const after = await blockBox(page);
  expect(after && before && Math.abs(after.x - before.x) < 2 && Math.abs(after.y - before.y) < 2).toBe(true);

  /* drag it again and open the other sprite: its code is there */
  await dragScriptToTile(page, tiles.nth(1));
  await tiles.nth(1).locator('.sth').click();
  await expect.poll(() => types(page)).toContain('ev_start');
  expect(await spriteXml(page, 0)).not.toContain('ev_start');
  expect(errors).toEqual([]);
});
