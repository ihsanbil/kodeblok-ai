/* Layout at the screen sizes students use (owner, 2026-12-19: "kacau sekali kaku, jelek, nabrak"; tablet Android
   landscape). Nothing may overflow, be cut off or sit on top of something else. */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: { __test: { loadExample(k: string): void } };

const SIZES = [
  { name: 'tablet 1280×800', width: 1280, height: 800 },
  { name: 'tablet 960×600', width: 960, height: 600 },
  { name: 'laptop 1366×768', width: 1366, height: 768 },
  { name: 'desktop 1920×1080', width: 1920, height: 1080 }
];

type Box = { x: number; y: number; width: number; height: number };
const box = async (page: Page, sel: string): Promise<Box> => {
  const b = await page.locator(sel).first().boundingBox();
  if (!b) throw new Error(`${sel} is not shown`);
  return b;
};
const inside = (a: Box, outer: Box) =>
  a.x >= outer.x - 0.5 && a.y >= outer.y - 0.5 && a.x + a.width <= outer.x + outer.width + 0.5;
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

for (const size of SIZES) {
  for (const example of ['blink', 'hello']) {
    test(`${size.name}, ${example === 'blink' ? 'ESP32' : 'micro:bit'}: nothing is cut off or overlaps`, async ({
      page
    }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      const errors = await boot(page);
      await page.evaluate((k) => KB.__test.loadExample(k), example);
      await page.waitForTimeout(400);
      const aside = await box(page, '#rightPane');
      /* the board column never scrolls sideways */
      const sideways = await page.evaluate(() => {
        const r = document.getElementById('rightPane');
        return r ? r.scrollWidth - r.clientWidth : 0;
      });
      expect(sideways).toBeLessThanOrEqual(1);
      /* the board picker and Connect fit side by side, inside the column */
      const sel = await box(page, '#boardSel');
      const con = await box(page, '#connectBtn');
      expect(inside(sel, aside)).toBe(true);
      expect(inside(con, aside)).toBe(true);
      expect(overlap(sel, con)).toBe(false);
      /* the simulator's controls: one row, inside the bench */
      const bench = await box(page, '#bench');
      const run = await box(page, '#flagBtn');
      const full = await box(page, '#fullBtn');
      expect(Math.abs(run.y + run.height / 2 - (full.y + full.height / 2))).toBeLessThan(4);
      expect(inside(full, bench)).toBe(true);
      /* the code area fills its pane (no blank strip beside it) */
      const edit = await box(page, '#editPane');
      const ws = await box(page, '#blocklyDiv .blocklySvg');
      expect(Math.abs(ws.x + ws.width - (edit.x + edit.width))).toBeLessThan(2);
      /* the zoom pill doesn't cover the palette */
      const tool = await box(page, '#blocklyDiv .blocklyToolbox');
      expect(overlap(await box(page, '.zoombar'), tool)).toBe(false);
      expect(errors).toEqual([]);
    });
  }
}

test('phone and tablet portrait: the code area is the whole width', async ({ page }) => {
  for (const width of [500, 768, 900]) {
    await page.setViewportSize({ width, height: 900 });
    const errors = await boot(page);
    const ws = await box(page, '#blocklyDiv .blocklySvg');
    expect(Math.round(ws.x + ws.width)).toBeGreaterThanOrEqual(width - 2);
    expect(errors).toEqual([]);
  }
});

test('the panel under the simulator has tabs: Components and the Console', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  /* no components yet: the Console opens first, as before R4.6; Components is one tap away */
  await expect(page.locator('#partsTab')).toHaveText('Components');
  await expect(page.locator('#consTab')).toHaveAttribute('aria-selected', 'true');
  await page.locator('#partsTab').click();
  await expect(page.locator('[data-testid="components-panel"]')).toBeVisible();
  await expect(page.locator('#partsPane .modpad').first()).toBeVisible();
  /* a line from the program shows a dot on the Console tab while another tab is open */
  await page.locator('#flagBtn').click();
  await expect(page.locator('#consUnread')).toBeVisible();
  await page.locator('#consTab').click();
  await expect(page.locator('#console')).toContainText('Blinking!');
  await expect(page.locator('#consUnread')).toBeHidden();
  await page.locator('#stopBtn').click();
  /* the Components tab is always there, micro:bit included (R4.6) */
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  await expect(page.locator('#partsTab')).toBeVisible();
  await expect(page.locator('#partsTab')).toHaveText('Components');
  await page.locator('#partsTab').click();
  await expect(page.locator('[data-testid="components-panel"]')).toBeVisible();
  await page.locator('#consTab').click();
  await expect(page.locator('#consTab')).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});

test('one place for each action: one Run and one Stop on screen, undo and redo only in the pill', async ({ page }) => {
  const visible = (sel: string) =>
    page.locator(sel).evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length);
  for (const [width, height] of [
    [1280, 800],
    [500, 900]
  ] as const) {
    await page.setViewportSize({ width, height });
    const errors = await boot(page);
    expect(await visible('.flagBtn')).toBe(1);
    expect(await visible('.stopBtn')).toBe(1);
    if (width < 900) {
      await page.locator('.bnav button[data-v=board]').click();
      expect(await visible('.flagBtn')).toBe(1);
      expect(await visible('.stopBtn')).toBe(1);
      await page.locator('.bnav button[data-v=code]').click();
    }
    await expect(page.locator('[data-edit=undo], [data-edit=redo], #restartBtn, [data-act=js]')).toHaveCount(0);
    expect(errors).toEqual([]);
  }
});

