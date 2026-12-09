/* Fase 0B.1: kategori blok inti (Variabel, Daftar, Blok Buatanku) muncul dan bisa dipakai di aplikasi sungguhan. */
import { test, expect, type Page } from '@playwright/test';

declare const KB: {
  Blockly: { getMainWorkspace(): { getVariableMap(): { getVariablesOfType(t: string): { getName(): string }[] } } };
  __test: { serialize(): string };
};

async function boot(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  /* tur pengenalan dimatikan: kalau muncul belakangan, ia menutupi tombol yang diklik tes */
  await page.addInitScript(() => localStorage.setItem('kb3-seen', '1'));
  await page.goto('./');
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await page.evaluate(() => {
    const t = document.getElementById('tip');
    if (t && t.style.display === 'block') document.getElementById('tipSkip')?.click();
  });
  return errors;
}

const openCat = (page: Page, name: string) =>
  page.locator('#blocklyDiv .blocklyToolboxCategory', { hasText: new RegExp('^\\s*' + name + '\\s*$') }).click();

test('kategori Variabel, Daftar, dan Blok Buatanku bisa dibuka; daftar baru bisa dibuat', async ({ page }) => {
  const errors = await boot(page);
  await openCat(page, 'Lists');
  const flyout = page.locator('.blocklyFlyout:visible');
  await expect(flyout.getByText('Make a List')).toBeVisible();
  await flyout.getByText('Make a List').click();
  await expect(page.locator('.blocklyDialogPrompt')).toHaveText('New list name:');
  await page.locator('.blocklyDialogInput').fill('belanja');
  await page.locator('.blocklyDialogInput').press('Enter');
  await expect
    .poll(() =>
      page.evaluate(() =>
        KB.Blockly.getMainWorkspace()
          .getVariableMap()
          .getVariablesOfType('List')
          .map((v) => v.getName())
      )
    )
    .toEqual(['belanja']);
  await expect(flyout.getByText('add', { exact: true })).toBeVisible();

  await openCat(page, 'Variables');
  await flyout.getByText('Make a Variable').click();
  await expect(page.locator('.blocklyDialogPrompt')).toHaveText('New variable name:');
  await page.locator('.blocklyDialogInput').fill('nyawaku');
  await page.locator('.blocklyDialogInput').press('Enter');
  await expect(flyout.getByText('nyawaku').first()).toBeVisible();
  await openCat(page, 'My Blocks');
  await expect(flyout.locator('.blocklyDraggable').first()).toBeVisible();
  /* pindah ke panggung lalu kembali: daftar tetap berjenis daftar (regresi: jenis hilang saat dibagi antar target) */
  await page.click('#stageSel');
  await page.locator('#spriteList button').first().click();
  expect(
    await page.evaluate(() =>
      KB.Blockly.getMainWorkspace()
        .getVariableMap()
        .getVariablesOfType('List')
        .map((v) => v.getName())
    )
  ).toEqual(['belanja']);
  /* variabel & daftar baru ikut tersimpan di proyek */
  const saved = await page.evaluate(() => KB.__test.serialize());
  expect(saved).toContain('nyawaku');
  expect(saved).toContain('belanja');
  expect(errors).toEqual([]);
});
