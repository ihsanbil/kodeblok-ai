/* Sounds tab, like Scratch 3: the target's sounds as tiles, and an editor for the chosen one (wave, play, effects,
   cut a part), plus recording from the microphone and uploading a sound file (ADR-0018). */
import { customSnd, isOwnSound, previewSamples, setOwnSound, SOUNDS, sndName, soundSamples } from '../assets/sounds';
import {
  applyEffect,
  cap,
  deletePart,
  EFFECTS,
  keepPart,
  MAX_SEC,
  peaks,
  RATE,
  resample,
  secs,
  type Effect,
  type Range
} from '../assets/soundfx';
import { $, $in, bindModal, toast } from './dom';
import { t as tr } from '../i18n';
import { cur, project } from '../app/state';
import type { Target } from '../runtime/model';
import { scheduleSave } from '../app/project';
import { openSoundLib } from './library';
import { closeFabs, registerFab } from './fab';
import { refreshPalette } from '../editor/workspace';

const SND_FAB = { fab: 'sndFab', menu: 'sndMenu', btn: 'sndAdd' };
const newId = () => 'u' + Date.now().toString(36) + Math.floor(Math.random() * 36 * 36).toString(36);

/** which sound the editor shows, per target (by its place in the list, like Scratch) */
const chosen = new WeakMap<Target, number>();
/** the sound in the editor: its samples, the part chosen on the wave, and the undo steps */
let ed: {
  t: Target;
  id: string;
  s: Float32Array;
  sel: Range | null;
  undo: Float32Array[];
  redo: Float32Array[];
} | null = null;
let stopPlay: (() => void) | null = null;
let playStart = 0;
let playLen = 0;
let playFrom = 0;
let anim = 0;
/** tiles' small waves, so a list of sounds draws once */
const thumbs = new Map<string, number[]>();

const changed = () => {
  scheduleSave();
  refreshPalette();
};

/* ---------- tiles ---------- */
/** quiet sounds are drawn bigger, so their shape can be seen (at most 4 times, never past the edge) */
const fit = (pk: number[]) => Math.min(4, 0.95 / Math.max(0.05, ...pk));
function miniWave(c: HTMLCanvasElement, p: number[] | undefined) {
  const w = (c.width = 112),
    h = (c.height = 64),
    g = c.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, w, h);
  g.fillStyle = getComputedStyle(c).color || '#9966FF';
  const bars = p ?? [],
    k = fit(bars);
  const bw = w / Math.max(1, bars.length);
  bars.forEach((v, i) => {
    const bh = Math.max(2, v * k * (h - 6));
    g.fillRect(i * bw + 0.5, (h - bh) / 2, Math.max(1, bw - 1.5), bh);
  });
}

export function renderSoundView(): void {
  const t = cur(),
    list = t.sounds,
    tiles = $('sTiles');
  tiles.replaceChildren();
  tiles.setAttribute('aria-label', tr('Sounds of {name}', { name: t.name }));
  const empty = !list.length;
  $('sEdit').hidden = empty;
  $('sEmpty').hidden = !empty;
  if (empty) {
    $('sEmptyText').textContent = tr('{name} has no sounds yet.', { name: t.name });
    stopPreview();
    ed = null;
    return;
  }
  const at = Math.min(chosen.get(t) ?? 0, list.length - 1);
  chosen.set(t, at);
  list.forEach((id, i) => {
    const d = document.createElement('div');
    d.className = 'ctile stile2';
    d.setAttribute('role', 'listitem');
    const b = document.createElement('button');
    b.className = 'csel';
    b.setAttribute('aria-pressed', String(i === at));
    b.innerHTML = `<span class="no">${i + 1}</span><span class="th"><canvas class="mw"></canvas></span><span class="nm"></span><span class="ln"></span>`;
    (b.querySelector('.nm') as HTMLElement).textContent = sndName(id);
    b.onclick = () => {
      chosen.set(t, i);
      renderSoundView();
    };
    d.appendChild(b);
    const c = b.querySelector('canvas') as HTMLCanvasElement;
    const p = thumbs.get(id + (customSnd[id]?.uri.length ?? ''));
    miniWave(c, p);
    if (!p)
      void soundSamples(id).then((s) => {
        if (!s) return;
        const pk = peaks(s, 22);
        thumbs.set(id + (customSnd[id]?.uri.length ?? ''), pk);
        miniWave(c, pk);
        (b.querySelector('.ln') as HTMLElement).textContent = secs(s.length);
      });
    else void soundSamples(id).then((s) => s && ((b.querySelector('.ln') as HTMLElement).textContent = secs(s.length)));
    if (i === at) {
      const r = document.createElement('button');
      r.className = 'rm';
      r.setAttribute('aria-label', tr('Delete {name}', { name: sndName(id) }));
      r.innerHTML = '<svg><use href="#i-x"/></svg>';
      r.onclick = () => removeSound(t, i);
      d.appendChild(r);
      const cp = document.createElement('button');
      cp.className = 'dup';
      cp.setAttribute('aria-label', tr('Duplicate {name}', { name: sndName(id) }));
      cp.innerHTML = '<svg><use href="#i-copy"/></svg>';
      cp.onclick = () => void duplicate(t, i);
      d.appendChild(cp);
    }
    tiles.appendChild(d);
  });
  const id = list[at] as string;
  if (ed?.t !== t || ed.id !== id) void openEditor(t, id);
  else drawEditor();
}

