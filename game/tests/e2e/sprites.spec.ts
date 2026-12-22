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
  await page.click('#fabMenu [data-f=surprise]');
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

/** each item of the open "add a sprite" menu: whole on the screen and not covered by anything */
const fabItemsClear = (page: import('@playwright/test').Page, menu = '#fabMenu') =>
  page.evaluate(
    (menu) =>
      [...document.querySelectorAll<HTMLElement>(menu + ' button')].map((b) => {
        const r = b.getBoundingClientRect();
        const inside = r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
        const cx = r.left + r.width / 2,
          cy = r.top + r.height / 2;
        const points = [
          [cx, cy],
          [cx - 14, cy],
          [cx + 14, cy],
          [cx, cy - 14],
          [cx, cy + 14]
        ];
        const clear = points.every(([x, y]) => b.contains(document.elementFromPoint(x ?? 0, y ?? 0)));
        const round = getComputedStyle(b).borderRadius === '50%' && r.width >= 44 && r.height >= 44;
        return { item: b.dataset.f, inside, clear, round };
      }),
    menu
  );

test('the "add a sprite" choices are round buttons, whole and uncovered on a laptop and a tablet (regression)', async ({
  page
}) => {
  for (const size of [
    { width: 1400, height: 900 },
    { width: 1200, height: 750 },
    { width: 1024, height: 640 }
  ]) {
    await page.setViewportSize(size);
    const errors = await boot(page);
    await page.click('#fabMain');
    await expect(page.locator('#fabMenu')).toBeVisible();
    /* no card around the choices, like the + button itself */
    expect(await page.locator('#fabMenu').evaluate((m) => getComputedStyle(m).backgroundColor)).toBe(
      'rgba(0, 0, 0, 0)'
    );
    const items = await fabItemsClear(page);
    expect(items.map((i) => i.item)).toEqual(['pick', 'paint', 'surprise', 'upload']);
    for (const it of items)
      expect(it, `${size.width}: ${it.item}`).toMatchObject({ inside: true, clear: true, round: true });
    /* Escape closes it; a choice still works */
    await page.keyboard.press('Escape');
    await expect(page.locator('#fabMenu')).toBeHidden();
    /* the project is saved when the page is left, so each size starts with the sprites of the one before */
    const before = await page.locator('#spriteList .stile').count();
    await page.click('#fabMain');
    await page.click('#fabMenu [data-f=surprise]');
    await expect(page.locator('#fabMenu')).toBeHidden();
    await expect(page.locator('#spriteList .stile')).toHaveCount(before + 1);
    expect(errors).toEqual([]);
  }
});

test('the stage + button opens round choices too: choose, paint, surprise or upload a backdrop', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 750 });
  const errors = await boot(page);
  await page.click('#addBd');
  await expect(page.locator('#bdMenu')).toBeVisible();
  const items = await fabItemsClear(page, '#bdMenu');
  expect(items.map((i) => i.item)).toEqual(['pick', 'paint', 'surprise', 'upload']);
  for (const it of items) expect(it, String(it.item)).toMatchObject({ inside: true, clear: true, round: true });
  /* only one of the two menus is open at a time */
  await page.click('#fabMain');
  await expect(page.locator('#bdMenu')).toBeHidden();
  await expect(page.locator('#fabMenu')).toBeVisible();
  await page.keyboard.press('Escape');
  const before = await page.locator('#bdCount').textContent();
  await page.click('#addBd');
  await page.click('#bdMenu [data-f=surprise]');
  await expect(page.locator('#bdMenu')).toBeHidden();
  await expect(page.locator('#bdCount')).toHaveText(String(Number(before) + 1));
  await page.click('#addBd');
  await page.click('#bdMenu [data-f=pick]');
  await expect(page.locator('#libModal')).toBeVisible();
  expect(errors).toEqual([]);
});
