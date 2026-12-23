/* The block palette in the pattern of the micro:bit block editor: a list of categories with an icon and a name;
   choosing one opens its blocks next to the list; "Advanced" folds more categories away. */
import { test, expect } from '@playwright/test';
import { boot, dragFromPalette, dragIntoMouth, palette, tapCategory } from './palette.helpers';

declare const KB: {
  Blockly: { getMainWorkspace(): unknown };
  __test: { run(): void; sim: { leds: number[] }; console: string[] };
};

test('desktop: a category opens its blocks; dragging a block out closes them and adds the block', async ({ page }) => {
  const errors = await boot(page);
  expect(await palette(page)).toMatchObject({ open: false, selected: null });
  await tapCategory(page, 'Basic');
  await page.waitForTimeout(400);
  expect(await palette(page)).toMatchObject({ open: true, selected: 'Basic' });
  const flyout = page.locator('.blocklyFlyout:visible');
  for (const words of ['show number', 'show leds', 'show icon', 'forever', 'on start'])
    await expect(flyout.getByText(words, { exact: true }).first()).toBeVisible();
  const before = (await palette(page)).blocks;
  await dragFromPalette(page, 'basic_blocks');
  const after = await palette(page);
  expect(after.blocks).toBeGreaterThan(before);
  expect(after.open).toBe(false);
  expect(errors).toEqual([]);
});

test('Advanced folds Functions, Arrays, Text, Pins and Serial away until it is opened', async ({ page }) => {
  const errors = await boot(page);
  const row = (name: string) =>
    page.locator('#blocklyDiv .blocklyToolboxCategory', { hasText: new RegExp('^\\s*' + name + '\\s*$') });
  for (const name of ['Basic', 'Input', 'Music', 'LED', 'Radio', 'Loops', 'Logic', 'Variables', 'Math', 'Advanced'])
    await expect(row(name)).toBeVisible();
  for (const name of ['Functions', 'Arrays', 'Text', 'Pins', 'Serial']) await expect(row(name)).toBeHidden();
  await row('Advanced').click();
  for (const name of ['Functions', 'Arrays', 'Text', 'Pins', 'Serial']) await expect(row(name)).toBeVisible();
  /* each row shows the category colour */
  const colour = await row('Basic').evaluate((e) => getComputedStyle(e).borderLeftColor);
  expect(colour).toBe('rgb(30, 144, 255)');
  expect(errors).toEqual([]);
});

