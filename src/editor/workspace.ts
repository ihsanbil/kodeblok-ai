/* Blockly workspace: injection, theme, palette, save/load code per target, shared variables, block highlight. */
import * as Blockly from 'blockly/core';
import type { Target } from '../runtime/model';
import { closePalette, fitPalette, NARROW_EDITOR, PALETTE_PLUGINS, registerPalette } from './palette';
import { themeDark, themeLight } from './theme';
import { blockXml, buildToolbox } from './toolbox';
import { t } from '../i18n';
import '../codegen/js-runtime';
import { callXml, openMyBlockEditor, partsOf, proccodeOf, watchDefines } from '../blocks/myblocks';

export let ws: Blockly.WorkspaceSvg;
/** the app's "the user changed something" callback (also used when a script leaves this workspace) */
let userChanged: () => void = () => {};

export interface EditorEvents {
  /** a change made by the user (not a UI event, not while loading) */
  changed(): void;
  varDeleted(name: string): void;
  /** some code couldn't be read while loading */
  unreadable(): void;
}

/** normal block size: the same zoom as Scratch (0.675), so blocks look as big as students know them. On a narrow
 *  phone screen blocks stay a bit bigger, so they are still ≥ 40 px to tap. */
export const START_SCALE = 0.675;
export const PHONE_SCALE = 0.85;
/** Settings → Block size → Large makes the normal zoom this much bigger */
export const LARGE_FACTOR = 1.3;
let large = false;
const normalScale = (el: Element | null | undefined): number =>
  ((el?.clientWidth ?? innerWidth) < NARROW_EDITOR ? PHONE_SCALE : START_SCALE) * (large ? LARGE_FACTOR : 1);
/** Settings → Block size; before the editor exists it only sets the starting size */
export function setLargeBlocks(on: boolean): void {
  large = on;
  if (ws) zoomReset();
}

export function injectEditor(el: HTMLElement, dark: boolean, ev: EditorEvents): void {
  /* an always-open palette: clicking a category scrolls to its blocks (familiar to Scratch students) */
  registerPalette();
  /* "Make a Variable" / "Make a List" buttons big enough to tap (≥ 40 px high at the normal zoom of 0.675) */
  Blockly.FlyoutButton.TEXT_MARGIN_X = 22;
  Blockly.FlyoutButton.TEXT_MARGIN_Y = 20;
  Blockly.FlyoutButton.BORDER_RADIUS = 12;
  ws = Blockly.inject(el, {
    plugins: PALETTE_PLUGINS,
    /* media is self-hosted; Blockly's click sounds are loaded with fetch, which doesn't work on file:// */
    media: 'blockly-media/',
    sounds: location.protocol !== 'file:',
    toolbox: buildToolbox(false, new Set(), false),
    /* zelos: block sizes and shapes in the proportions students know from Scratch (48 px blocks, 32 px inputs) */
    renderer: 'zelos',
    theme: dark ? themeDark : themeLight,
    grid: { spacing: 26, length: 2, colour: dark ? '#323C63' : '#F0E3CE', snap: true },
    zoom: { controls: false, wheel: true, pinch: true, startScale: normalScale(el), minScale: 0.3, maxScale: 2 },
    trashcan: false,
    move: { scrollbars: true, drag: true, wheel: true }
  });
  /* The zoom buttons only zoom the student's code. The palette keeps the normal block size, so its blocks stay easy
     to read and the category column does not grow or shrink with the canvas. */
  const flyout = ws.getToolbox()?.getFlyout();
  if (flyout) (flyout as Blockly.IFlyout & { getFlyoutScale(): number }).getFlyoutScale = () => normalScale(el);
  ws.addChangeListener((e: Blockly.Events.Abstract) => {
    if (e.isUiEvent) return;
    if (e.type === Blockly.Events.VAR_DELETE) {
      const name = (e as Blockly.Events.VarDelete).varName;
      if (name) ev.varDeleted(name);
    }
    ev.changed();
  });
  unreadable = ev.unreadable;
  userChanged = ev.changed;
  registerDataCategories(ws);
  watchDefines(ws);
  /* the My Blocks palette lists the blocks made in this sprite: rebuild it when they change */
  let defs = '';
  ws.addChangeListener((e: Blockly.Events.Abstract) => {
    if (e.isUiEvent || ws.isDragging()) return;
    const now = myBlockCodes(ws).join('\n');
    if (now !== defs) {
      defs = now;
      setTimeout(refreshPalette, 0);
    }
  });
  ws.updateToolbox(buildToolbox(false, new Set()));
  if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(el);
  addEventListener('resize', () => resize());
}
let unreadable: () => void = () => {};

