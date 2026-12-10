/* Code / Costumes (or Backdrops) / Sounds tabs in the editor area. */
import { BACKDROPS, bdName, bdThumb } from '../assets/backdrops';
import { custom, SPRITES, spriteName, spriteUri } from '../assets/sprites';
import { playSound, SND_BY_ID, sndName } from '../assets/sounds';
import { dirty } from '../runtime/stage';
import { resize } from '../editor/workspace';
import { $, $in, esc, icon, toast } from './dom';
import { t as tr } from '../i18n';
import { app, cur, project, type Tab } from '../app/state';
import type { Target } from '../runtime/model';
import { scheduleSave } from '../app/project';
import { openBdLib, openCostumeLib, openSoundLib, uploadImage, useBackdrop, useCostume } from './library';
import { registerFab } from './fab';
import { BLANK_PNG, initPaint, layoutPaint, openPaint, paintPng } from './paint';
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
const shortName = (n: string) => n.slice(0, 14) || tr('Costume');

/** keep a drawing: built-in pictures and pictures other sprites use are copied first, so they stay as they were */
function saveCostume(t: Target, i: number, uri: string, name?: string) {
  let id = t.costumes[i];
  if (id === undefined) return;
  const shared = project().sprites.some((o) => o !== t && o.costumes.includes(id as string));
  if (!Object.hasOwn(custom, id) || shared) {
    const nid = newId();
    custom[nid] = { name: shortName(name ?? spriteName(id)), uri };
    if (t.home.costume === id) t.home.costume = nid;
    if (t.live.costume === id) t.live.costume = nid;
    t.costumes[i] = id = nid;
  } else {
    const c = custom[id] as { name: string; uri: string };
    custom[id] = { name: name === undefined ? c.name : shortName(name), uri };
  }
  painting = { t, id };
  const th = document.querySelectorAll<HTMLImageElement>('#cTiles .th img')[i];
  if (th) th.src = uri;
  const nm = document.querySelectorAll<HTMLElement>('#cTiles .nm')[i];
  if (nm) nm.textContent = spriteName(id);
  if (cur() === t) $<HTMLImageElement>('cImg').src = uri;
  renderSprites();
  changed();
}

function removeAt<T>(list: T[], i: number, onBack: () => void, what: string) {
  const [gone] = list.splice(i, 1);
  toast(tr('{name} deleted.', { name: what }), () => {
    if (gone !== undefined) list.splice(i, 0, gone);
    onBack();
  });
}

