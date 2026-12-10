/* Sprite panel (properties, sprite list, add button) and stage panel. */
import { BACKDROPS, bdThumb } from '../assets/backdrops';
import { SPRITES } from '../assets/sprites';
import { dirty } from '../runtime/stage';
import { rt } from '../runtime/state';
import { targets, type Home, type Project, type Target } from '../runtime/model';
import { MAX_SPRITES } from '../project/validate';
import { renameSpriteRefs } from '../editor/workspace';
import { $, $in, esc, toast } from './dom';
import { t as tr } from '../i18n';
import { app, cur, project } from '../app/state';
import { addSprite, saveCur, scheduleSave, selectTarget, thumbOf } from '../app/project';
import { openBdLib, openSpriteLib, uploadImage, useBackdrop } from './library';
import { renderCostView } from './tabs';

const P = () => ({ n: $in('pName'), x: $in('pX'), y: $in('pY'), s: $in('pSize'), d: $in('pDir') });
const num = (v: string) => {
  const n = Number(v);
  return isFinite(n) ? n : 0;
};

export function syncProps(): void {
  const t = rt.selected;
  if (!t) return;
  const f = P(),
    inputs = Object.values(f),
    L = t.live;
  if (inputs.includes(document.activeElement as HTMLInputElement)) return;
  const dis = t.isStage;
  inputs.forEach((i) => (i.disabled = dis));
  $<HTMLButtonElement>('pShowOn').disabled = $<HTMLButtonElement>('pShowOff').disabled = dis;
  $('delSprite').style.display = dis ? 'none' : '';
  f.n.value = t.name;
  f.x.value = dis ? '' : String(Math.round(L.x));
  f.y.value = dis ? '' : String(Math.round(L.y));
  f.s.value = dis ? '' : String(Math.round(L.size));
  f.d.value = dis ? '' : String(Math.round(L.dir));
  $('pShowOn').classList.toggle('on', !dis && L.show);
  $('pShowOff').classList.toggle('on', !dis && !L.show);
}
function setHome<K extends keyof Home>(k: K, v: Home[K]) {
  const t = rt.selected;
  if (!t || t.isStage) return;
  t.home[k] = v;
  (t.live as Home)[k] = v;
  dirty();
  scheduleSave();
}

export function renderSprites(): void {
  const box = $('spriteList');
  /* keep the delete button in the page while the tiles are rebuilt (it is hidden when no sprite holds it) */
  $('spritePane').appendChild($('delSprite'));
  box.replaceChildren();
  for (const sp of project().sprites) {
    const tile = document.createElement('div');
    tile.className = 'stile';
    const b = document.createElement('button');
    b.className = 'sth';
    b.setAttribute('aria-pressed', String(sp === rt.selected));
    b.title = sp.name;
    b.innerHTML = `<img alt="" src="${esc(thumbOf(sp))}"><span></span>`;
    (b.lastChild as HTMLElement).textContent = sp.name;
    b.onclick = () => selectTarget(sp);
    tile.appendChild(b);
    /* the delete button sits on the corner of the selected sprite */
    if (sp === rt.selected) tile.appendChild($('delSprite'));
    box.appendChild(tile);
  }
}
export function updateThumb(sp: import('../runtime/model').Target): void {
  const b = $('spriteList').children[project().sprites.indexOf(sp)];
  const im = b?.querySelector('img');
  if (im) im.src = thumbOf(sp);
  if (sp === rt.selected) $<HTMLImageElement>('cImg').src = thumbOf(sp);
}
export function renderStagePane(): void {
  const p = project();
  $<HTMLImageElement>('bdImg').src = bdThumb(p.backdrop);
  $('bdCount').textContent = String(p.stage.bds.length);
  const onStage = !!rt.selected?.isStage;
  $('stageSel').setAttribute('aria-pressed', String(onStage));
  if (onStage) $<HTMLImageElement>('cImg').src = bdThumb(p.backdrop);
  if (app.tab === 'cost' && onStage) renderCostView();
}

/** the + buttons under the sprites and the stage: their choices open as round buttons stacked above the
 *  button, always whole on the screen (they used to grow out of the short pane and were cut off by the stage) */
const FABS = [
  { fab: 'spriteFab', menu: 'fabMenu', btn: 'fabMain' },
  { fab: 'bdFab', menu: 'bdMenu', btn: 'addBd' }
] as const;
type Fab = (typeof FABS)[number];
const isOpen = (f: Fab) => $(f.fab).classList.contains('on');
function setFab(f: Fab, open: boolean): void {
  if (open) for (const o of FABS) if (o !== f && isOpen(o)) setFab(o, false);
  const menu = $(f.menu),
    btn = $(f.btn);
  $(f.fab).classList.toggle('on', open);
  btn.setAttribute('aria-expanded', String(open));
  if (!open) return;
  const r = btn.getBoundingClientRect(),
    m = menu.getBoundingClientRect(),
    gap = 8;
  const left = Math.max(gap, Math.min(r.left + (r.width - m.width) / 2, innerWidth - m.width - gap));
  /* above the button if it fits, else below it, else as high as the screen allows */
  let top = r.top - m.height - gap;
  if (top < gap) top = r.bottom + gap + m.height <= innerHeight - gap ? r.bottom + gap : gap;
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}
const closeFabs = () => FABS.forEach((f) => isOpen(f) && setFab(f, false));

