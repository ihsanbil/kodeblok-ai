/* The colour field: a round dot on the block, round swatches, and "Pick from the stage" (owner's request 2026-12-22). */
import { expect, test } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      getAllBlocks(o: boolean): {
        type: string;
        getField(n: string): {
          getValue(): string;
          getSvgRoot(): SVGGElement;
          borderRect_: SVGRectElement | null;
        } | null;
      }[];
    };
  };
};

test('the colour on a block is a round dot and can be picked from the stage', async ({ page }) => {
  const errors = await boot(page);
  const dot = await page.evaluate(() => {
    const b = KB.Blockly.getMainWorkspace()
      .getAllBlocks(false)
      .find((x) => x.type === 'pn_color');
    const r = b?.getField('C')?.borderRect_;
    if (!r) throw new Error('no colour field');
    const w = Number(r.getAttribute('width')),
      h = Number(r.getAttribute('height')),
      rx = Number(r.getAttribute('rx'));
    return { round: Math.abs(w - h) < 0.5 && Math.abs(rx - h / 2) < 0.5 };
  });
  expect(dot.round).toBe(true);

  {
    const box = await page.evaluate(() => {
      const b = KB.Blockly.getMainWorkspace()
        .getAllBlocks(false)
        .find((x) => x.type === 'pn_color');
      const r = b?.getField('C')?.getSvgRoot().getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    });
    if (box) await page.mouse.click(box.x, box.y);
  }
  const grid = page.locator('.blocklyFieldColour');
  await expect(grid).toBeVisible();
  await expect(grid.locator('.blocklyFieldGridItem')).toHaveCount(28);
  expect(
    await grid
      .locator('.blocklyFieldGridItem')
      .first()
      .evaluate((e) => getComputedStyle(e).borderRadius)
  ).toBe('50%');

  await grid.locator('.kbPickStage').click();
  await expect(page.locator('.kbPickHint')).toBeVisible();
  const stage = page.locator('#stage');
  const sb = await stage.boundingBox();
  if (!sb) throw new Error('no stage');
  const at = { x: sb.x + sb.width * 0.9, y: sb.y + sb.height * 0.9 };
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('.kbPickHint')).toHaveCount(0);
  const [picked, pixel] = await page.evaluate(
    ([px, py]) => {
      const c = document.getElementById('stage') as HTMLCanvasElement;
      const r = c.getBoundingClientRect();
      const x = Math.floor(((px - r.left) * c.width) / r.width),
        y = Math.floor(((py - r.top) * c.height) / r.height);
      const one = document.createElement('canvas');
      one.width = one.height = 1;
      const g = one.getContext('2d', { willReadFrequently: true });
      g?.drawImage(c, x, y, 1, 1, 0, 0, 1, 1);
      const d = g?.getImageData(0, 0, 1, 1).data ?? [0, 0, 0];
      const hex = '#' + [d[0], d[1], d[2]].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('');
      const b = KB.Blockly.getMainWorkspace()
        .getAllBlocks(false)
        .find((q) => q.type === 'pn_color');
      return [b?.getField('C')?.getValue(), hex];
    },
    [at.x, at.y]
  );
  expect(picked).toBe(pixel);
  expect(errors).toEqual([]);
});

test('Esc cancels picking a colour from the stage', async ({ page }) => {
  await boot(page);
  const before = await page.evaluate(() =>
    KB.Blockly.getMainWorkspace()
      .getAllBlocks(false)
      .find((x) => x.type === 'pn_color')
      ?.getField('C')
      ?.getValue()
  );
  const box = await page.evaluate(() => {
    const r = KB.Blockly.getMainWorkspace()
      .getAllBlocks(false)
      .find((x) => x.type === 'pn_color')
      ?.getField('C')
      ?.getSvgRoot()
      .getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  if (!box) throw new Error('no colour field');
  await page.mouse.click(box.x, box.y);
  await page.locator('.kbPickStage').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.kbPickHint')).toHaveCount(0);
  const after = await page.evaluate(() =>
    KB.Blockly.getMainWorkspace()
      .getAllBlocks(false)
      .find((x) => x.type === 'pn_color')
      ?.getField('C')
      ?.getValue()
  );
  expect(after).toBe(before);
});
