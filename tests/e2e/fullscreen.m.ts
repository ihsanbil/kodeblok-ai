/* Phone: presentation mode keeps the stage 4:3, uses the screen width and offers 40px
   Run/Stop controls plus a 40px exit in the top bar. */
import { test, expect } from '@playwright/test';

test('full screen on a phone shows the whole 4:3 stage and a 40px exit', async ({ page }) => {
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
    const bar = document.querySelector('.stagehead') as HTMLElement;
    const flag = document.getElementById('flagBtn') as HTMLElement;
    const stop = document.getElementById('stopBtn') as HTMLElement;
    const r = stage.getBoundingClientRect();
    const er = exit.getBoundingClientRect();
    const br = bar.getBoundingClientRect();
    const fr = flag.getBoundingClientRect();
    const sr = stop.getBoundingClientRect();
    return {
      present: document.body.classList.contains('present'),
      w: Math.round(r.width),
      h: Math.round(r.height),
      vw: innerWidth,
      stageTop: Math.round(r.top),
      stageLeft: Math.round(r.left),
      stageRight: Math.round(innerWidth - r.right),
      barH: Math.round(br.height),
      barBg: getComputedStyle(bar).backgroundColor,
      exit: getComputedStyle(exit).display !== 'none' && !!exit.offsetParent,
      exitW: Math.round(er.width),
      exitH: Math.round(er.height),
      exitInBar: Math.round(er.bottom) <= Math.round(br.bottom),
      flagVisible: getComputedStyle(flag).display !== 'none' && !!flag.offsetParent,
      flagW: Math.round(fr.width),
      flagH: Math.round(fr.height),
      stopVisible: getComputedStyle(stop).display !== 'none' && !!stop.offsetParent,
      stopW: Math.round(sr.width),
      stopH: Math.round(sr.height),
      top: getComputedStyle(document.querySelector('.top') as HTMLElement).display,
      bnav: getComputedStyle(document.querySelector('.bnav') as HTMLElement).display
    };
  });
  expect(on.present).toBe(true);
  expect(on.w, 'stage spans the phone width').toBeGreaterThanOrEqual(on.vw - 8);
  expect(on.h, 'stage keeps the 4:3 ratio and is not stretched').toBeGreaterThanOrEqual(on.w * 0.74);
  expect(on.h, 'stage is not taller than 4:3').toBeLessThanOrEqual(on.w * 0.76);
  expect(on.top).toBe('none');
  expect(on.bnav).toBe('none');
  expect(on.barH).toBeGreaterThanOrEqual(44);
  expect(on.barBg).toBe('rgb(232, 237, 241)');
  expect(on.stageTop, 'the stage sits below the bar').toBeGreaterThanOrEqual(on.barH);
  expect(Math.abs(on.stageLeft - on.stageRight), 'the stage is centred').toBeLessThanOrEqual(2);
  expect(on.flagVisible).toBe(true);
  expect(on.flagW).toBeGreaterThanOrEqual(40);
  expect(on.flagH).toBeGreaterThanOrEqual(40);
  expect(on.stopVisible).toBe(true);
  expect(on.stopW).toBeGreaterThanOrEqual(40);
  expect(on.stopH).toBeGreaterThanOrEqual(40);
  expect(on.exit).toBe(true);
  expect(on.exitW).toBeGreaterThanOrEqual(40);
  expect(on.exitH).toBeGreaterThanOrEqual(40);
  expect(on.exitInBar).toBe(true);

  await page.click('#presentExit');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.body.classList.contains('present'))).toBe(false);
  expect(errors).toEqual([]);
});
