/* Project files: format v3, the old stage-and-sprites project kept as a copy, .kbk files, offline PWA. */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';

declare const KB: {
  __test: {
    proj: { name: string; board: string };
    serialize(): string;
    loadExample(k: string): void;
  };
};

/* a project saved by EduBlock v0.2 (stage and sprites) */
const OLD = {
  schemaVersion: 2,
  app: 'kodeblok',
  name: 'Proyek lama',
  ext: ['pn'],
  assets: {},
  targets: [
    { isStage: true, name: 'Stage', blocks: null, costumes: [], sounds: [] },
    { isStage: false, name: 'Kucingku', blocks: null, costumes: [], sounds: [] }
  ]
};

async function boot(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await page.evaluate(() => {
    const t = document.getElementById('tip');
    if (t && t.style.display === 'block') document.getElementById('tipSkip')?.click();
  });
  return errors;
}

test('an old stage-and-sprites project is kept as a copy and can be downloaded', async ({ page }) => {
  const text = JSON.stringify(OLD);
  await page.addInitScript((v) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kb3-project', v);
      localStorage.setItem('kb3-seen', '1');
      sessionStorage.setItem('seeded', '1');
    }
  }, text);
  const errors = await boot(page);
  await expect(page.locator('#oldModal')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('kb3-project-scratch-backup'))).toBe(text);
  /* the new project starts from the first example */
  expect(await page.evaluate(() => KB.__test.proj.board)).toBe('microbit');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#oldGet')]);
  expect(dl.suggestedFilename()).toBe('Proyek lama (old EduBlock).json');
  expect(readFileSync(await dl.path()).toString()).toBe(text);
  await expect(page.locator('#oldModal')).toBeHidden();
  /* the copy stays after saving the new project, and the menu can still download it */
  await page.waitForTimeout(1000);
  const stored = JSON.parse((await page.evaluate(() => localStorage.getItem('kb3-project'))) ?? '{}');
  expect(stored.schemaVersion).toBe(3);
  expect(await page.evaluate(() => localStorage.getItem('kb3-project-scratch-backup'))).toBe(text);
  await page.click('#fileBtn');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=old]')]);
  expect(readFileSync(await dl2.path()).toString()).toBe(text);
  /* after a reload the notice doesn't come back */
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await page.waitForTimeout(500);
  await expect(page.locator('#oldModal')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a project from a newer version is not overwritten and its copy can be downloaded', async ({ page }) => {
  const newer = JSON.stringify({ schemaVersion: 99, app: 'kodeblok', name: 'x', board: 'microbit', blocks: null });
  await page.addInitScript((t) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kb3-project', t);
      sessionStorage.setItem('seeded', '1');
    }
  }, newer);
  await boot(page);
  await expect(page.locator('#unreadableModal')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('kb3-project-unreadable'))).toBe(newer);
  /* autosave is held: the example on screen must not replace the unreadable project */
  await page.fill('#pname', 'Jangan timpa');
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => localStorage.getItem('kb3-project'))).toBe(newer);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#unreadableGet')]);
  expect(readFileSync(await dl.path()).toString()).toBe(newer);
  /* only the explicit choice starts a new project; the kept copy stays */
  await page.click('#unreadableNew');
  await page.waitForTimeout(1200);
  const stored = JSON.parse((await page.evaluate(() => localStorage.getItem('kb3-project'))) ?? '{}');
  expect(stored.schemaVersion).toBe(3);
  expect(await page.evaluate(() => localStorage.getItem('kb3-project-unreadable'))).toBe(newer);
});

