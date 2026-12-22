/* Costumes tab: costume tiles on the left, a round + button, and the paint editor (ROADMAP 0C.1, part 1). */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  custom: Record<string, { name: string; uri: string }>;
  __test: { proj: { sprites: { costumes: string[]; live: { costume: string } }[]; stage: { bds: string[] } } };
};

const sprite = (page: Page) =>
  page.evaluate(() => {
    const s = KB.__test.proj.sprites[0];
    return { costumes: [...(s?.costumes ?? [])], costume: s?.live.costume ?? '', custom: Object.keys(KB.custom) };
  });
/** alpha of a pixel of the picture in the editor (picture coordinates, 0..320) */
const alphaAt = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) =>
      (document.getElementById('pCan') as HTMLCanvasElement).getContext('2d')?.getImageData(x, y, 1, 1).data[3] ?? -1,
    [x, y]
  );
/** drag on the drawing area, in fractions of its size */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const b = await page.locator('#pOver').boundingBox();
  if (!b) throw new Error('no drawing area');
  await page.mouse.move(b.x + b.width * from[0], b.y + b.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * to[0], b.y + b.height * to[1], { steps: 6 });
  await page.mouse.up();
}
async function openCostumes(page: Page) {
  await page.click('[data-tab=cost]');
  await expect(page.locator('#paint')).toBeVisible();
  await page.waitForTimeout(200);
}

test('drawing on a built-in costume makes the sprite its own copy, and it can be undone', async ({ page }) => {
  const errors = await boot(page);
  await openCostumes(page);
  await expect(page.locator('#cTiles .ctile')).toHaveCount(1);
  await expect(page.locator('#costName')).toHaveValue('Blip');
  await expect(page.locator('#pUndo')).toBeDisabled();
  expect(await alphaAt(page, 8, 8)).toBe(0);

  await page.click('[data-tool=brush]');
  await drag(page, [0.02, 0.02], [0.3, 0.02]);
  expect(await alphaAt(page, 8, 8)).toBeGreaterThan(0);
  const s = await sprite(page);
  /* the built-in "blip" picture is untouched: the sprite now wears a painted copy */
  expect(s.costumes).toEqual([s.costume]);
  expect(s.costume).toMatch(/^u[a-z0-9]+$/);
  expect(await page.evaluate((id) => KB.custom[id]?.uri.startsWith('data:image/png;base64,'), s.costume)).toBe(true);
  await expect(page.locator('#cTiles .th img')).toHaveAttribute('src', /^data:image\/png/);
  await expect(page.locator('#cImg')).toHaveAttribute('src', /^data:image\/png/);

  await page.click('#pUndo');
  expect(await alphaAt(page, 8, 8)).toBe(0);
  await expect(page.locator('#pRedo')).toBeEnabled();
  await page.click('#pRedo');
  expect(await alphaAt(page, 8, 8)).toBeGreaterThan(0);

  /* the name is the sprite's own too */
  await page.fill('#costName', 'Robo');
  await page.press('#costName', 'Enter');
  await expect(page.locator('#cTiles .nm')).toHaveText('Robo');
  expect(errors).toEqual([]);
});

