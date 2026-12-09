/* KodeBlok AI: runtime, panel, pustaka, ekstensi, misi, contoh */
import * as Blockly from 'blockly/core';
import { KB } from './kb.js';
(function (KB) {
'use strict';
const $ = id => document.getElementById(id);
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
if (!KB.buildToolbox || !KB.gen) { const e = $('err'); e.style.display = 'block'; e.textContent = 'Pustaka blok gagal dimuat. Muat ulang halaman.'; return; }
const gen = KB.gen;
KB.Blockly = Blockly;
const AsyncFn = Object.getPrototypeOf(async function () {}).constructor;
const STOP = { stop: true };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const num = v => { v = Number(v); return isFinite(v) ? v : 0; };
const KEY_STORE = 'kb3-project', KEY_MISSIONS = 'kb3-missions', KEY_SEEN = 'kb3-seen', KEY_THEME = 'kb3-theme';

/* ================= Model proyek ================= */
let proj = null, cur = null, uid = 0, tab = 'code';
const liveOf = h => Object.assign({}, h, { say: '', think: false, pen: false, pc: '#FF6B3D', ps: 3, ghost: 0, vx: 0, vy: 0, floor: -120 });
const resetLive = t => { const L = t.live || (t.live = {}); Object.assign(L, liveOf(t.home)); };
function mkSprite(name, c, x, y, extra) {
  const sp = Object.assign({ id: 's' + (++uid), name, xml: '', home: { x, y, dir: 90, size: 100, show: true, costume: c }, costumes: [c], sounds: [] }, extra || {});
  resetLive(sp); return sp;
}
const mkStage = (bds, xml, sounds) => { const st = { id: 'stage', isStage: true, name: 'Panggung', xml: xml || '', bds: bds && bds.length ? bds : ['putih'], sounds: sounds || [], home: { x: 0, y: 0, dir: 90, size: 100, show: false, costume: '' } }; resetLive(st); return st; };
const uniqName = base => { let n = base, i = 1; while (proj.sprites.some(s => s.name === n)) n = base + (++i); return n; };
const bdName = id => (KB.BD_BY_ID[id] && KB.BD_BY_ID[id].name) || id;
KB.opts.costumes = () => { const seen = new Set(), l = []; proj.sprites.forEach(s => s.costumes.forEach(c => { if (!seen.has(c)) { seen.add(c); l.push([KB.spriteName(c), c]); } })); return l; };
KB.opts.backdrops = () => proj.stage.bds.map(b => [bdName(b), b]);
KB.opts.sounds = () => { const seen = new Set(), l = []; proj.sprites.concat([proj.stage]).forEach(s => s.sounds.forEach(c => { if (!seen.has(c) && KB.SND_BY_ID[c]) { seen.add(c); l.push([KB.SND_BY_ID[c].name, c]); } })); return l; };
KB.opts.sprites = () => proj.sprites.map(s => [s.name, s.name]);
KB.onImg = () => dirty();

function serialize() {
  saveCur();
  /* hanya simpan gambar unggahan yang benar-benar dipakai, supaya kuota localStorage tidak habis */
  const used = new Set(), custom = {};
  proj.sprites.forEach(s => s.costumes.forEach(c => used.add(c)));
  Object.keys(KB.custom).forEach(k => { if (used.has(k)) custom[k] = KB.custom[k]; });
  return JSON.stringify({
    name: $('pname').value, backdrop: proj.bdHome, ext: proj.ext, custom, pristine: !!proj.pristine,
    stage: { xml: proj.stage.xml, bds: proj.stage.bds, sounds: proj.stage.sounds },
    sprites: proj.sprites.map(s => ({ name: s.name, xml: s.xml, home: s.home, costumes: s.costumes, sounds: s.sounds })),
    cur: cur && cur.isStage ? -1 : proj.sprites.indexOf(cur)
  });
}
/* Validasi proyek dari impor/localStorage: teks proyek bisa dibuat siapa saja, jadi jangan dipercaya. */
const PNG_URI = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
function cleanDef(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.sprites) || !d.sprites.length) throw new Error('Proyek tidak valid');
  const str = (v, n, dflt) => (typeof v === 'string' ? v : dflt).slice(0, n);
  const fin = (v, dflt) => (typeof v === 'number' && isFinite(v) ? v : dflt);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const custom = {};
  if (d.custom && typeof d.custom === 'object') Object.keys(d.custom).forEach(k => {
    const c = d.custom[k];
    if (/^u[a-z0-9]{1,16}$/.test(k) && c && typeof c.uri === 'string' && PNG_URI.test(c.uri)) custom[k] = { name: str(c.name, 14, '').trim() || 'Gambar', uri: c.uri };
  });
  const okCos = c => typeof c === 'string' && !!(KB.SPRITE_BY_ID[c] || custom[c]);
  const okBd = b => typeof b === 'string' && !!KB.BD_BY_ID[b];
  const okSnd = x => typeof x === 'string' && !!KB.SND_BY_ID[x];
  const uniq = a => Array.from(new Set(a));
  const names = new Set();
  const sprites = d.sprites.slice(0, 12).map(s => {
    s = s && typeof s === 'object' ? s : {};
    const h = s.home && typeof s.home === 'object' ? s.home : {};
    const cos = (Array.isArray(s.costumes) ? s.costumes : []).filter(okCos);
    const c0 = [h.costume, s.c].find(okCos) || cos[0] || 'blip';
    if (!cos.includes(c0)) cos.unshift(c0);
    const base = str(s.name, 14, '').trim() || 'Sprite'; let name = base, n = 1;
    while (names.has(name)) name = base.slice(0, 12) + (++n);
    names.add(name);
    return {
      name, xml: str(s.xml, 2000000, ''), costumes: uniq(cos), sounds: uniq((Array.isArray(s.sounds) ? s.sounds : []).filter(okSnd)),
      home: { x: clamp(fin(h.x, fin(s.x, 0)), -240, 240), y: clamp(fin(h.y, fin(s.y, 0)), -180, 180), dir: fin(h.dir, 90), size: clamp(fin(h.size, fin(s.size, 100)), 5, 500), show: h.show !== false, costume: c0 }
    };
  });
  const st = d.stage && typeof d.stage === 'object' ? d.stage : {};
  const bds = (Array.isArray(st.bds) ? st.bds : []).filter(okBd);
  const bd0 = okBd(d.backdrop) ? d.backdrop : (bds[0] || 'putih');
  if (!bds.includes(bd0)) bds.unshift(bd0);
  return {
    name: str(d.name, 40, '').trim() || 'Proyek tanpa nama', backdrop: bd0, custom, pristine: d.pristine === true,
    ext: Array.isArray(d.ext) ? uniq(d.ext.filter(e => KB.EXTS.some(x => x.id === e))) : ['pn'],
    stage: { xml: str(st.xml, 2000000, ''), bds: uniq(bds), sounds: uniq((Array.isArray(st.sounds) ? st.sounds : []).filter(okSnd)) },
    sprites, cur: Number.isInteger(d.cur) ? d.cur : 0
  };
}
function loadDef(raw) {
  const def = cleanDef(raw);
  stopAll(); uid = 0;
  KB.custom = def.custom;
  proj = { backdrop: def.backdrop, bdHome: def.backdrop, ext: def.ext, pristine: def.pristine, stage: mkStage(def.stage.bds, def.stage.xml, def.stage.sounds), sprites: [] };
  def.sprites.forEach(d => {
    const sp = mkSprite(d.name, d.home.costume, d.home.x, d.home.y, { xml: d.xml, costumes: d.costumes, sounds: d.sounds });
    Object.assign(sp.home, d.home); resetLive(sp); proj.sprites.push(sp);
  });
  $('pname').value = def.name;
  cur = null; penx.clearRect(0, 0, 480, 360); bgKey = ''; resetRuntime(); stats = newStats(); missionHint = false;
  selectTarget(def.cur === -1 ? proj.stage : proj.sprites[Math.min(Math.max(def.cur, 0), proj.sprites.length - 1)]);
  renderStagePane(); renderExts(); dirty(); scheduleSave();
}
/* Blockly hanya menyimpan variabel yang dipakai blok; simpan semua supaya variabel baru tidak hilang saat pindah sprite */
const saveCur = () => {
  if (!cur || !ws) return;
  const dom = Blockly.Xml.workspaceToDom(ws);
  Array.from(dom.children).filter(c => c.tagName.toLowerCase() === 'variables').forEach(c => dom.removeChild(c));
  const vars = ws.getVariableMap().getAllVariables();
  if (vars.length) dom.insertBefore(Blockly.Xml.variablesToDom(vars), dom.firstChild);
  cur.xml = Blockly.Xml.domToText(dom);
};
/* variabel dihapus di satu sprite: hapus juga dari daftar variabel target lain (blok yang masih memakainya akan membuatnya lagi) */
function dropVarEverywhere(name) {
  [proj.stage].concat(proj.sprites).forEach(t => {
    if (t === cur || !t.xml || t.xml.indexOf('<variable') < 0) return;
    try {
      const dom = Blockly.utils.xml.textToDom(t.xml); let ch = false;
      Array.from(dom.getElementsByTagName('variable')).forEach(v => { if (v.textContent === name) { v.parentNode.removeChild(v); ch = true; } });
      if (ch) t.xml = Blockly.Xml.domToText(dom);
    } catch (e) {}
  });
}
/* nama variabel dari semua sprite & panggung: variabel dipakai bersama, jadi harus muncul di palet semua target */
function sharedVarNames() {
  const names = new Set();
  [proj.stage].concat(proj.sprites).forEach(t => {
    if (!t.xml || t.xml.indexOf('<variable') < 0) return;
    try { Array.from(Blockly.utils.xml.textToDom(t.xml).getElementsByTagName('variable')).forEach(v => { if (v.textContent) names.add(v.textContent); }); } catch (e) {}
  });
  return names;
}
function loadWs(xml) {
  /* event dimatikan: memuat kode bukan perubahan oleh pengguna (tidak masuk undo, tidak menghapus status "contoh asli") */
  Blockly.Events.disable();
  try {
    ws.clear();
    if (xml) { try { Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), ws); } catch (e) { console.error(e); toast('Sebagian kode tidak bisa dibaca dan dilewati.'); } }
    const vm = ws.getVariableMap();
    sharedVarNames().forEach(n => { if (!vm.getVariable(n)) vm.createVariable(n); });
  } finally { Blockly.Events.enable(); }
  ws.clearUndo(); checkEmpty();
}
function refreshToolbox() { try { ws.updateToolbox(KB.buildToolbox(!!(cur && cur.isStage), new Set(proj.ext))); } catch (e) {} setTimeout(hookCats, 40); }
function selectTarget(t) {
  saveCur(); const wasStage = cur && cur.isStage; cur = t;
  loadWs(t.xml);
  if (!ws.__init || wasStage !== !!t.isStage) { refreshToolbox(); ws.__init = true; }
  renderSprites(); renderStagePane(); syncProps();
  $('cName').textContent = t.name; $('cImg').src = t.isStage ? KB.bdThumb(proj.backdrop) : KB.spriteUri(t.live.costume);
  $('costTabName').textContent = t.isStage ? 'Latar' : 'Kostum';
  if (tab === 'cost') renderCostView(); if (tab === 'sound') renderSoundView();
  setTimeout(() => Blockly.svgResize(ws), 0); dirty(); scheduleSave();
}

