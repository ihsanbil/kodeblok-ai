/* Code / Costumes (or Backdrops) / Sounds tabs in the editor area. */
import { BACKDROPS, bdName, bdThumb } from '../assets/backdrops';
import { custom, SPRITES, spriteName, spriteUri } from '../assets/sprites';
import { playSound, SND_BY_ID, sndName } from '../assets/sounds';
import { dirty } from '../runtime/stage';
import { resize } from '../editor/workspace';
import { $, $in, esc, icon, shownName, toast } from './dom';
import { t as tr } from '../i18n';
import { app, cur, project, type Tab } from '../app/state';
import type { Target } from '../runtime/model';
import { scheduleSave } from '../app/project';
import { openBdLib, openCostumeLib, openSoundLib, uploadImage, useBackdrop, useCostume } from './library';
import { registerFab } from './fab';
import { BACKDROP_SIZE, BLANK_PNG, COSTUME_SIZE, initPaint, layoutPaint, openPaint, paintPng } from './paint';
import { setView } from './controls';
import { renderSprites, renderStagePane } from './panels';

export function setTab(t: Tab): void {
  app.tab = t;
  document
    .querySelectorAll<HTMLElement>('.etabs [role=tab]')
    .forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $('codeView').classList.toggle('on', t === 'code');
  $('costView').classList.toggle('on', t === 'cost');
  $('soundView').classList.toggle('on', t === 'sound');
  if (t === 'cost') renderCostView();
  if (t === 'sound') renderSoundView();
  if (t === 'code') setTimeout(resize, 20);
}

function card(
  cls: string,
  src: string,
  name: string,
  no: number,
  pressed: boolean,
  onSel: () => void,
  onRm: (() => void) | null
) {
  const d = document.createElement('div');
  d.className = 'card ' + cls;
  d.tabIndex = 0;
  d.setAttribute('role', 'button');
  d.setAttribute('aria-pressed', String(pressed));
  d.innerHTML = (src ? `<img alt="" src="${esc(src)}">` : '') + `<span class="no">${no}</span><span class="nm"></span>`;
  (d.querySelector('.nm') as HTMLElement).textContent = name;
  d.onclick = onSel;
  d.onkeydown = (e) => {
    if (e.key === 'Enter') onSel();
  };
  if (onRm) {
    const r = document.createElement('button');
    r.className = 'rm';
    r.setAttribute('aria-label', tr('Delete'));
    r.innerHTML = icon('x');
    r.onclick = (e) => {
      e.stopPropagation();
      onRm();
    };
    d.appendChild(r);
  }
  return d;
}
function view(id: string, title: string) {
  const v = $(id);
  v.replaceChildren();
  const w = document.createElement('div');
  w.className = 'libview';
  w.innerHTML = '<h3></h3><div class="tools"></div><div class="cgrid"></div>';
  (w.querySelector('h3') as HTMLElement).textContent = title;
  v.appendChild(w);
  return { tools: w.querySelector('.tools') as HTMLElement, grid: w.querySelector('.cgrid') as HTMLElement };
}
function toolBtn(cls: string, ic: string, label: string, onClick: () => void) {
  const b = document.createElement('button');
  b.className = cls;
  b.innerHTML = icon(ic);
  b.setAttribute('aria-label', label);
  b.onclick = onClick;
  return b;
}
const changed = () => {
  dirty();
  scheduleSave();
};

/* ---------- Costumes / Backdrops tab: tiles on the left, the paint editor (or the backdrop) beside them ---------- */
const COST_FAB = { fab: 'costFab', menu: 'costMenu', btn: 'costAdd' };
/** which picture the paint editor shows now, so re-rendering the tiles keeps its undo history */
let painting: { t: Target; id: string } | null = null;

function tile(no: number, src: string, name: string, on: boolean, onSel: () => void, onRm: (() => void) | null) {
  const d = document.createElement('div');
  d.className = 'ctile';
  d.setAttribute('role', 'listitem');
  const b = document.createElement('button');
  b.className = 'csel';
  b.setAttribute('aria-pressed', String(on));
  b.innerHTML = `<span class="no">${no}</span><span class="th"><img alt="" src="${esc(src)}"></span><span class="nm"></span>`;
  (b.querySelector('.nm') as HTMLElement).textContent = name;
  b.onclick = onSel;
  d.appendChild(b);
  if (onRm) {
    const r = document.createElement('button');
    r.className = 'rm';
    r.setAttribute('aria-label', tr('Delete {name}', { name }));
    r.innerHTML = icon('x');
    r.onclick = onRm;
    d.appendChild(r);
  }
  return d;
}

