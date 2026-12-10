/* Phone: presentation mode must use the screen width, stay 4:3 and offer a 44px exit. */
import { test, expect } from '@playwright/test';

test('full screen on a phone shows the whole 4:3 stage and a 44px exit', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('kb3-seen', '1'));
  await page.goto('./');
  await page.waitForFunction(() => 'KB' in window);
  await page.click('.bnav button[data-v=stage]');
  await page.click('#presentBtn');
  await page.waitForTimeout(300);

  const on = await page.evaluate(() => {
    const stage = document.getElementById('stageWrap') as HTMLElement;
    const exit = document.getElementById('presentExit') as HTMLElement;
    const r = stage.getBoundingClientRect();
    const er = exit.getBoundingClientRect();
    return {
      present: document.body.classList.contains('present'),
      w: Math.round(r.width),
      h: Math.round(r.height),
      vw: innerWidth,
      exit: getComputedStyle(exit).display !== 'none',
      exitW: Math.round(er.width),
      exitH: Math.round(er.height),
      top: getComputedStyle(document.querySelector('.top') as HTMLElement).display,
      bnav: getComputedStyle(document.querySelector('.bnav') as HTMLElement).display
    };
  });
  expect(on.present).toBe(true);
  expect(on.w, 'stage spans the phone width').toBeGreaterThanOrEqual(on.vw - 1);
  expect(on.h, 'stage keeps the 4:3 ratio and is not stretched').toBeGreaterThanOrEqual(on.w * 0.74);
  expect(on.h, 'stage is not taller than 4:3').toBeLessThanOrEqual(on.w * 0.76);
  expect(on.top).toBe('none');
  expect(on.bnav).toBe('none');
  expect(on.exit).toBe(true);
  expect(on.exitW).toBeGreaterThanOrEqual(40);
  expect(on.exitH).toBeGreaterThanOrEqual(40);

  await page.click('#presentExit');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.body.classList.contains('present'))).toBe(false);
  expect(errors).toEqual([]);
});