/** the last deleted sprite, for Edit → Bring back deleted sprite (only into the project it came from) */
let deleted: { sprite: Target; at: number; proj: Project } | null = null;
export const canRestoreSprite = (): boolean =>
  !!deleted && deleted.proj === project() && project().sprites.length < MAX_SPRITES;
export function restoreSprite(): void {
  const d = deleted,
    p = project();
  if (!d || d.proj !== p) return;
  if (p.sprites.length >= MAX_SPRITES) {
    toast(tr('At most {n} sprites per project.', { n: MAX_SPRITES }));
    return;
  }
  deleted = null;
  p.sprites.splice(Math.min(d.at, p.sprites.length), 0, d.sprite);
  selectTarget(d.sprite);
  toast(tr('Sprite is back.'));
}

export function initPanels(): void {
  const f = P();
  f.x.oninput = () => setHome('x', num(f.x.value));
  f.y.oninput = () => setHome('y', num(f.y.value));
  f.s.oninput = () => setHome('size', Math.max(5, Math.min(500, num(f.s.value) || 100)));
  f.d.oninput = () => setHome('dir', num(f.d.value));
  $('pShowOn').onclick = () => {
    setHome('show', true);
    syncProps();
  };
  $('pShowOff').onclick = () => {
    setHome('show', false);
    syncProps();
  };
  /* rename a sprite + update "touching ...?" blocks that refer to the old name */
  f.n.onchange = () => {
    const t = rt.selected;
    if (!t || t.isStage) return;
    const v = f.n.value.trim().slice(0, 14);
    if (v === t.name) return;
    if (!v || project().sprites.some((s) => s !== t && s.name === v)) {
      toast(tr('The name is empty or another sprite already uses it.'));
      f.n.value = t.name;
      return;
    }
    const old = t.name;
    t.name = v;
    saveCur();
    renameSpriteRefs(targets(project()), t, old, v);
    $('cName').textContent = v;
    renderSprites();
    scheduleSave();
  };
  f.n.onblur = () => {
    if (rt.selected) f.n.value = rt.selected.name;
  };
  $('stageSel').onclick = () => selectTarget(project().stage);
  for (const f of FABS)
    $(f.btn).onclick = (e) => {
      e.stopPropagation();
      setFab(f, !isOpen(f));
    };
  addEventListener('resize', closeFabs);
  document.addEventListener('keydown', (e) => {
    const f = e.key === 'Escape' ? FABS.find(isOpen) : undefined;
    if (!f) return;
    setFab(f, false);
    $(f.btn).focus();
  });
  document.addEventListener('click', (e) => {
    const t = e.target as Element | null;
    for (const f of FABS) if (isOpen(f) && !t?.closest('#' + f.fab)) setFab(f, false);
  });
  /* deleting a sprite can be undone */
  $('delSprite').onclick = () => {
    const t = cur(),
      p = project();
    if (t.isStage) return;
    if (p.sprites.length < 2) {
      toast(tr('There must be at least one sprite.'));
      return;
    }
    saveCur(); /* the latest code is saved too, so Undo brings the sprite back exactly as it was */
    const i = p.sprites.indexOf(t);
    p.sprites.splice(i, 1);
    rt.selected = null;
    selectTarget(p.sprites[Math.max(0, i - 1)] ?? p.stage);
    deleted = { sprite: t, at: i, proj: p };
    toast(tr('Sprite deleted.'), restoreSprite);
  };
  $('fabMenu').onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    closeFabs();
    if (b.dataset.f === 'pick') openSpriteLib();
    else if (b.dataset.f === 'surprise') {
      const s = SPRITES[Math.floor(Math.random() * SPRITES.length)];
      if (s) addSprite(s.id);
    } else if (b.dataset.f === 'upload') uploadImage((im) => addSprite(im.id, im.name));
  };
  $('bdMenu').onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    closeFabs();
    if (b.dataset.f === 'pick') openBdLib();
    else if (b.dataset.f === 'surprise') {
      /* a backdrop the stage doesn't show yet */
      const now = project().backdrop,
        pool = BACKDROPS.filter((d) => d.id !== now);
      const d = pool[Math.floor(Math.random() * pool.length)];
      if (d) useBackdrop(d.id);
    }
  };
}
