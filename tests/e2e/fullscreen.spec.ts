import { test, expect } from '@playwright/test';

test('full screen fills the width with a 4:3 stage and can always be left', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('kb3-seen', '1'));
  await page.goto('./');
  await page.waitForFunction(() => 'KB' in window);

  const geometry = () =>
    page.evaluate(() => {
      const stage = document.getElementById('stageWrap') as HTMLElement;
      const exit = document.getElementById('presentExit') as HTMLElement;
      const r = stage.getBoundingClientRect();
      const er = exit.getBoundingClientRect();
      return {
        present: document.body.classList.contains('present'),
        w: Math.round(r.width),
        h: Math.round(r.height),
        vw: innerWidth,
        vh: innerHeight,
        top: getComputedStyle(document.querySelector('.top') as HTMLElement).display,
        bnav: getComputedStyle(document.querySelector('.bnav') as HTMLElement).display,
        low: getComputedStyle(document.querySelector('.lowrow') as HTMLElement).display,
        exitVisible: getComputedStyle(exit).display !== 'none' && !!exit.offsetParent,
        exitW: Math.round(er.width),
        exitH: Math.round(er.height)
      };
    });

  await page.click('#presentBtn');
  await page.waitForTimeout(300);
  const on = await geometry();
  const wantW = Math.min(on.vw, (on.vh * 4) / 3);
  expect(on.present).toBe(true);
  expect(on.w, 'stage uses the largest 4:3 width that fits').toBeGreaterThanOrEqual(wantW - 1);
  expect(on.h, 'stage keeps the 4:3 ratio').toBeGreaterThanOrEqual(on.w * 0.74);
  expect(on.top).toBe('none');
  expect(on.bnav).toBe('none');
  expect(on.low).toBe('none');
  expect(on.exitVisible).toBe(true);
  expect(on.exitW).toBeGreaterThanOrEqual(40);
  expect(on.exitH).toBeGreaterThanOrEqual(40);

  await page.click('#presentExit');
  await page.waitForTimeout(300);
  const off = await geometry();
  expect(off.present).toBe(false);
  expect(await page.locator('.top').isVisible()).toBe(true);
  expect(errors).toEqual([]);
});
