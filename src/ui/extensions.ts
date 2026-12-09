/* Jendela Ekstensi: tambah/lepas kategori blok tambahan. */
import { EXTS, EXTS_SOON } from '../blocks/catalog';
import { $, bindModal, toast } from './dom';
import { t } from '../i18n';
import { project } from '../app/state';
import { refreshToolbox, scheduleSave } from '../app/project';

const extIcon = (c: string, path: string) =>
  `<div class="ico" style="background:${c}"><svg viewBox="0 0 24 24">${path}</svg></div><div><b></b><span></span><i class="tg"></i></div>`;
const fill = (el: HTMLElement, name: string, desc: string, tag: string) => {
  (el.querySelector('b') as HTMLElement).textContent = name;
  (el.querySelector('span') as HTMLElement).textContent = desc;
  (el.querySelector('.tg') as HTMLElement).textContent = tag;
};

export function renderExts(): void {
  const g = $('extGrid'),
    ext = project().ext;
  g.replaceChildren();
  for (const e of EXTS) {
    const on = ext.includes(e.id),
      b = document.createElement('button');
    b.className = 'ext' + (on ? ' on' : '');
    b.innerHTML = extIcon(
      e.c,
      `<path d="${e.icon}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
    );
    fill(b, t(e.name), t(e.d), on ? t('Added ✓ (remove)') : t('Add'));
    b.onclick = () => toggleExt(e.id);
    g.appendChild(b);
  }
  for (const e of EXTS_SOON) {
    const b = document.createElement('div');
    b.className = 'ext soon';
    b.innerHTML = extIcon(
      e.c,
      '<circle cx="12" cy="12" r="8" fill="none" stroke="#fff" stroke-width="2"/><path d="M12 7v5l3 2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>'
    );
    fill(b, t(e.name), t(e.d), t('Coming soon'));
    g.appendChild(b);
  }
  $('robotDock').classList.toggle('on', ext.includes('rb'));
}
function toggleExt(id: string) {
  const ext = project().ext,
    i = ext.indexOf(id),
    nm = t(EXTS.find((e) => e.id === id)?.name ?? id);
  if (i >= 0) ext.splice(i, 1);
  else ext.push(id);
  renderExts();
  refreshToolbox();
  scheduleSave();
  toast(
    i >= 0 ? t('{name} extension removed.', { name: nm }) : t('{name} extension added to the palette.', { name: nm })
  );
}
export function initExtensions(): void {
  $('extBtn').onclick = () => {
    renderExts();
    $('extModal').classList.add('on');
  };
  bindModal('extModal', 'extClose');
}
