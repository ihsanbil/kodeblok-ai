/* Guided components on desktop (R4.6, US-7): a student picks an ESP8266, adds an MQ2 and an LED by
   hand, sees labelled wires, and the MQ2 slider drives the Console and the LED through the starter
   program. Components are chosen manually; nothing here claims detection or a calibrated gas level. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import {
  addComponent,
  benchItem,
  blockPins,
  boot,
  card,
  chooseBoard,
  consoleLines,
  expectNoSidewaysScroll,
  loadMq2Example,
  openComponents,
  panel,
  pickComponent,
  pinOption,
  serialize,
  setMq2Value,
  statusOf,
  tab
} from './components.helpers';

test('US-7: add an MQ2 on A0 and an LED on D1 by hand, with labelled wires and honest warnings', async ({ page }) => {
  const errors = await boot(page);
  await chooseBoard(page, 'esp8266');
  await expect(tab(page)).toHaveText('Components');

  await addComponent(page, 'mq2', 'A0');
  await addComponent(page, 'led', 'D1');
  await expect(page.locator('[data-testid="component-count"]')).toHaveText('2/12');

  /* both cards say the part was chosen manually, never detected */
  for (const type of ['mq2', 'led']) {
    await expect(card(page, type)).toHaveAttribute('data-origin', 'manual');
    await expect(card(page, type).locator('[data-testid="component-origin"]')).toHaveText('Chosen manually');
    await expect(benchItem(page, type)).toBeVisible();
  }
  await expect(card(page, 'mq2')).toContainText('AO analog output');
  await expect(card(page, 'mq2')).toContainText('A0');
  await expect(card(page, 'led')).toContainText('D1');

  /* labelled wires from the board pins to the component terminals */
  const mq2Wire = page.locator('[data-testid="component-wire"][data-terminal-id="ao"]');
  await expect(mq2Wire).toHaveAttribute('data-from-pin', 'A0');
  await expect(mq2Wire).toHaveAttribute('data-to-terminal', 'AO');
  const ledWire = page.locator('[data-testid="component-wire"][data-terminal-id="signal"]');
  await expect(ledWire).toHaveAttribute('data-from-pin', 'D1');
  await expect(page.locator('[data-testid="component-wire-label"]', { hasText: 'A0 → AO' })).toBeVisible();
  await expect(page.locator('[data-testid="component-wire-label"]', { hasText: 'D1 → SIGNAL' })).toBeVisible();

  /* the MQ2 voltage warning is on the card, and ppm is only ever mentioned as "not ppm" */
  const warning = card(page, 'mq2').locator('[data-testid="component-warning"][data-warning="mq2-ao-voltage"]');
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('5 V');
  await expect(warning).toContainText('teacher');
  const shown = (await panel(page).innerText()) + (await benchItem(page, 'mq2').innerText());
  expect(shown).toContain('not ppm');
  expect(shown.match(/ppm/g)).toHaveLength(shown.match(/not ppm/g)?.length ?? 0);

  /* the bench (with the MQ2 slider) and the Console are on screen together on desktop */
  await page.locator('#consTab').click();
  await expect(page.locator('#console')).toBeVisible();
  await expect(benchItem(page, 'mq2').locator('[data-testid="component-slider"]')).toBeVisible();
  const viewport = page.viewportSize() ?? { width: 1400, height: 900 };
  for (const loc of [benchItem(page, 'mq2'), benchItem(page, 'led'), page.locator('#console')]) {
    const box = await loc.boundingBox();
    if (!box) throw new Error('bench or Console is not shown');
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  }
  await expectNoSidewaysScroll(page);
  expect(errors).toEqual([]);
});

