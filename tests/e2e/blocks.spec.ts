/* The data categories (Variables, Arrays, Functions) appear and work in the real app. */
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

const row = (page: Page, name: string) =>
  page.locator('#blocklyDiv .blocklyToolboxCategory', { hasText: new RegExp('^\\s*' + name + '\\s*$') });
/** open a category; categories under "Advanced" need Advanced opened first */
async function openCat(page: Page, name: string) {
  if (!(await row(page, name).isVisible())) await row(page, 'Advanced').click();
  await row(page, name).click();
}

test('Variables, Arrays (under Advanced) and Functions open; a new array and variable can be made', async ({
  page
}) => {
  const errors = await boot(page);
  /* Functions, Arrays, Text, Pins and Serial are folded under Advanced, as in the micro:bit block editor */
  await expect(row(page, 'Arrays')).toBeHidden();
  await openCat(page, 'Arrays');
  const flyout = page.locator('.blocklyFlyout:visible');
  await expect(flyout.getByText('Make an Array...')).toBeVisible();
  await flyout.getByText('Make an Array...').click();
  await expect(page.locator('.blocklyDialogPrompt')).toHaveText('New array name:');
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
  await expect(flyout.getByText('add value', { exact: true })).toBeVisible();

  await openCat(page, 'Variables');
  await flyout.getByText('Make a Variable...').click();
  await expect(page.locator('.blocklyDialogPrompt')).toHaveText('New variable name:');
  await page.locator('.blocklyDialogInput').fill('nyawaku');
  await page.locator('.blocklyDialogInput').press('Enter');
  await expect(flyout.getByText('nyawaku').first()).toBeVisible();
  await openCat(page, 'Functions');
  await expect(flyout.getByText('Make a Function...')).toBeVisible();
  /* after a reload the array is still an array (regression: the type was lost once) */
  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  expect(
    await page.evaluate(() =>
      KB.Blockly.getMainWorkspace()
        .getVariableMap()
        .getVariablesOfType('List')
        .map((v) => v.getName())
    )
  ).toEqual(['belanja']);
  /* new variables & arrays are saved in the project */
  const saved = await page.evaluate(() => KB.__test.serialize());
  expect(saved).toContain('nyawaku');
  expect(saved).toContain('belanja');
  expect(errors).toEqual([]);
});
