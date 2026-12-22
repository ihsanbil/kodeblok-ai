/* Duplicate a sprite or a costume, like Scratch's "duplicate". */
import { test, expect } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  __test: { proj: { sprites: { name: string; costumes: string[]; sounds: string[]; xml: string }[] } };
};

test('a sprite and a costume can be duplicated', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#dupSprite');
  const sp = await page.evaluate(() => KB.__test.proj.sprites.map((s) => ({ ...s, xml: s.xml.length })));
  expect(sp).toHaveLength(2);
  expect(sp[1]?.name).toBe('Blip2');
  expect(sp[1]?.costumes).toEqual(sp[0]?.costumes);
  expect(sp[1]?.sounds).toEqual(sp[0]?.sounds);
  expect(sp[1]?.xml).toBeGreaterThan(0);

  await page.click('[data-tab=cost]');
  await expect(page.locator('#cTiles .ctile')).toHaveCount(1);
  await page.locator('#cTiles .ctile .dup').click();
  await expect(page.locator('#cTiles .ctile')).toHaveCount(2);
  await expect(page.locator('#cTiles .nm').nth(1)).toHaveText('Blip2');
  expect(errors).toEqual([]);
});
