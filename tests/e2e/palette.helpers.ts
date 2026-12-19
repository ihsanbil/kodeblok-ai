/* Shared steps for the palette tests (desktop palette.spec.ts and phone palette.m.ts). */
import type { Page } from '@playwright/test';

declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      getAllBlocks(o: boolean): unknown[];
      getToolbox(): { getFlyout(): { isVisible(): boolean }; getSelectedItem(): { getName(): string } | null };
    };
  };
  __test: unknown;
};

export async function boot(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  await page.addInitScript(() => localStorage.setItem('kb3-seen', '1'));
  await page.goto('./');
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await page.waitForTimeout(300);
  return errors;
}

export const palette = (page: Page) =>
  page.evaluate(() => {
    const ws = KB.Blockly.getMainWorkspace();
    const box = ws.getToolbox();
    return {
      open: box.getFlyout().isVisible(),
      selected: box.getSelectedItem()?.getName() ?? null,
      blocks: ws.getAllBlocks(false).length
    };
  });

const catRow = (page: Page, name: string) =>
  page.locator('#blocklyDiv .blocklyToolboxCategory', { hasText: new RegExp('^\\s*' + name + '\\s*$') });
/** open a category; one folded under "Advanced" opens Advanced first */
export async function tapCategory(page: Page, name: string): Promise<void> {
  if (!(await catRow(page, name).isVisible())) await catRow(page, 'Advanced').click();
  await catRow(page, name).click();
}

/** drag the first palette block of a category style (e.g. "basic_blocks") to the right side of the workspace */
export async function dragFromPalette(page: Page, style: string): Promise<void> {
  const blk = page.locator(`.blocklyFlyout .${style}`).first();
  /* clicking a category scrolls the palette with an animation: wait until the block stops moving */
  let from = await blk.boundingBox();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(100);
    const now = await blk.boundingBox();
    if (now && from && now.y === from.y) break;
    from = now;
  }
  const area = await page.locator('#blocklyDiv').boundingBox();
  if (!from || !area) throw new Error('palette or workspace not found');
  const to = { x: area.x + area.width - 90, y: area.y + area.height - 120 };
  await page.mouse.move(from.x + 12, from.y + 12);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 8 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}

/** Drag a block from the open palette into the mouth of a block in the code area (e.g. "show icon" into "on start"),
 *  with the mouse, like a student does. */
export async function dragIntoMouth(page: Page, type: string, into: string): Promise<void> {
  type P = { x: number; y: number };
  const where = () =>
    page.evaluate(
      ([type, into]) => {
        const B = (window as unknown as { KB: { Blockly: Record<string, any> } }).KB.Blockly; // eslint-disable-line @typescript-eslint/no-explicit-any
        const ws = B.getMainWorkspace();
        const fly = ws.getToolbox().getFlyout().getWorkspace();
        const src = fly.getTopBlocks(false).find((b: { type: string }) => b.type === type);
        const r = src?.getSvgRoot().getBoundingClientRect();
        const dst = ws.getBlocksByType(into, false)[0];
        const c = dst?.getInput('DO')?.connection;
        if (!r || !c) return null;
        const p = B.utils.svgMath.wsToScreenCoordinates(ws, new B.utils.Coordinate(c.x, c.y));
        return { from: { x: r.x, y: r.y } as P, to: { x: p.x, y: p.y } as P };
      },
      [type, into]
    );
  /* the palette opens with an animation: wait until the block stops moving */
  let w = await where();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(100);
    const now = await where();
    if (now && w && now.from.y === w.from.y) break;
    w = now;
  }
  if (!w) throw new Error('block or mouth not found');
  const grab = { x: w.from.x + 14, y: w.from.y + 12 };
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x + 40, grab.y + 20, { steps: 5 });
  await page.mouse.move(w.to.x + 14, w.to.y + 12, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}

/** where a field of the first block of a type in the code area is on the screen (its middle) */
export const fieldCenter = (page: Page, type: string, field: string) =>
  page.evaluate(
    ([type, field]) => {
      const B = (window as unknown as { KB: { Blockly: Record<string, any> } }).KB.Blockly; // eslint-disable-line @typescript-eslint/no-explicit-any
      const b = B.getMainWorkspace().getBlocksByType(type, false)[0];
      const r = b?.getField(field)?.getSvgRoot()?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width } : null;
    },
    [type, field]
  );
