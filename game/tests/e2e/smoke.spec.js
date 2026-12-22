/* EduBlock regression tests: run with `npm test` (needs Playwright + Chromium).
   Every network request is blocked: the app must work fully offline. */
import { test, expect } from '@playwright/test';
const URL = 'http://localhost:4173/game/';
/* only the local server may be reached; outside requests are blocked */
const external = u => /^https?:/.test(u.href) && !/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(u.href);
const ok = (cond, name, extra) => expect.soft(!!cond, name + (cond || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))).toBe(true);

/* small XML builders */
const num = v => `<block type="math_number"><field name="NUM">${v}</field></block>`;
const txt = v => `<block type="text"><field name="TEXT">${v}</field></block>`;
const val = (n, b) => `<value name="${n}">${b}</value>`;
const chain = (...a) => a.reduceRight((acc, b) => acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b, '');
const onFlag = body => `<xml><block type="ev_start" x="20" y="20"><next>${body}</next></block></xml>`;
const blk = (t, inner = '') => `<block type="${t}">${inner}</block>`;

test('smoke: app, examples, security and audit regressions', async ({ browser }) => {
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
  const importProj = (page, obj) => page.evaluate(t => { document.getElementById('txtArea').value = t; document.getElementById('txtOk').click(); }, JSON.stringify(obj));
  const runFor = async (page, ms) => { await page.evaluate(() => KB.__test.run()); await page.waitForTimeout(ms); };
  const errText = page => page.evaluate(() => { const e = document.getElementById('err'); return e.style.display === 'block' ? e.textContent : ''; });

  /* 1. offline, no errors; the File menu can really be clicked */
  let { ctx, page, errors, dialogs, warnings } = await open();
  ok(await page.evaluate(() => !!KB.Blockly && !!KB.__test), 'app loads without internet');
  ok(await page.evaluate(() => KB.Blockly.VERSION.split('.')[0] >= 11 && KB.Blockly.registry.hasItem('field', 'field_colour')), 'Blockly 11+ with the colour field plugin', await page.evaluate(() => KB.Blockly.VERSION));
  await page.click('#fileBtn'); await page.click('[data-act=js]', { timeout: 3000 }).catch(() => {});
  ok(await page.evaluate(() => document.getElementById('txtModal').classList.contains('on')), 'File menu is not covered by the editor panel');
  await page.click('#txtClose');

  /* 2. every example runs without errors */
  for (const ex of ['blank', 'square', 'robot', 'duet', 'game', 'musik']) {
    await page.evaluate(k => KB.__test.loadExample(k), ex); await runFor(page, 1200);
    ok(!(await errText(page)), 'example "' + ex + '" runs without errors', await errText(page));
    await page.evaluate(() => KB.__test.stopAll());
  }
  ok(warnings.length === 0, 'no console warnings/errors while running examples', warnings);
  /* game: stars fall onto the rocket and the score goes up */
  await page.evaluate(() => KB.__test.loadExample('game')); await runFor(page, 2500);
  ok(await page.evaluate(() => KB.__test.score) >= 1, 'catch-the-star game adds to the score');
  await page.evaluate(() => KB.__test.stopAll());

  /* 3. the random block works */
  await importProj(page, { name: 't', ext: ['sc'], sprites: [{ name: 'A', c: 'blip', xml: onFlag(blk('sc_set', val('N', `<block type="math_random_int">${val('FROM', num(7))}${val('TO', num(7))}</block>`))) }] });
  await runFor(page, 300);
  ok(await page.evaluate(() => KB.__test.score) === 7 && !(await errText(page)), '"random" block has no error', await errText(page));

  /* 4. loops without drawing run fast */
  await importProj(page, { name: 't', ext: ['sc'], sprites: [{ name: 'A', c: 'blip', xml: onFlag(chain(blk('sc_set', val('N', num(0))), `<block type="controls_repeat_ext">${val('TIMES', num(1000))}<statement name="DO">${blk('sc_add', val('N', num(1)))}</statement></block>`)) }] });
  const t0 = Date.now(); await page.evaluate(() => KB.__test.run());
  await page.waitForFunction(() => KB.__test.score === 1000, null, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => KB.__test.score) === 1000 && Date.now() - t0 < 2000, 'repeat 1000x finishes in < 2 seconds', Date.now() - t0);

  /* 5. the backdrop the user chose is not reset on Run */
  await page.evaluate(() => KB.__test.loadExample('square'));
  await page.click('#addBd'); await page.click('#bdMenu [data-f=pick]'); await page.locator('#libGrid .card', { hasText: 'Beach' }).click();
  await runFor(page, 200);
  ok(await page.evaluate(() => KB.__test.proj.backdrop) === 'pantai', 'chosen backdrop stays after Run');
  await page.evaluate(() => KB.__test.stopAll());

  /* 6. missions: an unchanged example gives no stars */
  await page.evaluate(() => KB.__test.loadExample('square'));
  const doneBefore = (await page.evaluate(() => KB.__test.done)).length; await runFor(page, 3000);
  ok((await page.evaluate(() => KB.__test.done)).length === doneBefore, 'unchanged example gives no free missions');
  await page.evaluate(() => { const ws = KB.Blockly.getMainWorkspace(); const b = ws.newBlock('lk_say'); b.initSvg(); b.render(); });
  await runFor(page, 3000);
  ok((await page.evaluate(() => KB.__test.done)).length > doneBefore, 'after the code changes, missions count');
  await page.evaluate(() => KB.__test.stopAll());

  /* 7. XSS through import is refused / escaped, also after a reload */
  await importProj(page, { name: 'x', sprites: [{ name: '<img src=x onerror=alert(1)>', c: 'blip' }] });
  await page.click('[data-tab=cost]'); await page.click('[data-tab=sound]'); await page.click('[data-tab=code]');
  await importProj(page, { name: 'x', custom: { u1: { name: 'a', uri: 'x" onerror="alert(2)' } }, sprites: [{ name: 'A', c: 'u1', costumes: ['u1'] }] });
  await page.waitForTimeout(800); await page.reload(); await page.waitForTimeout(800);
  ok(dialogs.length === 0, 'a malicious import runs no script', dialogs);
  ok(await page.evaluate(() => KB.__test.proj.sprites[0].costumes[0]) === 'blip', 'invalid image URI is dropped');

  /* 8. an unknown backdrop ID doesn't crash */
  await importProj(page, { name: 'x', stage: { bds: ['putih', 'tidakada'] }, backdrop: 'tidakada', sprites: [{ name: 'A', c: 'blip' }] });
  await page.click('#stageSel'); await page.click('[data-tab=cost]'); await page.waitForTimeout(200); await page.click('[data-tab=code]');
  ok(errors.length === 0, 'no page errors (unknown backdrop import, etc.)', errors);

  /* 9. the stage palette only has blocks that work for the stage */
  const tbx = await page.evaluate(() => KB.buildToolbox(true, new Set(['pn', 'gm'])));
  ok(!/lk_say|sn_touch|pn_down|gm_jump|mo_move/.test(tbx) && /lk_backdrop/.test(tbx), 'stage palette has no sprite blocks');

  /* 10. renaming a sprite updates "touching" blocks */
  await page.evaluate(() => KB.__test.loadExample('game'));
  await page.fill('#pName', 'Roketku'); await page.press('#pName', 'Enter'); await page.locator('#pName').blur();
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => /name="W">Roketku</.test(KB.__test.proj.sprites[1].xml)), 'rename updates "touching" references');

  /* 11. variables are visible in every sprite, undo doesn't cross sprites */
  await importProj(page, { name: 'v', sprites: [
    { name: 'A', c: 'blip', xml: '<xml><variables><variable id="v1">poin</variable></variables>' + onFlag(blk('lk_say', val('T', txt('hai')))).slice(5) },
    { name: 'B', c: 'mimi' }] });
  await page.locator('#spriteList .sth').nth(1).click(); await page.waitForTimeout(100);
  ok(await page.evaluate(() => !!KB.Blockly.getMainWorkspace().getVariableMap().getVariable('poin')), 'shared variable appears in another sprite');
  await page.locator('#spriteList .sth').nth(0).click(); await page.waitForTimeout(100);
  const nBlocks = await page.evaluate(() => KB.Blockly.getMainWorkspace().getAllBlocks(false).length);
  await page.evaluate(() => KB.Blockly.getMainWorkspace().undo(false)); await page.waitForTimeout(100);
  const nAfter = await page.evaluate(() => KB.Blockly.getMainWorkspace().getAllBlocks(false).length);
  ok(nBlocks === 3 && nAfter === nBlocks, 'undo does not delete code when switching sprites', [nBlocks, nAfter]);

  /* 12. two sprites ask at once: both get answered */
  const askSay = q => onFlag(chain(blk('sn_ask', val('T', txt(q))), blk('lk_say', val('T', '<block type="sn_answer"></block>'))));
  await importProj(page, { name: 'q', sprites: [{ name: 'A', c: 'blip', xml: askSay('a?') }, { name: 'B', c: 'mimi', xml: askSay('b?') }] });
  await runFor(page, 200);
  for (const ans of ['satu', 'dua']) { await page.fill('#askin', ans); await page.press('#askin', 'Enter'); await page.waitForTimeout(150); }
  ok(JSON.stringify(await page.evaluate(() => KB.__test.proj.sprites.map(s => s.live.say))) === '["satu","dua"]', 'questions are queued, not cancelling each other');
  await page.evaluate(() => KB.__test.stopAll());

  /* 13. touching color: the pen drawing under the sprite counts, another colour does not */
  const fld = (n, v) => `<field name="${n}">${v}</field>`;
  const touchCol = c => onFlag(chain(blk('pn_color', fld('C', '#ff0000')), blk('pn_size', val('N', num(60))), blk('pn_down'), blk('mo_move', val('N', num(2))), blk('pn_up'), blk('lk_say', val('T', blk('sn_touchcol', fld('C', c))))));
  await importProj(page, { name: 'c', ext: ['pn'], sprites: [{ name: 'A', c: 'blip', xml: touchCol('#ff0000') }] });
  await runFor(page, 300);
  ok(await page.evaluate(() => KB.__test.proj.sprites[0].live.say) === 'true', 'touching color: the red pen dot under the sprite is found');
  await importProj(page, { name: 'c', ext: ['pn'], sprites: [{ name: 'A', c: 'blip', xml: touchCol('#0000ff') }] });
  await runFor(page, 300);
  ok(await page.evaluate(() => KB.__test.proj.sprites[0].live.say) === 'false', 'touching color: a colour that is not there is not found');
  await page.evaluate(() => KB.__test.stopAll());

  /* 14. unused uploaded images are not saved */
  const saved = await page.evaluate(() => { KB.custom.uzz = { name: 'x', uri: 'data:image/png;base64,AAAA' }; return KB.__test.serialize(); });
  ok(!saved.includes('uzz'), 'unused upload is not saved');
  await ctx.close();

  /* 15. a failed save is reported */
  ({ ctx, page, errors } = await open(() => { Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); }; }));
  await page.fill('#pname', 'abc'); await page.waitForTimeout(1000);
  ok(/NOT saved/.test(await page.textContent('#toast')), 'warning when saving fails');
  await ctx.close();

  /* 16. a browser without canvas roundRect */
  ({ ctx, page, errors } = await open(() => { delete CanvasRenderingContext2D.prototype.roundRect; }));
  await page.evaluate(() => KB.__test.loadExample('duet')); await runFor(page, 800);
  ok(errors.length === 0, 'runs in a browser without roundRect', errors);
  await ctx.close();

});