test('the MQ2 slider drives the Console and the LED: 512 off, 800 on, 300 off, Stop not on', async ({
  page
}, testInfo) => {
  const errors = await boot(page);
  await loadMq2Example(page);
  await page.locator('#consTab').click();
  await expect(page.locator('#console')).toBeVisible();
  await expect(benchItem(page, 'led')).toBeVisible();

  await setMq2Value(page, 512);
  await page.locator('#flagBtn').click();
  await expect.poll(() => consoleLines(page), { timeout: 8000 }).toContain('512');
  await expect(statusOf(benchItem(page, 'led'))).toHaveAttribute('data-state', 'off');
  await expect(statusOf(card(page, 'led'))).toHaveAttribute('data-state', 'off');

  await setMq2Value(page, 800);
  await expect.poll(() => consoleLines(page), { timeout: 8000 }).toContain('800');
  await expect(statusOf(benchItem(page, 'led'))).toHaveAttribute('data-state', 'on', { timeout: 8000 });
  await expect(statusOf(benchItem(page, 'led'))).toHaveAttribute('data-brightness', '100');
  await expect(statusOf(card(page, 'led'))).toHaveAttribute('data-state', 'on');
  const shot = testInfo.outputPath('mq2-led-on-desktop.png');
  await page.screenshot({ path: shot });
  expect(existsSync(shot)).toBe(true);
  console.log(`LED-on screenshot: ${shot}`);

  await setMq2Value(page, 300);
  await expect.poll(() => consoleLines(page), { timeout: 8000 }).toContain('300');
  await expect(statusOf(benchItem(page, 'led'))).toHaveAttribute('data-state', 'off', { timeout: 8000 });
  await expect(statusOf(card(page, 'led'))).toHaveAttribute('data-state', 'off');

  await setMq2Value(page, 800);
  await expect(statusOf(benchItem(page, 'led'))).toHaveAttribute('data-state', 'on', { timeout: 8000 });
  await page.locator('#stopBtn').click();
  await expect
    .poll(async () => statusOf(benchItem(page, 'led')).getAttribute('data-state'), { timeout: 8000 })
    .not.toBe('on');
  await expect(statusOf(card(page, 'led'))).not.toHaveAttribute('data-state', 'on');
  expect(errors).toEqual([]);
});

test('the MQ2 example loads its wiring, and the undo toast brings the old project back', async ({ page }) => {
  const errors = await boot(page);
  await page.fill('#pname', 'My own work');
  await page.locator('#pname').blur();
  await loadMq2Example(page);
  await expect(page.locator('#pname')).toHaveValue('MQ2 gas sensor and LED');
  await openComponents(page);
  await expect(card(page, 'mq2')).toBeVisible();
  await expect(card(page, 'led')).toBeVisible();
  await expect(page.locator('[data-testid="component-wire"][data-terminal-id="ao"]')).toHaveAttribute(
    'data-from-pin',
    'A0'
  );
  await expect(page.locator('[data-testid="component-wire"][data-terminal-id="signal"]')).toHaveAttribute(
    'data-from-pin',
    'D1'
  );

  await page.locator('#toast button').click();
  await expect(page.locator('#pname')).toHaveValue('My own work');
  await expect(benchItem(page, 'mq2')).toHaveCount(0);
  await expect(page.locator('[data-testid="component-count"]')).toHaveText('0/12');
  expect(errors).toEqual([]);
});

test('removing the LED asks first, keeps its blocks, and can be undone', async ({ page }) => {
  const errors = await boot(page);
  await loadMq2Example(page);
  await openComponents(page);
  expect(await blockPins(page, 'pn_dwrite')).toEqual(['D1', 'D1']);

  await card(page, 'led').locator('[data-testid="component-delete"]').click();
  await expect(page.locator('[data-testid="component-delete-cancel"]')).toBeVisible();
  await page.locator('[data-testid="component-delete-cancel"]').click();
  await expect(card(page, 'led')).toBeVisible();

  await card(page, 'led').locator('[data-testid="component-delete"]').click();
  await page.locator('[data-testid="component-delete-confirm"]').click();
  await expect(card(page, 'led')).toHaveCount(0);
  await expect(benchItem(page, 'led')).toHaveCount(0);
  await expect(card(page, 'mq2')).toBeVisible();
  /* the program is untouched: both digital-write blocks stay */
  expect(await blockPins(page, 'pn_dwrite')).toEqual(['D1', 'D1']);

  await page.locator('#toast button').click();
  await expect(card(page, 'led')).toBeVisible();
  await expect(benchItem(page, 'led')).toBeVisible();
  expect(errors).toEqual([]);
});

