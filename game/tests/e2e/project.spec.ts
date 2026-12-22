/* Phase 0: format v2, old project migration, .kbk files, offline PWA. */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

declare const KB: {
  __test: {
    proj: { sprites: { name: string; xml: string; costumes: string[] }[] };
    serialize(): string;
    openFile(f: File): Promise<void>;
  };
  custom: Record<string, { name: string; uri: string }>;
};

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const V1 = {
  name: 'Proyek lama',
  backdrop: 'pantai',
  ext: ['pn', 'sc'],
  custom: { ua1: { name: 'gambarku', uri: PNG } },
  stage: { xml: '', bds: ['pantai', 'putih'], sounds: [] },
  sprites: [
    {
      name: 'Kucingku',
      xml: '<xml><variables><variable id="v1">poin</variable></variables><block type="ev_start" x="20" y="20"><next><block type="lk_say"><value name="T"><block type="text"><field name="TEXT">halo lama</field></block></value></block></next></block></xml>',
      home: { x: 50, y: -30, dir: 90, size: 120, show: true, costume: 'ua1' },
      costumes: ['ua1', 'blip'],
      sounds: []
    },
    {
      name: 'Teman',
      xml: '',
      home: { x: 0, y: 0, dir: 90, size: 100, show: true, costume: 'mimi' },
      costumes: ['mimi'],
      sounds: []
    }
  ],
  cur: 0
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

test('an old-format project in localStorage opens intact and a backup copy is kept', async ({ page }) => {
  await page.addInitScript((v1) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kb3-project', v1);
      localStorage.setItem('kb3-missions', '[0,2]');
      localStorage.setItem('kbg-seen', '1');
      sessionStorage.setItem('seeded', '1');
    }
  }, JSON.stringify(V1));
  const errors = await boot(page);
  await expect(page.locator('#pname')).toHaveValue('Proyek lama');
  const p = await page.evaluate(() =>
    KB.__test.proj.sprites.map((s) => ({ name: s.name, xml: s.xml, costumes: s.costumes }))
  );
  expect(p.map((s) => s.name)).toEqual(['Kucingku', 'Teman']);
  expect(p[0]?.xml).toContain('halo lama');
  expect(p[0]?.xml).toContain('poin');
  expect(p[0]?.costumes).toEqual(['ua1', 'blip']);
  expect(await page.textContent('#mBadge')).toBe('2/7');
  expect(await page.evaluate(() => localStorage.getItem('kbg-project-v1-backup'))).toBe(JSON.stringify(V1));
  /* after saving again it is format v2 and opens exactly the same after a reload */
  await page.waitForTimeout(1000);
  const stored = JSON.parse((await page.evaluate(() => localStorage.getItem('kbg-project'))) ?? '{}');
  expect(stored.schemaVersion).toBe(2);
  expect(stored.assets.ua1.data).toBe(PNG);
  /* the old key now belongs to the hardware editor: it is read, never changed */
  expect(await page.evaluate(() => localStorage.getItem('kb3-project'))).toBe(JSON.stringify(V1));
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  await expect(page.locator('#pname')).toHaveValue('Proyek lama');
  const reloaded = await page.evaluate(() => KB.__test.proj.sprites[0]?.xml);
  expect(reloaded).toContain('halo lama');
  expect(reloaded).toContain('poin');
  expect(errors).toEqual([]);
});

test('a project from a newer version is not overwritten', async ({ page }) => {
  const newer = JSON.stringify({ schemaVersion: 99, sprites: [] });
  await page.addInitScript((t) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kbg-project', t);
      sessionStorage.setItem('seeded', '1');
    }
  }, newer);
  await boot(page);
  expect(await page.evaluate(() => localStorage.getItem('kbg-project-unreadable'))).toBe(newer);
});

test('saving to a .kbk file and opening it again gives the same project (undoable)', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate((png) => {
    KB.custom.ub1 = { name: 'foto', uri: png };
    KB.__test.proj.sprites[0]?.costumes.push('ub1');
  }, PNG);
  await page.fill('#pname', 'Proyek: berkas/1');
  const before = JSON.parse(await page.evaluate(() => KB.__test.serialize()));
  await page.click('#fileBtn');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=save]')]);
  expect(dl.suggestedFilename()).toBe('Proyek berkas 1.kbk');
  const path = await dl.path();
  const bytes = readFileSync(path);
  expect(bytes.subarray(0, 2).toString()).toBe('PK');

  await page.evaluate(() => (KB as unknown as { __test: { loadExample(k: string): void } }).__test.loadExample('duet'));
  await page.setInputFiles('#fileIn', { name: 'x.kbk', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(page.locator('#toast')).toContainText('Project opened');
  const after = JSON.parse(await page.evaluate(() => KB.__test.serialize()));
  expect(after).toEqual(before);

  /* Undo brings back the project from before the file was opened */
  await page.click('#toast button');
  await expect(page.locator('#pname')).toHaveValue('Two sprites chatting');

  /* a file that isn't a .kbk is refused with a clear message */
  await page.setInputFiles('#fileIn', { name: 'foto.kbk', mimeType: 'image/png', buffer: Buffer.from('bukan zip') });
  await expect(page.locator('#toast')).toContainText('not an EduBlock project file');
  await expect(page.locator('#pname')).toHaveValue('Two sprites chatting');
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
  await context.setOffline(false);
});

test('loading an example from the menu can be undone (student work is not lost)', async ({ page }) => {
  await boot(page);
  await page.fill('#pname', 'Karyaku');
  await page.click('#fileBtn');
  await page.click('[data-ex=robot]');
  await expect(page.locator('#pname')).toHaveValue('Robot says hello');
  await page.click('#toast button');
  await expect(page.locator('#pname')).toHaveValue('Karyaku');
});

test('the copy the hardware editor kept opens here, and a board program is left alone', async ({ page }) => {
  const board = JSON.stringify({ schemaVersion: 3, name: 'Lampu', board: 'microbit', blocks: {} });
  await page.addInitScript(
    ([v1, b]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('kb3-project', b);
        localStorage.setItem('kb3-project-scratch-backup', v1);
        localStorage.setItem('kbg-seen', '1');
        sessionStorage.setItem('seeded', '1');
      }
    },
    [JSON.stringify(V1), board]
  );
  await boot(page);
  await expect(page.locator('#pname')).toHaveValue('Proyek lama');
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => localStorage.getItem('kb3-project'))).toBe(board);
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('kbg-project'))) ?? '{}').name).toBe('Proyek lama');
});

test('a board program from the hardware editor is never opened as a stage project', async ({ page }) => {
  const board = JSON.stringify({ schemaVersion: 3, name: 'Lampu', board: 'microbit', blocks: {} });
  await page.addInitScript((b) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kb3-project', b);
      localStorage.setItem('kbg-seen', '1');
      sessionStorage.setItem('seeded', '1');
    }
  }, board);
  await boot(page);
  await expect(page.locator('#pname')).not.toHaveValue('Lampu');
  expect(await page.evaluate(() => localStorage.getItem('kb3-project'))).toBe(board);
  expect(await page.evaluate(() => localStorage.getItem('kbg-project-unreadable'))).toBeNull();
});
