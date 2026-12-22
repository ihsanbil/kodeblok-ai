/* Checkboxes beside variables in the palette, like Scratch: a ticked variable shows on the stage, and stays ticked
   after a reload. */
import { test, expect } from '@playwright/test';
import { boot, tapCategory } from './palette.helpers';

declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      getVariableMap(): { createVariable(n: string): unknown };
      getToolbox(): { refreshSelection(): void };
    };
  };
  __test: { proj: { monitors: { kind: string; name: string }[] } };
};

test('ticking a variable shows it on the stage and is saved', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const ws = KB.Blockly.getMainWorkspace();
    ws.getVariableMap().createVariable('skor');
    ws.getToolbox().refreshSelection();
  });
  await tapCategory(page, 'Variables');
  const box = page.locator('.kbMon[role=checkbox]').first();
  await expect(box).toBeVisible();
  await expect(box).toHaveAttribute('aria-checked', 'false');
  await box.click();
  await expect(box).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => KB.__test.proj.monitors)).toEqual([{ kind: 'var', name: 'skor' }]);
  await expect(page.locator('#saveState')).toHaveAttribute('data-state', 'saved');
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  expect(await page.evaluate(() => KB.__test.proj.monitors)).toEqual([{ kind: 'var', name: 'skor' }]);
  await tapCategory(page, 'Variables');
  await expect(box).toHaveAttribute('aria-checked', 'true');
  await box.click();
  await expect(box).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => KB.__test.proj.monitors)).toEqual([]);
  expect(errors).toEqual([]);
});