export const resize = (): void => {
  const changed = fitPalette(ws, ws.getParentSvg().parentElement?.clientWidth ?? innerWidth);
  Blockly.svgResize(ws);
  if (changed) showStart();
  /* where the free code area starts (right of the categories and an open palette), for hints drawn over it */
  ws.getInjectionDiv().parentElement?.parentElement?.style.setProperty(
    '--code-left',
    ws.getMetrics().absoluteLeft + 'px'
  );
};
/** scroll so the top-left of the student's code is visible (not hidden under the palette) */
export function showStart(): void {
  const m = ws.getMetrics();
  if (!ws.getTopBlocks(false).length) return;
  ws.scroll(-m.contentLeft * ws.scale + 16, -m.contentTop * ws.scale + 16);
}
export const isEmpty = (): boolean => ws.getAllBlocks(false).length === 0;
/** Edit menu actions; each one is a single undo step */
export function editAction(a: string | undefined): void {
  if (a === 'undo' || a === 'redo') ws.undo(a === 'redo');
  else if (a === 'clean') ws.cleanUp();
  else if (a === 'collapse' || a === 'expand') {
    Blockly.Events.setGroup(true);
    for (const b of ws.getTopBlocks(false)) b.setCollapsed(a === 'collapse');
    Blockly.Events.setGroup(false);
  }
}
export const zoom = (dir: 1 | -1): void => ws.zoomCenter(dir);
/** back to the normal size, with the start of the code in view */
export function zoomReset(): void {
  ws.setScale(normalScale(ws.getInjectionDiv()));
  showStart();
}

/* ---------- theme & palette ---------- */
/** after the palette is rebuilt: fit the workspace to its new width */
export function hookCats(): void {
  resize();
}
export function setTheme(dark: boolean): void {
  ws.setTheme(dark ? themeDark : themeLight);
}
/** rebuild the palette's blocks: their dropdowns (messages, costumes, sprites…) follow the project */
export const refreshPalette = (): void => ws.getToolbox()?.refreshSelection();
export function setToolbox(isStage: boolean, exts: ReadonlySet<string>): void {
  ws.updateToolbox(buildToolbox(isStage, exts));
  refreshPalette();
  closePalette(ws);
  setTimeout(hookCats, 40);
}

/* ---------- Variables & Lists palette ---------- */
const LIST = 'List';
const escXml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const varField = (name: string, v: Blockly.IVariableModel<Blockly.IVariableState>) =>
  `<field name="${name}" id="${escXml(v.getId())}" variabletype="${escXml(v.getType())}">${escXml(v.getName())}</field>`;
const button = (text: string, key: string) =>
  Blockly.utils.xml.textToDom(`<button text="${escXml(text)}" callbackKey="${key}"></button>`);
const byName = (a: { getName(): string }, b: { getName(): string }) => a.getName().localeCompare(b.getName());

/** Contents of the "Variables" category: variables first, then lists (students know lists from there). */
export const dataFlyout = (w: Blockly.WorkspaceSvg): Element[] => [
  ...varsFlyout(w),
  Blockly.utils.xml.textToDom('<sep gap="36"></sep>'),
  ...listsFlyout(w)
];

/** Variables: a make-variable button + blocks for the first variable + one getter per variable. */
export function varsFlyout(w: Blockly.WorkspaceSvg): Element[] {
  const out = [button(t('Make a Variable'), 'KB_NEW_VAR')];
  const vars = w.getVariableMap().getVariablesOfType('').sort(byName);
  const first = vars[0];
  if (first) {
    for (const t of ['variables_set', 'math_change'])
      out.push(
        Blockly.utils.xml.textToDom(
          blockXml(t, varField('VAR', first)).replace(
            '<block type="math_change">',
            '<block type="math_change"><value name="DELTA"><shadow type="math_number"><field name="NUM">1</field></shadow></value>'
          )
        )
      );
    for (const t of ['vr_show', 'vr_hide']) out.push(Blockly.utils.xml.textToDom(blockXml(t, varField('VAR', first))));
    for (const v of vars)
      out.push(Blockly.utils.xml.textToDom(`<block type="variables_get">${varField('VAR', v)}</block>`));
  }
  return out;
}

/** Lists: a make-list button + every list block for the first list. */
export function listsFlyout(w: Blockly.WorkspaceSvg): Element[] {
  const out = [button(t('Make a List'), 'KB_NEW_LIST')];
  const first = w.getVariableMap().getVariablesOfType(LIST).sort(byName)[0];
  if (first) {
    for (const t of [
      'ls_add',
      'ls_del',
      'ls_clear',
      'ls_insert',
      'ls_replace',
      'ls_item',
      'ls_index',
      'ls_len',
      'ls_has',
      'ls_show',
      'ls_hide'
    ])
      out.push(Blockly.utils.xml.textToDom(blockXml(t, varField('L', first))));
  }
  return out;
}

