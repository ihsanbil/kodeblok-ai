/* Phase 0B.2: an always-open palette like the one block coders know; clicking a category scrolls to its blocks. */
import { test, expect } from '@playwright/test';
import { boot, dragFromPalette, palette, tapCategory } from './palette.helpers';

declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      getAllBlocks(o: boolean): { showContextMenu(e: Event): void }[];
      getMetrics(): { absoluteLeft: number; viewWidth: number };
      newBlock(t: string): { initSvg(): void; render(): void };
    };
  };
};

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

test('a palette refresh does not close an open block menu', async ({ page }) => {
  const errors = await boot(page);
  await dragFromPalette(page, 'mo_blocks');
  await page.evaluate(() => {
    const ws = KB.Blockly.getMainWorkspace();
    const block = ws.getAllBlocks(false)[0];
    /* a block change makes the palette rebuild itself after 100 ms, disposing the blocks drawn in it */
    const say = ws.newBlock('lk_say');
    say.initSvg();
    say.render();
    /* open the menu inside that window: rebuilding the palette must wait, not close the menu */
    block.showContextMenu(new MouseEvent('contextmenu', { bubbles: true, clientX: 500, clientY: 300 }));
  });
  const menu = page.locator('.blocklyContextMenu');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('Duplicate');
  await page.waitForTimeout(300);
  await expect(menu).toBeVisible();
  expect(errors).toEqual([]);
});

test('the palette can be hidden so the code canvas uses the full width', async ({ page }) => {
  const errors = await boot(page);
  const view = () =>
    page.evaluate(() => {
      const m = KB.Blockly.getMainWorkspace().getMetrics();
      return { left: Math.round(m.absoluteLeft), width: Math.round(m.viewWidth) };
    });
  const before = await view();
  expect(before.left).toBeGreaterThan(200);
  await page.click('#blocksBtn');
  await expect(page.locator('.blocklyFlyout')).toBeHidden();
  await expect(page.locator('.blocklyToolbox')).toBeHidden();
  await expect(page.locator('#blocksBtn')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await view()).left).toBe(0);
  await expect.poll(async () => (await view()).width).toBeGreaterThan(before.width + 250);
  /* the choice is remembered on the next visit */
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await expect(page.locator('#blocksBtn')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.blocklyFlyout')).toBeHidden();
  await expect.poll(async () => (await view()).left).toBe(0);
  await page.click('#blocksBtn');
  await expect(page.locator('.blocklyFlyout')).toBeVisible();
  await expect(page.locator('.blocklyToolbox')).toBeVisible();
  await expect.poll(async () => (await view()).left).toBe(before.left);
  expect(errors).toEqual([]);
});

