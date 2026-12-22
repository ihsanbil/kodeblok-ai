/* Shared steps for the guided-components tests (R4.6): desktop components.spec.ts and phone
   components.m.ts. Everything goes through the real UI: the Components tab, the gallery, the pin
   picker, the bench slider and the File menu example. */
import { expect, type Locator, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

export { boot };

declare const KB: {
  Blockly: {
    getMainWorkspace(): {
      getBlocksByType(type: string, ordered: boolean): { getFieldValue(name: string): unknown }[];
    };
  };
  __test: { serialize(): string; console: string[]; proj: { board: string } };
};

export const tab = (page: Page) => page.locator('[data-testid="components-tab"]');
export const panel = (page: Page) => page.locator('[data-testid="components-panel"]');
export const card = (page: Page, type: string) =>
  page.locator(`[data-testid="component-card"][data-component-type="${type}"]`);
export const benchItem = (page: Page, type: string) =>
  page.locator(`[data-testid="component-bench-item"][data-component-type="${type}"]`);
export const statusOf = (scope: Locator) => scope.locator('[data-testid="component-status"]');
export const pinOption = (page: Page, label: string) =>
  page.locator(`[data-testid="component-pin-option"][data-pin-label="${label}"]`);

/** On a phone the board column hides behind the bottom nav; on desktop this is a no-op. */
export async function showBoard(page: Page): Promise<void> {
  const nav = page.locator('.bnav button[data-v="board"]');
  if (await nav.isVisible()) await nav.click();
}

export async function openComponents(page: Page): Promise<void> {
  await showBoard(page);
  await tab(page).click();
  await expect(panel(page)).toBeVisible();
}

export async function chooseBoard(page: Page, board: string): Promise<void> {
  await showBoard(page);
  await page.selectOption('#boardSel', board);
  await expect(page.locator('#boardSel')).toHaveValue(board);
}

/** Open the gallery and pick a component type; leaves the pin picker open. */
export async function pickComponent(page: Page, type: string): Promise<void> {
  await openComponents(page);
  await page.locator('[data-testid="component-add"]').click();
  await expect(page.locator('[data-testid="component-gallery"]')).toBeVisible();
  await page.locator(`[data-testid="component-option"][data-component-type="${type}"]`).click();
  await expect(page.locator('[data-testid="component-pin-picker"]')).toBeVisible();
}

/** Add a component manually, accepting the suggested pin the picker preselects. */
export async function addComponent(page: Page, type: string, suggestedPin: string): Promise<void> {
  await pickComponent(page, type);
  const suggested = pinOption(page, suggestedPin);
  await expect(suggested).toHaveAttribute('data-pin-state', 'suggested');
  await expect(suggested).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-testid="component-confirm-add"]').click();
  await expect(card(page, type).last()).toBeVisible();
}

/** Load the MQ2 + LED starter through the File menu, like a student does. */
export async function loadMq2Example(page: Page): Promise<void> {
  await page.locator('#fileBtn').click();
  await page.locator('[data-act=examples]').click();
  await page.locator('#exCards [data-ex="mq2led"]').click();
  await expect(page.locator('#boardSel')).toHaveValue('esp8266');
  await showBoard(page);
  await expect(benchItem(page, 'mq2')).toBeVisible();
  await expect(benchItem(page, 'led')).toBeVisible();
}

/** Set the MQ2 raw value on the bench slider (the number box follows it). */
export async function setMq2Value(page: Page, value: number): Promise<void> {
  const slider = benchItem(page, 'mq2').locator('[data-testid="component-slider"]');
  await slider.fill(String(value));
  await expect(benchItem(page, 'mq2').locator('[data-testid="component-value"]')).toHaveText(String(value));
  await expect(benchItem(page, 'mq2').locator('[data-testid="component-value-input"]')).toHaveValue(String(value));
}

export const consoleLines = (page: Page) => page.evaluate(() => KB.__test.console);
export const serialize = (page: Page) => page.evaluate(() => KB.__test.serialize());

/** The pin field of every block of a type in the code area, in workspace order. */
export const blockPins = (page: Page, type: string) =>
  page.evaluate(
    (t) =>
      KB.Blockly.getMainWorkspace()
        .getBlocksByType(t, false)
        .map((b) => String(b.getFieldValue('P'))),
    type
  );

/** No horizontal overflow: neither the page nor the board column scrolls sideways. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const pane = document.getElementById('rightPane');
    return {
      page: document.documentElement.scrollWidth - window.innerWidth,
      pane: pane ? pane.scrollWidth - pane.clientWidth : 0
    };
  });
  expect(overflow.page).toBeLessThanOrEqual(1);
  expect(overflow.pane).toBeLessThanOrEqual(1);
}