test('components survive save, reload, .kbk download and import as schemaVersion 4', async ({ page }) => {
  const errors = await boot(page);
  await loadMq2Example(page);

  /* autosave writes a v4 project with both components */
  await expect
    .poll(
      async () => {
        const raw = await page.evaluate(() => localStorage.getItem('kb3-project'));
        return raw ? (JSON.parse(raw) as { schemaVersion: number }).schemaVersion : 0;
      },
      { timeout: 8000 }
    )
    .toBe(4);
  const stored = JSON.parse((await page.evaluate(() => localStorage.getItem('kb3-project'))) ?? '{}') as {
    components: { type: string }[];
  };
  expect(stored.components.map((c) => c.type).sort()).toEqual(['led', 'mq2']);

  await page.reload();
  await page.waitForFunction(() => 'KB' in window && !!(window as { KB?: { __test?: unknown } }).KB?.__test);
  await expect(page.locator('#boardSel')).toHaveValue('esp8266');
  await expect(benchItem(page, 'mq2')).toBeVisible();
  await openComponents(page);
  await expect(card(page, 'mq2')).toBeVisible();
  await expect(card(page, 'led')).toBeVisible();

  /* download the .kbk and read the project inside it */
  await page.locator('#fileBtn').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act="save"]').click()]);
  expect(download.suggestedFilename()).toMatch(/\.kbk$/);
  const bytes = readFileSync(await download.path());
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  const inside = JSON.parse(strFromU8(unzipSync(new Uint8Array(bytes))['project.json'] ?? new Uint8Array())) as {
    schemaVersion: number;
    board: string;
    components: { type: string; origin: string }[];
  };
  expect(inside.schemaVersion).toBe(4);
  expect(inside.board).toBe('esp8266');
  expect(inside.components.map((c) => c.type).sort()).toEqual(['led', 'mq2']);
  expect(inside.components.every((c) => c.origin === 'manual')).toBe(true);

  /* open another example, then import the file back: the components return */
  await page.locator('#fileBtn').click();
  await page.locator('[data-act=examples]').click();
  await page.locator('#exCards [data-ex="dice"]').click();
  await expect(page.locator('#boardSel')).toHaveValue('microbit');
  await page.setInputFiles('#fileIn', { name: 'mq2.kbk', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(page.locator('#toast')).toContainText('Project opened');
  await expect(page.locator('#boardSel')).toHaveValue('esp8266');
  await openComponents(page);
  await expect(card(page, 'mq2')).toBeVisible();
  await expect(card(page, 'led')).toBeVisible();
  const after = JSON.parse(await serialize(page)) as { schemaVersion: number; components: { type: string }[] };
  expect(after.schemaVersion).toBe(4);
  expect(after.components.map((c) => c.type).sort()).toEqual(['led', 'mq2']);
  expect(errors).toEqual([]);
});

test('changing to a board the components do not fit is refused and explained', async ({ page }) => {
  const errors = await boot(page);
  await loadMq2Example(page);
  await page.selectOption('#boardSel', 'microbit');
  await expect(page.locator('#boardSel')).toHaveValue('esp8266');
  await expect(page.locator('#toast')).toContainText('do not fit');
  await expect(page.locator('#toast')).toContainText('board was not changed');
  await openComponents(page);
  await expect(card(page, 'mq2')).toBeVisible();
  await expect(card(page, 'led')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the catalog has ten low-voltage parts, and the wiring checklist lists AO to A0 and LED to D1', async ({
  page
}) => {
  const errors = await boot(page);
  await chooseBoard(page, 'esp8266');
  await openComponents(page);
  await page.locator('[data-testid="component-add"]').click();
  const options = page.locator('[data-testid="component-option"]');
  await expect(options).toHaveCount(10);
  const types = await options.evaluateAll((els) =>
    els.map((e) => (e as HTMLElement).dataset.componentType ?? '').sort()
  );
  expect(types).toEqual(
    [
      'active-buzzer',
      'button',
      'ldr',
      'led',
      'low-voltage-lamp',
      'mq2',
      'passive-buzzer',
      'pir',
      'potentiometer',
      'relay'
    ].sort()
  );
  /* no mains lamp is offered; the lamp in the catalog is low-voltage only */
  expect(types.some((t) => t.includes('mains'))).toBe(false);
  await expect(page.locator('[data-testid="component-option"][data-component-type="low-voltage-lamp"]')).toContainText(
    'Not a mains lamp'
  );

  await loadMq2Example(page);
  await openComponents(page);
  await page.locator('[data-testid="wiring-checklist-open"]').click();
  const checklist = page.locator('[data-testid="wiring-checklist"]');
  await expect(checklist).toBeVisible();
  const aoRow = checklist.locator('[data-testid="wiring-checklist-row"][data-terminal-id="ao"]');
  await expect(aoRow).toHaveAttribute('data-from-pin', 'A0');
  await expect(aoRow).toContainText('AO');
  await expect(aoRow).toContainText('A0');
  const ledRow = checklist.locator('[data-testid="wiring-checklist-row"][data-terminal-id="signal"]');
  await expect(ledRow).toHaveAttribute('data-from-pin', 'D1');
  await expect(ledRow).toContainText('LED');
  await expect(ledRow).toContainText('D1');
  await expect(checklist).toContainText('Unplug USB');
  await expect(checklist).toContainText('does not prove a physical circuit is safe');
  await expect(checklist.locator('[data-testid="wiring-checklist-print"]')).toBeVisible();
  await checklist.locator('[data-testid="wiring-checklist-close"]').click();
  await expect(checklist).toBeHidden();
  expect(errors).toEqual([]);
});

test('a second LED sees D1 as used, is told who uses it, and can take a free pin', async ({ page }) => {
  const errors = await boot(page);
  await chooseBoard(page, 'esp8266');
  await addComponent(page, 'led', 'D1');
  const firstId = await card(page, 'led').getAttribute('data-component-id');
  expect(firstId).toBeTruthy();

  await pickComponent(page, 'led');
  const d1 = pinOption(page, 'D1');
  await expect(d1).toHaveAttribute('data-pin-state', 'used');
  await expect(d1).toHaveAttribute('data-used-by', firstId ?? '');
  await expect(d1).toContainText('Used by');
  await d1.click();
  const conflict = page.locator('[data-testid="component-pin-conflict"]');
  await expect(conflict).toBeVisible();
  await expect(conflict).toContainText('D1');
  await expect(conflict).toContainText('already used');

  const free = page.locator('[data-testid="component-pin-option"][data-pin-state="suggested"]').first();
  const freePin = await free.getAttribute('data-pin-label');
  expect(freePin).toBeTruthy();
  expect(freePin).not.toBe('D1');
  await free.click();
  await expect(conflict).toBeHidden();
  await page.locator('[data-testid="component-confirm-add"]').click();
  await expect(card(page, 'led')).toHaveCount(2);
  await expect
    .poll(async () =>
      page
        .locator('[data-testid="component-wire"][data-terminal-id="signal"]')
        .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.fromPin ?? '').sort())
    )
    .toEqual(['D1', freePin].sort());
  expect(errors).toEqual([]);
});