export function renderCostView(): void {
  const t = cur(),
    p = project(),
    tiles = $('cTiles');
  tiles.replaceChildren();
  $('paint').hidden = t.isStage;
  $('bdShow').hidden = !t.isStage;
  $('costAdd').setAttribute('aria-label', tr(t.isStage ? 'Add a backdrop' : 'Add a costume'));
  if (t.isStage) {
    painting = null;
    const show = () => {
      renderStagePane();
      renderCostView();
      changed();
    };
    tiles.setAttribute('aria-label', tr('Stage backdrops'));
    p.stage.bds.forEach((id, i) =>
      tiles.appendChild(
        tile(
          i + 1,
          bdThumb(id),
          bdName(id),
          id === p.backdrop,
          () => {
            p.backdrop = p.bdHome = id;
            show();
          },
          id === p.backdrop && p.stage.bds.length > 1
            ? () => {
                const was = { bd: p.backdrop, home: p.bdHome };
                removeAt(
                  p.stage.bds,
                  i,
                  () => {
                    p.backdrop = was.bd;
                    p.bdHome = was.home;
                    show();
                  },
                  bdName(id)
                );
                if (p.bdHome === id) p.bdHome = p.stage.bds[Math.max(0, i - 1)] ?? 'putih';
                if (!p.stage.bds.includes(p.backdrop)) p.backdrop = p.bdHome;
                show();
              }
            : null
        )
      )
    );
    $<HTMLImageElement>('bdBig').src = bdThumb(p.backdrop, true);
    $('bdBigName').textContent = bdName(p.backdrop);
    costMenu([
      ['pick', 'puzzle', tr('Choose a backdrop')],
      ['surprise', 'dice', tr('Surprise')]
    ]);
    return;
  }
  tiles.setAttribute('aria-label', tr('Costumes of {name}', { name: t.name }));
  const at = Math.max(0, t.costumes.indexOf(t.live.costume));
  t.costumes.forEach((id, i) =>
    tiles.appendChild(
      tile(
        i + 1,
        spriteUri(id),
        spriteName(id),
        i === at,
        () => useCostume(id),
        i === at && t.costumes.length > 1
          ? () => {
              const was = { home: t.home.costume, live: t.live.costume };
              removeAt(
                t.costumes,
                i,
                () => {
                  t.home.costume = was.home;
                  t.live.costume = was.live;
                  afterCostume(t);
                },
                spriteName(id)
              );
              t.home.costume = t.live.costume = t.costumes[Math.max(0, i - 1)] ?? 'blip';
              afterCostume(t);
            }
          : null
      )
    )
  );
  costMenu([
    ['pick', 'puzzle', tr('Choose a costume')],
    ['paint', 'brush', tr('Paint')],
    ['surprise', 'dice', tr('Surprise')],
    ['upload', 'upload', tr('Upload image')]
  ]);
  const id = t.costumes[at] ?? t.live.costume,
    nm = $in('costName');
  nm.value = spriteName(id);
  /* the costume in the editor: its id changes when a built-in picture becomes the sprite's own copy */
  const shown = () => (painting?.t === t ? t.costumes.indexOf(painting.id) : -1);
  nm.onchange = () => {
    const v = nm.value.trim(),
      i = shown(),
      now = t.costumes[i];
    if (!v || now === undefined) return void (nm.value = now === undefined ? '' : spriteName(now));
    saveCostume(t, i, Object.hasOwn(custom, now) ? spriteUri(now) : paintPng(), v);
  };
  if (painting?.t !== t || painting.id !== id) {
    painting = { t, id };
    openPaint(spriteUri(id), (uri) => {
      const i = shown();
      if (i >= 0) saveCostume(t, i, uri);
    });
  }
  requestAnimationFrame(layoutPaint);
}

function afterCostume(t: Target) {
  renderCostView();
  renderSprites();
  if (cur() === t) $<HTMLImageElement>('cImg').src = spriteUri(t.live.costume);
  changed();
}

function costPick(f: string) {
  const t = cur();
  if (t.isStage) {
    if (f === 'pick') openBdLib();
    else if (f === 'surprise') {
      const now = project().backdrop,
        pool = BACKDROPS.filter((d) => d.id !== now);
      const d = pool[Math.floor(Math.random() * pool.length)];
      if (d) useBackdrop(d.id);
    }
    return;
  }
  if (f === 'pick') openCostumeLib();
  else if (f === 'upload') uploadImage((im) => useCostume(im.id));
  else if (f === 'surprise') {
    const s = SPRITES[Math.floor(Math.random() * SPRITES.length)];
    if (s) useCostume(s.id);
  } else if (f === 'paint') {
    const id = newId();
    custom[id] = { name: shortName(tr('Costume') + ' ' + (t.costumes.length + 1)), uri: BLANK_PNG };
    useCostume(id);
  }
}

export function renderSoundView(): void {
  const t = cur();
  const { tools, grid } = view('soundView', tr('Sounds of {name}', { name: t.name }));
  tools.appendChild(toolBtn('tbtn run', 'plus', tr('Choose a sound'), openSoundLib));
  if (!t.sounds.length) {
    const p = document.createElement('p');
    p.className = 'hintline';
    p.textContent = tr('{name} has no sounds yet.', { name: t.name });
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
