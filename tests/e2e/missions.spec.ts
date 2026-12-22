/* Missions (owner 2026-12-22): categories that never mix, levels in curriculum order, a mission's page, the coach
   card that ticks steps off, the star for the started mission only, and the micro:bit sensor sliders. */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  Blockly: { getMainWorkspace(): Ws };
  __test: {
    run(): void;
    stopAll(): void;
    fireEvent(kind: string, arg: string | null): void;
    done: string[];
    loadExample(k: string): void;
    missions: { start(id: string): void; active: string | null };
    board: { input: { light: number } };
  };
};
interface Blk {
  setFieldValue(v: string, f: string): void;
  initSvg(): void;
  render(): void;
  getInput(n: string): { connection: { connect(c: unknown): void } } | null;
  previousConnection: unknown;
}
interface Ws {
  clear(): void;
  newBlock(t: string): Blk;
}

/** two button handlers, each showing an icon (the emotion badge) */
const buildBadge = (page: Page) =>
  page.evaluate(() => {
    const ws = KB.Blockly.getMainWorkspace();
    ws.clear();
    for (const b of ['A', 'B']) {
      const h = ws.newBlock('mb_onbutton');
      h.setFieldValue(b, 'B');
      h.initSvg();
      h.render();
      const s = ws.newBlock('mb_showicon');
      s.initSvg();
      s.render();
      h.getInput('DO')?.connection.connect(s.previousConnection);
    }
  });

test('missions: six categories, levels in order, a mission page in both steps and checks', async ({ page }) => {
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'microbit');
  await page.locator('#missionBtn').click();
  await expect(page.locator('#mModal')).toHaveClass(/on/);
  await expect(page.locator('#mCats .mcat')).toHaveCount(6);
  await expect(page.locator('#mCats [aria-selected=true]')).toHaveAttribute('data-pack', 'microbit');
  await expect(page.locator('#mLevels .mlevel')).toHaveCount(5);
  await expect(page.locator('#mList .mcard').first()).toHaveClass(/next/);
  await page.locator('#mLevels [data-level=advance]').click();
  await expect(page.locator('#mList [data-mission=mb-frere-jacques]')).toBeVisible();
  await expect(page.locator('#mList [data-mission=mb-dice]')).toHaveCount(0);
  /* another category shows only its own missions */
  await page.locator('#mCats [data-pack=esp32]').click();
  await expect(page.locator('#mLevels .mlevel')).toHaveCount(3);
  await expect(page.locator('#mList [data-mission^=mb-]')).toHaveCount(0);
  await page.locator('#mList [data-mission=e32-blink]').click();
  await expect(page.locator('#mDetail')).toBeVisible();
  await expect(page.locator('#mDetail .msteps li')).toHaveCount(3);
  await expect(page.locator('#mDetail .bchip').first()).toBeVisible();
  await expect(page.locator('#mGo')).toContainText('ESP32');
  /* starting it moves the project to the ESP32 and opens the coach */
  await page.locator('#mGo').click();
  await expect(page.locator('#mModal')).not.toHaveClass(/on/);
  await expect(page.locator('#boardSel')).toHaveValue('esp32');
  await expect(page.locator('#mCoach')).toBeVisible();
  await expect(page.locator('#mCoach .mctitle b')).toHaveText('Blink the built-in LED');
  await page.locator('#mcToggle').click();
  await expect(page.locator('#mCoach')).toHaveClass(/min/);
  await page.locator('#mcClose').click();
  await expect(page.locator('#mCoach')).toBeHidden();
  expect(errors).toEqual([]);
});

test('missions: the coach ticks steps off and the started mission earns its star', async ({ page }) => {
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'microbit');
  await page.evaluate(() => KB.__test.missions.start('mb-emotion-badge'));
  await expect(page.locator('#mCoach')).toBeVisible();
  await expect(page.locator('#mCoach .mcsteps li.ok')).toHaveCount(0);
  await buildBadge(page);
  /* the block steps tick as soon as the blocks are there */
  await expect(page.locator('#mCoach .mcsteps li').first()).toHaveClass(/ok/);
  await expect(page.locator('#mCoach .mcnum')).toHaveText('1/3');
  await page.evaluate(() => KB.__test.run());
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    KB.__test.fireEvent('button', 'A');
    KB.__test.fireEvent('button', 'B');
  });
  await expect(page.locator('#mCoach')).toHaveClass(/win/);
  expect(await page.evaluate(() => KB.__test.done)).toContain('mb-emotion-badge');
  await expect(page.locator('#mcNext')).toContainText('Get up!');
  await expect(page.locator('#mBadge')).toHaveText('1/43');
  await page.evaluate(() => KB.__test.stopAll());
  /* another mission's steps were not given a star on the way */
  expect(await page.evaluate(() => KB.__test.done)).toEqual(['mb-emotion-badge']);
  expect(errors).toEqual([]);
});

