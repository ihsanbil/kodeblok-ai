/* The stage on screen: full screen (presentation) mode, sharpness, short tablet screens, the stage's shown name,
   and closing windows with Escape. */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

/** what is drawn at a point of the page: the element's id, or its tag and first class */
const at = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([px, py]) => {
      const e = document.elementFromPoint(px ?? 0, py ?? 0);
      return e ? e.id || e.tagName.toLowerCase() + '.' + (e.classList[0] ?? '') : '';
    },
    [x, y]
  );

test('full screen covers the whole page, keeps Run, Stop and a way out, and draws the stage sharply', async ({
  page
}) => {
  await page.setViewportSize({ width: 1200, height: 750 });
  const errors = await boot(page);
  await page.click('#presentBtn');
  await expect(page.locator('body')).toHaveClass(/present/);
  /* nothing of the editor shows beside the stage: the corners belong to the cover (the .work area), not the palette */
  for (const [x, y] of [
    [60, 300],
    [1180, 300],
    [600, 745]
  ])
    expect(await at(page, x ?? 0, y ?? 0)).toMatch(/^(main|section|div)\.work$/);
  const box = await page.locator('#stage').boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(850);
  /* the controls stay on top and big enough to tap */
  for (const id of ['#flagBtn', '#stopBtn', '#presentBtn']) {
    const b = await page.locator(id).boundingBox();
    expect(b?.height ?? 0).toBeGreaterThanOrEqual(40);
    expect(await at(page, (b?.x ?? 0) + 10, (b?.y ?? 0) + 10)).not.toMatch(/work/);
  }
  await expect(page.locator('#presentBtn')).toHaveAttribute('aria-label', 'Exit full screen');
  /* the canvas holds more pixels than 480x360, so a big stage is not blurry */
  await page.waitForTimeout(200);
  expect(await page.$eval('#stage', (c) => (c as HTMLCanvasElement).width)).toBeGreaterThanOrEqual(960);
  /* the button leads out again (a tablet has no Escape key) */
  await page.click('#presentBtn');
  await expect(page.locator('body')).not.toHaveClass(/present/);
  await page.click('#presentBtn');
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/present/);
  expect(errors).toEqual([]);
});

test('on a short tablet screen the sprite list keeps room for the sprites', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 640 });
  const errors = await boot(page);
  const list = await page.locator('#spriteList').boundingBox();
  expect(list).not.toBeNull();
  expect(640 - (list?.y ?? 640)).toBeGreaterThanOrEqual(140);
  const stage = await page.locator('#stage').boundingBox();
  expect((stage?.width ?? 0) / (stage?.height ?? 1)).toBeCloseTo(4 / 3, 1);
  expect(errors).toEqual([]);
});

test('the stage is called "Stage" in English and "Panggung" in Indonesian', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#stageSel');
  await expect(page.locator('#cName')).toHaveText('Stage');
  await page.click('#setBtn');
  await page.click('[data-lang=id]');
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!(KB as { __test?: unknown }).__test);
  await page.click('#stageSel');
  await expect(page.locator('#cName')).toHaveText('Panggung');
  expect(errors).toEqual([]);
});

test('Escape closes the sprite library and the missions window', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#fabMain');
  await page.locator('[data-f=pick]:visible').first().click();
  await expect(page.locator('#libModal')).toHaveClass(/\bon\b/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#libModal')).not.toHaveClass(/\bon\b/);
  await page.click('#missionBtn');
  await expect(page.locator('#mModal')).toHaveClass(/\bon\b/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#mModal')).not.toHaveClass(/\bon\b/);
  expect(errors).toEqual([]);
});

declare const KB: unknown;