function removeSound(t: Target, i: number) {
  const [gone] = t.sounds.splice(i, 1);
  if (gone === undefined) return;
  chosen.set(t, Math.max(0, i - 1));
  ed = null;
  stopPreview();
  renderSoundView();
  changed();
  toast(tr('{name} deleted.', { name: sndName(gone) }), () => {
    t.sounds.splice(i, 0, gone);
    chosen.set(t, i);
    renderSoundView();
    changed();
  });
}
async function duplicate(t: Target, i: number) {
  const id = t.sounds[i];
  if (!id) return;
  const s = await soundSamples(id);
  if (!s) return;
  const nid = newId();
  setOwnSound(nid, nextName(t, sndName(id)), s);
  t.sounds.splice(i + 1, 0, nid);
  chosen.set(t, i + 1);
  renderSoundView();
  changed();
}
/** "Pop2", "Pop3", … like Scratch when a name is taken */
function nextName(t: Target, base: string): string {
  const names = new Set(t.sounds.map(sndName));
  const root = base.replace(/\d+$/, '').slice(0, 17) || tr('Sound');
  if (!names.has(base)) return base.slice(0, 20);
  let n = 2;
  while (names.has(root + n)) n++;
  return root + n;
}
/** put a new sound into the target's list and show it in the editor */
export function addOwnSound(t: Target, name: string, s: Float32Array): void {
  const id = newId();
  setOwnSound(id, nextName(t, name), cap(s));
  t.sounds.push(id);
  chosen.set(t, t.sounds.length - 1);
  renderSoundView();
  changed();
  toast(tr('{name} added.', { name: sndName(id) }));
}
/** a built-in sound from the library; shown in the editor right away */
export function addBuiltinSound(t: Target, id: string): boolean {
  const at = t.sounds.indexOf(id);
  if (at >= 0) {
    chosen.set(t, at);
    return false;
  }
  t.sounds.push(id);
  chosen.set(t, t.sounds.length - 1);
  changed();
  return true;
}

/* ---------- editor ---------- */
async function openEditor(t: Target, id: string) {
  stopPreview();
  ed = { t, id, s: new Float32Array(0), sel: null, undo: [], redo: [] };
  $in('sndName').value = sndName(id);
  drawEditor();
  const s = await soundSamples(id);
  if (!ed || ed.t !== t || ed.id !== id) return;
  ed.s = s ?? new Float32Array(0);
  drawEditor();
}

/** the editor changes a sound: a built-in sound (or one also used elsewhere) becomes this target's own copy first */
function commit(next: Float32Array) {
  const e = ed;
  if (!e) return;
  e.undo.push(e.s);
  if (e.undo.length > 30) e.undo.shift();
  e.redo = [];
  keep(e, next);
}
function keep(e: NonNullable<typeof ed>, next: Float32Array) {
  const p = project(),
    usedElsewhere = [p.stage as Target, ...p.sprites].some((o) => o !== e.t && o.sounds.includes(e.id));
  if (!isOwnSound(e.id) || usedElsewhere) {
    const nid = newId(),
      i = e.t.sounds.indexOf(e.id);
    setOwnSound(nid, sndName(e.id), next);
    if (i >= 0) e.t.sounds[i] = nid;
    e.id = nid;
  } else setOwnSound(e.id, customSnd[e.id]?.name ?? sndName(e.id), next);
  e.s = next;
  e.sel = null;
  renderSoundView();
  changed();
}

