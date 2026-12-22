/* Sounds tab like Scratch 3 (ADR-0018): every sprite starts with a sound, its wave can be edited with effects,
   a part can be cut out, sounds come from the library, a file or the microphone, and all of it is saved. */
import { test, expect, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: {
  customSnd: Record<string, { name: string; uri: string }>;
  __test: { proj: { sprites: { sounds: string[] }[] } };
};

test.use({
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }
});

const sounds = (page: Page) =>
  page.evaluate(() => {
    const s = KB.__test.proj.sprites[0];
    return {
      list: [...(s?.sounds ?? [])],
      own: Object.fromEntries(Object.entries(KB.customSnd).map(([k, v]) => [k, { name: v.name, len: v.uri.length }]))
    };
  });
/** how many columns of the wave have something drawn in them */
const drawn = (page: Page) =>
  page.evaluate(() => {
    /* read a copy, so the page's own canvas is never read back (the browser warns about that) */
    const src = document.getElementById('sWaveC') as HTMLCanvasElement,
      c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g?.drawImage(src, 0, 0);
    const d = g?.getImageData(0, 0, c.width, c.height).data;
    if (!d) return 0;
    let n = 0;
    for (let x = 0; x < c.width; x += 4) {
      for (let y = 0; y < c.height; y++)
        if ((d[(y * c.width + x) * 4 + 3] ?? 0) > 0) {
          n++;
          break;
        }
    }
    return n;
  });
async function openSounds(page: Page) {
  await page.click('[data-tab=sound]');
  await expect(page.locator('#sEdit')).toBeVisible();
  await expect.poll(() => drawn(page)).toBeGreaterThan(5);
}
/** a short WAV file: a quiet tone */
function wav(seconds: number): Buffer {
  const rate = 22050,
    n = Math.round(rate * seconds),
    b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 9000), 44 + i * 2);
  return b;
}

test('a sprite has a sound with a wave, and effects make it the sprite’s own copy', async ({ page }) => {
  const errors = await boot(page);
  await openSounds(page);
  await expect(page.locator('#sTiles .ctile')).toHaveCount(1);
  expect((await sounds(page)).list).toEqual(['pop']);
  await expect(page.locator('#sndName')).toHaveValue('Pop');
  await expect(page.locator('#sUndo')).toBeDisabled();

  await page.click('[data-fx=louder]');
  let s = await sounds(page);
  const own = s.list[0] as string;
  expect(own).toMatch(/^u/);
  expect(s.own[own]?.name).toBe('Pop');
  await expect(page.locator('#sUndo')).toBeEnabled();
  await page.click('[data-fx=slower]');
  const slow = (await sounds(page)).own[own]?.len ?? 0;
  await page.click('#sUndo');
  expect((await sounds(page)).own[own]?.len ?? 0).toBeLessThan(slow);
  await page.click('#sRedo');
  expect((await sounds(page)).own[own]?.len).toBe(slow);

  /* drag across the wave: a part is chosen, and it can be cut out */
  const box = await page.locator('#sWaveC').boundingBox();
  if (!box) throw new Error('no wave');
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('#sPartBtns')).toBeVisible();
  await page.click('#sCut');
  expect((await sounds(page)).own[own]?.len ?? 0).toBeLessThan(slow * 0.7);
  await expect(page.locator('#sPartBtns')).toBeHidden();

  await page.fill('#sndName', 'Pop keras');
  await page.press('#sndName', 'Enter');
  await expect(page.locator('#sTiles .nm').first()).toHaveText('Pop keras');
  await page.click('[data-tab=code]');
  await page.click('[data-tab=sound]');
  await expect(page.locator('#saveState')).toHaveAttribute('data-state', 'saved');
  await page.reload();
  await page.waitForFunction(() => typeof KB !== 'undefined' && !!KB.__test);
  s = await sounds(page);
  expect(s.list).toEqual([own]);
  expect(s.own[own]?.name).toBe('Pop keras');
  expect(errors).toEqual([]);
});

test('sounds come from the library, a file, a surprise and the microphone; tiles can be copied and deleted', async ({
  page
}) => {
  const errors = await boot(page);
  await openSounds(page);
  await page.click('#sndAdd');
  await page.click('#sndMenu [data-f=pick]');
  await expect(page.locator('#libModal')).toBeVisible();
  await page.locator('#libGrid .card', { hasText: 'Coin' }).click();
  await page.click('#libClose');
  await expect(page.locator('#sTiles .ctile')).toHaveCount(2);
  await expect(page.locator('#sndName')).toHaveValue('Coin');

  await page.click('#sndAdd');
  const chooser = page.waitForEvent('filechooser');
  await page.click('#sndMenu [data-f=upload]');
  await (await chooser).setFiles({ name: 'drum.wav', mimeType: 'audio/wav', buffer: wav(0.5) });
  await expect(page.locator('#sTiles .ctile')).toHaveCount(3);
  await expect(page.locator('#sndName')).toHaveValue('drum');

  await page.click('#sndAdd');
  await page.click('#sndMenu [data-f=surprise]');
  await expect(page.locator('#sTiles .ctile')).toHaveCount(4);

  /* copy the chosen tile, then delete the copy; Undo in the message brings it back */
  await page.locator('#sTiles .ctile .dup').click();
  await expect(page.locator('#sTiles .ctile')).toHaveCount(5);
  await page.locator('#sTiles .ctile .rm').click();
  await expect(page.locator('#sTiles .ctile')).toHaveCount(4);

  /* record with the browser's test microphone */
  await page.click('#sndAdd');
  await page.click('#sndMenu [data-f=record]');
  await expect(page.locator('#recModal')).toBeVisible();
  await page.click('#recGo');
  await page.waitForTimeout(1500);
  await page.click('#recGo');
  await expect(page.locator('#recSave')).toBeVisible();
  await page.click('#recSave');
  await expect(page.locator('#recModal')).toBeHidden();
  await expect(page.locator('#sTiles .ctile')).toHaveCount(5);
  expect((await sounds(page)).list).toHaveLength(5);
  expect(errors).toEqual([]);
});

test('a sprite with no sounds offers the three ways to add one', async ({ page }) => {
  const errors = await boot(page);
  await openSounds(page);
  await page.locator('#sTiles .ctile .rm').click();
  await expect(page.locator('#sEmpty')).toBeVisible();
  await expect(page.locator('#sEmpty button')).toHaveCount(3);
  await page.click('#sEmpty [data-f=pick]');
  await expect(page.locator('#libModal')).toBeVisible();
  expect(errors).toEqual([]);
});
