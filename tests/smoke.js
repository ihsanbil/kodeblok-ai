/* Tes regresi KodeBlok: jalankan dengan `npm test` (butuh Playwright + Chromium).
   Semua permintaan jaringan diblokir: aplikasi harus berjalan penuh secara offline. */
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
let failed = 0;
const ok = (cond, name, extra) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); if (!cond) failed++; };

/* pembuat XML kecil */
const num = v => `<block type="math_number"><field name="NUM">${v}</field></block>`;
const txt = v => `<block type="text"><field name="TEXT">${v}</field></block>`;
const val = (n, b) => `<value name="${n}">${b}</value>`;
const chain = (...a) => a.reduceRight((acc, b) => acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b, '');
const onFlag = body => `<xml><block type="ev_start" x="20" y="20"><next>${body}</next></block></xml>`;
const blk = (t, inner = '') => `<block type="${t}">${inner}</block>`;

(async () => {
  const browser = await chromium.launch();
  const open = async (init) => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    await ctx.route(/^https?:/, r => r.abort());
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

  /* 1. offline, tanpa error; menu Berkas bisa diklik sungguhan */
  let { ctx, page, errors, dialogs, warnings } = await open();
  ok(await page.evaluate(() => !!window.Blockly && !!KB.__test), 'aplikasi termuat tanpa internet');
  ok(await page.evaluate(() => Blockly.VERSION.split('.')[0] >= 11 && Blockly.registry.hasItem('field', 'field_colour')), 'Blockly 11+ dengan plugin field warna', await page.evaluate(() => Blockly.VERSION));
  await page.click('#fileBtn'); await page.click('[data-act=js]', { timeout: 3000 }).catch(() => {});
  ok(await page.evaluate(() => document.getElementById('txtModal').classList.contains('on')), 'menu Berkas tidak tertutup panel editor');
  await page.click('#txtClose');

  /* 2. semua contoh berjalan tanpa error */
  for (const ex of ['blank', 'square', 'robot', 'mood', 'duet', 'game', 'musik', 'chat']) {
    await page.evaluate(k => KB.__test.loadExample(k), ex); await runFor(page, 1200);
    ok(!(await errText(page)), 'contoh "' + ex + '" berjalan tanpa error', await errText(page));
    await page.evaluate(() => KB.__test.stopAll());
  }
  ok(warnings.length === 0, 'tidak ada peringatan/error konsol saat menjalankan contoh', warnings);
  /* game: bintang jatuh ke roket dan skor bertambah */
  await page.evaluate(() => KB.__test.loadExample('game')); await runFor(page, 2500);
  ok(await page.evaluate(() => KB.__test.score) >= 1, 'game tangkap bintang menambah skor');
  await page.evaluate(() => KB.__test.stopAll());

  /* 3. blok acak bekerja */
  await importProj(page, { name: 't', ext: ['sc'], sprites: [{ name: 'A', c: 'blip', xml: onFlag(blk('sc_set', val('N', `<block type="math_random_int">${val('FROM', num(7))}${val('TO', num(7))}</block>`))) }] });
  await runFor(page, 300);
  ok(await page.evaluate(() => KB.__test.score) === 7 && !(await errText(page)), 'blok "acak" tidak error', await errText(page));

  /* 4. loop tanpa gambar berjalan cepat */
  await importProj(page, { name: 't', ext: ['sc'], sprites: [{ name: 'A', c: 'blip', xml: onFlag(chain(blk('sc_set', val('N', num(0))), `<block type="controls_repeat_ext">${val('TIMES', num(1000))}<statement name="DO">${blk('sc_add', val('N', num(1)))}</statement></block>`)) }] });
  const t0 = Date.now(); await page.evaluate(() => KB.__test.run());
  await page.waitForFunction(() => KB.__test.score === 1000, null, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => KB.__test.score) === 1000 && Date.now() - t0 < 2000, 'ulangi 1000x selesai < 2 detik', Date.now() - t0);

  /* 5. latar pilihan pengguna tidak di-reset saat Jalankan */
  await page.evaluate(() => KB.__test.loadExample('square'));
  await page.click('#addBd'); await page.locator('#libGrid .card', { hasText: 'Pantai' }).click();
  await runFor(page, 200);
  ok(await page.evaluate(() => KB.__test.proj.backdrop) === 'pantai', 'latar pilihan tetap setelah Jalankan');
  await page.evaluate(() => KB.__test.stopAll());

  /* 6. misi: contoh yang belum diubah tidak memberi bintang */
  await page.evaluate(() => KB.__test.loadExample('square'));
  const doneBefore = (await page.evaluate(() => KB.__test.done)).length; await runFor(page, 3000);
  ok((await page.evaluate(() => KB.__test.done)).length === doneBefore, 'contoh asli tidak memberi misi gratis');
  await page.evaluate(() => { const ws = Blockly.getMainWorkspace(); const b = ws.newBlock('lk_say'); b.initSvg(); b.render(); });
  await runFor(page, 3000);
  ok((await page.evaluate(() => KB.__test.done)).length > doneBefore, 'setelah kode diubah, misi dihitung');
  await page.evaluate(() => KB.__test.stopAll());

  /* 7. XSS lewat impor ditolak / di-escape, termasuk setelah muat ulang */
  await importProj(page, { name: 'x', sprites: [{ name: '<img src=x onerror=alert(1)>', c: 'blip' }] });
  await page.click('[data-tab=cost]'); await page.click('[data-tab=sound]'); await page.click('[data-tab=code]');
  await importProj(page, { name: 'x', custom: { u1: { name: 'a', uri: 'x" onerror="alert(2)' } }, sprites: [{ name: 'A', c: 'u1', costumes: ['u1'] }] });
  await page.waitForTimeout(800); await page.reload(); await page.waitForTimeout(800);
  ok(dialogs.length === 0, 'impor berbahaya tidak menjalankan script', dialogs);
  ok(await page.evaluate(() => KB.__test.proj.sprites[0].costumes[0]) === 'blip', 'URI gambar tidak valid dibuang');

  /* 8. ID latar tak dikenal tidak membuat crash */
  await importProj(page, { name: 'x', stage: { bds: ['putih', 'tidakada'] }, backdrop: 'tidakada', sprites: [{ name: 'A', c: 'blip' }] });
  await page.click('#stageSel'); await page.click('[data-tab=cost]'); await page.waitForTimeout(200); await page.click('[data-tab=code]');
  ok(errors.length === 0, 'tidak ada error halaman (impor latar tak dikenal, dll.)', errors);

  /* 9. palet panggung hanya berisi blok yang berfungsi untuk panggung */
  const tbx = await page.evaluate(() => KB.buildToolbox(true, new Set(['pn', 'gm'])));
  ok(!/lk_say|sn_touch|pn_down|gm_jump|mo_move/.test(tbx) && /lk_backdrop/.test(tbx), 'palet panggung tanpa blok sprite');

  /* 10. ganti nama sprite memperbarui blok "menyentuh" */
  await page.evaluate(() => KB.__test.loadExample('game'));
  await page.fill('#pName', 'Roketku'); await page.press('#pName', 'Enter'); await page.locator('#pName').blur();
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => /name="W">Roketku</.test(KB.__test.proj.sprites[1].xml)), 'rename memperbarui rujukan "menyentuh"');

  /* 11. variabel terlihat di semua sprite, undo tidak melintasi sprite */
  await importProj(page, { name: 'v', sprites: [
    { name: 'A', c: 'blip', xml: '<xml><variables><variable id="v1">poin</variable></variables>' + onFlag(blk('lk_say', val('T', txt('hai')))).slice(5) },
    { name: 'B', c: 'mimi' }] });
  await page.locator('#spriteList button').nth(1).click(); await page.waitForTimeout(100);
  ok(await page.evaluate(() => !!Blockly.getMainWorkspace().getVariableMap().getVariable('poin')), 'variabel bersama muncul di sprite lain');
  await page.locator('#spriteList button').nth(0).click(); await page.waitForTimeout(100);
  const nBlocks = await page.evaluate(() => Blockly.getMainWorkspace().getAllBlocks(false).length);
  await page.evaluate(() => Blockly.getMainWorkspace().undo(false)); await page.waitForTimeout(100);
  const nAfter = await page.evaluate(() => Blockly.getMainWorkspace().getAllBlocks(false).length);
  ok(nBlocks === 3 && nAfter === nBlocks, 'undo tidak menghapus kode saat pindah sprite', [nBlocks, nAfter]);

  /* 12. dua sprite bertanya bersamaan: keduanya dijawab */
  const askSay = q => onFlag(chain(blk('sn_ask', val('T', txt(q))), blk('lk_say', val('T', '<block type="sn_answer"></block>'))));
  await importProj(page, { name: 'q', sprites: [{ name: 'A', c: 'blip', xml: askSay('a?') }, { name: 'B', c: 'mimi', xml: askSay('b?') }] });
  await runFor(page, 200);
  for (const ans of ['satu', 'dua']) { await page.fill('#askin', ans); await page.press('#askin', 'Enter'); await page.waitForTimeout(150); }
  ok(JSON.stringify(await page.evaluate(() => KB.__test.proj.sprites.map(s => s.live.say))) === '["satu","dua"]', 'pertanyaan diantre, tidak saling membatalkan');
  await page.evaluate(() => KB.__test.stopAll());

  /* 13. AI perasaan: negasi dengan kata pelunak */
  await importProj(page, { name: 's', ext: ['ai'], sprites: [{ name: 'A', c: 'blip', xml: onFlag(blk('lk_say', val('T', blk('ai_sentiment', val('T', txt('aku tidak terlalu senang')))))) }] });
  await runFor(page, 200);
  ok(await page.evaluate(() => KB.__test.proj.sprites[0].live.say) === 'negatif', '"tidak terlalu senang" = negatif');

  /* 14. gambar unggahan yang tidak dipakai tidak ikut disimpan */
  const saved = await page.evaluate(() => { KB.custom.uzz = { name: 'x', uri: 'data:image/png;base64,AAAA' }; return KB.__test.serialize(); });
  ok(!saved.includes('uzz'), 'unggahan tak terpakai tidak disimpan');
  await ctx.close();

  /* 15. gagal simpan diberitahukan */
  ({ ctx, page, errors } = await open(() => { Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); }; }));
  await page.fill('#pname', 'abc'); await page.waitForTimeout(1000);
  ok(/TIDAK tersimpan/.test(await page.textContent('#toast')), 'peringatan saat penyimpanan gagal');
  await ctx.close();

  /* 16. browser tanpa canvas roundRect */
  ({ ctx, page, errors } = await open(() => { delete CanvasRenderingContext2D.prototype.roundRect; }));
  await page.evaluate(() => KB.__test.loadExample('duet')); await runFor(page, 800);
  ok(errors.length === 0, 'berjalan di browser tanpa roundRect', errors);
  await ctx.close();

  await browser.close();
  console.log(failed ? `\n${failed} tes GAGAL` : '\nSemua tes lulus');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