test('saving to a .kbk file and opening it again gives the same project (undoable)', async ({ page }) => {
  const errors = await boot(page);
  await page.fill('#pname', 'Proyek: berkas/1');
  await page.selectOption('#boardSel', 'esp32');
  const before = JSON.parse(await page.evaluate(() => KB.__test.serialize()));
  expect(before.board).toBe('esp32');
  await page.click('#fileBtn');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=save]')]);
  expect(dl.suggestedFilename()).toBe('Proyek berkas 1.kbk');
  const bytes = readFileSync(await dl.path());
  expect(bytes.subarray(0, 2).toString()).toBe('PK');

  await page.evaluate(() => KB.__test.loadExample('dice'));
  await page.setInputFiles('#fileIn', { name: 'x.kbk', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(page.locator('#toast')).toContainText('Project opened');
  const after = JSON.parse(await page.evaluate(() => KB.__test.serialize()));
  expect(after).toEqual(before);
  await expect(page.locator('#boardSel')).toHaveValue('esp32');

  /* Undo brings back the project from before the file was opened */
  await page.click('#toast button');
  await expect(page.locator('#pname')).toHaveValue('Roll a dice');

  /* a file that isn't a .kbk is refused with a clear message */
  await page.setInputFiles('#fileIn', { name: 'foto.kbk', mimeType: 'image/png', buffer: Buffer.from('bukan zip') });
  await expect(page.locator('#toast')).toContainText('not an EduBlock project file');
  await expect(page.locator('#pname')).toHaveValue('Roll a dice');
  expect(errors).toEqual([]);
});

test('a .kbk file from the old EduBlock (stage and sprites) is refused with a clear message', async ({ page }) => {
  const errors = await boot(page);
  const zip = zipSync({
    'project.json': strToU8(JSON.stringify(OLD)),
    'assets/a.png': new Uint8Array([1, 2, 3])
  });
  await page.setInputFiles('#fileIn', { name: 'lama.kbk', mimeType: 'application/zip', buffer: Buffer.from(zip) });
  await expect(page.locator('#toast')).toContainText('old EduBlock that had a stage and sprites');
  await expect(page.locator('#pname')).toHaveValue('Hello, World!');
  expect(errors).toEqual([]);
});

test('PWA: after the first visit the app opens without internet', async ({ page, context }) => {
  await boot(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await expect(page.locator('#blocklyDiv .blocklyToolbox')).toBeVisible();
  await expect(page.locator('#simHost svg')).toBeVisible();
  await context.setOffline(false);
});

test('loading an example from the menu can be undone (student work is not lost)', async ({ page }) => {
  await boot(page);
  await page.fill('#pname', 'Karyaku');
  await page.click('#fileBtn');
  await page.click('[data-act=examples]');
  await page.click('#exCards [data-ex=count]');
  await expect(page.locator('#pname')).toHaveValue('Counting with buttons');
  await page.click('#toast button');
  await expect(page.locator('#pname')).toHaveValue('Karyaku');
});

test('a project saved by the first test version (blocks this version does not know) opens with "on start" and "forever"', async ({
  page
}) => {
  const old = JSON.stringify({
    schemaVersion: 3,
    app: 'kodeblok',
    name: 'Tes R0',
    board: 'microbit',
    pristine: false,
    extensions: [],
    blocks: {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'ev_start',
            x: 20,
            y: 20,
            next: { block: { type: 'sr_print', inputs: { T: { shadow: { type: 'text', fields: { TEXT: 'hai' } } } } } }
          }
        ]
      }
    }
  });
  await page.addInitScript((v) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kb3-project', v);
      localStorage.setItem('kb3-seen', '1');
      sessionStorage.setItem('seeded', '1');
    }
  }, old);
  const errors = await boot(page);
  await expect(page.locator('#pname')).toHaveValue('Tes R0');
  expect(
    await page.evaluate(() =>
      (
        window as unknown as {
          KB: { Blockly: { getMainWorkspace(): { getTopBlocks(o: boolean): { type: string }[] } } };
        }
      ).KB.Blockly.getMainWorkspace()
        .getTopBlocks(true)
        .map((b) => b.type)
    )
  ).toEqual(['mb_onstart', 'mb_forever']);
  expect(await page.evaluate(() => localStorage.getItem('kb3-project-unreadable'))).toBe(old);
  /* unknown blocks: warned with the count, and autosave held until the student confirms */
  await expect(page.locator('#droppedModal')).toBeVisible();
  await expect(page.locator('#droppedText')).toContainText('1 blocks');
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => localStorage.getItem('kb3-project'))).toBe(old);
  await page.click('#droppedKeep');
  await page.waitForTimeout(1200);
  const stored = JSON.parse((await page.evaluate(() => localStorage.getItem('kb3-project'))) ?? '{}');
  expect(stored.name).toBe('Tes R0');
  expect(JSON.stringify(stored)).not.toContain('ev_start');
  expect(errors).toEqual([]);
});