/* ================= Blockly ================= */
let dark = LS.get(KEY_THEME) ? LS.get(KEY_THEME) === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
const ws = Blockly.inject('blocklyDiv', {
  /* media lokal; suara klik Blockly dimuat lewat fetch, yang tidak berfungsi saat index.html dibuka langsung (file://) */
  media: 'blockly-media/', sounds: location.protocol !== 'file:',
  toolbox: KB.buildToolbox(false, new Set(['pn'])), renderer: 'zelos', theme: dark ? KB.themeDark : KB.themeLight,
  grid: { spacing: 26, length: 2, colour: dark ? '#323C63' : '#F0E3CE', snap: true },
  zoom: { controls: false, wheel: true, pinch: true, startScale: .9, minScale: .4, maxScale: 1.5 }, trashcan: false, move: { scrollbars: true, drag: true, wheel: true }
});
let catObs = null;
function styleCats() {
  document.querySelectorAll('#blocklyDiv .blocklyToolboxCategory').forEach(r => {
    const c = r.style.borderLeftColor;
    if (c && c !== 'currentcolor' && !r.dataset.cd) { r.dataset.cd = '1'; r.style.setProperty('--cat', c); r.parentNode.style.setProperty('--cat', c); r.style.borderLeft = '0'; }
  });
}
function hookCats() {
  try { if (catObs) catObs.disconnect(); const tc = document.querySelector('#blocklyDiv .blocklyToolbox'); if (tc) { catObs = new MutationObserver(styleCats); catObs.observe(tc, { subtree: true, attributes: true, attributeFilter: ['style'] }); } } catch (e) {}
  styleCats(); Blockly.svgResize(ws);
}
function applyTheme() {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  ws.setTheme(dark ? KB.themeDark : KB.themeLight);
  $('themeBtn').innerHTML = `<svg><use href="#i-${dark ? 'sun' : 'moon'}"/></svg>`;
  setTimeout(styleCats, 30); bgKey = ''; dirty();
}
$('themeBtn').onclick = () => { dark = !dark; LS.set(KEY_THEME, dark ? 'dark' : 'light'); applyTheme(); };
$('zIn').onclick = () => ws.zoomCenter(1); $('zOut').onclick = () => ws.zoomCenter(-1);
if (window.ResizeObserver) new ResizeObserver(() => Blockly.svgResize(ws)).observe($('blocklyDiv'));
addEventListener('resize', () => Blockly.svgResize(ws));
const checkEmpty = () => $('emptyHint').classList.toggle('on', ws.getAllBlocks(false).length === 0);
let svT, saveWarned = false;
const scheduleSave = () => {
  clearTimeout(svT);
  svT = setTimeout(() => {
    if (LS.set(KEY_STORE, serialize())) { saveWarned = false; return; }
    if (!saveWarned) { saveWarned = true; toast('Proyek TIDAK tersimpan: penyimpanan browser penuh atau diblokir. Pakai Berkas → Salin proyek, atau hapus kostum unggahan yang besar.'); }
  }, 700);
};
ws.addChangeListener(ev => { if (ev.isUiEvent) return; if (ev.type === Blockly.Events.VAR_DELETE && ev.varName) dropVarEverywhere(ev.varName); if (proj && proj.pristine) { proj.pristine = false; stats = newStats(); } checkEmpty(); scheduleSave(); });
$('pname').oninput = scheduleSave;

/* ================= Panggung (kanvas) ================= */
const cv = $('stage'), cx = cv.getContext('2d');
const penc = document.createElement('canvas'); penc.width = 480; penc.height = 360; const penx = penc.getContext('2d');
const bgc = document.createElement('canvas'); bgc.width = 480; bgc.height = 360; let bgKey = '';
const mx = $('matrix').getContext('2d');
const FACES = { smile: ['00000000', '01100110', '01100110', '00000000', '10000001', '01000010', '00111100', '00000000'], sad: ['00000000', '01100110', '01100110', '00000000', '00111100', '01000010', '10000001', '00000000'], wow: ['00000000', '01100110', '01100110', '00000000', '00011000', '00100100', '00100100', '00011000'], heart: ['01100110', '11111111', '11111111', '11111111', '01111110', '00111100', '00011000', '00000000'], wink: ['00000000', '00000110', '01100110', '00000000', '10000001', '01000010', '00111100', '00000000'], off: ['00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000'] };
let face = 'off', raf = 0;
/* dirty(): ada perubahan visual sprite -> loop menunggu frame berikutnya (animasi terlihat).
   redraw(): cukup gambar ulang (HUD skor), loop tidak perlu melambat. */
let yieldReq = false;
const redraw = () => { if (!raf) raf = requestAnimationFrame(render); };
const dirty = () => { yieldReq = true; redraw(); };
function drawFace() {
  mx.fillStyle = '#111827'; mx.fillRect(0, 0, 96, 96); const rows = FACES[face] || FACES.off;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { mx.beginPath(); mx.arc(6.5 + c * 11.8, 6.5 + r * 11.8, 4.3, 0, 7); mx.fillStyle = rows[r][c] === '1' ? '#4DE1FF' : '#232C45'; mx.fill(); }
}
function bubble(t, x, y, r, think) {
  cx.font = '700 14px "DM Sans",system-ui,sans-serif';
  const w = Math.min(280, cx.measureText(t).width) + 22, h = 30;
  const bx = Math.max(4, Math.min(476 - w, x - w / 2)), by = Math.max(4, y - r - h - 14);
  cx.fillStyle = '#fff'; cx.strokeStyle = '#1B2540'; cx.lineWidth = 2.5; cx.setLineDash(think ? [6, 4] : []);
  cx.beginPath(); cx.roundRect(bx, by, w, h, 13); cx.fill(); cx.stroke(); cx.setLineDash([]);
  if (think) { [[x - 4, by + h + 7, 5], [x - 10, by + h + 17, 3]].forEach(c => { cx.beginPath(); cx.arc(c[0], c[1], c[2], 0, 7); cx.fill(); cx.stroke(); }); }
  else { cx.beginPath(); cx.moveTo(x - 7, by + h - 1); cx.lineTo(x - 2, by + h + 11); cx.lineTo(x + 8, by + h - 1); cx.fill(); cx.stroke(); cx.fillStyle = '#fff'; cx.fillRect(x - 6, by + h - 3, 13, 4); }
  cx.fillStyle = '#1B2540'; cx.textBaseline = 'middle'; cx.textAlign = 'left'; cx.fillText(t, bx + 11, by + h / 2 + 1, w - 18);
}
function render() {
  raf = 0; yieldReq = false;
  const bid = KB.BD_BY_ID[proj.backdrop] ? proj.backdrop : 'putih';
  if (bgKey !== bid) { const c = bgc.getContext('2d'); c.clearRect(0, 0, 480, 360); KB.BD_BY_ID[bid].draw(c); bgKey = bid; }
  cx.drawImage(bgc, 0, 0); cx.drawImage(penc, 0, 0);
  const bub = [];
  proj.sprites.forEach(sp => {
    const L = sp.live; if (!L.show) return; const im = KB.img(L.costume); if (!im.complete || !im.naturalWidth) return;
    const sz = 80 * L.size / 100, X = 240 + L.x, Y = 180 - L.y;
    cx.globalAlpha = Math.max(0, 1 - L.ghost / 100);
    cx.fillStyle = 'rgba(20,30,60,.14)'; cx.beginPath(); cx.ellipse(X, Y + sz * .46, sz * .32, sz * .07, 0, 0, 7); cx.fill();
    cx.save(); cx.translate(X, Y); cx.rotate((L.dir - 90) * Math.PI / 180); cx.drawImage(im, -sz / 2, -sz / 2, sz, sz); cx.restore();
    cx.globalAlpha = 1;
    if (sp === cur && !armed) { cx.save(); cx.strokeStyle = '#FF6B3D'; cx.lineWidth = 2; cx.setLineDash([5, 4]); cx.beginPath(); cx.arc(X, Y, sz / 2 + 4, 0, 7); cx.stroke(); cx.restore(); }
    if (L.say) bub.push([String(L.say), X, Y, sz / 2, L.think]);
  });
  bub.forEach(b => bubble(...b));
  if (hud) {
    cx.font = '800 16px "DM Sans",system-ui,sans-serif'; cx.textBaseline = 'middle'; cx.textAlign = 'left';
    cx.fillStyle = 'rgba(27,37,64,.85)'; cx.beginPath(); cx.roundRect(10, 10, 96, 30, 15); cx.fill();
    cx.fillStyle = '#FFC857'; cx.fillText('★ ' + score, 22, 26);
    if (lives > 0) { const t = '♥'.repeat(Math.min(10, lives)); const w = cx.measureText(t).width + 22; cx.fillStyle = 'rgba(27,37,64,.85)'; cx.beginPath(); cx.roundRect(470 - w, 10, w, 30, 15); cx.fill(); cx.fillStyle = '#FF5C7A'; cx.fillText(t, 481 - w, 26); }
  }
  drawFace();
}
/* klik, seret, dan mouse di panggung */
let drag = null, mouse = { x: 0, y: 0, down: false };
const stagePt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * 480 / r.width - 240, 180 - (e.clientY - r.top) * 360 / r.height]; };
const hit = (px, py) => { for (let i = proj.sprites.length - 1; i >= 0; i--) { const L = proj.sprites[i].live; if (L.show && Math.hypot(L.x - px, L.y - py) <= 40 * L.size / 100) return proj.sprites[i]; } return null; };
cv.addEventListener('pointerdown', e => {
  const [px, py] = stagePt(e); mouse.down = true; mouse.x = px; mouse.y = py;
  const sp = hit(px, py);
  if (armed) { const target = sp; scripts.filter(s => (target && s.kind === 'click' && s.sp === target) || (!target && s.kind === 'stageclick')).forEach(startScript); return; }
  if (!sp) return;
  if (sp !== cur) selectTarget(sp);
  drag = { sp, dx: sp.live.x - px, dy: sp.live.y - py }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing';
});
cv.addEventListener('pointermove', e => {
  const [px, py] = stagePt(e); mouse.x = px; mouse.y = py;
  if (!drag) return;
  drag.sp.home.x = drag.sp.live.x = Math.max(-240, Math.min(240, Math.round(px + drag.dx)));
  drag.sp.home.y = drag.sp.live.y = Math.max(-180, Math.min(180, Math.round(py + drag.dy))); syncProps(); dirty();
});
const endDrag = () => { mouse.down = false; if (drag) { drag = null; cv.style.cursor = 'default'; scheduleSave(); } };
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

