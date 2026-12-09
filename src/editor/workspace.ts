/* Area kerja Blockly: injeksi, tema, palet, simpan/muat kode per target, variabel bersama, sorotan blok. */
import * as Blockly from 'blockly/core';
import type { Target } from '../runtime/model';
import { themeDark, themeLight } from './theme';
import { buildToolbox } from './toolbox';
import '../codegen/js-runtime';

export let ws: Blockly.WorkspaceSvg;

export interface EditorEvents {
  /** perubahan oleh pengguna (bukan event UI, bukan saat memuat) */
  changed(): void;
  varDeleted(name: string): void;
  /** sebagian kode tidak bisa dibaca saat dimuat */
  unreadable(): void;
}

export function injectEditor(el: HTMLElement, dark: boolean, ev: EditorEvents): void {
  ws = Blockly.inject(el, {
    /* media di-host sendiri; suara klik Blockly dimuat lewat fetch, yang tidak berfungsi di file:// */
    media: 'blockly-media/',
    sounds: location.protocol !== 'file:',
    toolbox: buildToolbox(false, new Set(['pn'])),
    renderer: 'zelos',
    theme: dark ? themeDark : themeLight,
    grid: { spacing: 26, length: 2, colour: dark ? '#323C63' : '#F0E3CE', snap: true },
    zoom: { controls: false, wheel: true, pinch: true, startScale: 0.9, minScale: 0.4, maxScale: 1.5 },
    trashcan: false,
    move: { scrollbars: true, drag: true, wheel: true }
  });
  ws.addChangeListener((e: Blockly.Events.Abstract) => {
    if (e.isUiEvent) return;
    if (e.type === Blockly.Events.VAR_DELETE) {
      const name = (e as Blockly.Events.VarDelete).varName;
      if (name) ev.varDeleted(name);
    }
    ev.changed();
  });
  unreadable = ev.unreadable;
  if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(el);
  addEventListener('resize', () => resize());
}
let unreadable: () => void = () => {};

export const resize = (): void => Blockly.svgResize(ws);
export const isEmpty = (): boolean => ws.getAllBlocks(false).length === 0;
export const zoom = (dir: 1 | -1): void => ws.zoomCenter(dir);

/* ---------- tema & palet ---------- */
let catObs: MutationObserver | null = null;
/** warnai kategori palet memakai warna kategorinya (CSS memakai --cat) */
function styleCats() {
  document.querySelectorAll<HTMLElement>('#blocklyDiv .blocklyToolboxCategory').forEach((r) => {
    const c = r.style.borderLeftColor;
    if (c && c !== 'currentcolor' && !r.dataset.cd) {
      r.dataset.cd = '1';
      r.style.setProperty('--cat', c);
      (r.parentNode as HTMLElement | null)?.style.setProperty('--cat', c);
      r.style.borderLeft = '0';
    }
  });
}
export function hookCats(): void {
  catObs?.disconnect();
  const tc = document.querySelector('#blocklyDiv .blocklyToolbox');
  if (tc) {
    catObs = new MutationObserver(styleCats);
    catObs.observe(tc, { subtree: true, attributes: true, attributeFilter: ['style'] });
  }
  styleCats();
  resize();
}
export function setTheme(dark: boolean): void {
  ws.setTheme(dark ? themeDark : themeLight);
  setTimeout(styleCats, 30);
}
export function setToolbox(isStage: boolean, exts: ReadonlySet<string>): void {
  ws.updateToolbox(buildToolbox(isStage, exts));
  setTimeout(hookCats, 40);
}

/* ---------- simpan & muat ---------- */
const parse = (xml: string): Element => Blockly.utils.xml.textToDom(xml);
const varNames = (xml: string): string[] => {
  if (!xml || !xml.includes('<variable')) return [];
  try {
    return Array.from(parse(xml).getElementsByTagName('variable'), (v) => v.textContent ?? '').filter(Boolean);
  } catch {
    return [];
  }
};

