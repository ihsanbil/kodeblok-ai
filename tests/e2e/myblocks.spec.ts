/* Functions: "Make a Function" asks for a name, inputs and labels; the function block keeps its inputs. */
import { test, expect, type Page } from '@playwright/test';
import { boot, tapCategory } from './palette.helpers';

type Blk = {
  type: string;
  id: string;
  getFieldValue(n: string): unknown;
  getInput(n: string): { connection: { targetBlock(): Blk | null } } | null;
  getRelativeToSurfaceXY(): { x: number; y: number };
  getSvgRoot(): SVGElement;
};
declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      getBlocksByType(t: string, o: boolean): Blk[];
      getAllBlocks(o: boolean): Blk[];
      newBlock(
        t: string
      ): Blk & { initSvg(): void; render(): void; nextConnection: unknown; previousConnection: unknown };
    };
    Xml: { domToText(e: Element): string; blockToDom(b: Blk): Element };
  };
  __test: { console: string[]; serialize(): string };
};

const flyout = (page: Page) => page.locator('.blocklyFlyout:visible');
const count = (page: Page, type: string) =>
  page.evaluate((t) => KB.Blockly.getMainWorkspace().getBlocksByType(t, false).length, type);

async function makeBlock(page: Page) {
  await page.click('#fileBtn');
  await page.click('[data-ex=blank]');
  await tapCategory(page, 'Functions');
  await flyout(page).getByText('Make a Function...').click();
  await expect(page.locator('#mbModal')).toBeVisible();
  await expect(page.locator('#mbTitle')).toHaveText('Make a Function');
  await page.locator('#mbPrev input').first().fill('jump');
  await page.click('.mbadd [data-add=s]');
  await page.locator('#mbPrev .mbs input').fill('height');
  await page.click('.mbadd [data-add=l]');
  await page.locator('#mbPrev .mbl input').nth(1).fill('high');
  await page.click('#mbOk');
  await expect(page.locator('#mbModal')).toBeHidden();
}

test('Make a Function: a function block appears, the palette offers the new block, and it runs with its input', async ({
  page
}) => {
  const errors = await boot(page);
  await makeBlock(page);
  expect(await count(page, 'my_define')).toBe(1);
  /* the define block holds its input as a block, named like in the dialog */
  expect(await count(page, 'my_arg')).toBe(1);
  await expect(page.locator('.blocklyMainBackground')).toBeVisible();
  await tapCategory(page, 'Functions');
  await expect(flyout(page).getByText('jump', { exact: true })).toBeVisible();
  await expect(flyout(page).getByText('high', { exact: true })).toBeVisible();

  /* build: when run → jump (7) high; define jump (height) high → print (height) */
  await page.evaluate(() => {
    const ws = KB.Blockly.getMainWorkspace() as unknown as {
      getBlocksByType(t: string, o: boolean): { nextConnection: { connect(c: unknown): void } }[];
    };
    const xml = (
      window as unknown as {
        KB: {
          Blockly: {
            utils: { xml: { textToDom(s: string): Element } };
            Xml: { domToBlock(e: Element, w: unknown): { previousConnection: unknown } };
          };
        };
      }
    ).KB.Blockly;
    const d = ws.getBlocksByType('my_define', false)[0];
    const s = xml.Xml.domToBlock(
      xml.utils.xml.textToDom(
        '<block xmlns="https://developers.google.com/blockly/xml" type="sr_line"><value name="T"><block type="my_arg"><field name="A">height</field></block></value></block>'
      ),
      ws
    );
    d?.nextConnection.connect(s.previousConnection);
    const def = d as unknown as { saveExtraState(): { proccode: string; argids: string[]; argnames: string[] } };
    const st = def.saveExtraState();
    xml.Xml.domToBlock(
      xml.utils.xml.textToDom(
        `<block xmlns="https://developers.google.com/blockly/xml" type="mb_onstart" x="400" y="40"><statement name="DO"><block type="my_call"><mutation proccode="${st.proccode}" argids='${JSON.stringify(st.argids)}' argnames='${JSON.stringify(st.argnames)}'></mutation><value name="${st.argids[0]}"><block type="math_number"><field name="NUM">7</field></block></value></block></statement></block>`
      ),
      ws
    );
  });
  await page.click('#flagBtn');
  await expect.poll(() => page.evaluate(() => KB.__test.console)).toEqual(['7']);
  expect(errors).toEqual([]);
});

