/* Library (sprites, costumes, backdrops, sounds) and image upload. */
import { BACKDROPS, BD_BY_ID, bdName, bdThumb, GENRES_BD, isCustomBd } from '../assets/backdrops';
import { custom, GENRES_SPRITE, SPRITE_BY_ID, SPRITES, spriteName, spriteUri } from '../assets/sprites';
import { GENRES_SND, playSound, SOUNDS } from '../assets/sounds';
import { dirty } from '../runtime/stage';
import { $, $in, bindModal, esc, icon, toast } from './dom';
import { t } from '../i18n';
import { app, cur, project } from '../app/state';
import { addSprite, scheduleSave } from '../app/project';
import { renderSprites, renderStagePane } from './panels';
import { renderCostView, renderSoundView } from './tabs';

interface Item {
  id: string;
  name: string;
  genre: string;
  thumb?: string;
}
interface LibOptions {
  title: string;
  kind: 'sprite' | 'bd' | 'snd';
  genres: string[];
  items: () => Item[];
  onPick: (it: Item) => void;
  /** the library stays open after picking (sounds) */
  multi?: boolean;
}
let lib: (LibOptions & { genre: string; q: string }) | null = null;

function openLib(o: LibOptions) {
  lib = { genre: 'All', q: '', ...o };
  $('libTitle').textContent = o.title;
  $in('libSearch').value = '';
  $('libModal').classList.add('on');
  renderLib();
}
function renderLib() {
  const s = lib;
  if (!s) return;
  const ch = $('libChips');
  ch.replaceChildren();
  for (const g of s.genres) {
    const b = document.createElement('button');
    b.textContent = t(g);
    b.setAttribute('aria-pressed', String(g === s.genre));
    b.onclick = () => {
      s.genre = g;
      renderLib();
    };
    ch.appendChild(b);
  }
  const grid = $('libGrid');
  grid.replaceChildren();
  const q = s.q.toLowerCase();
  const items = s
    .items()
    .filter(
      (i) =>
        (s.genre === 'All' || i.genre === s.genre) &&
        (!q || i.name.toLowerCase().includes(q) || t(i.genre).toLowerCase().includes(q))
    );
  if (!items.length) {
    grid.innerHTML = `<p class="hintline">${esc(t('Nothing matches.'))}</p>`;
    return;
  }
  for (const it of items) {
    const d = document.createElement('div');
    d.className = 'card' + (s.kind === 'bd' ? ' bd' : s.kind === 'snd' ? ' snd' : '');
    d.tabIndex = 0;
    d.setAttribute('role', 'button');
    d.innerHTML =
      (s.kind === 'snd'
        ? `<div class="ic">${icon('note')}</div>`
        : `<img alt="" loading="lazy" src="${esc(it.thumb ?? '')}">`) + '<span class="nm"></span>';
    (d.querySelector('.nm') as HTMLElement).textContent = it.name;
    if (s.kind === 'snd') {
      const p = document.createElement('button');
      p.className = 'play';
      p.setAttribute('aria-label', t('Play'));
      p.innerHTML = icon('play');
      p.onclick = (e) => {
        e.stopPropagation();
        playSound(it.id, 100);
      };
      d.appendChild(p);
    }
    const pick = () => {
      s.onPick(it);
      if (!s.multi) closeLib();
    };
    d.onclick = pick;
    d.onkeydown = (e) => {
      if (e.key === 'Enter') pick();
    };
    grid.appendChild(d);
  }
}
let closeLib: () => void = () => {};

/** `all`: also the extra costumes of characters (walking poses...), for the costume library */
const spriteItems = (all = false): Item[] =>
  SPRITES.filter((s) => all || !s.extra)
    .map((s) => ({ id: s.id, name: spriteName(s.id), genre: s.genre, thumb: spriteUri(s.id) }))
    .concat(Object.entries(custom).map(([k, c]) => ({ id: k, name: c.name, genre: 'Uploads', thumb: c.uri })));