function costMenu(items: [string, string, string][]) {
  $('costMenu').innerHTML = items
    .map(
      ([f, ic, label]) =>
        `<button data-f="${f}" aria-label="${esc(label)}">${icon(ic)}<span>${esc(label)}</span></button>`
    )
    .join('');
}

const newId = () => 'u' + Date.now().toString(36) + Math.floor(Math.random() * 36 * 36).toString(36);
const shortName = (n: string, stage: boolean) => n.slice(0, 14) || tr(stage ? 'Backdrop' : 'Costume');
/** the pictures a target can wear: costumes for sprites, backdrops for the stage */
const picsOf = (t: Target) => (t.isStage ? project().stage.bds : t.costumes);
const picName = (t: Target, id: string) => (t.isStage ? bdName(id) : spriteName(id));
const picUri = (t: Target, id: string, full = false) => (t.isStage ? bdThumb(id, full) : spriteUri(id));
/** the picture the target shows now */
const shownPic = (t: Target) => (t.isStage ? project().backdrop : t.live.costume);

/** a new, empty picture to paint on; returns its id */
export function newPainting(name: string): string {
  const id = newId();
  custom[id] = { name: name.slice(0, 14), uri: BLANK_PNG };
  return id;
}

/** keep a drawing: built-in pictures and pictures used elsewhere are copied first, so they stay as they were */
function savePic(t: Target, i: number, uri: string, name?: string) {
  const p = project(),
    list = picsOf(t);
  let id = list[i];
  if (id === undefined) return;
  const used = (o: Target) => o !== t && picsOf(o).includes(id as string);
  if (!Object.hasOwn(custom, id) || used(p.stage) || p.sprites.some(used)) {
    const nid = newId();
    custom[nid] = { name: shortName(name ?? picName(t, id), t.isStage), uri };
    if (t.isStage) {
      if (p.backdrop === id) p.backdrop = nid;
      if (p.bdHome === id) p.bdHome = nid;
    } else {
      if (t.home.costume === id) t.home.costume = nid;
      if (t.live.costume === id) t.live.costume = nid;
    }
    list[i] = id = nid;
  } else {
    const c = custom[id] as { name: string; uri: string };
    custom[id] = { name: name === undefined ? c.name : shortName(name, t.isStage), uri };
  }
  painting = { t, id };
  const th = document.querySelectorAll<HTMLImageElement>('#cTiles .th img')[i];
  if (th) th.src = uri;
  const nm = document.querySelectorAll<HTMLElement>('#cTiles .nm')[i];
  if (nm) nm.textContent = picName(t, id);
  if (cur() === t) $<HTMLImageElement>('cImg').src = uri;
  if (t.isStage) $<HTMLImageElement>('bdImg').src = uri;
  else renderSprites();
  changed();
}

function removeAt<T>(list: T[], i: number, onBack: () => void, what: string) {
  const [gone] = list.splice(i, 1);
  toast(tr('{name} deleted.', { name: what }), () => {
    if (gone !== undefined) list.splice(i, 0, gone);
    onBack();
  });
}

/** show picture `id` of target `t`, as a costume or as the backdrop */
function wear(t: Target, id: string) {
  if (!t.isStage) return useCostume(id);
  const p = project();
  p.backdrop = p.bdHome = id;
  renderStagePane();
  changed();
}