test('dragging an input out of define gives a copy; Edit renames the block and its input everywhere', async ({
  page
}) => {
  const errors = await boot(page);
  await makeBlock(page);
  const where = () =>
    page.evaluate(() => {
      const a = KB.Blockly.getMainWorkspace().getBlocksByType('my_arg', false)[0];
      const r = a?.getSvgRoot().getBoundingClientRect();
      return r && { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    });
  /* the palette refreshes after a block is made: wait until the define block stops moving */
  let arg = await where();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(100);
    const now = await where();
    if (now && arg && now.x === arg.x && now.y === arg.y) break;
    arg = now;
  }
  if (!arg) throw new Error('no argument block');
  await page.mouse.move(arg.x, arg.y);
  await page.mouse.down();
  await page.mouse.move(arg.x + 60, arg.y + 120, { steps: 8 });
  await page.mouse.up();
  /* one copy on the workspace, and define still has its own */
  await expect.poll(() => count(page, 'my_arg')).toBe(2);
  expect(
    await page.evaluate(() => {
      const d = KB.Blockly.getMainWorkspace().getBlocksByType('my_define', false)[0];
      const st = (d as unknown as { saveExtraState(): { argids: string[] } }).saveExtraState();
      return d
        ?.getInput(st.argids[0] ?? '')
        ?.connection.targetBlock()
        ?.getFieldValue('A');
    })
  ).toBe('height');

  /* use the copy in the block's code: define → print (copy) */
  await page.evaluate(() => {
    type C = { connect(o: unknown): void };
    const ws = KB.Blockly.getMainWorkspace() as unknown as {
      getBlocksByType(
        t: string,
        o: boolean
      ): {
        getParent(): unknown;
        outputConnection: unknown;
        nextConnection: C;
      }[];
      newBlock(t: string): {
        initSvg(): void;
        render(): void;
        previousConnection: unknown;
        getInput(n: string): { connection: C };
      };
    };
    const d = ws.getBlocksByType('my_define', false)[0];
    const copy = ws.getBlocksByType('my_arg', false).find((b) => !b.getParent());
    const say = ws.newBlock('sr_line');
    say.initSvg();
    say.render();
    d?.nextConnection.connect(say.previousConnection);
    say.getInput('T').connection.connect(copy?.outputConnection);
  });
  /* right-click define → Edit: rename the input; the copy follows */
  await page
    .locator('#blocklyDiv .blocklyBlockCanvas')
    .getByText('function', { exact: true })
    .click({ button: 'right' });
  await page.locator('.blocklyContextMenu').getByText('Edit', { exact: true }).click();
  await expect(page.locator('#mbTitle')).toHaveText('Edit Function');
  await page.locator('#mbPrev .mbs input').fill('size');
  await page.click('#mbOk');
  expect(
    await page.evaluate(() =>
      KB.Blockly.getMainWorkspace()
        .getBlocksByType('my_arg', false)
        .map((b) => b.getFieldValue('A'))
    )
  ).toEqual(['size', 'size']);
  await tapCategory(page, 'Functions');
  await expect(flyout(page).getByText('jump', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the same name twice is refused; an empty name is refused', async ({ page }) => {
  const errors = await boot(page);
  await makeBlock(page);
  await tapCategory(page, 'Functions');
  await flyout(page).getByText('Make a Function...').click();
  await page.click('#mbOk');
  await expect(page.locator('#toast')).toContainText('Give your function a name first');
  await page.locator('#mbPrev input').first().fill('jump');
  await page.click('.mbadd [data-add=s]');
  await page.locator('#mbPrev .mbs input').fill('height');
  await page.click('.mbadd [data-add=l]');
  await page.locator('#mbPrev .mbl input').nth(1).fill('high');
  await page.click('#mbOk');
  await expect(page.locator('#toast')).toContainText('already have a function with this name');
  await expect(page.locator('#mbModal')).toBeVisible();
  expect(await count(page, 'my_define')).toBe(1);
  expect(errors).toEqual([]);
});

test('Make a Function dialog: the trash removes the part being edited; "Run without pauses" is kept', async ({
  page
}) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('[data-ex=blank]');
  await tapCategory(page, 'Functions');
  await flyout(page).getByText('Make a Function...').click();
  await page.locator('#mbPrev input').first().fill('spin');
  /* only one part: nothing to remove */
  await expect(page.locator('#mbDel')).toBeHidden();
  await page.click('.mbadd [data-add=s]');
  await page.click('.mbadd [data-add=b]');
  await expect(page.locator('#mbPrev .mbpart')).toHaveCount(3);
  /* the trash sits above the part being edited and removes it */
  await page.locator('#mbPrev .mbs input').focus();
  const del = (await page.locator('#mbDel').boundingBox()) ?? { x: NaN, y: NaN, width: 0, height: 0 };
  const part = (await page.locator('#mbPrev .mbs').boundingBox()) ?? { x: NaN, y: NaN, width: 0 };
  expect(Math.abs(del.x + del.width / 2 - (part.x + part.width / 2))).toBeLessThan(2);
  expect(del.y + del.height).toBeLessThanOrEqual(part.y);
  await page.click('#mbDel');
  await expect(page.locator('#mbPrev .mbpart')).toHaveCount(2);
  await expect(page.locator('#mbPrev .mbs')).toHaveCount(0);
  await page.check('#mbWarp');
  await page.click('#mbOk');
  await expect(page.locator('#mbModal')).toBeHidden();
  expect(await page.evaluate(() => KB.__test.serialize())).toContain('warp');
  /* Edit shows the choice again */
  await page.locator('.blocklyMainBackground').waitFor();
  const d = page.locator('g.my_define .blocklyText', { hasText: 'function' }).first();
  await d.click({ button: 'right' });
  await page.locator('.blocklyContextMenu').getByText('Edit').click();
  await expect(page.locator('#mbWarp')).toBeChecked();
  expect(errors).toEqual([]);
});