test('the start block shows a green flag, not a play icon', async ({ page }) => {
  const errors = await boot(page);
  await tapCategory(page, 'Events');
  await page.waitForTimeout(400);
  const start = page.locator('.blocklyFlyout .ev_blocks').first();
  const flags = start.locator('image');
  await expect(flags).toHaveCount(1);
  expect(await flags.first().getAttribute('xlink:href')).toContain('data:image/svg+xml');
  await expect(start).toContainText('when');
  await expect(start).toContainText('clicked');
  await expect(start).not.toContainText('Run');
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

test('blocks have the sizes students know from Scratch: 48-unit blocks, 32-unit inputs, zoom 0.675', async ({
  page
}) => {
  const errors = await boot(page);
  await tapCategory(page, 'Control');
  await page.waitForTimeout(600);
  const box = async (sel: string) =>
    (await page.locator(`.blocklyFlyout ${sel} > path.blocklyPath`).first().boundingBox()) ?? { height: NaN };
  /* on a desktop screen the normal zoom is Scratch's 0.675: a stack block is 48 units + an 8-unit notch below */
  const S = 0.675;
  const wait = (await box('g.ct_wait')).height;
  expect(wait).toBeGreaterThan((48 + 8) * S - 2);
  expect(wait).toBeLessThan((48 + 8) * S + 4);
  const input = (await box('g.ct_wait g.math_number')).height;
  expect(input).toBeGreaterThan(32 * S - 2);
  expect(input).toBeLessThan(32 * S + 3);
  /* block text is 12 pt (16 px) at that zoom, like Scratch: about 11 px on screen */
  const text = await page.locator('.blocklyFlyout g.ct_wait > g.blocklyLabelField text').first().boundingBox();
  expect(text?.height ?? NaN).toBeLessThan(16);
  /* forever: word on top, mouth on its own row (not beside the word); "if" has no gear */
  expect((await box('g.ct_forever')).height).toBeGreaterThan(wait * 1.5);
  await expect(page.locator('.blocklyFlyout g.controls_if .blocklyIconGroup')).toHaveCount(0);
  /* category balls: flat 20 px circles */
  const ball = await page.locator('#blocklyDiv .kbCatIcon').first().boundingBox();
  expect(Math.round(ball?.width ?? 0)).toBe(20);
  expect(errors).toEqual([]);
});

/** One joined layout (no floating rounded cards) where the Extensions button never covers a category. */
async function layoutFacts(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const box = (sel: string) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error('missing ' + sel);
      return el.getBoundingClientRect();
    };
    const ext = box('#extBtn');
    const tb = document.querySelector<HTMLElement>('.blocklyToolbox');
    if (!tb) throw new Error('missing toolbox');
    tb.scrollTop = tb.scrollHeight;
    const rows = [...tb.querySelectorAll('.blocklyToolboxCategory')].map((r) => r.getBoundingClientRect());
    const last = rows[rows.length - 1];
    const tbBox = tb.getBoundingClientRect();
    const covered = rows.filter((r) => r.bottom > ext.top + 1 && r.top < ext.bottom && r.top < tbBox.bottom).length;
    const panels = ['#editPane', '#rightPane', '#stageWrap', '#spritePane', '#stagePane'].map((s) => {
      const el = document.querySelector(s);
      if (!el) throw new Error('missing ' + s);
      const cs = getComputedStyle(el);
      return { s, radius: parseFloat(cs.borderTopLeftRadius), shadow: cs.boxShadow };
    });
    const work = getComputedStyle(document.querySelector('.work') ?? document.body);
    return {
      covered,
      lastVisible: last.bottom <= ext.top + 1,
      extInside: ext.left >= tbBox.left - 1 && ext.right <= tbBox.right + 1,
      panels,
      gap: work.columnGap,
      edgeGap: Math.round(box('#rightPane').left - box('#editPane').right)
    };
  });
}

test('the layout is one joined screen and the Extensions button covers no category (regression)', async ({ page }) => {
  for (const size of [
    { width: 1400, height: 900 },
    { width: 1200, height: 750 }
  ]) {
    await page.setViewportSize(size);
    const errors = await boot(page);
    const f = await layoutFacts(page);
    expect(f.covered).toBe(0);
    expect(f.lastVisible).toBe(true);
    expect(f.extInside).toBe(true);
    for (const p of f.panels) expect(p, p.s).toMatchObject({ radius: 0, shadow: 'none' });
    expect(f.gap).toBe('0px');
    expect(Math.abs(f.edgeGap)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  }
});

test('small stage mode leaves no empty space beside the stage and gives the code area more room (regression)', async ({
  page
}) => {
  await page.setViewportSize({ width: 1200, height: 750 });
  const errors = await boot(page);
  const measure = () =>
    page.evaluate(() => {
      const r = (s: string) => (document.querySelector(s) as HTMLElement).getBoundingClientRect();
      return { stage: r('#stage'), right: r('#rightPane'), edit: r('#editPane'), flyout: r('.blocklyMainBackground') };
    });
  const before = await measure();
  await page.click('#sizeBtn');
  await page.waitForTimeout(200);
  const after = await measure();
  /* the stage fills its column: no blank strip on its right */
  expect(Math.abs(after.stage.right - after.right.right)).toBeLessThan(2);
  expect(Math.abs(after.stage.left - after.right.left)).toBeLessThan(2);
  expect(after.stage.width).toBeLessThan(before.stage.width);
  expect(after.edit.width).toBeGreaterThan(before.edit.width + 100);
  /* the code area really uses the new room */
  expect(after.flyout.right).toBeGreaterThan(before.flyout.right + 100);
  /* the sprite's numbers still fit in their boxes */
  await page.fill('#pX', '-240');
  await page.fill('#pDir', '-180');
  for (const id of ['#pX', '#pY', '#pSize', '#pDir'])
    expect(await page.locator(id).evaluate((e) => (e as HTMLInputElement).scrollWidth <= e.clientWidth)).toBe(true);
  /* and back again */
  await page.click('#sizeBtn');
  await page.waitForTimeout(200);
  const back = await measure();
  expect(Math.round(back.stage.width)).toBe(Math.round(before.stage.width));
  expect(errors).toEqual([]);
});
