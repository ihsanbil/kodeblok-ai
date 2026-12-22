/* Menu items students know from other block coding tools: turbo, bring back a sprite, stage picture,
   block size, fold blocks, and a Help menu. */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      scale: number;
      getTopBlocks(o: boolean): { isCollapsed(): boolean }[];
      undo(r: boolean): void;
    };
  };
  __test: { proj: { sprites: { name: string }[] } };
};
const pick = async (page: Page, menu: string, item: string) => {
  await page.click(`#${menu}`);
  await page.locator('.dd.on button', { hasText: new RegExp('^\\s*' + item + '\\s*$') }).click();
};
const sprites = (page: Page) => page.evaluate(() => KB.__test.proj.sprites.map((s) => s.name));

test('Edit: Turbo mode switches on and off and shows on the stage', async ({ page }) => {
  const errors = await boot(page);
  await expect(page.locator('#turboChip')).toBeHidden();
  await pick(page, 'editBtn', 'Turbo mode');
  await expect(page.locator('#turboChip')).toBeVisible();
  await page.click('#editBtn');
  await expect(page.locator('#turboItem')).toHaveAttribute('aria-checked', 'true');
  await page.locator('#turboItem').click();
  await expect(page.locator('#turboChip')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Edit: a deleted sprite can be brought back later from the menu', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fileBtn');
  await page.click('#fileDD [data-ex=duet]');
  await page.waitForTimeout(300);
  const before = await sprites(page);
  expect(before.length).toBeGreaterThan(1);
  await page.click('#editBtn');
  await expect(page.locator('#restoreSprite')).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.click('#delSprite');
  expect((await sprites(page)).length).toBe(before.length - 1);
  await page.waitForTimeout(5500); /* the Undo message is gone: the menu still works */
  await pick(page, 'editBtn', 'Bring back deleted sprite');
  expect(await sprites(page)).toEqual(before);
  await page.click('#editBtn');
  await expect(page.locator('#restoreSprite')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('File: save a picture of the stage as a PNG file', async ({ page }) => {
  const errors = await boot(page);
  const dl = page.waitForEvent('download');
  await pick(page, 'fileBtn', 'Save a picture of the stage');
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/\.png$/);
  const path = await file.path();
  const { readFileSync } = await import('node:fs');
  expect([...readFileSync(path).subarray(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
  expect(errors).toEqual([]);
});

test('Settings: large blocks are bigger and stay large after a reload', async ({ page }) => {
  const errors = await boot(page);
  const scale = () => page.evaluate(() => KB.Blockly.getMainWorkspace().scale);
  const normal = await scale();
  await pick(page, 'setBtn', 'Large');
  expect(await scale()).toBeCloseTo(normal * 1.3, 3);
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  expect(await scale()).toBeCloseTo(normal * 1.3, 3);
  await page.click('#setBtn');
  await expect(page.locator('#setDD [data-size=large]')).toHaveAttribute('aria-checked', 'true');
  await page.locator('#setDD [data-size=normal]').click();
  expect(await scale()).toBeCloseTo(normal, 3);
  expect(errors).toEqual([]);
});

test('Edit: fold and unfold all blocks; folding is one undo step', async ({ page }) => {
  const errors = await boot(page);
  const folded = () =>
    page.evaluate(() =>
      KB.Blockly.getMainWorkspace()
        .getTopBlocks(false)
        .map((b) => b.isCollapsed())
    );
  expect((await folded()).length).toBeGreaterThan(0);
  await pick(page, 'editBtn', 'Fold all blocks');
  expect((await folded()).every(Boolean)).toBe(true);
  await page.waitForTimeout(100); /* Blockly records the undo step right after the change */
  await page.evaluate(() => KB.Blockly.getMainWorkspace().undo(false));
  expect((await folded()).some(Boolean)).toBe(false);
  await pick(page, 'editBtn', 'Fold all blocks');
  await pick(page, 'editBtn', 'Unfold all blocks');
  expect((await folded()).some(Boolean)).toBe(false);
  expect(errors).toEqual([]);
});

test('Help: tutorial, keyboard shortcuts and About (version and licenses), in English and Indonesian', async ({
  page
}) => {
  const errors = await boot(page);
  await pick(page, 'helpMenuBtn', 'Keyboard shortcuts');
  await expect(page.locator('#infoModal')).toBeVisible();
  await expect(page.locator('#infoBody tr')).toHaveCount(8);
  await page.click('#infoClose');
  await pick(page, 'helpMenuBtn', 'About EduBlock');
  await expect(page.locator('#infoBody')).toContainText(/Version \d+\.\d+\.\d+/);
  await expect(page.locator('#infoBody')).toContainText('Apache-2.0');
  await page.click('#infoClose');
  await pick(page, 'helpMenuBtn', 'Tutorial');
  await expect(page.locator('#tip')).toBeVisible();
  await page.click('#tipSkip');
  await page.evaluate(() => localStorage.setItem('kb3-lang', 'id'));
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await pick(page, 'helpMenuBtn', 'Tentang EduBlock');
  await expect(page.locator('#infoBody')).toContainText(/Versi \d/);
  expect(errors).toEqual([]);
});

test('menu items and inputs use the app font and are readable in dark colours (regression)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kb3-theme', 'dark'));
  const errors = await boot(page);
  await page.click('#editBtn');
  const look = await page.evaluate(() => {
    const it = document.querySelector('#editDD button');
    const inp = document.querySelector('#pname');
    if (!it || !inp) throw new Error('missing');
    const ink = getComputedStyle(document.body).color;
    return {
      item: getComputedStyle(it).color,
      ink,
      font: getComputedStyle(it).fontFamily,
      inpColor: getComputedStyle(inp).color
    };
  });
  expect(look.item).toBe(look.ink);
  expect(look.ink).not.toBe('rgb(0, 0, 0)');
  expect(look.font).toContain('DM Sans');
  expect(look.inpColor).not.toBe('rgb(0, 0, 0)');
  expect(errors).toEqual([]);
});

test('the app is called EduBlock and its icon is the elephant', async ({ page }) => {
  const errors = await boot(page);
  await expect(page).toHaveTitle(/^EduBlock/);
  await expect(page.locator('.brand .bt')).toHaveText('EduBlock');
  /* a plain word: one solid colour, no gradient, nothing tilted or moving */
  const look = await page.evaluate(() => {
    const bt = document.querySelector('.brand .bt'),
      svg = document.querySelector('.brand svg'),
      ai = document.querySelector('.brand small');
    /* the tag beside the name says which editor this is */
    if (!bt || !svg || !ai) throw new Error('missing');
    return {
      color: getComputedStyle(bt).color,
      gradient: getComputedStyle(bt).backgroundImage,
      moving: getComputedStyle(svg).animationName,
      tilted: getComputedStyle(ai).transform
    };
  });
  expect(look).toEqual({ color: 'rgb(31, 35, 40)', gradient: 'none', moving: 'none', tilted: 'none' });
  const icon = await (await page.request.get('../icon.svg')).text();
  expect(icon).toContain('#FFC400'); /* the yellow elephant */
  expect(icon).not.toContain('<rect'); /* just the character, no card behind it */
  expect(await page.locator('body').innerText()).not.toContain('KodeBlok');
  expect(errors).toEqual([]);
});