/** Simpan kode area kerja ke target. Blockly hanya menulis variabel yang dipakai blok; tulis semua supaya variabel baru tidak hilang. */
export function saveTo(t: Target): void {
  const dom = Blockly.Xml.workspaceToDom(ws);
  Array.from(dom.children)
    .filter((c) => c.tagName.toLowerCase() === 'variables')
    .forEach((c) => c.remove());
  const vars = ws.getVariableMap().getAllVariables();
  if (vars.length) dom.insertBefore(Blockly.Xml.variablesToDom(vars), dom.firstChild);
  t.xml = Blockly.Xml.domToText(dom);
}

/** Muat kode target. Variabel dipakai bersama, jadi variabel dari semua target ikut muncul di palet. */
export function loadFrom(t: Target, all: Target[]): void {
  /* event dimatikan: memuat kode bukan perubahan oleh pengguna (tidak masuk undo, tidak menghapus status "contoh asli") */
  Blockly.Events.disable();
  try {
    ws.clear();
    if (t.xml) {
      try {
        Blockly.Xml.domToWorkspace(parse(t.xml), ws);
      } catch (e) {
        console.error(e);
        unreadable();
      }
    }
    const vm = ws.getVariableMap();
    for (const n of new Set(all.flatMap((x) => varNames(x.xml)))) if (!vm.getVariable(n)) vm.createVariable(n);
  } finally {
    Blockly.Events.enable();
  }
  ws.clearUndo();
}

/** Variabel dihapus di satu target: hapus juga dari daftar variabel target lain (blok yang masih memakainya akan membuatnya lagi). */
export function dropVariable(all: Target[], except: Target | null, name: string): void {
  for (const t of all) {
    if (t === except || !t.xml.includes('<variable')) continue;
    try {
      const dom = parse(t.xml);
      let changed = false;
      for (const v of Array.from(dom.getElementsByTagName('variable'))) {
        if (v.textContent === name) {
          v.remove();
          changed = true;
        }
      }
      if (changed) t.xml = Blockly.Xml.domToText(dom);
    } catch {
      /* XML rusak dibiarkan; sudah dilaporkan saat dimuat */
    }
  }
}

/** Sprite berganti nama: perbarui blok "menyentuh ...?" yang merujuk nama lama, di semua target. */
export function renameSpriteRefs(all: Target[], current: Target | null, oldName: string, newName: string): void {
  for (const t of all) {
    if (t === current || !t.xml.includes('sn_touch')) continue;
    try {
      const dom = parse(t.xml);
      let changed = false;
      for (const b of Array.from(dom.getElementsByTagName('block'))) {
        if (b.getAttribute('type') !== 'sn_touch') continue;
        for (const f of Array.from(b.children)) {
          if (f.tagName.toLowerCase() === 'field' && f.getAttribute('name') === 'W' && f.textContent === oldName) {
            f.textContent = newName;
            changed = true;
          }
        }
      }
      if (changed) t.xml = Blockly.Xml.domToText(dom);
    } catch {
      /* lewati XML rusak */
    }
  }
  for (const b of ws.getAllBlocks(false))
    if (b.type === 'sn_touch' && b.getFieldValue('W') === oldName) b.setFieldValue(newName, 'W');
}

/* ---------- sorotan blok yang sedang berjalan (dibatasi supaya tidak membebani loop cepat) ---------- */
const hlTimers = new Map<string, ReturnType<typeof setTimeout>>();
export function highlight(id: string): void {
  const t = hlTimers.get(id);
  if (t) clearTimeout(t);
  else {
    const b = ws.getBlockById(id);
    if (!b) return;
    (b as Blockly.BlockSvg).setHighlighted(true);
  }
  hlTimers.set(
    id,
    setTimeout(() => {
      hlTimers.delete(id);
      const b = ws.getBlockById(id) as Blockly.BlockSvg | null;
      b?.setHighlighted(false);
    }, 150)
  );
}

export { Blockly };