/* ================= AI teks sederhana (offline) ================= */
const POS = 'bagus senang suka hebat keren cinta mantap bahagia indah baik asyik seru gembira puas lucu good great love happy nice awesome amazing wonderful fun'.split(' ');
const NEG = 'buruk sedih benci jelek marah bosan kesal takut payah capek lelah gagal sakit bad sad hate angry terrible awful tired boring scared'.split(' ');
const NOT = ['tidak', 'bukan', 'nggak', 'gak', 'not', 'no', 'tak', 'belum', 'kurang'];
const SOFT = ['terlalu', 'begitu', 'sangat', 'amat', 'cukup', 'really', 'very', 'so', 'too'];
const CATS = { hewan: 'kucing anjing kelinci burung ikan sapi kambing ayam bebek kuda singa harimau gajah katak penguin panda kura cat dog bird fish horse lion tiger elephant frog', buah: 'apel jeruk mangga pisang anggur semangka nanas durian pepaya melon apple orange banana grape mango', warna: 'merah biru hijau kuning ungu hitam putih oranye coklat pink red blue green yellow purple black white', kendaraan: 'mobil motor sepeda bus kereta pesawat kapal truk roket car bike train plane ship rocket', makanan: 'nasi roti pizza burger donat kue sate bakso mie rice bread cake noodle', angka: 'satu dua tiga empat lima enam tujuh delapan sembilan sepuluh one two three four five' };
const DICT = [['selamat pagi', 'good morning'], ['selamat malam', 'good night'], ['selamat siang', 'good afternoon'], ['terima kasih', 'thank you'], ['sampai jumpa', 'see you'], ['apa kabar', 'how are you'], ['halo', 'hello'], ['aku', 'i'], ['kamu', 'you'], ['saya', 'i'], ['suka', 'like'], ['makan', 'eat'], ['minum', 'drink'], ['belajar', 'learn'], ['bermain', 'play'], ['kucing', 'cat'], ['anjing', 'dog'], ['buku', 'book'], ['rumah', 'house'], ['sekolah', 'school'], ['teman', 'friend'], ['senang', 'happy'], ['sedih', 'sad'], ['besar', 'big'], ['kecil', 'small'], ['air', 'water'], ['nasi', 'rice'], ['apel', 'apple'], ['merah', 'red'], ['biru', 'blue'], ['hijau', 'green'], ['satu', 'one'], ['dua', 'two'], ['tiga', 'three'], ['dan', 'and'], ['yang', 'that'], ['ini', 'this'], ['itu', 'that'], ['dengan', 'with'], ['coding', 'coding'], ['robot', 'robot']];
const words = t => String(t).toLowerCase().match(/[a-zà-ÿ]+/g) || [];
function sentiment(t) { const w = words(t); let sc = 0; w.forEach((x, i) => { let v = POS.includes(x) ? 1 : NEG.includes(x) ? -1 : 0; if (v) { let j = i - 1; while (j >= 0 && i - j <= 2 && SOFT.includes(w[j])) j--; if (j >= 0 && NOT.includes(w[j])) v = -v; } sc += v; }); return sc > 0 ? 'positif' : sc < 0 ? 'negatif' : 'netral'; }
function category(t) { const w = words(t); for (const k in CATS) { if (w.some(x => CATS[k].split(' ').includes(x))) return k; } return 'lainnya'; }
function translate(t, to) {
  let s = ' ' + String(t).toLowerCase() + ' ';
  const pairs = DICT.map(p => to === 'en' ? p : [p[1], p[0]]).sort((a, b) => b[0].length - a[0].length);
  pairs.forEach(p => { s = s.split(' ' + p[0] + ' ').join(' ' + p[1] + ' '); s = s.split(' ' + p[0] + ' ').join(' ' + p[1] + ' '); });
  return s.trim();
}
function reply(t) {
  const q = String(t).toLowerCase();
  if (/\b(halo|hai|hi|hello)\b/.test(q)) return 'Halo! Senang bertemu denganmu.';
  if (/siapa (kamu|namamu)|nama kamu/.test(q)) return 'Aku Blip, robot belajar coding.';
  if (/apa kabar|how are you/.test(q)) return 'Aku baik! Kamu bagaimana?';
  if (/terima kasih|makasih|thanks/.test(q)) return 'Sama-sama!';
  if (/umur|usia/.test(q)) return 'Aku masih baru, baru dibuat hari ini.';
  if (/coding|kode|program/.test(q)) return 'Coding itu seperti menyusun puzzle perintah. Seru, kan?';
  if (/bye|dadah|sampai jumpa/.test(q)) return 'Sampai jumpa lagi!';
  const s = sentiment(q); return s === 'positif' ? 'Wah, ikut senang mendengarnya!' : s === 'negatif' ? 'Semangat ya, aku di sini.' : 'Hmm, ceritakan lebih banyak dong.';
}

