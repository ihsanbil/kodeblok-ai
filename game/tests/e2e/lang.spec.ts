/* Language: English by default, Indonesian on request; switching keeps the student's work. */
import { test, expect, type Page } from '@playwright/test';

async function boot(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  await page.addInitScript(() => localStorage.setItem('kbg-seen', '1'));
  await page.goto('./');
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  return errors;
}
const cat = (page: Page, name: string) =>
  page.locator('#blocklyDiv .blocklyToolboxCategory', { hasText: new RegExp('^\\s*' + name + '\\s*$') });

test('English by default; switch to Indonesian and back without losing the project', async ({ page }) => {
  const errors = await boot(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(cat(page, 'Events')).toBeVisible();
  await expect(page.locator('#flagBtn')).toHaveAttribute('aria-label', 'Run');
  await page.fill('#pname', 'My robot game');
  await page.locator('#pname').blur();

  await page.click('#setBtn');
  await expect(page.locator('[data-lang=en]')).toHaveAttribute('aria-checked', 'true');
  await page.click('[data-lang=id]');
  await page.waitForFunction(() => document.documentElement.lang === 'id');
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await expect(cat(page, 'Kejadian')).toBeVisible();
  await expect(page.locator('#flagBtn')).toHaveAttribute('aria-label', 'Jalankan');
  await expect(page.locator('#chipT')).toHaveText('Siap');
  await expect(page.locator('#pname')).toHaveValue('My robot game');
  /* blocks are in Indonesian too */
  await cat(page, 'Gerakan').click();
  await expect(page.locator('.blocklyFlyout:visible').getByText('gerak', { exact: true })).toBeVisible();

  await expect(page.locator('#fileBtn')).toContainText('Berkas');
  await page.click('#setBtn');
  await page.click('[data-lang=en]');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await expect(cat(page, 'Motion')).toBeVisible();
  await expect(page.locator('#pname')).toHaveValue('My robot game');
  expect(errors).toEqual([]);
});
