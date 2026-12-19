/* Extensions gallery: the button under the palette opens it. A project adds extensions (modules, sensors, kits);
   their blocks come after the board's own categories. Only extensions that work with the project's board are shown.
   More can be added from a file or an https link: they are checked (src/extensions/manifest.ts) and can only add
   blocks with simulator actions from a fixed list; no code from them ever runs (docs/adr/0009-extensions.md). */
import * as Blockly from 'blockly/core';
import { addManifest, allExtensions, extById, tx } from '../extensions/registry';
import { ManifestError, type Manifest } from '../extensions/manifest';
import { boardById } from '../hardware/boards';
import { setPaletteExtensions } from '../editor/toolbox';
import { setToolbox, ws } from '../editor/workspace';
import { app } from '../app/state';
import { scheduleSave } from '../app/project';
import { t } from '../i18n';
import { $, bindModal, toast } from './dom';
import { setModules } from './modules';

/** a manifest file or link is at most this big */
export const MAX_MANIFEST_BYTES = 64 * 1024;
const ext = () => app.proj?.extensions ?? [];

/** the palette, the board panel and the saved project follow the project's extensions */
export function applyExtensions(): void {
  if (!app.proj) return;
  setPaletteExtensions(app.proj.extensions);
  setToolbox();
  setModules($('modHost'), app.proj.board, app.proj.extensions);
  addButton();
}

function setUsed(id: string, on: boolean): void {
  const p = app.proj;
  if (!p) return;
  const has = p.extensions.includes(id);
  if (on && !has) p.extensions.push(id);
  if (!on && has) p.extensions = p.extensions.filter((e) => e !== id);
  applyExtensions();
  scheduleSave();
}

/** a manifest from a file or a link: checked, then added to the project */
function addCustom(raw: unknown, from: string): void {
  let m: Manifest;
  try {
    m = addManifest(raw);
  } catch (e) {
    const why = e instanceof ManifestError ? e.message : String((e as Error).message ?? e);
    toast(t('This extension can not be added: {why}', { why }));
    return;
  }
  const p = app.proj;
  if (!p) return;
  p.customExtensions = [...p.customExtensions.filter((c) => (c as { id?: string }).id !== m.id), m];
  if (!m.boards.includes(boardById(p.board).id))
    toast(
      t('“{name}” was added from {from}, but it does not work with {board}.', {
        name: tx(m.name),
        from,
        board: boardById(p.board).name
      })
    );
  else toast(t('“{name}” was added from {from}.', { name: tx(m.name), from }));
  setUsed(m.id, true);
  renderGallery();
}

function card(m: Manifest, on: boolean): HTMLElement {
  const c = document.createElement('article');
  c.className = 'extcard' + (on ? ' on' : '');
  c.style.setProperty('--ext', m.color);
  const title = document.createElement('h3');
  title.textContent = tx(m.name);
  const desc = document.createElement('p');
  desc.textContent = tx(m.description);
  const meta = document.createElement('small');
  meta.textContent =
    (m.kit ? t('Kit') + ' · ' : '') +
    (m.builtin ? '' : t('Added from a file or link') + ' · ') +
    t('{n} blocks', { n: m.blocks.length });
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tbtn' + (on ? '' : ' run');
  btn.textContent = on ? t('Remove') : t('Add');
  btn.setAttribute('aria-pressed', String(on));
  btn.dataset.ext = m.id;
  btn.onclick = () => {
    setUsed(m.id, !on);
    if (on && ws.getAllBlocks(false).some((b) => b.type.startsWith(`x_${m.id.replace(/-/g, '_')}_`)))
      toast(t('Its blocks in your program stay. Add the extension again to see them in the palette.'));
    renderGallery();
  };
  c.append(title, desc, meta, btn);
  return c;
}

function renderGallery(): void {
  const p = app.proj;
  if (!p) return;
  const b = boardById(p.board);
  $('extSub').textContent = t('Blocks for modules, sensors and kits that work with {board}.', { board: b.name });
  const q = ($<HTMLInputElement>('extSearch').value || '').trim().toLowerCase();
  const list = allExtensions()
    .filter(
      (m) =>
        m.boards.includes(b.id) && (m.builtin || p.customExtensions.some((c) => (c as { id?: string }).id === m.id))
    )
    .filter((m) => !q || (tx(m.name) + ' ' + tx(m.description) + ' ' + m.id).toLowerCase().includes(q))
    .sort((a, z) => Number(!!z.kit) - Number(!!a.kit) || tx(a.name).localeCompare(tx(z.name)));
  const cards = list.map((m) => card(m, ext().includes(m.id)));
  if (!cards.length) {
    const none = document.createElement('p');
    none.className = 'sub';
    none.textContent = t('No extension found.');
    cards.push(none);
  }
  $('extList').replaceChildren(...cards);
}

export function openGallery(): void {
  renderGallery();
  $('extModal').classList.add('on');
  setTimeout(() => $('extSearch').focus(), 50);
}

/** read a link's manifest: https only, small, JSON; shown with the link's site before it is added */
async function fromLink(text: string): Promise<void> {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    toast(t('That is not a link.'));
    return;
  }
  if (url.protocol !== 'https:') {
    toast(t('Only links that start with https:// can be used.'));
    return;
  }
  if (
    !confirm(
      t('Load an extension from {site}? Extensions only add blocks; they can not run their own code.', {
        site: url.host
      })
    )
  )
    return;
  try {
    const res = await fetch(url.href, { credentials: 'omit', redirect: 'follow', signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(String(res.status));
    const body = await res.text();
    if (body.length > MAX_MANIFEST_BYTES) throw new Error(t('the file is too big'));
    addCustom(JSON.parse(body), url.host);
  } catch (e) {
    toast(
      t('The extension could not be loaded from {site}. ({why})', {
        site: url.host,
        why: String((e as Error).message ?? e)
      })
    );
  }
}
async function fromFile(f: File): Promise<void> {
  if (f.size > MAX_MANIFEST_BYTES) {
    toast(t('This extension can not be added: {why}', { why: t('the file is too big') }));
    return;
  }
  try {
    addCustom(JSON.parse(await f.text()), f.name);
  } catch {
    toast(t('This extension can not be added: {why}', { why: t('the file is not an extension') }));
  }
}

/** the Extensions button at the bottom of the palette */
function addButton(): void {
  const box = (ws.getToolbox() as Blockly.Toolbox | null)?.HtmlDiv;
  if (!box || box.querySelector('#extBtn')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'extBtn';
  btn.className = 'extbtn';
  const ico = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-plus');
  ico.append(use);
  const lbl = document.createElement('span');
  lbl.textContent = t('Extensions');
  btn.append(ico, lbl);
  btn.onclick = openGallery;
  box.append(btn);
}

export function initExtensions(): void {
  bindModal('extModal', 'extClose');
  $<HTMLInputElement>('extSearch').oninput = renderGallery;
  const file = $<HTMLInputElement>('extFile');
  $('extFileBtn').onclick = () => file.click();
  file.onchange = () => {
    const f = file.files?.[0];
    file.value = '';
    if (f) void fromFile(f);
  };
  $('extLinkForm').onsubmit = (e) => {
    e.preventDefault();
    const inp = $<HTMLInputElement>('extLink');
    void fromLink(inp.value);
    inp.value = '';
  };
  addButton();
}
/** for tests: is an extension known? */
export const knownExtension = (id: string): boolean => !!extById(id);
