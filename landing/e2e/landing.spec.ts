import { expect, test } from '@playwright/test';

test('the landing page leads to both editors and keeps the language', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kb3-lang', 'id');
      localStorage.setItem('kb3-project', JSON.stringify({ schemaVersion: 3, name: '<b>Lampu</b>' }));
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto('./');
  await expect(page.locator('h1')).toHaveText('Mau bikin apa hari ini?');
  await expect(page.locator('#goGame')).toHaveAttribute('href', 'game/');
  await expect(page.locator('#goHardware')).toHaveAttribute('href', 'hardware/');
  /* the saved project name is shown as text, never as HTML */
  await expect(page.locator('#goHardware .resume b')).toHaveText('<b>Lampu</b>');
  await expect(page.locator('#goGame .resume')).toBeHidden();

  await page.click('[data-lang=en]');
  await expect(page.locator('h1')).toHaveText('What do you want to make today?');
  expect(await page.evaluate(() => localStorage.getItem('kb3-lang'))).toBe('en');

  await page.click('#goGame');
  await expect(page).toHaveURL(/\/game\/$/);
  await page.waitForFunction(() => typeof (window as unknown as { KB?: unknown }).KB !== 'undefined');
  await page.goBack();
  await page.click('#goHardware');
  await expect(page).toHaveURL(/\/hardware\/$/);
  await page.waitForFunction(() => typeof (window as unknown as { KB?: unknown }).KB !== 'undefined');
  await page.click('.brand');
  await expect(page).toHaveURL(/localhost:4173\/$/);
  expect(errors).toEqual([]);
});

test('nothing on the landing page spills past the screen', async ({ page }) => {
  await page.goto('./');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});