/** The "Make a List" button: ask for a name, refuse names already used by another variable/list. */
export function newList(w: Blockly.WorkspaceSvg): void {
  Blockly.dialog.prompt(t('New list name:'), '', (text) => {
    const name = (text ?? '').trim();
    if (!name) return;
    if (Blockly.Variables.nameUsedWithAnyType(name, w)) {
      Blockly.dialog.alert(t('The name "{name}" is already used.', { name }));
      return;
    }
    w.getVariableMap().createVariable(name, LIST);
    w.refreshToolboxSelection(); /* the list blocks appear right away */
  });
}

const myBlockCodes = (w: Blockly.Workspace) =>
  w
    .getBlocksByType('my_define', false)
    .map((d) => proccodeOf(partsOf(d)))
    .sort((a, b) => a.localeCompare(b));
/** Contents of "My Blocks": the "Make a Block" button and one block for each block made in this sprite. */
export function myBlocksFlyout(w: Blockly.WorkspaceSvg): Element[] {
  const out = [button(t('Make a Block'), 'KB_MAKE_BLOCK')];
  const defs = w.getBlocksByType('my_define', false).map(partsOf);
  defs.sort((a, b) => proccodeOf(a).localeCompare(proccodeOf(b)));
  for (const parts of defs) out.push(Blockly.utils.xml.textToDom(callXml(parts)));
  return out;
}

function registerDataCategories(w: Blockly.WorkspaceSvg) {
  w.registerToolboxCategoryCallback('KB_MYBLOCKS', myBlocksFlyout);
  w.registerButtonCallback('KB_MAKE_BLOCK', (b) => openMyBlockEditor(b.getTargetWorkspace(), null));
  w.registerToolboxCategoryCallback('KB_VARS', dataFlyout);
  w.registerButtonCallback('KB_NEW_VAR', (b) =>
    Blockly.Variables.createVariableButtonHandler(b.getTargetWorkspace(), undefined, '')
  );
  w.registerButtonCallback('KB_NEW_LIST', (b) => newList(b.getTargetWorkspace()));
}

/* ---------- save & load ---------- */
const parse = (xml: string): Element => Blockly.utils.xml.textToDom(xml);
/** variables (name + type) written in a target's XML */
const varNames = (xml: string): { name: string; type: string }[] => {
  if (!xml || !xml.includes('<variable')) return [];
  try {
    return Array.from(parse(xml).getElementsByTagName('variable'), (v) => ({
      name: v.textContent ?? '',
      type: v.getAttribute('type') ?? ''
    })).filter((v) => v.name);
  } catch {
    return [];
  }
};

/** Save the workspace code to the target. Blockly only writes variables used by blocks; write all of them so new variables aren't lost. */
export function saveTo(t: Target): void {
  const dom = Blockly.Xml.workspaceToDom(ws);
  Array.from(dom.children)
    .filter((c) => c.tagName.toLowerCase() === 'variables')
    .forEach((c) => c.remove());
  const vars = ws.getVariableMap().getAllVariables();
  if (vars.length) dom.insertBefore(Blockly.Xml.variablesToDom(vars), dom.firstChild);
  t.xml = Blockly.Xml.domToText(dom);
}

/** XML for a copy of a dragged script (with x/y). Fresh block ids keep the two sprites' copies independent; the
 *  source stays in the workspace. */
export function copyBlockXml(block: Blockly.BlockSvg): { xml: string; id: string } {
  const dom = Blockly.Xml.blockToDomWithXY(block) as Element;
  const id = Blockly.utils.idGenerator.genUid();
  dom.setAttribute('id', id);
  for (const el of Array.from(dom.getElementsByTagName('block')))
    el.setAttribute('id', Blockly.utils.idGenerator.genUid());
  for (const el of Array.from(dom.getElementsByTagName('shadow')))
    el.setAttribute('id', Blockly.utils.idGenerator.genUid());
  return { xml: Blockly.Xml.domToText(dom), id };
}

/** Tell the app that code changed outside the workspace (e.g. a script was copied to another sprite). */
export function markChanged(): void {
  userChanged();
}

/** Load a target's code. Variables are shared, so variables from every target appear in the palette. */
export function loadFrom(t: Target, all: Target[]): void {
  /* events off: loading code is not a user change (no undo entry, doesn't clear the "unchanged example" state) */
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
    for (const v of all.flatMap((x) => varNames(x.xml)))
      if (!vm.getVariable(v.name, v.type)) vm.createVariable(v.name, v.type);
  } finally {
    Blockly.Events.enable();
  }
  ws.clearUndo();
  showStart();
}

/** A variable was deleted in one target: remove it from the other targets' variable lists too (blocks still using it will recreate it). */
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
      /* broken XML is left alone; it was reported when loaded */
    }
  }
}

/** A sprite was renamed: update "touching ...?" blocks that refer to the old name, in every target. */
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
      /* skip broken XML */
    }
  }
  for (const b of ws.getAllBlocks(false))
    if (b.type === 'sn_touch' && b.getFieldValue('W') === oldName) b.setFieldValue(newName, 'W');
}

/* ---------- highlight of running blocks (throttled so it doesn't slow fast loops) ---------- */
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