function waveBox() {
  const c = $<HTMLCanvasElement>('sWaveC'),
    r = c.getBoundingClientRect(),
    dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.max(10, Math.round(r.width)),
    h = Math.max(10, Math.round(r.height));
  if (c.width !== w * dpr || c.height !== h * dpr) {
    c.width = w * dpr;
    c.height = h * dpr;
  }
  return { c, w, h, dpr };
}
function drawEditor() {
  const e = ed;
  $<HTMLButtonElement>('sUndo').disabled = !e?.undo.length;
  $<HTMLButtonElement>('sRedo').disabled = !e?.redo.length;
  $('sPartBtns').hidden = !e?.sel;
  $('sLen').textContent = e ? secs(e.s.length) + ' ' + tr('seconds') : '';
  const { c, w, h, dpr } = waveBox(),
    g = c.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const css = getComputedStyle(c);
  if (!e?.s.length) return;
  const s = e.s,
    n = s.length;
  if (e.sel) {
    const [a, b] = e.sel;
    g.fillStyle = css.getPropertyValue('--selw').trim() || 'rgba(76,151,255,.22)';
    g.fillRect((Math.min(a, b) / n) * w, 0, (Math.abs(b - a) / n) * w, h);
  }
  /* the wave: the loudest sample of each column, mirrored above and below the middle line */
  const cols = Math.min(w, 600),
    raw = peaks(s, cols),
    k = fit(raw),
    pk = raw.map((v) => v * k),
    mid = h / 2;
  g.fillStyle = css.color || '#9966FF';
  g.beginPath();
  g.moveTo(0, mid);
  pk.forEach((v, i) => g.lineTo((i / cols) * w, mid - v * (mid - 6)));
  g.lineTo(w, mid);
  for (let i = cols - 1; i >= 0; i--) g.lineTo((i / cols) * w, mid + (pk[i] ?? 0) * (mid - 6));
  g.closePath();
  g.fill();
  g.fillRect(0, mid - 0.5, w, 1);
  if (stopPlay && playLen) {
    const k = Math.min(1, (performance.now() - playStart) / playLen);
    const x = ((playFrom + k * (playPart()[1] - playFrom)) / n) * w;
    g.fillStyle = css.getPropertyValue('--playw').trim() || '#FF6680';
    g.fillRect(x - 1, 0, 2, h);
  }
}
const playPart = (): Range => {
  const e = ed;
  if (!e) return [0, 0];
  return e.sel ? [Math.min(...e.sel), Math.max(...e.sel)] : [0, e.s.length];
};
function stopPreview() {
  stopPlay?.();
  stopPlay = null;
  cancelAnimationFrame(anim);
  const b = document.getElementById('sPlay');
  if (b) {
    b.innerHTML = '<svg><use href="#i-play"/></svg>';
    b.setAttribute('aria-label', tr('Play'));
  }
}
function play() {
  const e = ed;
  if (!e?.s.length) return;
  if (stopPlay) return void (stopPreview(), drawEditor());
  const [a, b] = playPart(),
    part = e.s.subarray(a, b);
  playFrom = a;
  playLen = (part.length / RATE) * 1000;
  playStart = performance.now();
  stopPlay = previewSamples(part, () => {
    stopPlay = null;
    stopPreview();
    drawEditor();
  });
  const btn = $('sPlay');
  btn.innerHTML = '<svg><use href="#i-stop"/></svg>';
  btn.setAttribute('aria-label', tr('Stop'));
  const tick = () => {
    drawEditor();
    if (stopPlay) anim = requestAnimationFrame(tick);
  };
  tick();
}

function bindWave() {
  const c = $<HTMLCanvasElement>('sWaveC');
  let from = -1;
  const at = (ev: PointerEvent) => {
    const r = c.getBoundingClientRect();
    return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (ed?.s.length ?? 0);
  };
  c.onpointerdown = (ev) => {
    if (!ed?.s.length) return;
    c.setPointerCapture(ev.pointerId);
    from = at(ev);
    stopPreview();
    ed.sel = null;
    drawEditor();
  };
  c.onpointermove = (ev) => {
    if (from < 0 || !ed) return;
    const to = at(ev);
    ed.sel = Math.abs(to - from) > ed.s.length / 200 ? [from, to] : null;
    drawEditor();
  };
  const end = () => {
    from = -1;
  };
  c.onpointerup = c.onpointercancel = end;
}