/* ================= Runtime ================= */
let scripts = [], V = {}, armed = false, ANS = '', stats = {}, cancelAsk = null, askOwner = null, askChain = Promise.resolve(), missionHint = false;
const hlT = new Map();
let volume = 100, tempoBpm = 120, instr = 'triangle', speechLang = 'id-ID', score = 0, lives = 3, hud = false, timerT0 = Date.now(), capT = 0;
const keys = new Set();
const newStats = () => ({ said: 0, moved: 0, lines: 0, face: 0, asked: 0, sentiment: 0, msgs: 0, team: 0, notes: 0, score: 0, sounds: 0 });
stats = newStats();
function resetRuntime() {
  face = 'off'; $('led').style.background = '#ddd'; $('note').textContent = '–'; $('caption').classList.remove('on');
  volume = 100; tempoBpm = 120; instr = 'triangle'; speechLang = 'id-ID'; score = 0; lives = 3; hud = false; timerT0 = Date.now();
}
function caption(t) { const c = $('caption'); c.innerHTML = '<span></span>'; c.firstChild.textContent = t; c.classList.add('on'); const my = ++capT; setTimeout(() => { if (my === capT) c.classList.remove('on'); }, Math.min(6000, 1500 + t.length * 80)); }
function makeApi(sp, ctx) {
  const L = sp.live, chk = () => { if (!ctx.alive) throw STOP; };
  const slp = async ms => { await sleep(ms); chk(); };
  const moveTo = (x, y) => {
    x = Math.max(-420, Math.min(420, x)); y = Math.max(-340, Math.min(340, y));
    if (L.pen) { penx.strokeStyle = L.pc; penx.lineWidth = L.ps; penx.lineCap = 'round'; penx.beginPath(); penx.moveTo(240 + L.x, 180 - L.y); penx.lineTo(240 + x, 180 - y); penx.stroke(); stats.lines++; }
    stats.moved += Math.hypot(x - L.x, y - L.y); L.x = Math.round(x * 100) / 100; L.y = Math.round(y * 100) / 100; dirty();
  };
  const colorFill = c => { penx.fillStyle = c; penx.strokeStyle = c; };
  const bubbleSet = async (t, sec, think) => { chk(); t = String(t); L.say = t; L.think = think; stats.said++; dirty(); if (sec !== undefined) { await slp(num(sec) * 1000); if (L.say === t) L.say = ''; dirty(); } };
  const api = {
    hl(id) {
      if (sp !== cur) return;
      const t = hlT.get(id);
      if (t) clearTimeout(t); else { const b = ws.getBlockById(id); if (!b) return; b.setHighlighted(true); }
      hlT.set(id, setTimeout(() => { hlT.delete(id); try { const b = ws.getBlockById(id); if (b) b.setHighlighted(false); } catch (e) {} }, 150));
    },
    async tick() { chk(); if (yieldReq || performance.now() - ctx.ly > 12) { await slp(16); ctx.ly = performance.now(); } },
    async wait(ms) { await slp(Math.max(0, num(ms) * 1000)); },
    halt() { stopAll(); throw STOP; },
    async send(m) { chk(); m = String(m); stats.msgs++; scripts.filter(s => s.kind === 'msg' && s.arg === m).forEach(s => { if (s.sp !== sp) stats.team++; startScript(s); }); },
    /* gerak */
    async move(n) { chk(); const r = L.dir * Math.PI / 180; moveTo(L.x + Math.sin(r) * num(n), L.y + Math.cos(r) * num(n)); },
    async turnR(d) { chk(); L.dir = ((L.dir + num(d)) % 360 + 360) % 360; dirty(); },
    async turnL(d) { chk(); L.dir = ((L.dir - num(d)) % 360 + 360) % 360; dirty(); },
    async point(d) { chk(); L.dir = num(d); dirty(); },
    async goto(x, y) { chk(); moveTo(num(x), num(y)); },
    async randpos() { chk(); moveTo(Math.round((Math.random() - .5) * 400), Math.round((Math.random() - .5) * 300)); },
    async glide(s, x, y) { chk(); const t0 = Date.now(), x0 = L.x, y0 = L.y, d = Math.max(.01, num(s)) * 1000; for (;;) { const k = Math.min(1, (Date.now() - t0) / d); moveTo(x0 + (num(x) - x0) * k, y0 + (num(y) - y0) * k); if (k >= 1) break; await slp(16); } },
    async changeX(n) { chk(); moveTo(L.x + num(n), L.y); }, async changeY(n) { chk(); moveTo(L.x, L.y + num(n)); },
    async setX(n) { chk(); moveTo(num(n), L.y); }, async setY(n) { chk(); moveTo(L.x, num(n)); },
    async edge() { chk(); let hx = false, hy = false; if (L.x > 240) { L.x = 240; hx = true; } if (L.x < -240) { L.x = -240; hx = true; } if (L.y > 180) { L.y = 180; hy = true; } if (L.y < -180) { L.y = -180; hy = true; } if (hx) L.dir = (360 - L.dir) % 360; if (hy) L.dir = ((180 - L.dir) % 360 + 360) % 360; dirty(); },
    getX() { return L.x; }, getY() { return L.y; }, getDir() { return L.dir; },
    /* tampilan */
    say(t, s) { return bubbleSet(t, s, false); }, think(t, s) { return bubbleSet(t, s, true); },
    async costume(c) { chk(); if (KB.spriteUri(c)) { L.costume = c; if (!sp.costumes.includes(c)) sp.costumes.push(c); dirty(); updateThumb(sp); } },
    async nextCostume() { chk(); const i = sp.costumes.indexOf(L.costume); if (sp.costumes.length) { L.costume = sp.costumes[(i + 1) % sp.costumes.length]; dirty(); updateThumb(sp); } },
    async backdrop(b) { chk(); if (KB.BD_BY_ID[b]) { proj.backdrop = b; renderStagePane(); dirty(); } },
    async nextBackdrop() { chk(); const l = proj.stage.bds, i = l.indexOf(proj.backdrop); proj.backdrop = l[(i + 1) % l.length]; renderStagePane(); dirty(); },
    async size(n) { chk(); L.size = Math.max(5, Math.min(500, num(n))); dirty(); },
    async changeSize(n) { chk(); L.size = Math.max(5, Math.min(500, L.size + num(n))); dirty(); },
    async ghost(n) { chk(); L.ghost = Math.max(0, Math.min(100, num(n))); dirty(); },
    async show() { chk(); L.show = true; dirty(); }, async hide() { chk(); L.show = false; dirty(); },
    getSize() { return L.size; },
    /* suara */
    async play(id) { chk(); stats.sounds++; KB.playSound(id, volume); },
    async playWait(id) { chk(); stats.sounds++; await slp(KB.playSound(id, volume)); },
    async volume(n) { chk(); volume = Math.max(0, Math.min(100, num(n))); }, getVolume() { return volume; },
    /* sensor */
    ask(q) {
      chk(); stats.asked++;
      /* beberapa sprite boleh bertanya bersamaan: pertanyaan diantre, bukan saling membatalkan */
      const p = askChain.then(() => {
        chk(); askOwner = ctx; L.say = String(q); L.think = false; dirty();
        return new Promise((res, rej) => {
          const bar = $('askbar'), inp = $('askin'); bar.classList.add('on'); inp.value = ''; setTimeout(() => inp.focus(), 30);
          const fin = () => { bar.classList.remove('on'); $('askok').onclick = null; inp.onkeydown = null; cancelAsk = null; askOwner = null; L.say = ''; dirty(); };
          const ok = () => { ANS = inp.value; fin(); res(); };
          cancelAsk = () => { fin(); rej(STOP); };
          $('askok').onclick = ok; inp.onkeydown = e => { if (e.key === 'Enter') ok(); };
        });
      }).then(() => chk());
      askChain = p.catch(() => {});
      return p;
    },
    getAnswer() { return ANS; }, key(k) { return keys.has(k); },
    touch(name) { const o = proj.sprites.find(s => s.name === name && s !== sp); if (!o || !L.show || !o.live.show) return false; return Math.hypot(L.x - o.live.x, L.y - o.live.y) < (34 * L.size / 100 + 34 * o.live.size / 100); },
    touchEdge() { return Math.abs(L.x) >= 236 || Math.abs(L.y) >= 176; },
    mouseX() { return Math.round(mouse.x); }, mouseY() { return Math.round(mouse.y); }, mouseDown() { return mouse.down; },
    timer() { return Math.round((Date.now() - timerT0) / 100) / 10; }, async resetTimer() { timerT0 = Date.now(); },
    /* pena */
    async penDown() { chk(); L.pen = true; }, async penUp() { chk(); L.pen = false; },
    async penColor(c) { chk(); L.pc = c; }, async penSize(n) { chk(); L.ps = Math.max(1, Math.min(60, num(n))); },
    async clearPen() { chk(); penx.clearRect(0, 0, 480, 360); dirty(); },
    async stamp() { chk(); const im = KB.img(L.costume); if (!im.complete) return; const sz = 80 * L.size / 100; penx.save(); penx.translate(240 + L.x, 180 - L.y); penx.rotate((L.dir - 90) * Math.PI / 180); penx.drawImage(im, -sz / 2, -sz / 2, sz, sz); penx.restore(); dirty(); },
    /* musik */
    async note(n, b) { chk(); const d = Math.max(.05, num(b) * 60 / tempoBpm), f = 440 * Math.pow(2, (num(n) - 69) / 12); stats.notes++; KB.tone(instr, f, f, Math.max(.05, d * .95), .2 * volume / 100, 0); await slp(d * 1000); },
    async rest(b) { chk(); await slp(Math.max(.02, num(b) * 60 / tempoBpm) * 1000); },
    async drum(id, b) { chk(); KB.playSound(id, volume); stats.notes++; await slp(Math.max(.02, num(b) * 60 / tempoBpm) * 1000); },
    async instrument(i) { chk(); instr = i; }, async tempo(n) { chk(); tempoBpm = Math.max(20, Math.min(400, num(n) || 120)); },
    /* bicara & AI */
    async speak(t) { chk(); t = String(t); caption(t); try { const u = new SpeechSynthesisUtterance(t); u.lang = speechLang; u.volume = volume / 100; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} await slp(Math.min(6000, 500 + t.length * 70)); },
    async lang(l) { chk(); speechLang = l; },
    sentiment(t) { stats.sentiment++; return sentiment(t); }, category(t) { return category(t); },
    translate(t, to) { return translate(t, to); }, words(t) { return words(t).length; }, reply(t) { return reply(t); },
    /* robot */
    async face(f) { chk(); face = f; stats.face++; dirty(); },
    async led(c) { chk(); $('led').style.background = c; },
    async beep(freq, sec) { chk(); sec = Math.max(.05, num(sec)); $('note').textContent = Math.round(num(freq)) + ' Hz'; KB.tone('square', num(freq), num(freq), sec, .14 * volume / 100, 0); await slp(sec * 1000); $('note').textContent = '–'; },
    /* bentuk & teks */
    async rect(x, y, w, h, c) { chk(); colorFill(c); penx.fillRect(240 + num(x), 180 - num(y), num(w), num(h)); dirty(); },
    async circle(x, y, r, c) { chk(); colorFill(c); penx.beginPath(); penx.arc(240 + num(x), 180 - num(y), Math.max(0, num(r)), 0, 7); penx.fill(); dirty(); },
    async line(x, y, x2, y2, c) { chk(); colorFill(c); penx.lineWidth = L.ps; penx.lineCap = 'round'; penx.beginPath(); penx.moveTo(240 + num(x), 180 - num(y)); penx.lineTo(240 + num(x2), 180 - num(y2)); penx.stroke(); dirty(); },
    async text(t, x, y, s, c) { chk(); colorFill(c); penx.font = `800 ${Math.max(6, num(s))}px "DM Sans",system-ui,sans-serif`; penx.textAlign = 'center'; penx.textBaseline = 'middle'; penx.fillText(String(t), 240 + num(x), 180 - num(y)); dirty(); },
    /* skor & fisika */
    async scoreSet(n) { chk(); score = num(n); stats.score = Math.max(stats.score, score); redraw(); }, async scoreAdd(n) { chk(); score += num(n); stats.score = Math.max(stats.score, score); redraw(); }, scoreGet() { return score; },
    async livesSet(n) { chk(); lives = num(n); redraw(); }, async livesAdd(n) { chk(); lives += num(n); redraw(); }, livesGet() { return lives; },
    async hud(v) { chk(); hud = v === '1'; dirty(); },
    async setV(x, y) { chk(); L.vx = num(x); L.vy = num(y); },
    async jump(n) { chk(); if (L.y <= L.floor + .5) L.vy = num(n); },
    async physics(g) { chk(); L.vy -= num(g); moveTo(L.x + L.vx, L.y + L.vy); if (L.y <= L.floor) { L.y = L.floor; L.vy = 0; } dirty(); },
    async floor(n) { chk(); L.floor = num(n); }, onGround() { return L.y <= L.floor + .5; }
  };
  return api;
}
function compile() {
  saveCur(); const out = [], hw = new Blockly.Workspace(); let loose = 0;
  [proj.stage].concat(proj.sprites).forEach(sp => {
    hw.clear(); if (sp.xml) { try { Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(sp.xml), hw); } catch (e) {} }
    gen.init(hw);
    const tops = [];
    hw.getTopBlocks(true).forEach(b => {
      const kind = KB.HAT_KINDS[b.type]; if (!kind) { loose++; return; }
      const arg = kind === 'key' ? b.getFieldValue('K') : kind === 'msg' ? b.getFieldValue('M') : null;
      tops.push({ kind, arg, code: gen.blockToCode(b) });
    });
    /* fungsi bantu dari generator Blockly (mis. mathRandomInt untuk blok "acak"); deklarasi var tidak dipakai karena variabel ada di V */
    const defs = Object.keys(gen.definitions_ || {}).filter(k => k !== 'variables').map(k => gen.definitions_[k]).join('\n');
    tops.forEach(t => { const code = (defs ? defs + '\n' : '') + t.code; out.push({ sp, kind: t.kind, arg: t.arg, code, fn: new AsyncFn('api', 'V', code) }); });
  });
  hw.dispose(); out.loose = loose; return out;
}
function startScript(sc) {
  if (sc.ctx) { sc.ctx.alive = false; if (askOwner === sc.ctx && cancelAsk) cancelAsk(); }
  const ctx = { alive: true, done: false, ly: performance.now() }; sc.ctx = ctx;
  sc.fn(makeApi(sc.sp, ctx), V).catch(e => { if (e !== STOP) showErr(e); }).finally(() => { ctx.done = true; afterScript(); });
  status();
}
const isActive = () => scripts.some(s => s.ctx && s.ctx.alive && !s.ctx.done);
function afterScript() { if (!isActive() && !scripts.some(s => s.kind !== 'flag')) armed = false; status(); evalMissions(); dirty(); }
function showErr(e) {
  console.error(e);
  const d = String(e && e.message || e);
  const m = /is not defined|Unexpected|is not a function/.test(d) ? 'Blip bingung: ada blok yang belum lengkap atau tidak dikenal. (Detail: ' + d + ')' : 'Terjadi kesalahan: ' + d;
  const el = $('err'); el.textContent = m; el.style.display = 'block'; stopAll();
}
function stopAll() {
  scripts.forEach(s => { if (s.ctx) s.ctx.alive = false; }); armed = false;
  if (cancelAsk) cancelAsk(); try { speechSynthesis.cancel(); } catch (e) {}
  $('askbar').classList.remove('on'); status(); evalMissions(); dirty();
}
function status() {
  const run = isActive(); document.body.classList.toggle('running', run);
  document.querySelectorAll('.stopBtn').forEach(b => { b.disabled = !(armed || run); });
  const c = $('chip'); c.className = 'chip' + (run ? ' run' : armed ? ' wait' : '');
  $('chipT').textContent = run ? 'Berjalan' : armed ? 'Menunggu aksi' : 'Siap';
}
function run() {
  stopAll();
  const sc = compile();
  if (!sc.length) { toast(sc.loose ? 'Blokmu belum dipasang di bawah blok kuning di kategori Peristiwa.' : 'Belum ada kode. Ambil blok kuning dari kategori Peristiwa dulu ya.'); return; }
  $('err').style.display = 'none';
  scripts = sc; V = {}; stats = newStats(); ANS = '';
  proj.sprites.forEach(resetLive); resetLive(proj.stage); penx.clearRect(0, 0, 480, 360); resetRuntime(); proj.backdrop = proj.bdHome;
  syncProps(); renderSprites(); renderStagePane(); KB.ac();
  window.__lastJs = sc.map(s => `// ${s.sp.name}: ${s.kind === 'flag' ? 'saat ▶ diklik' : s.kind === 'key' ? 'saat tombol ' + s.arg : s.kind === 'msg' ? 'saat pesan ' + s.arg : 'saat diklik'}\n` + s.code).join('\n');
  armed = true;
  scripts.filter(s => s.kind === 'flag').forEach(startScript);
  if (sc.loose) toast('Ada blok yang menganggur karena tidak terpasang di bawah blok kuning.');
  if (innerWidth <= 900) setView('stage');
  status(); dirty();
}
document.querySelectorAll('.flagBtn').forEach(b => { b.onclick = run; });
document.querySelectorAll('.stopBtn').forEach(b => { b.onclick = stopAll; });
addEventListener('keydown', e => {
  const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if (e.key === 'Escape' && document.body.classList.contains('present')) { document.body.classList.remove('present'); return; }
  keys.add(e.key);
  if (armed) { const m = scripts.filter(s => s.kind === 'key' && s.arg === e.key); if (m.length) { e.preventDefault(); m.forEach(startScript); } }
});
addEventListener('keyup', e => keys.delete(e.key)); addEventListener('blur', () => keys.clear());
setInterval(() => { if (isActive() || armed) syncProps(); }, 250);

