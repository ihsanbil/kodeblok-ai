/* Drag a script onto another sprite's tile to copy it there, like in Scratch. */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      getTopBlocks(o: boolean): { id: string; type: string; getSvgRoot(): SVGGraphicsElement }[];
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
  await dragScriptOverTile(page, tile);
  await page.mouse.up();
}

async function dragScriptOverTile(page: Page, tile: Locator): Promise<void> {
  const from = await blockBox(page),
    to = await tile.boundingBox();
  if (!from || !to) throw new Error('block or sprite tile not found');
  await page.mouse.move(from.x + 18, from.y + 18);
  await page.mouse.down();
  await page.mouse.move(from.x + 120, from.y + 80, { steps: 6 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await expect(tile).toHaveClass(/droptarget/);
}

test('a script dropped on another sprite tile is copied there, and Undo removes the copy', async ({ page }) => {
  const errors = await boot(page);
  expect(await types(page)).toContain('ev_start');
  await page.click('#fabMain');
  await page.click('[data-f=surprise]');
  const tiles = page.locator('#spriteList .stile');
  await expect(tiles).toHaveCount(2);
  await tiles.nth(0).locator('.sth').click();

  await dragScriptToTile(page, tiles.nth(1));
  await expect(page.locator('#toast')).toContainText('Script copied to');
  await expect.poll(() => spriteXml(page, 1)).toContain('ev_start');
  /* the source keeps its script and the copy gets its own block ids */
  expect(await types(page)).toContain('ev_start');
  expect(await spriteXml(page, 0)).toContain('ev_start');
  const ids = await page.evaluate(() => {
    const source = KB.Blockly.getMainWorkspace()
      .getTopBlocks(false)
      .find((b) => b.type === 'ev_start');
    const doc = new DOMParser().parseFromString(KB.__test.proj.sprites[1].xml, 'text/xml');
    const copy = Array.from(doc.getElementsByTagName('block')).find((b) => b.getAttribute('type') === 'ev_start');
    return { source: source?.id ?? null, copy: copy?.getAttribute('id') ?? null };
  });
  expect(ids.source).toBeTruthy();
  expect(ids.copy).toBeTruthy();
  expect(ids.copy).not.toBe(ids.source);

  /* Undo removes only the copy; the original stays in the source sprite */
  await page.locator('#toast button').click();
  await expect(page.locator('#toast')).toContainText('Script copy removed');
  await expect.poll(() => spriteXml(page, 1)).not.toContain('ev_start');
  expect(await spriteXml(page, 0)).toContain('ev_start');
  expect(await types(page)).toContain('ev_start');

  /* dropping it on its own tile is a no-op: no copy is made and the script stays where it was */
  const before = await blockBox(page);
  await dragScriptToTile(page, tiles.nth(0));
  await expect.poll(() => types(page)).toContain('ev_start');
  expect(await spriteXml(page, 1)).not.toContain('ev_start');
  const after = await blockBox(page);
  expect(after && before && Math.abs(after.x - before.x) < 2 && Math.abs(after.y - before.y) < 2).toBe(true);

  /* drag it again and open the other sprite: both sprites have the code */
  await dragScriptToTile(page, tiles.nth(1));
  await tiles.nth(1).locator('.sth').click();
  await expect.poll(() => types(page)).toContain('ev_start');
  expect(await spriteXml(page, 0)).toContain('ev_start');
  expect(await spriteXml(page, 1)).toContain('ev_start');
  expect(errors).toEqual([]);
});

test('a dragged script stays in front of the stage and sprite panels', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fabMain');
  await page.click('[data-f=surprise]');
  const tiles = page.locator('#spriteList .stile');
  await expect(tiles).toHaveCount(2);
  await tiles.nth(0).locator('.sth').click();

  await dragScriptOverTile(page, tiles.nth(1));
  const layering = await page.evaluate(() => {
    const surface = document.querySelector<SVGElement>('.blocklyBlockDragSurface');
    const block = surface?.querySelector<SVGGElement>('.blocklyDraggable');
    const editor = document.querySelector('.edit')?.getBoundingClientRect();
    if (!surface || !block || !editor) return null;
    const rect = block.getBoundingClientRect();
    const clipping: string[] = [];
    for (let el = block.parentElement; el && el !== document.body; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible')
        clipping.push(`${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}:${style.overflow}`);
    }
    /* pointer-events are off on the drag surface; turn them on just for this hit test */
    surface.style.pointerEvents = 'all';
    block.style.pointerEvents = 'all';
    const left = Math.max(rect.left, editor.right + 10);
    const right = Math.min(rect.right, innerWidth - 10);
    const top = Math.max(rect.top, 10);
    const bottom = Math.min(rect.bottom, innerHeight - 10);
    /* a script has gaps between its blocks: aim at the middle of its largest visible block */
    let target: DOMRect | null = null;
    for (const path of Array.from(block.querySelectorAll<SVGPathElement>('path.blocklyPath'))) {
      const box = path.getBoundingClientRect();
      const cx = box.x + box.width / 2,
        cy = box.y + box.height / 2;
      if (cx <= editor.right + 10 || cx >= innerWidth - 10 || cy <= 10 || cy >= innerHeight - 10) continue;
      if (!target || box.width * box.height > target.width * target.height) target = box;
    }
    const hit = target && document.elementFromPoint(target.x + target.width / 2, target.y + target.height / 2);
    return {
      widthOverStage: right - left,
      heightVisible: bottom - top,
      clipping,
      onTop: !!hit && surface.contains(hit)
    };
  });
  if (!layering) throw new Error('dragged block or drag surface not found');
  expect(layering.widthOverStage).toBeGreaterThan(40);
  expect(layering.heightVisible).toBeGreaterThan(40);
  expect(layering.clipping).toEqual([]);
  expect(layering.onTop).toBe(true);

  await page.mouse.up();
  await expect(page.locator('#toast')).toContainText('Script copied to');
  expect(await types(page)).toContain('ev_start');
  expect(await spriteXml(page, 0)).toContain('ev_start');
  await expect.poll(() => spriteXml(page, 1)).toContain('ev_start');
  expect(errors).toEqual([]);
});