/* ---------- recording ---------- */
let rec: {
  stream: MediaStream;
  mr: MediaRecorder;
  chunks: Blob[];
  ctx: AudioContext;
  an: AnalyserNode;
  t0: number;
  levels: number[];
} | null = null;
let recorded: Float32Array | null = null;
let recTimer = 0;

/** samples from an audio file (any format the browser can read), mono at RATE */
async function decodeFile(buf: ArrayBuffer): Promise<Float32Array | null> {
  const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = W.AudioContext ?? W.webkitAudioContext;
  if (!Ctor) return null;
  const a = new Ctor();
  try {
    const b = await a.decodeAudioData(buf.slice(0));
    const n = b.length,
      out = new Float32Array(n);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) out[i] = (out[i] ?? 0) + (d[i] ?? 0) / b.numberOfChannels;
    }
    return resample(out, b.sampleRate / RATE);
  } catch {
    return null;
  } finally {
    void a.close();
  }
}

function recDraw() {
  const c = $<HTMLCanvasElement>('recWave'),
    r = c.getBoundingClientRect(),
    dpr = Math.min(2, devicePixelRatio || 1);
  c.width = Math.max(10, r.width * dpr);
  c.height = Math.max(10, r.height * dpr);
  const g = c.getContext('2d');
  if (!g) return;
  const w = c.width,
    h = c.height,
    mid = h / 2;
  g.clearRect(0, 0, w, h);
  g.fillStyle = getComputedStyle(c).color || '#9966FF';
  const bars = recorded ? peaks(recorded, 80) : (rec?.levels ?? []).slice(-80);
  const bw = w / 80;
  bars.forEach((v, i) => {
    const bh = Math.max(2 * dpr, v * (h - 8 * dpr));
    g.fillRect(i * bw, mid - bh / 2, Math.max(1, bw - 2 * dpr), bh);
  });
}
function recUi(state: 'ready' | 'rec' | 'done') {
  const go = $('recGo');
  go.classList.toggle('on', state === 'rec');
  go.hidden = state === 'done';
  go.setAttribute('aria-label', tr(state === 'rec' ? 'Stop recording' : 'Start recording'));
  $('recPlay').hidden = state !== 'done';
  $('recAct').hidden = state !== 'done';
  $('recSub').textContent =
    state === 'done'
      ? tr('Listen to it, then save it or record again.')
      : state === 'rec'
        ? tr('Recording… Press the button again to stop.')
        : tr('Press the red button and speak. Press it again to stop (at most {n} seconds).', { n: MAX_SEC });
}
function endRec() {
  clearInterval(recTimer);
  const r = rec;
  rec = null;
  if (!r) return;
  r.stream.getTracks().forEach((x) => x.stop());
  void r.ctx.close();
}
async function startRec() {
  recorded = null;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    toast(tr("This browser can't record sound. Try Chrome, or upload a sound file instead."));
    return;
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    toast(tr('The microphone is not allowed. Allow it in the browser, then try again.'));
    return;
  }
  const ctx = new AudioContext(),
    an = ctx.createAnalyser();
  an.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(an);
  const mr = new MediaRecorder(stream),
    chunks: Blob[] = [];
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec = { stream, mr, chunks, ctx, an, t0: performance.now(), levels: [] };
  const buf = new Float32Array(an.fftSize);
  recTimer = window.setInterval(() => {
    const r = rec;
    if (!r) return;
    r.an.getFloatTimeDomainData(buf);
    let m = 0;
    for (const x of buf) m = Math.max(m, Math.abs(x));
    r.levels.push(Math.min(1, m * 1.4));
    const sec = (performance.now() - r.t0) / 1000;
    $('recTime').textContent = sec.toFixed(1);
    recDraw();
    if (sec >= MAX_SEC) void stopRec();
  }, 80);
  mr.start();
  recUi('rec');
}
async function stopRec() {
  const r = rec;
  if (!r) return;
  const done = new Promise<void>((ok) => (r.mr.onstop = () => ok()));
  r.mr.stop();
  await done;
  const blob = new Blob(r.chunks, { type: r.mr.mimeType });
  endRec();
  const s = await decodeFile(await blob.arrayBuffer());
  if (!s?.length) {
    toast(tr('The recording could not be read. Try again.'));
    recUi('ready');
    return;
  }
  recorded = trimSilence(cap(s));
  $('recTime').textContent = secs(recorded.length);
  recDraw();
  recUi('done');
}
/** cut the quiet start and end of a recording (as Scratch does), keeping a little room */
function trimSilence(s: Float32Array): Float32Array {
  const q = 0.02,
    pad = Math.round(RATE * 0.05);
  let a = 0,
    b = s.length;
  while (a < b && Math.abs(s[a] ?? 0) < q) a++;
  while (b > a && Math.abs(s[b - 1] ?? 0) < q) b--;
  if (b - a < RATE * 0.05) return s;
  return s.slice(Math.max(0, a - pad), Math.min(s.length, b + pad));
}
let closeRec: () => void = () => {};
export function openRecorder(): void {
  recorded = null;
  $('recTime').textContent = '0.0';
  recUi('ready');
  $('recModal').classList.add('on');
  requestAnimationFrame(recDraw);
}