test('the board picker changes the palette: ESP32 has Pins and no LED screen or Radio', async ({ page }) => {
  const errors = await boot(page);
  const row = (name: string) =>
    page.locator('#blocklyDiv .blocklyToolboxCategory', { hasText: new RegExp('^\\s*' + name + '\\s*$') });
  await page.selectOption('#boardSel', 'esp32');
  await expect(row('Radio')).toHaveCount(0);
  await expect(row('LED')).toHaveCount(0);
  await tapCategory(page, 'Pins');
  await expect(page.locator('.blocklyFlyout:visible').getByText('set built-in LED', { exact: true })).toBeVisible();
  await page.selectOption('#boardSel', 'microbit');
  await expect(row('Radio')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a new project starts with "on start" and "forever"; the "code area is empty" hint shows when it is cleared', async ({
  page
}) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=blank]');
  expect(
    await page.evaluate(() =>
      (KB.Blockly.getMainWorkspace() as unknown as { getTopBlocks(o: boolean): { type: string }[] })
        .getTopBlocks(true)
        .map((b) => b.type)
    )
  ).toEqual(['mb_onstart', 'mb_forever']);
  await page.evaluate(() => (KB.Blockly.getMainWorkspace() as unknown as { clear(): void }).clear());
  await expect(page.locator('#emptyHint b').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('block shapes: rounded inputs, readable bold white text, "forever" has a mouth, "if" has no gear', async ({
  page
}) => {
  const errors = await boot(page);
  await tapCategory(page, 'Basic');
  await page.waitForTimeout(500);
  const box = async (sel: string) =>
    (await page.locator(`.blocklyFlyout ${sel} > path.blocklyPath`).first().boundingBox()) ?? { height: NaN };
  const S = 0.8;
  const pause = (await box('g.mb_pause')).height;
  expect(pause).toBeGreaterThan(40 * S - 2);
  expect(pause).toBeLessThan((48 + 8) * S);
  const text = page.locator('.blocklyFlyout g.mb_pause > g.blocklyLabelField text').first();
  expect((await text.boundingBox())?.height ?? NaN).toBeLessThan(24 * S);
  expect(await text.evaluate((e) => getComputedStyle(e).fill)).toBe('rgb(255, 255, 255)');
  expect((await box('g.mb_forever')).height).toBeGreaterThan(pause * 1.5);
  /* show leds: 25 LEDs; a click turns one on */
  const leds = page.locator('.blocklyFlyout g.mb_showleds .kbLed');
  await expect(leds).toHaveCount(25);
  /* an unlit cell is dark in the block, not white (regression: the renderer painted every cell white) */
  expect(await leds.first().evaluate((e) => getComputedStyle(e).fill)).not.toBe('rgb(255, 255, 255)');
  await tapCategory(page, 'Logic');
  await page.waitForTimeout(400);
  await expect(page.locator('.blocklyFlyout g.controls_if .blocklyIconGroup')).toHaveCount(0);
  const icon = await page.locator('#blocklyDiv .kbCatIcon').first().boundingBox();
  expect(Math.round(icon?.width ?? 0)).toBe(22);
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
        edgeGap: Math.round(box('#editPane').left - box('#rightPane').right)
      };
    });
    expect(f.lastVisible).toBe(true);
    for (const p of f.panels) expect(p, p.s).toMatchObject({ radius: 0, shadow: 'none' });
    expect(f.gap).toBe('0px');
    expect(Math.abs(f.edgeGap)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  }
});

test('the board panel sits left of the code (as in the micro:bit block editor): simulator, then Console', async ({
  page
}) => {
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
  expect(right.x + right.width).toBeLessThanOrEqual(edit.x + 1);
  expect(errors).toEqual([]);
});

test('a block dragged from the palette into "on start" runs and shows on the simulator', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=blank]');
  await page.waitForTimeout(300);
  await tapCategory(page, 'Basic');
  await dragIntoMouth(page, 'mb_showicon', 'mb_onstart');
  /* the block now sits inside "on start" */
  expect(
    await page.evaluate(() => {
      const ws = KB.Blockly.getMainWorkspace() as {
        getBlocksByType(t: string, o: boolean): { getParent(): { type: string } | null }[];
      };
      return ws.getBlocksByType('mb_showicon', false)[0]?.getParent()?.type ?? null;
    })
  ).toBe('mb_onstart');
  await page.click('#flagBtn');
  /* the heart (the first icon) lights up 16 of the 25 LEDs */
  await expect.poll(() => page.evaluate(() => KB.__test.sim.leds.filter((v) => v > 0).length)).toBe(16);
  await expect(page.locator('#simLeds .led.on')).toHaveCount(16);
  expect(errors).toEqual([]);
});

test('pressing button A on the simulator runs "on button A pressed"; quick presses are not lost (Counting example)', async ({
  page
}) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-act=examples]');
  await page.click('#exCards [data-ex=count]');
  await page.click('#flagBtn');
  await page.waitForTimeout(800);
  const a = page.getByRole('button', { name: 'Button A' });
  await a.click();
  await a.click();
  await expect.poll(() => page.evaluate(() => KB.__test.console)).toEqual(['1', '2']);
  expect(errors).toEqual([]);
});

test('a chosen category stays filled with its colour under the pointer (white text stays readable)', async ({
  page
}) => {
  const errors = await boot(page);
  await tapCategory(page, 'Loops');
  const row = page.locator('#blocklyDiv .kbCatSelected').first();
  await row.hover();
  const [bg, cat] = await row.evaluate((el) => {
    const probe = document.createElement('div');
    probe.style.color = getComputedStyle(el).getPropertyValue('--cat');
    document.body.append(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return [getComputedStyle(el).backgroundColor, want];
  });
  expect(bg).toBe(cat);
  expect(errors).toEqual([]);
});
