/* EduBlock regression tests: run with `npm test` (needs Playwright + Chromium).
   Every network request is blocked: the app must work fully offline. */
import { test, expect } from '@playwright/test';
const URL = 'http://localhost:4173/hardware/';
/* only the local server may be reached; outside requests are blocked */
const external = u => /^https?:/.test(u.href) && !/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(u.href);
const ok = (cond, name, extra) => expect.soft(!!cond, name + (cond || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))).toBe(true);

/* small XML builders */
const num = v => `<block type="math_number"><field name="NUM">${v}</field></block>`;
const txt = v => `<block type="text"><field name="TEXT">${v}</field></block>`;
const val = (n, b) => `<value name="${n}">${b}</value>`;
const onStart = body => `<xml><block type="mb_onstart" x="20" y="20"><statement name="DO">${body}</statement></block></xml>`;
const blk = (t, inner = '') => `<block type="${t}">${inner}</block>`;
const print = b => blk('sr_line', val('T', b));

test('smoke: app, examples, board panel, security and audit regressions', async ({ browser }) => {
  test.setTimeout(120000);
  const open = async (init) => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    await ctx.route(external, r => r.abort());
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const errors = [], dialogs = [], warnings = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text().slice(0, 200)); });
    page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
    await page.goto(URL); await page.waitForTimeout(700);
    await page.evaluate(() => { const t = document.getElementById('tip'); if (t.style.display === 'block') document.getElementById('tipSkip').click(); });
    return { ctx, page, errors, dialogs, warnings };
  };
  /* import a project through File → Import, with its code written as Blockly XML */
  const importXml = (page, name, xml, board = 'microbit') => page.evaluate(([name, xml, board]) => {
    const B = KB.Blockly, ws = new B.Workspace();
    B.Xml.domToWorkspace(B.utils.xml.textToDom(xml), ws);
    const blocks = B.serialization.workspaces.save(ws); ws.dispose();
    KB.__test.replace({ schemaVersion: 3, app: 'kodeblok', name, board, blocks });
  }, [name, xml, board]);
  const runFor = async (page, ms) => { await page.evaluate(() => KB.__test.run()); await page.waitForTimeout(ms); };
  const errText = page => page.evaluate(() => { const e = document.getElementById('err'); return e.style.display === 'block' ? e.textContent : ''; });
  const lines = page => page.evaluate(() => KB.__test.console);

  /* 1. offline, no errors; the File menu can really be clicked */
  let { ctx, page, errors, dialogs, warnings } = await open();
  ok(await page.evaluate(() => !!KB.Blockly && !!KB.__test), 'app loads without internet');
  ok(await page.evaluate(() => Number(KB.Blockly.VERSION.split('.')[0]) >= 13), 'Blockly 13+', await page.evaluate(() => KB.Blockly.VERSION));
  await page.click('#fileBtn');
  ok(await page.evaluate(() => {
    const b = document.querySelector('[data-act=save]').getBoundingClientRect();
    return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('[data-act=save]') !== null;
  }), 'File menu is not covered by the editor panel');
  await page.keyboard.press('Escape');

  /* 2. the first example prints in the Console */
  await runFor(page, 500);
  ok((await lines(page))[0] === 'Hello, World!', 'the first example prints "Hello, World!"', await lines(page));
  await page.click('#clearConsole');
  ok((await lines(page)).length === 0, 'Clear empties the Console');

  /* 2b. missions: an unchanged example gives no stars for the started mission (before any imported project earns one) */
  await page.evaluate(() => KB.__test.loadExample('hello'));
  await page.evaluate(() => KB.__test.missions.start('mb-name-badge'));
  const doneBefore = (await page.evaluate(() => KB.__test.done)).length; await runFor(page, 2500);
  ok((await page.evaluate(() => KB.__test.done)).length === doneBefore, 'unchanged example gives no free missions');
  await page.evaluate(() => { const ws = KB.Blockly.getMainWorkspace(); const b = ws.newBlock('mb_clear'); b.initSvg(); b.render(); });
  await page.waitForTimeout(900);
  await runFor(page, 2500);
  ok((await page.evaluate(() => KB.__test.done)).length > doneBefore, 'after the code changes, missions count', await page.evaluate(() => KB.__test.done));
  await page.evaluate(() => KB.__test.stopAll());

  /* 3. every example runs without errors */
  for (const ex of ['blank', 'hello', 'count', 'dice', 'tune', 'thermo', 'blink']) {
    await page.evaluate(k => KB.__test.loadExample(k), ex); await runFor(page, 1200);
    ok(!(await errText(page)), 'example "' + ex + '" runs without errors', await errText(page));
    await page.evaluate(() => KB.__test.stopAll());
  }
  ok(warnings.length === 0, 'no console warnings/errors while running examples', warnings);
  /* the simulator: "forever" shows the heart; button A counts on the screen and in the Console */
  await page.evaluate(() => KB.__test.loadExample('hello')); await runFor(page, 3500);
  ok((await page.evaluate(() => KB.__test.sim.leds)).some(v => v > 0), 'the simulator shows the pictures of "forever"');
  await page.evaluate(() => KB.__test.loadExample('count')); await runFor(page, 900);
  const btnA0 = page.getByRole('button', { name: 'Button A' });
  await btnA0.click(); await page.waitForTimeout(700);
  ok((await lines(page)).includes('1'), 'pressing button A on the simulator runs "on button A pressed"', await lines(page));
  await page.evaluate(() => KB.__test.stopAll());

  /* 4. the random block works */
  await importXml(page, 'r', onStart(print(`<block type="mt_random">${val('A', num(7))}${val('B', num(7))}</block>`)));
  await runFor(page, 300);
  ok(JSON.stringify(await lines(page)) === '["7"]' && !(await errText(page)), '"random" block has no error', [await lines(page), await errText(page)]);

  /* 5. loops run fast, and the Console keeps only the newest lines */
  await importXml(page, 'l', onStart(`<block type="controls_repeat_ext">${val('TIMES', num(1000))}<statement name="DO">${print(txt('x'))}</statement></block>`));
  const t0 = Date.now(); await page.evaluate(() => KB.__test.run());
  await page.waitForFunction(() => KB.__test.stats.printed === 1000, null, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => KB.__test.stats.printed) === 1000 && Date.now() - t0 < 2500, 'repeat 1000x finishes in < 2.5 seconds', Date.now() - t0);
  ok((await lines(page)).length <= 500, 'the Console keeps at most 500 lines', (await lines(page)).length);

  /* 7. script through import or print runs nowhere, also after a reload */
  const bad = '<img src=x onerror=alert(1)>';
  await importXml(page, bad, onStart(print(txt(bad.replace(/</g, '&lt;').replace(/>/g, '&gt;')))));
  await runFor(page, 300);
  ok((await lines(page))[0] === bad, 'printed text is shown as text', await lines(page));
  await page.waitForTimeout(800); await page.reload(); await page.waitForTimeout(800);
  ok(dialogs.length === 0, 'a malicious import runs no script', dialogs);
  ok(await page.inputValue('#pname') === bad.slice(0, 40), 'the project name stays plain text');

  /* 8. an unknown board falls back to micro:bit */
  await importXml(page, 'b', '<xml></xml>', 'no-such-board');
  ok(await page.evaluate(() => KB.__test.proj.board) === 'microbit', 'unknown board becomes micro:bit');

  /* 9. the board picker: the choice is saved; micro:bit shows the simulator */
  ok(await page.locator('#simLeds [data-i]').count() === 25, 'the simulator has 25 LEDs');
  const btnA = page.getByRole('button', { name: 'Button A' });
  const ab = await btnA.boundingBox();
  await page.mouse.move(ab.x + ab.width / 2, ab.y + ab.height / 2); await page.mouse.down();
  ok(await btnA.getAttribute('aria-pressed') === 'true' && await page.evaluate(() => KB.__test.sim.buttons.A), 'button A goes down while pressed');
  await page.mouse.up();
  ok(await btnA.getAttribute('aria-pressed') === 'false', 'button A comes up again');
  await page.selectOption('#boardSel', 'esp32'); await page.waitForTimeout(800);
  ok(await page.locator('#simLeds').count() === 0, 'ESP32 has no micro:bit simulator');
  await page.reload(); await page.waitForTimeout(800);
  ok(await page.inputValue('#boardSel') === 'esp32', 'the chosen board is kept after a reload');
  ok(errors.length === 0, 'no page errors', errors);
  await ctx.close();

  /* 10. a failed save is reported */
  ({ ctx, page, errors } = await open(() => { Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); }; }));
  await page.fill('#pname', 'abc'); await page.waitForTimeout(1000);
  ok(/NOT saved/.test(await page.textContent('#toast')), 'warning when saving fails');
  await ctx.close();
});
