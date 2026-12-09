/* Panel sprite (properti, daftar sprite, tombol tambah) dan panel panggung. */
import { bdThumb } from '../assets/backdrops';
import { SPRITES } from '../assets/sprites';
import { dirty } from '../runtime/stage';
import { rt } from '../runtime/state';
import { targets, type Home } from '../runtime/model';
import { renameSpriteRefs } from '../editor/workspace';
import { $, $in, esc, toast } from './dom';
import { t as tr } from '../i18n';
import { app, cur, project } from '../app/state';
import { addSprite, saveCur, scheduleSave, selectTarget, thumbOf } from '../app/project';
import { openBdLib, openSpriteLib, uploadImage } from './library';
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
  box.replaceChildren();
  for (const sp of project().sprites) {
    const b = document.createElement('button');
    b.className = 'sth';
    b.setAttribute('aria-pressed', String(sp === rt.selected));
    b.title = sp.name;
    b.innerHTML = `<img alt="" src="${esc(thumbOf(sp))}"><span></span>`;
    (b.lastChild as HTMLElement).textContent = sp.name;
    b.onclick = () => selectTarget(sp);
    box.appendChild(b);
  }
}
export function updateThumb(sp: import('../runtime/model').Target): void {
  const b = $('spriteList').children[project().sprites.indexOf(sp)];
  const im = b?.firstElementChild as HTMLImageElement | null | undefined;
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
  /* ganti nama sprite + perbarui blok "menyentuh ...?" yang merujuk nama lama */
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
  $('fabMain').onclick = (e) => {
    e.stopPropagation();
    const fab = $('spriteFab');
    fab.classList.toggle('on');
    $('fabMain').setAttribute('aria-expanded', String(fab.classList.contains('on')));
  };
  document.addEventListener('click', (e) => {
    const t = e.target as Element | null;
    if (!t?.closest('#spriteFab')) $('spriteFab').classList.remove('on');
    if (!t?.closest('#fileMenu')) $('fileDD').classList.remove('on');
  });
  /* hapus sprite bisa diurungkan */
  $('delSprite').onclick = () => {
    const t = cur(),
      p = project();
    if (t.isStage) return;
    if (p.sprites.length < 2) {
      toast(tr('There must be at least one sprite.'));
      return;
    }
    saveCur(); /* kode terakhir ikut tersimpan, supaya Urungkan mengembalikan sprite apa adanya */
    const i = p.sprites.indexOf(t);
    p.sprites.splice(i, 1);
    rt.selected = null;
    selectTarget(p.sprites[Math.max(0, i - 1)] ?? p.stage);
    toast(tr('Sprite deleted.'), () => {
      p.sprites.splice(i, 0, t);
      selectTarget(t);
    });
  };
  $('fabMenu').onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    $('spriteFab').classList.remove('on');
    if (b.dataset.f === 'pick') openSpriteLib();
    else if (b.dataset.f === 'surprise') {
      const s = SPRITES[Math.floor(Math.random() * SPRITES.length)];
      if (s) addSprite(s.id);
    } else if (b.dataset.f === 'upload') uploadImage((im) => addSprite(im.id, im.name));
  };
  $('addBd').onclick = () => openBdLib();
}