/* ---------- upload ---------- */
export function uploadSound(): void {
  const f = $in('sndUp');
  f.value = '';
  f.onchange = async () => {
    const file = f.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return toast(tr('The file is too big (max 20 MB).'));
    const s = await decodeFile(await file.arrayBuffer());
    if (!s?.length) return toast(tr("This sound file can't be read. Try a .wav or .mp3 file."));
    if (s.length > RATE * MAX_SEC) toast(tr('Only the first {n} seconds were kept.', { n: MAX_SEC }));
    addOwnSound(cur(), (file.name || tr('Sound')).replace(/\.[^.]+$/, '').slice(0, 20), s);
  };
  f.click();
}

function pick(f: string) {
  closeFabs();
  const t = cur();
  if (f === 'pick') openSoundLib();
  else if (f === 'record') openRecorder();
  else if (f === 'upload') uploadSound();
  else if (f === 'surprise') {
    const pool = SOUNDS.filter((s) => !t.sounds.includes(s.id)),
      s = pool[Math.floor(Math.random() * pool.length)] ?? SOUNDS[0];
    if (s) {
      addBuiltinSound(t, s.id);
      renderSoundView();
      toast(tr('{name} added.', { name: sndName(s.id) }));
    }
  }
}

export function initSoundTab(): void {
  registerFab(SND_FAB, pick);
  $('sEmpty').onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button[data-f]');
    if (b?.dataset.f) pick(b.dataset.f);
  };
  bindWave();
  $('sPlay').onclick = play;
  $('sUndo').onclick = () => {
    const e = ed,
      prev = e?.undo.pop();
    if (!e || !prev) return;
    e.redo.push(e.s);
    keep(e, prev);
  };
  $('sRedo').onclick = () => {
    const e = ed,
      next = e?.redo.pop();
    if (!e || !next) return;
    e.undo.push(e.s);
    keep(e, next);
  };
  $('sCut').onclick = () => ed?.sel && commit(deletePart(ed.s, ed.sel));
  $('sKeep').onclick = () => ed?.sel && commit(keepPart(ed.s, ed.sel));
  $('sFx').onclick = (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>('button[data-fx]'),
      fx = b?.dataset.fx as Effect | undefined;
    if (!fx || !EFFECTS.includes(fx) || !ed?.s.length) return;
    stopPreview();
    commit(applyEffect(ed.s, fx, ed.sel));
    play();
  };
  const nm = $in('sndName');
  nm.onchange = () => {
    const e = ed,
      v = nm.value.trim().slice(0, 20);
    if (!e) return;
    if (!v) return void (nm.value = sndName(e.id));
    if (v === sndName(e.id)) return;
    /* a built-in sound gets its own copy with the new name, so the library keeps its name */
    if (!isOwnSound(e.id)) keep(e, e.s);
    const c = customSnd[e.id];
    if (c) customSnd[e.id] = { ...c, name: nextName(e.t, v) };
    renderSoundView();
    changed();
  };
  closeRec = bindModal('recModal', 'recClose', () => {
    endRec();
    recorded = null;
  });
  $('recGo').onclick = () => void (rec ? stopRec() : startRec());
  $('recAgain').onclick = () => {
    recorded = null;
    $('recTime').textContent = '0.0';
    recDraw();
    void startRec();
  };
  let stopR: (() => void) | null = null;
  $('recPlay').onclick = () => {
    if (stopR) return void (stopR(), (stopR = null));
    if (recorded) stopR = previewSamples(recorded, () => (stopR = null));
  };
  $('recSave').onclick = () => {
    const s = recorded;
    stopR?.();
    if (!s) return;
    closeRec();
    addOwnSound(cur(), tr('Recording'), s);
  };
  addEventListener('resize', () => ed && drawEditor());
}
