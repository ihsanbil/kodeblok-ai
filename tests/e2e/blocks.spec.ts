/* Phase 0B.1: the core block categories (Variables with lists, My Blocks) appear and work in the real app. */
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
  /* the welcome tour is turned off: if it appeared later it would cover the buttons the test clicks */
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

test('Variables (with lists) and My Blocks categories open; a new list can be made', async ({ page }) => {
  const errors = await boot(page);
  /* like other block tools, lists live in the Variables category: there is no separate Lists button */
  await expect(page.locator('#blocklyDiv .blocklyToolboxCategory', { hasText: /^\s*Lists\s*$/ })).toHaveCount(0);
  await openCat(page, 'Variables');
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
  /* switch to the stage and back: the list is still a list (regression: the type was lost when shared between targets) */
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
  /* new variables & lists are saved in the project */
  const saved = await page.evaluate(() => KB.__test.serialize());
  expect(saved).toContain('nyawaku');
  expect(saved).toContain('belanja');
  expect(errors).toEqual([]);
});
