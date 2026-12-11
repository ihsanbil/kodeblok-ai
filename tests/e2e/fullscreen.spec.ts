import { test, expect } from '@playwright/test';

/* Presentation mode: a compact bar with Run/Stop on the left and an exit control on the
   right, above the 4:3 stage centred on the page background. */
test('full screen shows a light bar, a centred 4:3 stage and an exit control', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('kb3-seen', '1'));
  await page.goto('./');
  await page.waitForFunction(() => 'KB' in window);

  const geometry = () =>
    page.evaluate(() => {
      const stage = document.getElementById('stageWrap') as HTMLElement;
      const exit = document.getElementById('presentExit') as HTMLElement;
      const bar = document.querySelector('.stagehead') as HTMLElement;
      const flag = document.getElementById('flagBtn') as HTMLElement;
      const stop = document.getElementById('stopBtn') as HTMLElement;
      const r = stage.getBoundingClientRect();
      const er = exit.getBoundingClientRect();
      const br = bar.getBoundingClientRect();
      const fr = flag.getBoundingClientRect();
      return {
        present: document.body.classList.contains('present'),
        w: Math.round(r.width),
        h: Math.round(r.height),
        vw: innerWidth,
        vh: innerHeight,
        stageTop: Math.round(r.top),
        stageLeft: Math.round(r.left),
        stageRight: Math.round(innerWidth - r.right),
        barH: Math.round(br.height),
        barBg: getComputedStyle(bar).backgroundColor,
        workBg: getComputedStyle(document.querySelector('.work') as HTMLElement).backgroundColor,
        top: getComputedStyle(document.querySelector('.top') as HTMLElement).display,
        bnav: getComputedStyle(document.querySelector('.bnav') as HTMLElement).display,
        low: getComputedStyle(document.querySelector('.lowrow') as HTMLElement).display,
        flagVisible: getComputedStyle(flag).display !== 'none' && !!flag.offsetParent,
        flagW: Math.round(fr.width),
        flagH: Math.round(fr.height),
        stopVisible: getComputedStyle(stop).display !== 'none' && !!stop.offsetParent,
        exitVisible: getComputedStyle(exit).display !== 'none' && !!exit.offsetParent,
        exitW: Math.round(er.width),
        exitH: Math.round(er.height),
        exitInBar: Math.round(er.bottom) <= Math.round(br.bottom)
      };
    });

  await page.click('#presentBtn');
  await page.waitForTimeout(300);
  const on = await geometry();
  const wantW = Math.min(on.vw - 6, ((on.vh - 60) * 4) / 3 + 6);
  expect(on.present).toBe(true);
  expect(on.w, 'stage uses the largest 4:3 width that fits below the bar').toBeGreaterThanOrEqual(wantW - 2);
  expect(on.h, 'stage keeps the 4:3 ratio').toBeGreaterThanOrEqual(on.w * 0.74);
  expect(on.h, 'stage keeps the 4:3 ratio').toBeLessThanOrEqual(on.w * 0.76);
  expect(on.top).toBe('none');
  expect(on.bnav).toBe('none');
  expect(on.low).toBe('none');
  expect(on.barH, 'the control bar is compact').toBeGreaterThanOrEqual(44);
  expect(on.barH, 'the control bar is compact').toBeLessThanOrEqual(52);
  expect(on.barBg).toBe('rgb(232, 237, 241)');
  expect(on.workBg).toBe('rgb(255, 255, 255)');
  expect(on.stageTop, 'the stage sits below the bar').toBeGreaterThanOrEqual(on.barH);
  expect(Math.abs(on.stageLeft - on.stageRight), 'the stage is centred').toBeLessThanOrEqual(2);
  expect(on.flagVisible).toBe(true);
  expect(on.flagW).toBeGreaterThanOrEqual(40);
  expect(on.flagH).toBeGreaterThanOrEqual(40);
  expect(on.stopVisible).toBe(true);
  expect(on.exitVisible).toBe(true);
  expect(on.exitW).toBeGreaterThanOrEqual(40);
  expect(on.exitH).toBeGreaterThanOrEqual(40);
  expect(on.exitInBar, 'the exit control lives in the top bar').toBe(true);

  await page.click('#presentExit');
  await page.waitForTimeout(300);
  const off = await geometry();
  expect(off.present).toBe(false);
  expect(await page.locator('.top').isVisible()).toBe(true);
  expect(errors).toEqual([]);
});
