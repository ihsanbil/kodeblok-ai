/* Library pictures from Kenney's CC0 packs: characters come with all their costumes and show on the stage. */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: { __test: { proj: { sprites: { name: string; costumes: string[] }[]; backdrop: string } } };

test('a character from the library comes with its walking costumes and shows on the stage', async ({ page }) => {
  const errors = await boot(page);
  const failed: string[] = [];
  page.on('requestfailed', (r) => failed.push(r.url()));
  page.on('response', (r) => r.status() >= 400 && failed.push(r.url()));
  await page.click('#fabMain');
  await page.click('#fabMenu [data-f=pick]');
  await expect(page.locator('#libModal')).toBeVisible();
  /* only the first pose is offered as a sprite */
  await expect(page.locator('#libGrid .card', { hasText: /^\s*Robot\s*$/ })).toHaveCount(1);
  await expect(page.locator('#libGrid .card', { hasText: 'Robot 2' })).toHaveCount(0);
  await page.locator('#libGrid .card', { hasText: /^\s*Robot\s*$/ }).click();
  const sp = await page.evaluate(() => KB.__test.proj.sprites.at(-1));
  expect(sp?.name).toBe('Robot');
  expect(sp?.costumes).toHaveLength(8);

  /* the picture is loaded and drawn */
  await expect
    .poll(() =>
      page.evaluate(() => {
        const im = document.querySelector('#spriteList .stile:last-child img') as HTMLImageElement | null;
        return im ? im.complete && im.naturalWidth : 0;
      })
    )
    .toBe(160);

  /* the Costumes tab lists all its poses */
  await page.click('[data-tab=cost]');
  await expect(page.locator('#cTiles .ctile')).toHaveCount(8);
  await expect(page.locator('#cTiles .nm').nth(1)).toHaveText('Robot 2');
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});

test('a picture backdrop from the library is drawn on the stage', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#addBd');
  await page.click('#bdMenu [data-f=pick]');
  await page.locator('#libGrid .card', { hasText: 'Green hills' }).click();
  expect(await page.evaluate(() => KB.__test.proj.backdrop)).toBe('k_backgroundColorGrass');
  /* bottom of the stage is the green grass of the picture, not the light-blue placeholder */
  await expect
    .poll(() =>
      page.evaluate(() => {
        /* read a copy, so the stage canvas itself is never read again and again */
        const c = document.getElementById('stage') as HTMLCanvasElement,
          copy = document.createElement('canvas');
        copy.width = c.width;
        copy.height = c.height;
        const g2 = copy.getContext('2d');
        g2?.drawImage(c, 0, 0);
        const d = g2?.getImageData(Math.round(c.width * 0.05), Math.round(c.height * 0.95), 1, 1).data;
        const [r = 0, g = 0, b = 0] = d ?? [];
        return g > r + 40 && g > b;
      })
    )
    .toBe(true);
  expect(errors).toEqual([]);
});
