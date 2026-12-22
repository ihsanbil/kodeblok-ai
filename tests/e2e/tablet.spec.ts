/* A landscape Android tablet in Chrome (owner's screenshot Dec 22, about 1280 × 700 CSS px): the bigger
   simulator keeps Run and Shake on screen, and the floating buttons never cover the palette's blocks. */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

test.use({ viewport: { width: 1280, height: 700 } });

const inView = async (page: Page, l: Locator) => {
  const b = await l.boundingBox();
  const vh = page.viewportSize()?.height ?? 0;
  expect(b, 'element is drawn').toBeTruthy();
  expect((b?.y ?? 0) + (b?.height ?? 0)).toBeLessThanOrEqual(vh);
};

test('the bigger simulator fits the height: Run, Shake and the pins stay on screen', async ({ page }) => {
  const errors = await boot(page);
  await page.locator('#fullBtn').click();
  await expect(page.locator('body')).toHaveClass(/bigsim/);
  await page.waitForTimeout(300);
  await inView(page, page.locator('#flagBtn'));
  await inView(page, page.locator('.simsense .simshake'));
  await inView(page, page.locator('.simboard'));
  /* the code area keeps a fair share of the width */
  const code = await page.locator('#blocklyDiv').boundingBox();
  expect(code?.width ?? 0).toBeGreaterThan(560);
  expect(errors).toEqual([]);
});

test('an open block list hides the Blocks/MicroPython switch and the zoom bar, and they come back', async ({
  page
}) => {
  const errors = await boot(page);
  await expect(page.locator('.codeswitch')).toBeVisible();
  await page.locator('#blocklyDiv .blocklyToolboxCategory').first().click();
  await expect(page.locator('body')).toHaveClass(/flyopen/);
  await expect(page.locator('.codeswitch')).toHaveCSS('opacity', '0');
  await expect(page.locator('.zoombar')).toHaveCSS('opacity', '0');
  await page.locator('#blocklyDiv .blocklyToolboxCategory').first().click();
  await expect(page.locator('body')).not.toHaveClass(/flyopen/);
  await expect(page.locator('.codeswitch')).toHaveCSS('opacity', '1');
  expect(errors).toEqual([]);
});