/* Re-check 2026-12-22 (owner: "Analisa kembali"): the header, the output bar and the components chooser */
for (const size of SIZES.slice(0, 3)) {
  test(`${size.name}: header and output bar fit, the components chooser shows`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    const errors = await boot(page);
    await page.evaluate(() => KB.__test.loadExample('blink'));
    await page.waitForTimeout(400);
    /* every header item stays on screen */
    const right = await page.evaluate(() =>
      Math.max(
        ...[...document.querySelectorAll<HTMLElement>('.top > *')]
          .filter((e) => e.offsetParent)
          .map((e) => e.getBoundingClientRect().right)
      )
    );
    expect(right).toBeLessThanOrEqual(size.width + 0.5);
    /* the output tabs and their action button never sit on each other, whichever tab is open */
    for (const tab of ['#consTab', '#partsTab']) {
      await page.click(tab);
      const tabs = page.locator('.constabs .constab:visible');
      const action = page.locator('.consolebox .icob:visible');
      for (const a of await action.all()) {
        const ab = await a.boundingBox();
        for (const tb of await tabs.all()) {
          const t = await tb.boundingBox();
          if (ab && t) expect(overlap(ab, t)).toBe(false);
        }
      }
      /* all tabs fit: none is pushed out of sight */
      const hidden = await page.locator('.constabs').evaluate((e) => e.scrollWidth - e.clientWidth);
      expect(hidden).toBeLessThanOrEqual(1);
    }
    /* Add component opens a chooser the student can see */
    await page.click('[data-testid="component-add"]');
    await expect(page.locator('[data-testid="component-gallery"]')).toBeInViewport();
    expect(errors).toEqual([]);
  });
}

/* Proposals after the re-check (owner: "Okey lanjut", 2026-12-22) */
test('Blocks / Python / JavaScript switch above the code area', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  /* one place for the code: no MicroPython tab under the simulator */
  await expect(page.locator('.constabs #pyTab')).toHaveCount(0);
  await expect(page.locator('#codeSwitch')).toBeVisible();
  await expect(page.locator('#blocksTab')).toHaveAttribute('aria-selected', 'true');
  await page.click('#pyTab');
  await expect(page.locator('#pyPane')).toBeVisible();
  await expect(page.locator('#pyCode')).toContainText('from machine import Pin');
  /* the code fills the code area */
  const area = await page.locator('#codeView').boundingBox();
  const pane = await page.locator('#pyPane').boundingBox();
  expect(pane && area && pane.width >= area.width - 1 && pane.height >= area.height - 1).toBe(true);
  await expect(page.locator('.zoombar')).toBeHidden();
  /* the rest of the page stays where it was */
  expect((await page.locator('.top').boundingBox())?.y).toBe(0);
  await page.click('#blocksTab');
  await expect(page.locator('#pyPane')).toBeHidden();
  await expect(page.locator('.zoombar')).toBeVisible();
  /* a C++ board has no MicroPython: the Python tab goes, JavaScript stays (it is a text form of the blocks) */
  await page.click('#pyTab');
  await page.selectOption('#boardSel', 'uno');
  await page.waitForTimeout(300);
  await expect(page.locator('#codeSwitch')).toBeVisible();
  await expect(page.locator('#pyTab')).toBeHidden();
  await expect(page.locator('#jsTab')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#pyCode')).toContainText('basic.forever(function () {');
  expect(errors).toEqual([]);
});

test('example projects open as picture cards', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-act=examples]');
  await expect(page.locator('#exModal')).toBeVisible();
  await expect(page.locator('#exCards .excard')).toHaveCount(8);
  await expect(page.locator('#exCards .excard svg').first()).toBeVisible();
  await page.click('#exCards [data-ex=blink]');
  await expect(page.locator('#exModal')).toBeHidden();
  await expect(page.locator('#pname')).toHaveValue('Blinking light');
  await expect(page.locator('#boardSel')).toHaveValue('esp32');
  expect(errors).toEqual([]);
});

test('1280 × 800: the output panel gets room under a smaller board', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await page.waitForTimeout(300);
  const out = await page.locator('#consoleBox').boundingBox();
  expect(out && out.height).toBeGreaterThanOrEqual(240);
  expect(out && out.y + out.height).toBeLessThanOrEqual(800);
  expect(errors).toEqual([]);
});

/* Bug check 2026-12-22 (owner: "apakah project kita masih ada bug?"): windows close with Escape and take the focus */
test('Missions, Extensions and Examples close with Escape; the focus goes into the window and back', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  for (const [open, modal] of [
    ['#missionBtn', '#mModal'],
    ['button.extbtn', '#extModal']
  ] as const) {
    await page.click(open);
    await expect(page.locator(modal)).toHaveClass(/\bon\b/);
    await expect
      .poll(() => page.evaluate((m) => !!document.querySelector(m)?.contains(document.activeElement), modal))
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator(modal)).not.toHaveClass(/\bon\b/);
    /* the focus goes back to the page: to the button, or where Blockly had put it for its toolbox */
    if (open === '#missionBtn') await expect(page.locator(open)).toBeFocused();
    else expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  }
  await page.click('#fileBtn');
  await page.click('[data-act=examples]');
  await expect(page.locator('#exModal')).toHaveClass(/\bon\b/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#exModal')).not.toHaveClass(/\bon\b/);
  expect(errors).toEqual([]);
});