/* ================= Panel sprite & panggung ================= */
const P = { n: $('pName'), x: $('pX'), y: $('pY'), s: $('pSize'), d: $('pDir') };
function syncProps() {
  if (!cur) return; const L = cur.live, a = document.activeElement;
  if (a && Object.values(P).includes(a)) return;
  const dis = !!cur.isStage; Object.values(P).forEach(i => { i.disabled = dis; });
  $('pShowOn').disabled = $('pShowOff').disabled = dis; $('delSprite').style.display = dis ? 'none' : '';
  P.n.value = cur.name; P.x.value = dis ? '' : Math.round(L.x); P.y.value = dis ? '' : Math.round(L.y); P.s.value = dis ? '' : Math.round(L.size); P.d.value = dis ? '' : Math.round(L.dir);
  $('pShowOn').classList.toggle('on', !dis && L.show); $('pShowOff').classList.toggle('on', !dis && !L.show);
}
function setHome(k, v) { if (!cur || cur.isStage) return; cur.home[k] = v; cur.live[k] = v; dirty(); scheduleSave(); }
P.x.oninput = () => setHome('x', num(P.x.value)); P.y.oninput = () => setHome('y', num(P.y.value));
P.s.oninput = () => setHome('size', Math.max(5, Math.min(500, num(P.s.value) || 100))); P.d.oninput = () => setHome('dir', num(P.d.value));
$('pShowOn').onclick = () => { setHome('show', true); syncProps(); }; $('pShowOff').onclick = () => { setHome('show', false); syncProps(); };
/* ganti nama sprite + perbarui blok "menyentuh ...?" yang merujuk nama lama (di semua sprite) */
function renameRefs(oldN, newN) {
  saveCur();
  [proj.stage].concat(proj.sprites).forEach(t => {
    if (t === cur || !t.xml || t.xml.indexOf('sn_touch') < 0) return;
    try {
      const dom = Blockly.utils.xml.textToDom(t.xml); let ch = false;
      Array.from(dom.getElementsByTagName('block')).filter(b => b.getAttribute('type') === 'sn_touch').forEach(b => {
        Array.from(b.children).forEach(f => { if (f.tagName.toLowerCase() === 'field' && f.getAttribute('name') === 'W' && f.textContent === oldN) { f.textContent = newN; ch = true; } });
      });
      if (ch) t.xml = Blockly.Xml.domToText(dom);
    } catch (e) {}
  });
  ws.getAllBlocks(false).forEach(b => { if (b.type === 'sn_touch' && b.getFieldValue('W') === oldN) b.setFieldValue(newN, 'W'); });
}
P.n.onchange = () => {
  if (!cur || cur.isStage) return;
  const v = P.n.value.trim().slice(0, 14);
  if (v === cur.name) return;
  if (!v || proj.sprites.some(s => s !== cur && s.name === v)) { toast('Nama kosong atau sudah dipakai sprite lain.'); P.n.value = cur.name; return; }
  const old = cur.name; cur.name = v; renameRefs(old, v);
  $('cName').textContent = v; renderSprites(); scheduleSave();
};
P.n.onblur = () => { if (cur) P.n.value = cur.name; };
function renderSprites() {
  const box = $('spriteList'); box.innerHTML = '';
  proj.sprites.forEach(sp => {
    const b = document.createElement('button'); b.className = 'sth'; b.setAttribute('aria-pressed', sp === cur); b.title = sp.name;
    b.innerHTML = `<img alt="" src="${esc(KB.spriteUri(sp.live.costume))}"><span></span>`; b.lastChild.textContent = sp.name; b.onclick = () => selectTarget(sp); box.appendChild(b);
  });
}
function updateThumb(sp) {
  const b = $('spriteList').children[proj.sprites.indexOf(sp)]; if (b && b.firstChild) b.firstChild.src = KB.spriteUri(sp.live.costume);
  if (sp === cur) $('cImg').src = KB.spriteUri(sp.live.costume);
}
function renderStagePane() {
  $('bdImg').src = KB.bdThumb(KB.BD_BY_ID[proj.backdrop] ? proj.backdrop : 'putih'); $('bdCount').textContent = proj.stage.bds.length;
  $('stageSel').setAttribute('aria-pressed', !!(cur && cur.isStage));
  if (cur && cur.isStage) $('cImg').src = KB.bdThumb(proj.backdrop);
  if (tab === 'cost' && cur && cur.isStage) renderCostView();
}
$('stageSel').onclick = () => selectTarget(proj.stage);
$('fabMain').onclick = e => { e.stopPropagation(); const f = $('spriteFab'); f.classList.toggle('on'); $('fabMain').setAttribute('aria-expanded', f.classList.contains('on')); };
document.addEventListener('click', e => { if (!e.target.closest('#spriteFab')) $('spriteFab').classList.remove('on'); if (!e.target.closest('#fileMenu')) $('fileDD').classList.remove('on'); });
$('delSprite').onclick = () => {
  if (cur.isStage) return; if (proj.sprites.length < 2) { toast('Minimal harus ada satu sprite.'); return; }
  const i = proj.sprites.indexOf(cur), removed = cur; proj.sprites.splice(i, 1); cur = null; selectTarget(proj.sprites[Math.max(0, i - 1)]);
  toast('Sprite dihapus.', () => { proj.sprites.splice(i, 0, removed); selectTarget(removed); });
};
function addSprite(costume, name) {
  if (proj.sprites.length >= 12) { toast('Maksimal 12 sprite per proyek.'); return; }
  const sp = mkSprite(uniqName(name || KB.spriteName(costume)), costume, Math.round((Math.random() - .5) * 280), Math.round((Math.random() - .5) * 180));
  proj.sprites.push(sp); selectTarget(sp); toast(sp.name + ' ditambahkan. Beri dia kode sendiri!');
}
$('fabMenu').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; $('spriteFab').classList.remove('on');
  if (b.dataset.f === 'pick') openSpriteLib(); else if (b.dataset.f === 'surprise') { const s = KB.SPRITES[Math.floor(Math.random() * KB.SPRITES.length)]; addSprite(s.id); } else if (b.dataset.f === 'upload') uploadImage(img => addSprite(img.id, img.name));
};
$('addBd').onclick = () => openBdLib();

/* ================= Unggah gambar ================= */
function uploadImage(cb) {
  const f = $('fileUp'); f.value = '';
  f.onchange = () => {
    const file = f.files && f.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 220 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const id = 'u' + Date.now().toString(36), name = (file.name || 'Gambar').replace(/\.[^.]+$/, '').slice(0, 14) || 'Gambar';
        KB.custom[id] = { name, uri: c.toDataURL('image/png') }; cb({ id, name });
      };
      im.onerror = () => toast('Gambar tidak bisa dibaca.'); im.src = rd.result;
    };
    rd.readAsDataURL(file);
  };
  f.click();
}

