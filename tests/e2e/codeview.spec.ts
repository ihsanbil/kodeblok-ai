/* The code view both ways (owner 2026-12-22: "editor di bahasa python jadi nanti ke convert juga ke block, jadi
   saling bisa edit", "bahkan javascript juga"; docs/adr/0016-code-view-both-ways.md). */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  Blockly: { getMainWorkspace(): { getAllBlocks(o: boolean): { type: string }[]; undo(redo: boolean): void } };
  __test: { loadExample(k: string): void };
};
const blockTypes = (page: Page) =>
  page.evaluate(() =>
    KB.Blockly.getMainWorkspace()
      .getAllBlocks(true)
      .map((b) => b.type)
  );
/** put text in the code editor as a student would paste it (no automatic indent) */
async function typeCode(page: Page, text: string) {
  await page.locator('#pyCode .cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
}

test('Python typed on the micro:bit becomes blocks, and the blocks become Python again', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  const before = await blockTypes(page);
  await page.click('#pyTab');
  await expect(page.locator('#pyCode')).toContainText('from microbit import *');
  await expect(page.locator('#pyNote')).toHaveAttribute('data-state', 'ok');
  await typeCode(page, 'display.scroll("Hi")\nwhile True:\n    display.show(Image.HEART)\n    sleep(500)\n');
  await expect(page.locator('#pyNote')).toHaveAttribute('data-state', 'ok', { timeout: 4000 });
  await page.click('#blocksTab');
  await expect(page.locator('#pyPane')).toBeHidden();
  const types = await blockTypes(page);
  expect(types).toEqual(expect.arrayContaining(['mb_onstart', 'mb_showstr', 'mb_forever', 'mb_showicon', 'mb_pause']));
  /* stacks that grew from the code never lie over each other */
  const overlaps = await page.evaluate(() => {
    type R = { left: number; right: number; top: number; bottom: number };
    const ws = KB.Blockly.getMainWorkspace() as unknown as {
      getTopBlocks(o: boolean): { getBoundingRectangle(): R }[];
    };
    const rs = ws.getTopBlocks(true).map((b) => b.getBoundingRectangle());
    let n = 0;
    for (let i = 0; i < rs.length; i++)
      for (let j = 0; j < i; j++) {
        const [a, b] = [rs[j] as R, rs[i] as R];
        if (b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top) n++;
      }
    return n;
  });
  expect(overlaps).toBe(0);
  /* one undo takes the whole code change back */
  await page.evaluate(() => KB.Blockly.getMainWorkspace().undo(false));
  expect(await blockTypes(page)).toEqual(before);
  await page.evaluate(() => KB.Blockly.getMainWorkspace().undo(true));
  /* back in the code: the code the blocks make, tidy */
  await page.click('#pyTab');
  await expect(page.locator('#pyCode')).toContainText("display.scroll(str('Hi'))");
  await expect(page.locator('#pyCode')).toContainText('display.show(Image.HEART)');
  expect(errors).toEqual([]);
});

test('a line that is not a block yet is marked, and leaving asks first', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  await page.click('#pyTab');
  await expect(page.locator('#pyNote')).toHaveAttribute('data-state', 'ok');
  const before = await blockTypes(page);
  await typeCode(page, 'display.scroll("a")\ndisplay.scrol("b")\n');
  await expect(page.locator('#pyNote')).toHaveAttribute('data-state', 'error', { timeout: 4000 });
  await expect(page.locator('#pyNoteText')).toContainText('Line 2');
  await expect(page.locator('#pyCode .cm-lintRange-error')).toHaveCount(1);
  /* the blocks did not change */
  expect(await blockTypes(page)).toEqual(before);
  await page.click('#blocksTab');
  await expect(page.locator('#codeLeaveModal')).toBeVisible();
  await expect(page.locator('#codeLeaveLine')).toContainText('display.scrol');
  await page.click('#codeLeaveFix');
  await expect(page.locator('#codeLeaveModal')).toBeHidden();
  await expect(page.locator('#pyPane')).toBeVisible();
  /* the draft survives a reload */
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await page.click('#pyTab');
  await expect(page.locator('#pyCode')).toContainText('display.scrol("b")');
  await expect(page.locator('#pyNote')).toHaveAttribute('data-state', 'error', { timeout: 4000 });
  await page.click('#blocksTab');
  await page.click('#codeLeaveDrop');
  await expect(page.locator('#pyPane')).toBeHidden();
  expect(await blockTypes(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('JavaScript: on every board, both ways', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'uno');
  await page.waitForTimeout(300);
  await expect(page.locator('#pyTab')).toBeHidden();
  await page.click('#jsTab');
  await typeCode(page, 'basic.forever(function () {\n    pins.digitalWrite("D13", 1)\n    basic.pause(200)\n})\n');
  await expect(page.locator('#pyNote')).toHaveAttribute('data-state', 'ok', { timeout: 4000 });
  await page.click('#blocksTab');
  expect(await blockTypes(page)).toEqual(expect.arrayContaining(['mb_forever', 'pn_dwrite', 'mb_pause']));
  await page.click('#jsTab');
  await expect(page.locator('#pyCode')).toContainText('pins.digitalWrite("D13", 1)');
  expect(errors).toEqual([]);
});

test('a program with blocks that have no Python yet is read only there, and editable in JavaScript', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  /* "set brightness" has no MicroPython on the micro:bit yet */
  await page.selectOption('#boardSel', 'microbit');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    type Blk = {
      type: string;
      initSvg(): void;
      render(): void;
      previousConnection: unknown;
      getInput(n: string): { connection: { connect(c: unknown): void } };
    };
    const ws = KB.Blockly.getMainWorkspace() as unknown as {
      getTopBlocks(o: boolean): Blk[];
      newBlock(t: string): Blk;
    };
    const start = ws.getTopBlocks(false).find((b) => b.type === 'mb_onstart');
    const b = ws.newBlock('ld_setbright');
    b.initSvg();
    b.render();
    start?.getInput('DO').connection.connect(b.previousConnection);
  });
  await page.click('#pyTab');
  await expect(page.locator('#pyNote')).toHaveAttribute('data-state', 'readonly', { timeout: 4000 });
  await expect(page.locator('#pyNoteText')).toContainText('set brightness');
  await expect(page.locator('#pyCode .cm-content')).toHaveAttribute('contenteditable', 'false');
  await page.click('#jsTab');
  await expect(page.locator('#pyNote')).toHaveAttribute('data-state', 'ok', { timeout: 4000 });
  await expect(page.locator('#pyCode')).toContainText('led.setBrightness(');
  expect(errors).toEqual([]);
});
