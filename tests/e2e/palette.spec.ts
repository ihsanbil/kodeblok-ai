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
  await tapCategory(page, 'Serial');
  await page.waitForTimeout(500);
  const before = (await palette(page)).blocks;
  await dragFromPalette(page, 'sr_blocks');
  const after = await palette(page);
  expect(after.blocks).toBeGreaterThan(before);
  expect(after.open).toBe(true);
  expect(errors).toEqual([]);
});

test('broadcast and "when I receive" offer the project\'s messages and "New message…"', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=ping]');
  await page.waitForTimeout(400);
  await tapCategory(page, 'Events');
  await page.waitForTimeout(500);
  /* the message menu of the palette's send block */
  await page.locator('.blocklyFlyout .ev_blocks .blocklyDropdownField', { hasText: 'ping' }).first().click();
  const menu = page.locator('.blocklyDropdownMenu .blocklyMenuItem');
  await expect(menu.filter({ hasText: 'ping' })).toHaveCount(1);
  await expect(menu.filter({ hasText: 'New message…' })).toHaveCount(1);
  await page.keyboard.press('Escape');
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

test('blocks have the sizes students know from other block tools: 48-unit blocks, 32-unit inputs, zoom 0.675', async ({
  page
}) => {
  const errors = await boot(page);
  await tapCategory(page, 'Control');
  await page.waitForTimeout(600);
  const box = async (sel: string) =>
    (await page.locator(`.blocklyFlyout ${sel} > path.blocklyPath`).first().boundingBox()) ?? { height: NaN };
  /* on a desktop screen the normal zoom is 0.675: a stack block is 48 units + an 8-unit notch below */
  const S = 0.675;
  const wait = (await box('g.ct_wait')).height;
  expect(wait).toBeGreaterThan((48 + 8) * S - 2);
  expect(wait).toBeLessThan((48 + 8) * S + 4);
  const input = (await box('g.ct_wait g.math_number')).height;
  expect(input).toBeGreaterThan(32 * S - 2);
  expect(input).toBeLessThan(32 * S + 3);
  /* block text is 12 pt (16 px) at that zoom: about 11 px on screen */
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

/** One joined layout: no floating rounded cards, and every category fits in the category column. */
test('the layout is one joined screen and every category can be reached (regression)', async ({ page }) => {
  for (const size of [
    { width: 1400, height: 900 },
    { width: 1200, height: 750 }
  ]) {
    await page.setViewportSize(size);
    const errors = await boot(page);
    const f = await page.evaluate(() => {
      const box = (sel: string) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error('missing ' + sel);
        return el.getBoundingClientRect();
      };
      const tb = document.querySelector<HTMLElement>('.blocklyToolbox');
      if (!tb) throw new Error('missing toolbox');
      tb.scrollTop = tb.scrollHeight;
      const rows = [...tb.querySelectorAll('.blocklyToolboxCategory')].map((r) => r.getBoundingClientRect());
      const last = rows[rows.length - 1];
      const panels = ['#editPane', '#rightPane'].map((s) => {
        const cs = getComputedStyle(document.querySelector(s) as Element);
        return { s, radius: parseFloat(cs.borderTopLeftRadius), shadow: cs.boxShadow };
      });
      const work = getComputedStyle(document.querySelector('.work') ?? document.body);
      return {
        lastVisible: !!last && last.bottom <= tb.getBoundingClientRect().bottom + 1,
        panels,
        gap: work.columnGap,
        edgeGap: Math.round(box('#rightPane').left - box('#editPane').right)
      };
    });
    expect(f.lastVisible).toBe(true);
    for (const p of f.panels) expect(p, p.s).toMatchObject({ radius: 0, shadow: 'none' });
    expect(f.gap).toBe('0px');
    expect(Math.abs(f.edgeGap)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  }
});

test('the board panel: the simulator and the Console sit beside the code without covering it', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 750 });
  const errors = await boot(page);
  const r = (s: string) => page.locator(s).first().boundingBox();
  const sim = await r('#simHost svg');
  const cons = await r('#consoleBox');
  const right = await r('#rightPane');
  const edit = await r('#editPane');
  if (!sim || !cons || !right || !edit) throw new Error('missing');
  expect(sim.x).toBeGreaterThanOrEqual(right.x - 1);
  expect(sim.x + sim.width).toBeLessThanOrEqual(right.x + right.width + 1);
  expect(cons.y).toBeGreaterThanOrEqual(sim.y + sim.height - 1);
  expect(edit.x + edit.width).toBeLessThanOrEqual(right.x + 1);
  expect(errors).toEqual([]);
});