test('Add block on a card inserts the matching pin block', async ({ page }) => {
  const errors = await boot(page);
  await chooseBoard(page, 'esp8266');
  await addComponent(page, 'mq2', 'A0');
  await addComponent(page, 'led', 'D1');
  expect(await blockPins(page, 'pn_aread')).toEqual([]);
  expect(await blockPins(page, 'pn_dwrite')).toEqual([]);

  await card(page, 'mq2').locator('[data-testid="component-add-block"]').click();
  await expect.poll(() => blockPins(page, 'pn_aread')).toEqual(['A0']);
  await card(page, 'led').locator('[data-testid="component-add-block"]').click();
  await expect.poll(() => blockPins(page, 'pn_dwrite')).toEqual(['D1']);
  expect(errors).toEqual([]);
});

test('Indonesian and dark mode: the Components tab and manual origin are translated', async ({ page }) => {
  const errors = await boot(page);
  await loadMq2Example(page);
  await page.locator('#setBtn').click();
  await page.locator('[data-look="dark"]').click();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');

  await page.locator('#setBtn').click();
  await page.locator('[data-lang="id"]').click();
  await page.waitForFunction(() => document.documentElement.lang === 'id');
  await page.waitForFunction(() => 'KB' in window && !!(window as { KB?: { __test?: unknown } }).KB?.__test);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await expect(tab(page)).toHaveText('Komponen');
  await openComponents(page);
  await expect(card(page, 'mq2').locator('[data-testid="component-origin"]')).toHaveText('Dipilih manual');
  await expect(benchItem(page, 'led')).toBeVisible();
  expect(errors).toEqual([]);
});