/* ================= Pustaka (modal) ================= */
let libState = null;
function openLib(o) {
  libState = Object.assign({ genre: 'Semua', q: '' }, o);
  $('libTitle').textContent = o.title; $('libSearch').value = ''; $('libModal').classList.add('on'); renderLib();
}
function renderLib() {
  const s = libState; if (!s) return;
  const ch = $('libChips'); ch.innerHTML = '';
  s.genres.forEach(g => { const b = document.createElement('button'); b.textContent = g; b.setAttribute('aria-pressed', g === s.genre); b.onclick = () => { s.genre = g; renderLib(); }; ch.appendChild(b); });
  const grid = $('libGrid'); grid.innerHTML = ''; const q = s.q.toLowerCase();
  const items = s.items().filter(i => (s.genre === 'Semua' || i.genre === s.genre) && (!q || i.name.toLowerCase().includes(q) || i.genre.toLowerCase().includes(q)));
  if (!items.length) { grid.innerHTML = '<p class="hintline">Tidak ada yang cocok.</p>'; return; }
  items.forEach(it => {
    const d = document.createElement('div'); d.className = 'card' + (s.kind === 'bd' ? ' bd' : s.kind === 'snd' ? ' snd' : ''); d.tabIndex = 0; d.setAttribute('role', 'button');
    d.innerHTML = (s.kind === 'snd' ? '<div class="ic"><svg><use href="#i-note"/></svg></div>' : `<img alt="" loading="lazy" src="${esc(it.thumb)}">`) + '<span class="nm"></span>';
    d.querySelector('.nm').textContent = it.name;
    if (s.kind === 'snd') { const p = document.createElement('button'); p.className = 'play'; p.setAttribute('aria-label', 'Putar'); p.innerHTML = '<svg><use href="#i-play"/></svg>'; p.onclick = e => { e.stopPropagation(); KB.playSound(it.id, 100); }; d.appendChild(p); }
    const pick = () => { s.onPick(it); if (!s.multi) closeLib(); };
    d.onclick = pick; d.onkeydown = e => { if (e.key === 'Enter') pick(); };
    grid.appendChild(d);
  });
}
const closeLib = () => { $('libModal').classList.remove('on'); libState = null; };
$('libSearch').oninput = e => { if (libState) { libState.q = e.target.value; renderLib(); } };
$('libClose').onclick = closeLib; $('libModal').onclick = e => { if (e.target === $('libModal')) closeLib(); };
const spriteItems = () => KB.SPRITES.map(s => ({ id: s.id, name: s.name, genre: s.genre, thumb: KB.spriteUri(s.id) })).concat(Object.keys(KB.custom).map(k => ({ id: k, name: KB.custom[k].name, genre: 'Unggahan', thumb: KB.custom[k].uri })));
const spriteGenres = () => KB.GENRES_SPRITE.concat(Object.keys(KB.custom).length ? ['Unggahan'] : []);
function openSpriteLib() { openLib({ title: 'Pilih Sprite', kind: 'sprite', genres: spriteGenres(), items: spriteItems, onPick: it => addSprite(it.id, it.name) }); }
function openCostumeLib() {
  openLib({ title: 'Pilih Kostum', kind: 'sprite', genres: spriteGenres(), items: spriteItems, onPick: it => { if (!cur.costumes.includes(it.id)) cur.costumes.push(it.id); cur.home.costume = cur.live.costume = it.id; renderCostView(); renderSprites(); $('cImg').src = KB.spriteUri(it.id); dirty(); scheduleSave(); } });
}
function openBdLib() {
  openLib({ title: 'Pilih Latar', kind: 'bd', genres: KB.GENRES_BD, items: () => KB.BACKDROPS.map(b => ({ id: b.id, name: b.name, genre: b.genre, thumb: KB.bdThumb(b.id) })), onPick: it => { if (!proj.stage.bds.includes(it.id)) proj.stage.bds.push(it.id); proj.backdrop = proj.bdHome = it.id; renderStagePane(); if (tab === 'cost') renderCostView(); dirty(); scheduleSave(); toast('Latar ' + it.name + ' dipilih.'); } });
}
function openSoundLib() {
  openLib({ title: 'Pilih Suara', kind: 'snd', multi: true, genres: KB.GENRES_SND, items: () => KB.SOUNDS.map(s => ({ id: s.id, name: s.name, genre: s.genre })), onPick: it => { if (!cur.sounds.includes(it.id)) { cur.sounds.push(it.id); renderSoundView(); scheduleSave(); toast(it.name + ' ditambahkan.'); } else toast(it.name + ' sudah ada.'); } });
}

