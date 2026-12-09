/* Pustaka (sprite, kostum, latar, suara) dan unggah gambar. */
import { BACKDROPS, bdThumb, GENRES_BD } from '../assets/backdrops';
import { custom, GENRES_SPRITE, SPRITES, spriteUri } from '../assets/sprites';
import { GENRES_SND, playSound, SOUNDS } from '../assets/sounds';
import { dirty } from '../runtime/stage';
import { $, $in, bindModal, esc, icon, toast } from './dom';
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
  /** pustaka tetap terbuka setelah memilih (suara) */
  multi?: boolean;
}
let lib: (LibOptions & { genre: string; q: string }) | null = null;

function openLib(o: LibOptions) {
  lib = { genre: 'Semua', q: '', ...o };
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
    b.textContent = g;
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
        (s.genre === 'Semua' || i.genre === s.genre) &&
        (!q || i.name.toLowerCase().includes(q) || i.genre.toLowerCase().includes(q))
    );
  if (!items.length) {
    grid.innerHTML = '<p class="hintline">Tidak ada yang cocok.</p>';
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
      p.setAttribute('aria-label', 'Putar');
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

const spriteItems = (): Item[] =>
  SPRITES.map((s) => ({ id: s.id, name: s.name, genre: s.genre, thumb: spriteUri(s.id) })).concat(
    Object.entries(custom).map(([k, c]) => ({ id: k, name: c.name, genre: 'Unggahan', thumb: c.uri }))
  );
const spriteGenres = () => GENRES_SPRITE.concat(Object.keys(custom).length ? ['Unggahan'] : []);

/** pakai kostum untuk sprite yang sedang diedit */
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
    title: 'Pilih Sprite',
    kind: 'sprite',
    genres: spriteGenres(),
    items: spriteItems,
    onPick: (it) => addSprite(it.id, it.name)
  });
export const openCostumeLib = (): void =>
  openLib({
    title: 'Pilih Kostum',
    kind: 'sprite',
    genres: spriteGenres(),
    items: spriteItems,
    onPick: (it) => useCostume(it.id)
  });
export const openBdLib = (): void =>
  openLib({
    title: 'Pilih Latar',
    kind: 'bd',
    genres: GENRES_BD,
    items: () => BACKDROPS.map((b) => ({ id: b.id, name: b.name, genre: b.genre, thumb: bdThumb(b.id) })),
    onPick: (it) => {
      const p = project();
      if (!p.stage.bds.includes(it.id)) p.stage.bds.push(it.id);
      p.backdrop = p.bdHome = it.id;
      renderStagePane();
      if (app.tab === 'cost') renderCostView();
      dirty();
      scheduleSave();
      toast('Latar ' + it.name + ' dipilih.');
    }
  });
export const openSoundLib = (): void =>
  openLib({
    title: 'Pilih Suara',
    kind: 'snd',
    multi: true,
    genres: GENRES_SND,
    items: () => SOUNDS.map((s) => ({ id: s.id, name: s.name, genre: s.genre })),
    onPick: (it) => {
      const t = cur();
      if (t.sounds.includes(it.id)) {
        toast(it.name + ' sudah ada.');
        return;
      }
      t.sounds.push(it.id);
      renderSoundView();
      scheduleSave();
      toast(it.name + ' ditambahkan.');
    }
  });

/** Unggah gambar: diperkecil ke maks. 220 px dan disimpan ulang sebagai PNG (data URI). */
export function uploadImage(cb: (im: { id: string; name: string }) => void): void {
  const f = $in('fileUp');
  f.value = '';
  f.onchange = () => {
    const file = f.files?.[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 220 / Math.max(im.width, im.height)),
          c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * k));
        c.height = Math.max(1, Math.round(im.height * k));
        c.getContext('2d')?.drawImage(im, 0, 0, c.width, c.height);
        const id = 'u' + Date.now().toString(36),
          name = (file.name || 'Gambar').replace(/\.[^.]+$/, '').slice(0, 14) || 'Gambar';
        custom[id] = { name, uri: c.toDataURL('image/png') };
        cb({ id, name });
      };
      im.onerror = () => toast('Gambar tidak bisa dibaca.');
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