const spriteGenres = () => GENRES_SPRITE.concat(Object.keys(custom).length ? ['Uploads'] : []);

/** use a costume for the sprite being edited */
export function useCostume(id: string): void {
  const t = cur();
  if (!t.costumes.includes(id)) t.costumes.push(id);
  t.home.costume = t.live.costume = id;
  renderCostView();
  renderSprites();
  $<HTMLImageElement>('cImg').src = spriteUri(id);
  dirty();
  scheduleSave();
}
export const openSpriteLib = (): void =>
  openLib({
    title: t('Choose a Sprite'),
    kind: 'sprite',
    genres: spriteGenres(),
    items: () => spriteItems(),
    onPick: (it) => addSprite(it.id, it.name, SPRITE_BY_ID[it.id]?.more)
  });
export const openCostumeLib = (): void =>
  openLib({
    title: t('Choose a Costume'),
    kind: 'sprite',
    genres: spriteGenres(),
    items: () => spriteItems(true),
    onPick: (it) => useCostume(it.id)
  });
export const openBdLib = (): void =>
  openLib({
    title: t('Choose a Backdrop'),
    kind: 'bd',
    genres: GENRES_BD,
    items: () => BACKDROPS.map((b) => ({ id: b.id, name: t(b.name), genre: b.genre, thumb: bdThumb(b.id) })),
    onPick: (it) => useBackdrop(it.id)
  });
/** add a backdrop to the stage (once) and show it */
/** show backdrop `id` (adding it to the stage); `quiet` skips the message, e.g. when the paint editor opens on it */
export function useBackdrop(id: string, quiet = false): void {
  const p = project();
  if (!BD_BY_ID[id] && !isCustomBd(id)) return;
  if (!p.stage.bds.includes(id)) p.stage.bds.push(id);
  p.backdrop = p.bdHome = id;
  renderStagePane();
  if (app.tab === 'cost') renderCostView();
  dirty();
  scheduleSave();
  if (!quiet) toast(t('Backdrop {name} chosen.', { name: bdName(id) }));
}
export const openSoundLib = (): void =>
  openLib({
    title: t('Choose a Sound'),
    kind: 'snd',
    multi: true,
    genres: GENRES_SND,
    items: () => SOUNDS.map((s) => ({ id: s.id, name: t(s.name), genre: s.genre })),
    onPick: (it) => {
      const tg = cur();
      if (tg.sounds.includes(it.id)) {
        toast(t('{name} is already there.', { name: it.name }));
        return;
      }
      tg.sounds.push(it.id);
      renderSoundView();
      scheduleSave();
      toast(t('{name} added.', { name: it.name }));
    }
  });

/** Image upload: scaled down to max. 220 px and re-saved as PNG (data URI). */
/** read a picture file, shrunk to fit in `box` (costumes 220x220, backdrops the stage's 480x360) */
export function uploadImage(cb: (im: { id: string; name: string }) => void, box: [number, number] = [220, 220]): void {
  const f = $in('fileUp');
  f.value = '';
  f.onchange = () => {
    const file = f.files?.[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, box[0] / im.width, box[1] / im.height),
          c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * k));
        c.height = Math.max(1, Math.round(im.height * k));
        c.getContext('2d')?.drawImage(im, 0, 0, c.width, c.height);
        const id = 'u' + Date.now().toString(36),
          name = (file.name || t('Image')).replace(/\.[^.]+$/, '').slice(0, 14) || t('Image');
        custom[id] = { name, uri: c.toDataURL('image/png') };
        cb({ id, name });
      };
      im.onerror = () => toast(t("The image can't be read."));
      im.src = String(rd.result);
    };
    rd.readAsDataURL(file);
  };
  f.click();
}

export function initLibrary(): void {
  closeLib = bindModal('libModal', 'libClose', () => {
    lib = null;
  });
  $in('libSearch').oninput = (e) => {
    if (lib) {
      lib.q = (e.target as HTMLInputElement).value;
      renderLib();
    }
  };
}