/* ================= Tab Kostum & Suara ================= */
function setTab(t) {
  tab = t;
  document.querySelectorAll('.etabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  $('codeView').classList.toggle('on', t === 'code'); $('costView').classList.toggle('on', t === 'cost'); $('soundView').classList.toggle('on', t === 'sound');
  if (t === 'cost') renderCostView(); if (t === 'sound') renderSoundView(); if (t === 'code') setTimeout(() => Blockly.svgResize(ws), 20);
}
document.querySelectorAll('.etabs [role=tab]').forEach(b => { b.onclick = () => setTab(b.dataset.tab); });
const mkCard = (cls, src, name, no, pressed, onSel, onRm) => {
  const d = document.createElement('div'); d.className = 'card ' + cls; d.tabIndex = 0; d.setAttribute('role', 'button'); d.setAttribute('aria-pressed', !!pressed);
  d.innerHTML = (src ? `<img alt="" src="${esc(src)}">` : '') + (no ? `<span class="no">${no}</span>` : '') + '<span class="nm"></span>'; d.querySelector('.nm').textContent = name;
  d.onclick = onSel; d.onkeydown = e => { if (e.key === 'Enter') onSel(); };
  if (onRm) { const r = document.createElement('button'); r.className = 'rm'; r.setAttribute('aria-label', 'Hapus'); r.innerHTML = '<svg><use href="#i-x"/></svg>'; r.onclick = e => { e.stopPropagation(); onRm(); }; d.appendChild(r); }
  return d;
};
function renderCostView() {
  const v = $('costView'); v.innerHTML = '';
  const w = document.createElement('div'); w.className = 'libview'; v.appendChild(w);
  if (cur.isStage) {
    w.innerHTML = '<h3>Latar panggung</h3><div class="tools"></div><div class="cgrid"></div>';
    const t = w.querySelector('.tools'); const add = document.createElement('button'); add.className = 'tbtn run'; add.innerHTML = '<svg><use href="#i-plus"/></svg>'; add.onclick = openBdLib; add.setAttribute('aria-label','Pilih latar'); t.appendChild(add);
    const g = w.querySelector('.cgrid');
    proj.stage.bds.forEach((id, i) => g.appendChild(mkCard('bd', KB.bdThumb(id), bdName(id), i + 1, id === proj.backdrop, () => { proj.backdrop = proj.bdHome = id; renderStagePane(); renderCostView(); dirty(); scheduleSave(); }, proj.stage.bds.length > 1 ? () => { proj.stage.bds.splice(i, 1); if (proj.bdHome === id) proj.bdHome = proj.stage.bds[0]; if (!proj.stage.bds.includes(proj.backdrop)) proj.backdrop = proj.bdHome; renderStagePane(); renderCostView(); dirty(); scheduleSave(); } : null)));
  } else {
    w.innerHTML = `<h3>Kostum ${esc(cur.name)}</h3><div class="tools"></div><div class="cgrid"></div>`;
    const t = w.querySelector('.tools');
    const add = document.createElement('button'); add.className = 'tbtn run'; add.innerHTML = '<svg><use href="#i-plus"/></svg>'; add.onclick = openCostumeLib; t.appendChild(add);
    const up = document.createElement('button'); up.className = 'tbtn'; up.innerHTML = '<svg><use href="#i-upload"/></svg>'; up.onclick = () => uploadImage(img => { if (!cur.costumes.includes(img.id)) cur.costumes.push(img.id); cur.home.costume = cur.live.costume = img.id; renderCostView(); renderSprites(); dirty(); scheduleSave(); }); t.appendChild(up);
    const g = w.querySelector('.cgrid');
    cur.costumes.forEach((id, i) => g.appendChild(mkCard('', KB.spriteUri(id), KB.spriteName(id), i + 1, id === cur.live.costume, () => { cur.home.costume = cur.live.costume = id; renderCostView(); renderSprites(); $('cImg').src = KB.spriteUri(id); dirty(); scheduleSave(); }, cur.costumes.length > 1 ? () => { cur.costumes.splice(i, 1); if (cur.live.costume === id) cur.home.costume = cur.live.costume = cur.costumes[0]; renderCostView(); renderSprites(); dirty(); scheduleSave(); } : null)));
  }
}
function renderSoundView() {
  const v = $('soundView'); v.innerHTML = '';
  const w = document.createElement('div'); w.className = 'libview'; v.appendChild(w);
  w.innerHTML = `<h3>Suara ${esc(cur.name)}</h3><div class="tools"></div><div class="cgrid"></div>`;
  const add = document.createElement('button'); add.className = 'tbtn run'; add.innerHTML = '<svg><use href="#i-plus"/></svg>'; add.onclick = openSoundLib; w.querySelector('.tools').appendChild(add);
  const g = w.querySelector('.cgrid');
  if (!cur.sounds.length) g.innerHTML = '<p class="hintline">Belum ada suara untuk ' + esc(cur.name) + '.</p>';
  cur.sounds.forEach((id, i) => {
    const s = KB.SND_BY_ID[id]; if (!s) return;
    const d = mkCard('snd', '', s.name, i + 1, false, () => KB.playSound(id, 100), () => { cur.sounds.splice(i, 1); renderSoundView(); scheduleSave(); });
    d.insertAdjacentHTML('afterbegin', '<div class="ic"><svg><use href="#i-note"/></svg></div>');
    const p = document.createElement('button'); p.className = 'play'; p.setAttribute('aria-label', 'Putar'); p.innerHTML = '<svg><use href="#i-play"/></svg>'; p.onclick = e => { e.stopPropagation(); KB.playSound(id, 100); }; d.appendChild(p);
    g.appendChild(d);
  });
}

/* ================= Ekstensi ================= */
function renderExts() {
  const g = $('extGrid'); g.innerHTML = '';
  KB.EXTS.forEach(e => {
    const on = proj.ext.includes(e.id), b = document.createElement('button'); b.className = 'ext' + (on ? ' on' : '');
    b.innerHTML = `<div class="ico" style="background:${e.c}"><svg viewBox="0 0 24 24"><path d="${e.icon}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div><b></b><span></span><i class="tg">${on ? 'Aktif ✓ (lepas)' : 'Tambahkan'}</i></div>`;
    b.querySelector('b').textContent = e.name; b.querySelector('span').textContent = e.d; b.onclick = () => toggleExt(e.id); g.appendChild(b);
  });
  KB.EXTS_SOON.forEach(e => {
    const b = document.createElement('div'); b.className = 'ext soon';
    b.innerHTML = `<div class="ico" style="background:${e.c}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="#fff" stroke-width="2"/><path d="M12 7v5l3 2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg></div><div><b></b><span></span><i class="tg">Segera hadir</i></div>`;
    b.querySelector('b').textContent = e.name; b.querySelector('span').textContent = e.d; g.appendChild(b);
  });
  $('robotDock').classList.toggle('on', proj.ext.includes('rb'));
}
function toggleExt(id) {
  const i = proj.ext.indexOf(id); const nm = KB.EXTS.find(e => e.id === id).name;
  if (i >= 0) proj.ext.splice(i, 1); else proj.ext.push(id);
  renderExts(); refreshToolbox(); scheduleSave(); toast(i >= 0 ? 'Ekstensi ' + nm + ' dilepas.' : 'Ekstensi ' + nm + ' ditambahkan ke palet.');
}
$('extBtn').onclick = () => { renderExts(); $('extModal').classList.add('on'); };
$('extClose').onclick = () => $('extModal').classList.remove('on'); $('extModal').onclick = e => { if (e.target === $('extModal')) $('extModal').classList.remove('on'); };

/* ================= Misi ================= */
const xmlAll = () => proj.sprites.concat([proj.stage]).map(s => s.xml).join('');
const MISSIONS = [
 { t: 'Halo, Dunia!', d: 'Buat sprite berbicara dengan blok “katakan”.', ok: () => stats.said > 0 },
 { t: 'Jalan-jalan', d: 'Gerakkan sprite lebih dari 150 langkah memakai blok “geser”.', ok: () => stats.moved >= 150 },
 { t: 'Persegi sempurna', d: 'Gambar persegi: pena turun, lalu ulangi geser dan putar.', ok: () => stats.lines >= 4 && xmlAll().includes('controls_repeat_ext') },
 { t: 'Robot ramah', d: 'Tanya nama pengguna lalu ubah wajah robot (ekstensi Robot).', ok: () => stats.face > 0 && stats.asked > 0 },
 { t: 'Detektif perasaan', d: 'Pakai blok AI perasaan di dalam blok “jika”.', ok: () => stats.sentiment > 0 && xmlAll().includes('controls_if') },
 { t: 'Kerja tim', d: 'Tambah sprite kedua dan buat keduanya saling kirim pesan.', ok: () => proj.sprites.length > 1 && stats.team > 0 },
 { t: 'Musisi cilik', d: 'Tambahkan ekstensi Musik lalu mainkan minimal 3 nada.', ok: () => stats.notes >= 3 },
 { t: 'Pemain game', d: 'Buat skor naik minimal 3 poin dengan ekstensi Skor.', ok: () => stats.score >= 3 }
];
let done = new Set(); try { JSON.parse(LS.get(KEY_MISSIONS) || '[]').forEach(i => done.add(i)); } catch (e) {}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#FF6B3D', '#FFC857', '#2FBF71', '#4C97FF', '#E64980', '#9966FF'];
  for (let i = 0; i < 46; i++) {
    const e = document.createElement('i'); e.className = 'cf'; e.style.left = Math.random() * 100 + 'vw'; e.style.background = cols[i % 6]; document.body.appendChild(e);
    e.animate([{ transform: 'translateY(0) rotate(0)', opacity: 1 }, { transform: `translate(${(Math.random() - .5) * 160}px,${innerHeight + 30}px) rotate(${Math.random() * 720}deg)`, opacity: .9 }], { duration: 1400 + Math.random() * 1200, delay: Math.random() * 300, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => e.remove();
  }
}
function evalMissions() {
  if (!proj) return; let ch = false, hint = false;
  /* proyek contoh yang belum diubah tidak dihitung: bintang harus didapat dari kode sendiri */
  MISSIONS.forEach((m, i) => { if (done.has(i) || !m.ok()) return; if (proj.pristine) { hint = true; return; } done.add(i); ch = true; toast('★ Misi selesai: ' + m.t); confetti(); });
  if (hint && !missionHint) { missionHint = true; toast('Ini masih kode contoh. Ubah atau tambah kodemu sendiri supaya misi dihitung ★'); }
  if (ch) LS.set(KEY_MISSIONS, JSON.stringify([...done]));
  $('mBadge').textContent = done.size + '/' + MISSIONS.length;
  if ($('mModal').classList.contains('on')) drawMissions();
}
function drawMissions() {
  $('mBar').style.width = (done.size / MISSIONS.length * 100) + '%';
  $('mSub').textContent = done.size === MISSIONS.length ? 'Semua misi selesai. Kamu keren sekali!' : 'Selesaikan tantangan, kumpulkan bintang.';
  const l = $('mList'); l.innerHTML = '';
  MISSIONS.forEach((m, i) => { const d = document.createElement('div'); d.className = 'mi' + (done.has(i) ? ' done' : ''); d.innerHTML = `<div class="n">${done.has(i) ? '<svg><use href="#i-check"/></svg>' : i + 1}</div><div><b></b><span></span></div>`; d.querySelector('b').textContent = m.t; d.querySelector('span').textContent = m.d; l.appendChild(d); });
}
$('missionBtn').onclick = () => { drawMissions(); $('mModal').classList.add('on'); };
$('mClose').onclick = () => $('mModal').classList.remove('on'); $('mModal').onclick = e => { if (e.target === $('mModal')) $('mModal').classList.remove('on'); };

/* ================= Contoh proyek ================= */
const nb = v => `<block type="math_number"><field name="NUM">${v}</field></block>`;
const tb = v => `<block type="text"><field name="TEXT">${v}</field></block>`;
const blk = (t, inner) => `<block type="${t}">${inner || ''}</block>`;
const val = (n, b) => `<value name="${n}">${b}</value>`;
const fld = (n, v) => `<field name="${n}">${v}</field>`;
const chain = (...a) => { let r = ''; for (let i = a.length - 1; i >= 0; i--) r = a[i].replace(/<\/block>$/, r ? `<next>${r}</next></block>` : '</block>'); return r; };
const X = top => `<xml><block type="${top[0]}" x="30" y="30">${top[1] || ''}<next>${top[2]}</next></block></xml>`;
const sentOf = () => '<block type="ai_sentiment">' + val('T', '<block type="sn_answer"></block>') + '</block>';
const cmp = (op, a, b) => `<block type="logic_compare">${fld('OP', op)}${val('A', a)}${val('B', b)}</block>`;
const rnd = (a, b) => `<block type="math_random_int">${val('FROM', nb(a))}${val('TO', nb(b))}</block>`;
const ifb = (cond, body) => `<block type="controls_if">${val('IF0', cond)}<statement name="DO0">${body}</statement></block>`;
const forever = body => `<block type="ct_forever"><statement name="DO">${body}</statement></block>`;
const EX = {
 blank: () => ({ name: 'Proyek baru', backdrop: 'putih', ext: ['pn'], sprites: [{ name: 'Blip', c: 'blip', x: 0, y: 0 }] }),
 square: () => ({ name: 'Menggambar persegi', backdrop: 'putih', ext: ['pn'], sprites: [{ name: 'Blip', c: 'blip', x: -60, y: 60, xml: X(['ev_start', '', chain(blk('pn_clear'), blk('pn_down'), blk('pn_color', fld('C', '#ff6b3d')), blk('pn_size', val('N', nb(4))),
   `<block type="controls_repeat_ext">${val('TIMES', nb(4))}<statement name="DO">${chain(blk('mo_move', val('N', nb(120))), blk('mo_turn_r', val('N', nb(90))))}</statement></block>`)]) }] }),
 robot: () => ({ name: 'Robot menyapa', backdrop: 'langit', ext: ['rb', 'sp'], sprites: [{ name: 'Blip', c: 'blip', x: 0, y: -40, xml: X(['ev_start', '', chain(blk('rb_led', fld('C', '#00cc66')), blk('rb_face', fld('F', 'smile')), blk('sn_ask', val('T', tb('Siapa namamu?'))),
   blk('lk_sayfor', val('T', `<block type="text_join"><mutation items="2"></mutation>${val('ADD0', tb('Halo, '))}${val('ADD1', '<block type="sn_answer"></block>')}</block>`) + val('S', nb(2))),
   blk('rb_beep', fld('N', '523.25') + val('S', nb(0.3))), blk('sp_speak', val('T', tb('Senang bertemu denganmu'))))]) }] }),
 mood: () => ({ name: 'Cek perasaan', backdrop: 'padang', ext: ['ai', 'rb'], sprites: [{ name: 'Blip', c: 'blip', x: 0, y: -40, xml: X(['ev_start', '', chain(blk('sn_ask', val('T', tb('Bagaimana harimu? (contoh: aku senang sekali)'))),
   `<block type="controls_if"><mutation elseif="1" else="1"></mutation>${val('IF0', cmp('EQ', sentOf(), tb('positif')))}<statement name="DO0">${chain(blk('rb_face', fld('F', 'smile')), blk('rb_led', fld('C', '#00cc66')), blk('lk_say', val('T', tb('Wah, ikut senang!'))))}</statement>${val('IF1', cmp('EQ', sentOf(), tb('negatif')))}<statement name="DO1">${chain(blk('rb_face', fld('F', 'sad')), blk('rb_led', fld('C', '#3366ff')), blk('lk_say', val('T', tb('Semangat ya, besok lebih baik.'))))}</statement><statement name="ELSE">${chain(blk('rb_face', fld('F', 'wow')), blk('lk_say', val('T', tb('Ceritakan lebih banyak dong!'))))}</statement></block>`)]) }] }),
 duet: () => ({ name: 'Dua sprite ngobrol', backdrop: 'langit', ext: ['pn'], sprites: [
   { name: 'Blip', c: 'blip', x: -120, y: -60, xml: X(['ev_start', '', chain(blk('lk_sayfor', val('T', tb('Halo Mimi!')) + val('S', nb(2))), blk('ct_send', val('T', tb('sapa'))), blk('mo_move', val('N', nb(60))))]) },
   { name: 'Mimi', c: 'mimi', x: 120, y: -60, xml: X(['ev_recv', fld('M', 'sapa'), chain(blk('lk_sayfor', val('T', tb('Halo Blip!')) + val('S', nb(2))), blk('mo_turn_r', val('N', nb(360))), blk('lk_size', val('N', nb(130))))]) }] }),
 game: () => ({ name: 'Game tangkap bintang', backdrop: 'angkasa', ext: ['sc'], sprites: [
   { name: 'Blip', c: 'roket', x: 0, y: -130, xml: '<xml>' + X(['ev_start', '', chain(blk('sc_hud', fld('V', '1')), blk('sc_set', val('N', nb(0))))]).replace('<xml>', '').replace('</xml>', '') +
     `<block type="ev_key" x="30" y="220">${fld('K', 'ArrowLeft')}<next>${blk('mo_cx', val('N', nb(-24)))}</next></block><block type="ev_key" x="30" y="320">${fld('K', 'ArrowRight')}<next>${blk('mo_cx', val('N', nb(24)))}</next></block></xml>` },
   { name: 'Bintang', c: 'bintang', x: 0, y: 150, size: 70, sounds: ['koin'], xml: X(['ev_start', '', forever(chain(blk('mo_cy', val('N', nb(-6))),
     ifb('<block type="sn_touch">' + fld('W', 'Blip') + '</block>', chain(blk('sc_add', val('N', nb(1))), blk('sd_start', fld('S', 'koin')), blk('mo_goto', val('X', rnd(-200, 200)) + val('Y', nb(170))))),
     ifb(cmp('LT', '<block type="mo_y"></block>', nb(-170)), blk('mo_goto', val('X', rnd(-200, 200)) + val('Y', nb(170))))))]) }] }),
 musik: () => ({ name: 'Nyanyi nada', backdrop: 'malam', ext: ['mu'], sprites: [{ name: 'Blip', c: 'blip', x: 0, y: -40, xml: X(['ev_start', '', chain(blk('mu_instr', fld('I', 'triangle')), blk('lk_say', val('T', tb('♪ do re mi ♪'))),
   ...[60, 62, 64, 65, 67, 65, 64, 62, 60].map(n => blk('mu_note', val('N', nb(n)) + val('B', nb(0.5)))), blk('lk_say', val('T', tb('Selesai!'))))]) }] }),
 chat: () => ({ name: 'Chatbot sederhana', backdrop: 'kamar', ext: ['ai'], sprites: [{ name: 'Blip', c: 'blip', x: 0, y: -20, xml: X(['ev_start', '', forever(chain(blk('sn_ask', val('T', tb('Ngobrol yuk! Tulis sesuatu:'))), blk('lk_sayfor', val('T', '<block type="ai_reply">' + val('T', '<block type="sn_answer"></block>') + '</block>') + val('S', nb(3)))))]) }] })
};
function loadExample(k) { loadDef(Object.assign(EX[k](), { pristine: true })); setTab('code'); toast('Proyek dimuat. Tekan Jalankan!'); }

/* ================= Menu Berkas ================= */
$('fileBtn').onclick = e => { e.stopPropagation(); const d = $('fileDD'); d.classList.toggle('on'); $('fileBtn').setAttribute('aria-expanded', d.classList.contains('on')); };
$('fileDD').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; $('fileDD').classList.remove('on');
  if (b.dataset.ex) return loadExample(b.dataset.ex);
  if (b.dataset.act === 'export') openText('Salin proyek', 'Salin teks ini dan simpan di tempat aman. Tempel lagi lewat Berkas → Impor proyek.', serialize(), false);
  if (b.dataset.act === 'import') openText('Impor proyek', 'Tempel teks proyek yang tadi disalin, lalu tekan Impor.', '', true);
  if (b.dataset.act === 'js') { let js = window.__lastJs; if (!js) { try { const sc = compile(); js = sc.map(s => `// ${s.sp.name}\n` + s.code).join('\n'); } catch (err) { js = '// belum ada kode'; } } openText('Kode JavaScript', 'Kode ini dihasilkan otomatis dari blokmu.', js || '// belum ada kode', false); }
};
function openText(title, sub, text, canImport) {
  $('txtTitle').textContent = title; $('txtSub').textContent = sub; $('txtArea').value = text; $('txtArea').readOnly = !canImport; $('txtOk').style.display = canImport ? '' : 'none'; $('txtModal').classList.add('on');
}
$('txtClose').onclick = () => $('txtModal').classList.remove('on'); $('txtModal').onclick = e => { if (e.target === $('txtModal')) $('txtModal').classList.remove('on'); };
$('txtCopy').onclick = () => { const a = $('txtArea'); a.select(); try { navigator.clipboard.writeText(a.value).then(() => toast('Tersalin.'), () => toast('Tekan Ctrl+C untuk menyalin.')); } catch (e) { toast('Tekan Ctrl+C untuk menyalin.'); } };
$('txtOk').onclick = () => { try { loadDef(JSON.parse($('txtArea').value)); setTab('code'); $('txtModal').classList.remove('on'); toast('Proyek diimpor.'); } catch (e) { toast('Teks proyek tidak valid.'); } };

/* ================= UI umum ================= */
function setView(v) { document.body.dataset.view = v; if (v === 'code') setTimeout(() => Blockly.svgResize(ws), 30); }
document.querySelectorAll('.bnav button').forEach(b => { b.onclick = () => setView(b.dataset.v); });
let tt; function toast(m, undo) {
  const t = $('toast'); t.textContent = m;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Urungkan'; b.onclick = () => { undo(); t.classList.remove('on'); }; t.appendChild(b); }
  t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), undo ? 5000 : 3200);
}
$('sizeBtn').onclick = () => { const r = $('rightPane'); r.classList.toggle('small'); $('sizeBtn').innerHTML = `<svg><use href="#i-${r.classList.contains('small') ? 'normal' : 'small'}"/></svg>`; };
$('presentBtn').onclick = () => document.body.classList.toggle('present');

