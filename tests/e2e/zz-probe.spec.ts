/* eslint-disable @typescript-eslint/no-explicit-any */
/* Temporary bug probe (not for main): visits every board, example, mission and modal and prints what it finds. */
import { test, type Page } from '@playwright/test';
import { boot } from './palette.helpers';

declare const KB: any;
const BOARDS = ['microbit', 'esp32', 'esp32s3', 'esp32c3', 'esp8266', 'd1mini', 'pico', 'picow', 'uno', 'nano', 'mega'];
const EXAMPLES = ['blank', 'hello', 'count', 'dice', 'tune', 'thermo', 'blink', 'mq2led'];
const SIZES = [
  [1280, 800],
  [960, 600],
  [1366, 768],
  [390, 844]
] as const;
const out: string[] = [];
const say = (s: string) => out.push(s);

async function layout(page: Page, tag: string) {
  const r = await page.evaluate(() => {
    const W = innerWidth;
    const issues: string[] = [];
    if (document.documentElement.scrollWidth > W + 1)
      issues.push('page scrolls sideways ' + document.documentElement.scrollWidth);
    const vis = (e: Element) => (e as HTMLElement).offsetParent !== null;
    for (const e of document.querySelectorAll('.top > *'))
      if (vis(e) && e.getBoundingClientRect().right > W + 0.5) issues.push('header item cut: ' + (e.id || e.className));
    const coach = document.getElementById('mCoach');
    const tb = document.querySelector('.blocklyToolbox');
    if (coach && !coach.hidden && tb && vis(tb)) {
      const a = coach.getBoundingClientRect(),
        b = tb.getBoundingClientRect();
      if (a.left < b.right - 1 && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
        issues.push('coach covers toolbox');
      if (a.bottom > innerHeight + 1 || a.right > W + 1) issues.push('coach off screen');
    }
    const zb = document.querySelector('.zoombar');
    if (coach && !coach.hidden && zb && vis(zb)) {
      const a = coach.getBoundingClientRect(),
        b = zb.getBoundingClientRect();
      if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
        issues.push('coach covers zoombar');
    }
    const sw = document.getElementById('codeSwitch');
    if (coach && !coach.hidden && sw && !sw.hidden) {
      const a = coach.getBoundingClientRect(),
        b = sw.getBoundingClientRect();
      if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
        issues.push('coach covers code switch');
    }
    /* small tap targets among visible buttons */
    const small: string[] = [];
    for (const e of document.querySelectorAll<HTMLElement>('button')) {
      if (!vis(e)) continue;
      const x = e.getBoundingClientRect();
      if (x.width > 0 && (x.width < 24 || x.height < 24))
        small.push((e.id || e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20));
    }
    if (small.length) issues.push('small buttons: ' + [...new Set(small)].slice(0, 8).join(' | '));
    /* buttons with no name */
    const noname: string[] = [];
    for (const e of document.querySelectorAll<HTMLElement>('button')) {
      if (!vis(e)) continue;
      const name = (e.getAttribute('aria-label') || e.textContent || e.title || '').trim();
      if (!name) noname.push(e.id || e.className);
    }
    if (noname.length) issues.push('buttons without a name: ' + noname.slice(0, 6).join(' | '));
    return issues;
  });
  for (const i of r) say(`[layout ${tag}] ${i}`);
}

test('probe', async ({ page }) => {
  test.setTimeout(600_000);
  page.on('dialog', (d) => void d.dismiss());
  const errors = await boot(page);
  const flush = (tag: string) => {
    for (const e of errors.splice(0)) say(`[error ${tag}] ${e.slice(0, 300)}`);
  };
  /* every board: switch, run, stop, MicroPython view */
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const b of BOARDS) {
    await page.selectOption('#boardSel', b);
    await page.waitForTimeout(250);
    await page.evaluate(() => KB.__test.run());
    await page.waitForTimeout(700);
    await page.evaluate(() => KB.__test.stopAll());
    if (await page.locator('#pyTab').isVisible()) {
      await page.click('#pyTab');
      const code = (await page.locator('#pyCode').textContent()) ?? '';
      if (!code.trim()) say(`[py ${b}] empty code`);
      if (/undefined|NaN|\[object/.test(code))
        say(`[py ${b}] suspicious code: ${code.match(/.*(undefined|NaN|\[object).*/)?.[0]}`);
      await page.click('#blocksTab');
    }
    flush('board ' + b);
  }
  /* every example on its own board, run for a second */
  for (const ex of EXAMPLES) {
    await page.evaluate((k) => KB.__test.loadExample(k), ex);
    await page.waitForTimeout(400);
    await page.evaluate(() => KB.__test.run());
    await page.waitForTimeout(1000);
    await page.evaluate(() => KB.__test.stopAll());
    const dis = await page.evaluate(
      () =>
        KB.Blockly.getMainWorkspace()
          .getAllBlocks(false)
          .filter((x: any) => !x.isEnabled()).length
    );
    if (dis) say(`[example ${ex}] ${dis} blocks disabled on its own board`);
    flush('example ' + ex);
  }
  /* every mission: start, look at the layout at each size */
  const ids: string[] = await page.evaluate(() => {
    /* the window lists the cards; take ids from the test API by starting through the data */
    return (window as any).__missionIds ?? [];
  });
  void ids;
  const all: { id: string; board: string }[] = await page.evaluate(async () => {
    const r = await fetch('./').then(() => null);
    void r;
    return [];
  });
  void all;
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => KB.__test.loadExample('hello'));
    await page.waitForTimeout(300);
    await page.evaluate(() => KB.__test.missions.start('mb-intro'));
    await page.waitForTimeout(300);
    if (w < 900)
      await page
        .locator('.bnav button[data-v=code]')
        .click()
        .catch(() => {});
    await layout(page, `${w}x${h} code`);
    if (w < 900) {
      await page.locator('.bnav button[data-v=board]').click();
      await page.waitForTimeout(200);
      await layout(page, `${w}x${h} board`);
      await page.locator('.bnav button[data-v=code]').click();
    }
    /* modals: Escape closes? focus inside? */
    for (const [open, modal] of [
      ['#missionBtn', '#mModal'],
      ['button.extbtn', '#extModal']
    ] as const) {
      const btn = page.locator(open).first();
      if (!(await btn.isVisible().catch(() => false))) continue;
      await btn.click();
      await page.waitForTimeout(200);
      const inside = await page.evaluate((m) => !!document.querySelector(m)?.contains(document.activeElement), modal);
      if (!inside) say(`[modal ${w} ${modal}] focus stays behind the window when it opens`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      const still = await page.evaluate((m) => document.querySelector(m)?.classList.contains('on'), modal);
      if (still) {
        say(`[modal ${w} ${modal}] Escape does not close it`);
        await page.locator(`${modal} .x`).first().click();
      }
    }
    /* mission window level tabs not cut */
    await page.click('#missionBtn').catch(() => {});
    await page.waitForTimeout(200);
    const cut = await page.evaluate(() => {
      const lv = document.querySelector('#mModal [aria-label="Levels"], #mModal [role=tablist]:nth-of-type(2)');
      const tabs = [...document.querySelectorAll<HTMLElement>('#mModal [role=tab]')];
      const res: string[] = [];
      for (const t of tabs) {
        const r = t.getBoundingClientRect();
        const below = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3);
        if (below && !t.contains(below)) res.push((t.textContent || '').trim().slice(0, 14));
      }
      void lv;
      return res;
    });
    if (cut.length) say(`[mission window ${w}x${h}] tabs covered at their bottom edge: ${cut.join(' | ')}`);
    await page
      .locator('#mModal .x, #mClose')
      .first()
      .click()
      .catch(() => {});
    flush(`size ${w}x${h}`);
  }
  /* starting each mission of each category on a fresh blank project */
  await page.setViewportSize({ width: 1280, height: 800 });
  const missionIds: string[] = await page.evaluate(() =>
    [...document.querySelectorAll('#mModal [data-mission], #mModal [data-id]')].map(
      (e) => (e as HTMLElement).dataset.mission || (e as HTMLElement).dataset.id || ''
    )
  );
  say('[info] mission cards in the open category: ' + missionIds.length);
  flush('end');
  process.stdout.write('\n=====PROBE=====\n' + out.join('\n') + '\n=====END=====\n');
});
