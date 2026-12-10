/* Sprite pane: tiles with the name under the picture, a delete button on the selected sprite, undo. */
import { test, expect } from '@playwright/test';
import { boot, tapCategory } from './palette.helpers';

test('sprite tiles show their names; the selected one has a delete button that can be undone', async ({ page }) => {
  const errors = await boot(page);
  const tiles = page.locator('#spriteList .stile');
  await expect(tiles).toHaveCount(1);
  await expect(tiles.first().locator('.sth span')).toHaveText('Blip');
  await expect(tiles.first().locator('#delSprite')).toBeVisible();

  await page.click('#fabMain');
  await page.click('[data-f=surprise]');
  await expect(tiles).toHaveCount(2);
  /* the new sprite is selected, so the delete button moved to its tile */
  await expect(tiles.nth(1).locator('#delSprite')).toBeVisible();
  await expect(tiles.nth(0).locator('#delSprite')).toHaveCount(0);
  const del = await page.locator('#delSprite').boundingBox();
  expect(del && del.width >= 40 && del.height >= 40).toBe(true);
  const added = await tiles.nth(1).locator('.sth span').textContent();

  await tiles.nth(0).locator('.sth').click();
  await expect(tiles.nth(0).locator('#delSprite')).toBeVisible();
  await tiles.nth(1).locator('.sth').click();
  await page.click('#delSprite');
  await expect(tiles).toHaveCount(1);
  await page.click('#toast button');
  await expect(tiles).toHaveCount(2);
  await expect(tiles.nth(1).locator('.sth span')).toHaveText(added ?? '');

  /* the stage has no delete button */
  await page.click('#stageSel');
  await expect(page.locator('#delSprite')).toBeHidden();
  expect(errors).toEqual([]);
});

test('"Make a Variable" and "Make a List" are big enough to tap', async ({ page }) => {
  const errors = await boot(page);
  await tapCategory(page, 'Variables');
  for (const name of ['Make a Variable', 'Make a List']) {
    const b = await page.locator('.blocklyFlyout .blocklyFlyoutButton', { hasText: name }).boundingBox();
    expect(b?.height).toBeGreaterThanOrEqual(40);
  }
  expect(errors).toEqual([]);
});