export function renderCostView(): void {
  const t = cur(),
    p = project(),
    stage = t.isStage,
    list = picsOf(t),
    tiles = $('cTiles');
  tiles.replaceChildren();
  tiles.setAttribute('aria-label', stage ? tr('Stage backdrops') : tr('Costumes of {name}', { name: t.name }));
  $('costAdd').setAttribute('aria-label', tr(stage ? 'Add a backdrop' : 'Add a costume'));
  const at = Math.max(0, list.indexOf(shownPic(t)));
  list.forEach((id, i) =>
    tiles.appendChild(
      tile(
        i + 1,
        picUri(t, id),
        picName(t, id),
        i === at,
        () => wear(t, id),
        i === at && list.length > 1
          ? () => {
              const was = stage ? [p.backdrop, p.bdHome] : [t.home.costume, t.live.costume];
              const put = (a: string, b: string) => {
                if (stage) [p.backdrop, p.bdHome] = [a, b];
                else [t.home.costume, t.live.costume] = [a, b];
              };
              removeAt(list, i, () => (put(was[0] ?? id, was[1] ?? id), afterPics(t)), picName(t, id));
              const next = list[Math.max(0, i - 1)] ?? id;
              put(next, next);
              afterPics(t);
            }
          : null
      )
    )
  );
  costMenu(
    stage
      ? [
          ['pick', 'puzzle', tr('Choose a backdrop')],
          ['paint', 'brush', tr('Paint')],
          ['surprise', 'dice', tr('Surprise')],
          ['upload', 'upload', tr('Upload image')]
        ]
      : [
          ['pick', 'puzzle', tr('Choose a costume')],
          ['paint', 'brush', tr('Paint')],
          ['surprise', 'dice', tr('Surprise')],
          ['upload', 'upload', tr('Upload image')]
        ]
  );
  const id = list[at] ?? shownPic(t),
    nm = $in('costName'),
    label = tr(stage ? 'Backdrop' : 'Costume');
  $('costNameLbl').textContent = label;
  nm.setAttribute('aria-label', label);
  nm.value = picName(t, id);
  /* the picture in the editor: its id changes when a built-in picture becomes the target's own copy */
  const shown = () => (painting?.t === t ? picsOf(t).indexOf(painting.id) : -1);
  nm.onchange = () => {
    const v = nm.value.trim(),
      i = shown(),
      now = picsOf(t)[i];
    if (!v || now === undefined) return void (nm.value = now === undefined ? '' : picName(t, now));
    savePic(t, i, Object.hasOwn(custom, now) ? (custom[now]?.uri ?? paintPng()) : paintPng(), v);
  };
  if (painting?.t !== t || painting.id !== id) {
    painting = { t, id };
    openPaint(
      picUri(t, id, true),
      (uri) => {
        const i = shown();
        if (i >= 0) savePic(t, i, uri);
      },
      stage ? BACKDROP_SIZE : COSTUME_SIZE
    );
  }
  requestAnimationFrame(layoutPaint);
}

function afterPics(t: Target) {
  renderCostView();
  if (t.isStage) renderStagePane();
  else {
    renderSprites();
    if (cur() === t) $<HTMLImageElement>('cImg').src = spriteUri(t.live.costume);
  }
  changed();
}

function costPick(f: string) {
  const t = cur();
  if (t.isStage) {
    if (f === 'pick') openBdLib();
    else if (f === 'paint') useBackdrop(newPainting(tr('Backdrop') + ' ' + (project().stage.bds.length + 1)), true);
    else if (f === 'upload') uploadImage((im) => useBackdrop(im.id), BACKDROP_SIZE);
    else if (f === 'surprise') surpriseBackdrop();
    return;
  }
  if (f === 'pick') openCostumeLib();
  else if (f === 'upload') uploadImage((im) => useCostume(im.id));
  else if (f === 'surprise') {
    const pool = SPRITES.filter((x) => !x.extra),
      s = pool[Math.floor(Math.random() * pool.length)];
    if (s) useCostume(s.id);
  } else if (f === 'paint') useCostume(newPainting(tr('Costume') + ' ' + (t.costumes.length + 1)));
}

/** a built-in backdrop the stage doesn't show yet */
export function surpriseBackdrop(): void {
  const now = project().backdrop,
    pool = BACKDROPS.filter((d) => d.id !== now);
  const d = pool[Math.floor(Math.random() * pool.length)];
  if (d) useBackdrop(d.id);
}

/** open the Costumes / Backdrops tab with the paint editor (also on a phone, where it sits in the code view) */
export function showPaint(): void {
  setView('code');
  setTab('cost');
}

export function renderSoundView(): void {
  const t = cur();
  const { tools, grid } = view('soundView', tr('Sounds of {name}', { name: shownName(t) }));
  tools.appendChild(toolBtn('tbtn run', 'plus', tr('Choose a sound'), openSoundLib));
  if (!t.sounds.length) {
    const p = document.createElement('p');
    p.className = 'hintline';
    p.textContent = tr('{name} has no sounds yet.', { name: shownName(t) });
    grid.appendChild(p);
  }
  t.sounds.forEach((id, i) => {
    const s = SND_BY_ID[id];
    if (!s) return;
    const d = card(
      'snd',
      '',
      sndName(id),
      i + 1,
      false,
      () => playSound(id, 100),
      () => {
        t.sounds.splice(i, 1);
        renderSoundView();
        scheduleSave();
      }
    );
    d.insertAdjacentHTML('afterbegin', `<div class="ic">${icon('note')}</div>`);
    const play = toolBtn('play', 'play', tr('Play'), () => playSound(id, 100));
    play.addEventListener('click', (e) => e.stopPropagation());
    d.appendChild(play);
    grid.appendChild(d);
  });
}

export function initTabs(): void {
  initPaint();
  registerFab(COST_FAB, costPick);
  document.querySelectorAll<HTMLElement>('.etabs [role=tab]').forEach((b) => {
    b.onclick = () => setTab((b.dataset.tab as Tab | undefined) ?? 'code');
  });
}