test('shapes, fill, text and flip change the picture', async ({ page }) => {
  const errors = await boot(page);
  await openCostumes(page);
  await page.click('#costAdd');
  await page.click('#costMenu [data-f=paint]');
  await expect(page.locator('#cTiles .ctile')).toHaveCount(2);
  expect(await alphaAt(page, 160, 160)).toBe(0);

  /* a tap with a shape tool draws nothing and leaves nothing to undo */
  await page.click('[data-tool=rect]');
  await drag(page, [0.5, 0.5], [0.5, 0.5]);
  await expect(page.locator('#pUndo')).toBeDisabled();

  await drag(page, [0.25, 0.25], [0.75, 0.75]);
  expect(await alphaAt(page, 160, 160)).toBeGreaterThan(0); /* rectangles are filled */
  expect(await alphaAt(page, 20, 20)).toBe(0);

  await page.click('#pClear');
  expect(await alphaAt(page, 160, 160)).toBe(0);
  await page.click('[data-tool=circle]');
  await drag(page, [0.1, 0.1], [0.4, 0.4]);
  expect(await alphaAt(page, 80, 80)).toBeGreaterThan(0);

  /* the bucket fills the empty space around the circle */
  await page.click('[data-tool=fill]');
  const b = await page.locator('#pOver').boundingBox();
  if (!b) throw new Error('no drawing area');
  await page.mouse.click(b.x + b.width * 0.9, b.y + b.height * 0.9);
  expect(await alphaAt(page, 300, 300)).toBe(255);
  await page.click('#pUndo');
  expect(await alphaAt(page, 300, 300)).toBe(0);

  /* flipping sideways moves the circle to the right */
  await page.click('#pFlipH');
  expect(await alphaAt(page, 80, 80)).toBe(0);
  expect(await alphaAt(page, 240, 80)).toBeGreaterThan(0);

  /* text is typed into a box and drawn on Enter, without starting key scripts */
  await page.click('#pClear');
  await page.click('[data-tool=text]');
  await page.mouse.click(b.x + b.width * 0.1, b.y + b.height * 0.5);
  await expect(page.locator('#pText')).toBeVisible();
  await page.keyboard.type('Hi');
  await page.keyboard.press('Enter');
  await expect(page.locator('#pText')).toBeHidden();
  const inked = await page.evaluate(() => {
    const d = (document.getElementById('pCan') as HTMLCanvasElement)
      .getContext('2d')
      ?.getImageData(0, 150, 320, 60).data;
    let n = 0;
    for (let i = 3; d && i < d.length; i += 4) if ((d[i] ?? 0) > 0) n++;
    return n;
  });
  expect(inked).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('the + button offers round choices; a costume can be deleted and brought back', async ({ page }) => {
  const errors = await boot(page);
  await openCostumes(page);
  await page.click('#costAdd');
  const items = page.locator('#costMenu button');
  await expect(items).toHaveCount(4);
  for (const box of await items.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(Math.abs(box.width - box.height)).toBeLessThan(1);
    expect(box.top).toBeGreaterThanOrEqual(0);
  }
  await page.click('#costMenu [data-f=surprise]');
  await expect(page.locator('#costFab')).not.toHaveClass(/\bon\b/);
  await expect(page.locator('#cTiles .ctile')).toHaveCount(2);
  const before = await sprite(page);
  expect(before.costume).toBe(before.costumes[1]);

  /* only the selected tile has a delete button */
  await expect(page.locator('#cTiles .rm')).toHaveCount(1);
  await expect(page.locator('#cTiles .ctile').nth(1).locator('.rm')).toBeVisible();
  await page.locator('#cTiles .ctile').nth(1).locator('.rm').click();
  await expect(page.locator('#cTiles .ctile')).toHaveCount(1);
  expect((await sprite(page)).costume).toBe(before.costumes[0]);
  await page.click('#toast button');
  await expect(page.locator('#cTiles .ctile')).toHaveCount(2);
  expect(await sprite(page)).toMatchObject({ costumes: before.costumes, costume: before.costume });

  /* choosing a tile shows that costume in the editor */
  await page.locator('#cTiles .csel').first().click();
  await expect(page.locator('#cTiles .csel').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#costName')).toHaveValue('Blip');
  expect(errors).toEqual([]);
});

test('backdrops are painted in the same editor, in the shape of the stage', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#stageSel');
  await page.click('[data-tab=cost]');
  await expect(page.locator('#paint')).toBeVisible();
  await expect(page.locator('#costNameLbl')).toHaveText('Backdrop');
  await expect(page.locator('#cTiles .ctile')).toHaveCount(1);
  expect(
    await page.evaluate(() => [
      (document.getElementById('pCan') as HTMLCanvasElement).width,
      (document.getElementById('pCan') as HTMLCanvasElement).height
    ])
  ).toEqual([480, 360]);
  const board = await page.locator('#pBoard').boundingBox();
  expect(Math.abs((board?.width ?? 0) / (board?.height ?? 1) - 4 / 3)).toBeLessThan(0.02);

  /* drawing on the built-in grid paper gives the stage its own copy, and the stage shows it */
  await page.waitForTimeout(200);
  await page.click('[data-tool=rect]');
  await drag(page, [0.05, 0.05], [0.3, 0.3]);
  const bd = await page.evaluate(() => ({ now: KB.__test.proj.stage.bds[0] ?? '', custom: Object.keys(KB.custom) }));
  expect(bd.now).toMatch(/^u[a-z0-9]+$/);
  await expect(page.locator('#bdImg')).toHaveAttribute('src', /^data:image\/png/);
  await page.waitForTimeout(100);
  const px = await page.evaluate(() => {
    const c = document.getElementById('stage') as HTMLCanvasElement,
      d = c.getContext('2d')?.getImageData(Math.round(c.width * 0.15), Math.round(c.height * 0.15), 1, 1).data;
    return d ? [d[0], d[1], d[2]] : [];
  });
  expect(px).toEqual([0x4c, 0x97, 0xff]); /* the fill colour, not the grid paper */

  await page.click('#costAdd');
  await expect(page.locator('#costMenu button')).toHaveCount(4);
  await page.click('#costMenu [data-f=surprise]');
  await expect(page.locator('#cTiles .ctile')).toHaveCount(2);
  await expect(page.locator('#cTiles .csel').nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('the paint brush on the sprite and stage + buttons opens the editor on a new picture', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fabMain');
  await page.click('#fabMenu [data-f=paint]');
  await expect(page.locator('#spriteList .stile')).toHaveCount(2);
  await expect(page.locator('#paint')).toBeVisible();
  await expect(page.locator('[data-tab=cost]')).toHaveAttribute('aria-selected', 'true');
  expect(await alphaAt(page, 160, 160)).toBe(0);
  const s = await page.evaluate(() => KB.__test.proj.sprites[1]?.costumes ?? []);
  expect(s).toHaveLength(1);

  await page.click('#addBd');
  await expect(page.locator('#bdMenu button')).toHaveCount(4);
  await page.click('#bdMenu [data-f=paint]');
  await expect(page.locator('#costNameLbl')).toHaveText('Backdrop');
  await expect(page.locator('#cTiles .ctile')).toHaveCount(2);
  await expect(page.locator('#bdCount')).toHaveText('2');
  expect(await page.evaluate(() => (document.getElementById('pCan') as HTMLCanvasElement).width)).toBe(480);
  expect(errors).toEqual([]);
});

test('the select tool lifts part of the picture to move, resize, duplicate and delete it', async ({ page }) => {
  const errors = await boot(page);
  await openCostumes(page);
  await page.click('#costAdd');
  await page.click('#costMenu [data-f=paint]');
  await page.click('[data-tool=rect]');
  await drag(page, [0.1, 0.1], [0.3, 0.3]);
  /* where the drawing is, in picture pixels */
  const bounds = () =>
    page.evaluate(() => {
      const c = document.getElementById('pCan') as HTMLCanvasElement,
        d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data;
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1,
        y1 = -1;
      for (let i = 3; d && i < d.length; i += 4)
        if ((d[i] ?? 0) > 0) {
          const p = (i - 3) / 4,
            x = p % c.width,
            y = Math.floor(p / c.width);
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
      return x1 < 0 ? null : { x0, y0, x1, y1 };
    });
  const start = await bounds();
  expect(start).not.toBeNull();

  await page.click('.ptools [data-tool=select]');
  await expect(page.locator('.ptools [data-tool=select]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#pSelDel')).toBeDisabled();
  /* a box drawn round the square lifts it off the page */
  const board0 = await page.locator('#pOver').boundingBox();
  await drag(page, [0.05, 0.05], [0.4, 0.4]);
  await expect(page.locator('#pSelDel')).toBeEnabled();
  /* the buttons keep their place, so the picture does not jump */
  expect(await page.locator('#pOver').boundingBox()).toEqual(board0);
  expect(await alphaAt(page, 64, 64)).toBe(0);
  /* dragging inside it moves it; Escape puts it down */
  await drag(page, [0.2, 0.2], [0.7, 0.7]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pSelDel')).toBeDisabled();
  expect(await alphaAt(page, 64, 64)).toBe(0);
  expect(await alphaAt(page, 224, 224)).toBeGreaterThan(0);
  /* the whole move is one undo step */
  await page.click('#pUndo');
  expect(await alphaAt(page, 64, 64)).toBeGreaterThan(0);
  expect(await alphaAt(page, 224, 224)).toBe(0);

  /* a tap takes the whole drawing; the corner handle makes it bigger and keeps it square */
  const b = await page.locator('#pOver').boundingBox();
  if (!b || !start) throw new Error('no drawing area');
  const k = b.width / 320;
  await page.mouse.click(b.x + b.width * 0.8, b.y + b.height * 0.8);
  await expect(page.locator('#pSelDel')).toBeEnabled();
  await page.mouse.move(b.x + (start.x1 + 1) * k, b.y + (start.y1 + 1) * k);
  await page.mouse.down();
  await page.mouse.move(b.x + (start.x1 + 61) * k, b.y + (start.y1 + 61) * k, { steps: 6 });
  await page.mouse.up();
  await page.click('[data-tool=brush]'); /* another tool puts it down too */
  const big = await bounds();
  expect(big).not.toBeNull();
  const w0 = start.x1 - start.x0,
    w1 = (big?.x1 ?? 0) - (big?.x0 ?? 0),
    h1 = (big?.y1 ?? 0) - (big?.y0 ?? 0);
  expect(w1).toBeGreaterThan(w0 + 40);
  expect(Math.abs(w1 - h1)).toBeLessThan(3);
  expect(big?.x0).toBe(start.x0); /* the opposite corner stayed put */

  /* duplicate leaves a copy behind; Delete removes the lifted part */
  await page.click('.ptools [data-tool=select]');
  await page.mouse.click(b.x + b.width * 0.95, b.y + b.height * 0.95);
  await page.click('#pSelDup');
  await page.keyboard.press('Delete');
  await expect(page.locator('#pSelDel')).toBeDisabled();
  expect(await bounds()).toEqual(big);
  /* only selecting and letting go is no edit: a built-in costume stays built-in, with nothing to undo */
  await page.locator('#cTiles .csel').first().click();
  await expect(page.locator('#costName')).toHaveValue('Blip');
  await page.waitForTimeout(200);
  await page.click('.ptools [data-tool=select]');
  await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5);
  await expect(page.locator('#pSelDel')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pUndo')).toBeDisabled();
  expect((await sprite(page)).costume).not.toMatch(/^u/);
  await page.locator('#cTiles .csel').nth(1).click();
  /* the project keeps the picture */
  expect(
    await page.evaluate(() => {
      const s = KB.__test.proj.sprites[0];
      return KB.custom[s?.costumes[1] ?? '']?.uri.startsWith('data:image/png') ?? false;
    })
  ).toBe(true);
  expect(errors).toEqual([]);
});

test('a costume shows its centre, and a moved part jumps onto it or is put there with one button', async ({ page }) => {
  const errors = await boot(page);
  await openCostumes(page);
  await page.click('#costAdd');
  await page.click('#costMenu [data-f=paint]');
  await expect(page.locator('#pCenter')).toBeVisible();
  await page.click('[data-tool=rect]');
  await drag(page, [0.1, 0.1], [0.3, 0.3]);
  /* the middle of the drawing, in picture pixels */
  const middle = () =>
    page.evaluate(() => {
      const c = document.getElementById('pCan') as HTMLCanvasElement,
        d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data;
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1,
        y1 = -1;
      for (let i = 3; d && i < d.length; i += 4)
        if ((d[i] ?? 0) > 0) {
          const p = (i - 3) / 4,
            x = p % c.width,
            y = Math.floor(p / c.width);
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
      return [(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2];
    });
  const [mx, my] = await middle();

  /* the Center button puts the whole drawing on the centre */
  await page.click('.ptools [data-tool=select]');
  await expect(page.locator('#pSelCenter')).toBeDisabled();
  const b = await page.locator('#pOver').boundingBox();
  if (!b) throw new Error('no drawing area');
  const k = b.width / 320;
  await page.mouse.click(b.x + b.width * 0.8, b.y + b.height * 0.8);
  await page.click('#pSelCenter');
  await expect(page.locator('#pCenter')).toHaveClass(/on/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pCenter')).not.toHaveClass(/on/);
  const near = async () => {
    const [x, y] = await middle();
    expect(Math.abs((x ?? 0) - 160)).toBeLessThanOrEqual(0.5);
    expect(Math.abs((y ?? 0) - 160)).toBeLessThanOrEqual(0.5);
  };
  await near();

  /* dragging it near the centre makes it land exactly there */
  await page.click('#pUndo');
  expect(await middle()).toEqual([mx, my]);
  await page.mouse.click(b.x + b.width * 0.8, b.y + b.height * 0.8);
  await page.mouse.move(b.x + (mx ?? 0) * k, b.y + (my ?? 0) * k);
  await page.mouse.down();
  await page.mouse.move(b.x + (157 + 0.4) * k, b.y + (162 + 0.4) * k, { steps: 8 });
  await expect(page.locator('#pCenter')).toHaveClass(/on/);
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await near();

  /* backdrops have no centre to show */
  await page.click('#addBd');
  await page.click('#bdMenu [data-f=paint]');
  await expect(page.locator('#pCenter')).toBeHidden();
  expect(errors).toEqual([]);
});