/* ================= Panduan awal ================= */
const STEPS = [
 { sel: '.blocklyToolbox', view: 'code', t: 'Palet blok', p: 'Semua blok ada di sini, dikelompokkan per warna. Mulai dari Peristiwa, lalu coba Gerak dan Tampilan.' },
 { sel: '#extBtn', view: 'code', t: 'Tambah ekstensi', p: 'Butuh fitur lain? Tambahkan Musik, AI Teks, Robot Virtual, Skor, Fisika, dan lainnya dari sini.' },
 { sel: '#codeView', view: 'code', t: 'Area kode', p: 'Seret blok ke sini lalu tempelkan satu per satu di bawah blok kuning. Tiap sprite punya kodenya sendiri.' },
 { sel: '#flagBtn', view: 'stage', t: 'Tombol Jalankan', p: 'Tekan untuk melihat hasilnya. Blok yang sedang bekerja akan menyala.' },
 { sel: '#stageWrap', view: 'stage', t: 'Panggung', p: 'Di sinilah sprite beraksi. Saat belum jalan, kamu bisa menyeret sprite untuk mengatur posisi awalnya.' },
 { sel: '#spritePane', view: 'stage', t: 'Daftar sprite', p: 'Tombol + membuka pustaka sprite berdasarkan genre: hewan, fantasi, makanan, dan banyak lagi.' },
 { sel: '#stagePane', view: 'stage', t: 'Panggung & latar', p: 'Pilih Panggung untuk memberinya kode dan mengganti latar dari pustaka.' }
];
let step = -1;
function showStep(i) {
  const spot = $('spot'), tip = $('tip');
  if (i >= STEPS.length) { step = -1; spot.style.display = 'none'; tip.style.display = 'none'; LS.set(KEY_SEEN, '1'); setView('code'); return; }
  step = i; const s = STEPS[i]; if (innerWidth <= 900) setView(s.view);
  setTimeout(() => {
    let el = document.querySelector(s.sel); if (innerWidth <= 900 && s.sel === '#flagBtn') el = document.querySelector('.mobile-run');
    if (!el || !el.offsetParent) { showStep(i + 1); return; }
    const r = el.getBoundingClientRect();
    Object.assign(spot.style, { display: 'block', left: (r.left - 6) + 'px', top: (r.top - 6) + 'px', width: (r.width + 12) + 'px', height: (r.height + 12) + 'px' });
    $('tipT').textContent = s.t; $('tipP').textContent = s.p; $('tipN').textContent = (i + 1) + ' / ' + STEPS.length; $('tipNext').textContent = i === STEPS.length - 1 ? 'Selesai' : 'Lanjut';
    tip.style.display = 'block'; const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = r.right + 16, y = r.top + 10; if (x + tw > innerWidth - 10) { x = Math.max(10, r.left + 12); y = r.bottom + 14; }
    if (y + th > innerHeight - 10) y = Math.max(10, innerHeight - th - 12); if (x + tw > innerWidth - 10) x = innerWidth - tw - 10;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }, innerWidth <= 900 ? 80 : 0);
}
$('tipNext').onclick = () => showStep(step + 1); $('tipSkip').onclick = () => showStep(99); $('helpBtn').onclick = () => showStep(0);

/* ================= Mulai ================= */
applyTheme();
let first = true;
try { const s = LS.get(KEY_STORE); if (s) { loadDef(JSON.parse(s)); first = false; } } catch (e) { console.error('Proyek tersimpan rusak, memuat contoh.', e); }
if (first) loadDef(Object.assign(EX.square(), { pristine: true }));
status(); evalMissions(); setTab('code');
setTimeout(() => { hookCats(); if (!LS.get(KEY_SEEN) && first) showStep(0); }, 300);
KB.__test = { loadExample, get proj() { return proj; }, get score() { return score; }, get done() { return [...done]; }, run, stopAll, serialize };
})(KB);