test('missions: the micro:bit simulator has light, temperature and compass sliders', async ({ page }) => {
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'microbit');
  await expect(page.locator('.simsense .sense')).toHaveCount(3);
  await expect(page.locator('.sensebar')).toBeHidden();
  await page.locator('.sense[data-sensor=light]').click();
  await expect(page.locator('.sensebar')).toBeVisible();
  await page.locator('.sensebar input').fill('200');
  expect(await page.evaluate(() => KB.__test.board.input.light)).toBe(200);
  await expect(page.locator('.sense[data-sensor=light] output')).toHaveText('200');
  await page.locator('.sense[data-sensor=light]').click();
  await expect(page.locator('.sensebar')).toBeHidden();
  await expect(page.locator('.simsense .simshake')).toBeVisible();
  await page.selectOption('#boardSel', 'esp32');
  await expect(page.locator('.simsense')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('missions: the window fits a tablet in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'microbit');
  await page.locator('#missionBtn').click();
  const sheet = await page.locator('#mModal .msheet').boundingBox();
  expect(sheet && sheet.height <= 800 && sheet.width <= 1280).toBe(true);
  /* every category tab and level is on screen without scrolling sideways */
  for (const el of await page.locator('#mCats .mcat, #mLevels .mlevel').all()) {
    const b = await el.boundingBox();
    expect(b && b.x >= 0 && b.x + b.width <= 1280).toBe(true);
    expect(b && b.height >= 40).toBe(true);
  }
  await page.setViewportSize({ width: 960, height: 600 });
  await page.locator('#mList .mcard').first().click();
  await expect(page.locator('#mGo')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('missions: a kit category adds its kit blocks when a mission starts', async ({ page }) => {
  const errors = await boot(page);
  await page.selectOption('#boardSel', 'esp32');
  await page.locator('#missionBtn').click();
  await page.locator('#mCats [data-pack=zoombit]').click();
  await expect(page.locator('#mLevels .mlevel')).toHaveCount(4);
  await expect(page.locator('#mList [data-mission^=mb-]')).toHaveCount(0);
  await page.locator('#mList [data-mission=zb-get-moving]').click();
  /* the steps name the kit's blocks as chips in the kit's words */
  await expect(page.locator('#mDetail .bchip', { hasText: 'move forward at speed 128' })).toBeVisible();
  await expect(page.locator('#mDetail .mchip.bd')).toContainText('ZOOM:BIT');
  await page.locator('#mGo').click();
  /* the project moves to the micro:bit and gets the ZOOM:BIT blocks and the car in the board panel */
  await expect(page.locator('#boardSel')).toHaveValue('microbit');
  await expect(page.locator('#modHost [data-ext=zoombit]')).toHaveCount(1);
  await expect(page.locator('#mCoach .mcwarn')).toHaveCount(0);
  /* the badge and the window follow the kit's category */
  await page.locator('#mcClose').click();
  await page.locator('#missionBtn').click();
  await expect(page.locator('#mCats [aria-selected=true]')).toHaveAttribute('data-pack', 'zoombit');
  /* a gate mission also brings the REKA:BIT servo blocks */
  await page.locator('#mLevels [data-level=advance]').click();
  await page.locator('#mList [data-mission=zb-auto-door]').click();
  await page.locator('#mGo').click();
  await expect(page.locator('#modHost [data-ext=rekabit]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

/* Bug check 2026-12-22: a mission for another board does not move the open project to that board */
test('missions: a mission for another board opens a new project; Undo brings the old one back', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => KB.__test.loadExample('blink'));
  await expect(page.locator('#boardSel')).toHaveValue('esp32');
  await expect(page.locator('#pname')).toHaveValue('Blinking light');
  await page.evaluate(() => KB.__test.missions.start('mb-emotion-badge'));
  await expect(page.locator('#boardSel')).toHaveValue('microbit');
  await expect(page.locator('#pname')).toHaveValue('Emotion badge');
  /* nothing of the old project is greyed out on the new board */
  expect(
    await page.evaluate(
      () =>
        (KB.Blockly.getMainWorkspace() as unknown as { getAllBlocks(o: boolean): { isEnabled(): boolean }[] })
          .getAllBlocks(false)
          .filter((b) => !b.isEnabled()).length
    )
  ).toBe(0);
  await expect(page.locator('#mCoach')).toBeVisible();
  await expect(page.locator('#toast')).toContainText('new project for this mission');
  await page.click('#toast button');
  await expect(page.locator('#pname')).toHaveValue('Blinking light');
  await expect(page.locator('#boardSel')).toHaveValue('esp32');
  expect(errors).toEqual([]);
});

test('missions on a short screen and a phone: level tabs are whole, the card leaves the categories free', async ({
  page
}) => {
  for (const [w, h] of [
    [960, 600],
    [390, 844]
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    const errors = await boot(page);
    await page.locator('#missionBtn').click();
    const covered = await page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>('#mLevels .mlevel')].filter((t) => {
          const r = t.getBoundingClientRect();
          if (r.right > innerWidth || r.left < 0) return false; /* scrolled out sideways is fine */
          const at = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3);
          return !!at && !t.contains(at);
        }).length
    );
    expect(covered, `${w}x${h}`).toBe(0);
    await page.locator('#mClose').click();
    await page.evaluate(() => KB.__test.missions.start('mb-intro'));
    if (w < 900) {
      const card = await page.locator('#mCoach').boundingBox();
      const cats = await page.locator('.blocklyToolbox').boundingBox();
      expect(card && cats && card.x >= cats.x + cats.width - 1).toBe(true);
    }
    expect(errors).toEqual([]);
  }
});
