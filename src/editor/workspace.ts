/* Blockly workspace: injection, theme, palette, save/load the program, block highlight. */
import * as Blockly from 'blockly/core';
import { closePalette, NARROW_EDITOR, registerPalette } from './palette';
import { registerRenderer } from './renderer';
import { themeDark, themeLight } from './theme';
import { blockXml, buildToolbox, paletteBoard } from './toolbox';
import { markUnsupported } from '../blocks/support';
import { withLegacyPinOptions } from '../blocks/catalog';
import { attachSearch } from './search';
import { t } from '../i18n';
import '../codegen/js-runtime';
import { callXml, openMyBlockEditor, partsOf, proccodeOf, watchDefines } from '../blocks/myblocks';

export let ws: Blockly.WorkspaceSvg;

export interface EditorEvents {
  /** a change made by the user (not a UI event, not while loading) */
  changed(): void;
  /** some code couldn't be read while loading; dropped = unknown blocks left out */
  unreadable(dropped: number): void;
}

/** normal block size (0.8 of Blockly's size, big enough for fingers on a tablet). On a narrow phone screen blocks stay a bit bigger, so they are still
 *  ≥ 40 px to tap. */
export const START_SCALE = 0.8;
export const PHONE_SCALE = 1;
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
  /* category list + flyout, and block shapes, in the pattern of the micro:bit block editor */
  registerPalette();
  registerRenderer();
  /* "Make a Variable" / "Make a List" buttons big enough to tap (≥ 40 px high at the normal zoom of 0.675) */
  Blockly.FlyoutButton.TEXT_MARGIN_X = 22;
  Blockly.FlyoutButton.TEXT_MARGIN_Y = 20;
  Blockly.FlyoutButton.BORDER_RADIUS = 12;
  ws = Blockly.inject(el, {
    /* media is self-hosted; Blockly's click sounds are loaded with fetch, which doesn't work on file:// */
    media: '../blockly-media/',
    sounds: location.protocol !== 'file:',
    toolbox: buildToolbox(false),
    renderer: 'kb',
    theme: dark ? themeDark : themeLight,
    grid: { spacing: 26, length: 5, colour: dark ? '#333845' : '#EBDDA6', snap: true },
    zoom: { controls: false, wheel: true, pinch: true, startScale: normalScale(el), minScale: 0.3, maxScale: 2 },
    trashcan: false,
    move: { scrollbars: true, drag: true, wheel: true }
  });
  ws.addChangeListener((e: Blockly.Events.Abstract) => {
    if (e.isUiEvent) return;
    ev.changed();
  });
  unreadable = ev.unreadable;
  registerDataCategories(ws);
  watchDefines(ws);
  /* the My Blocks palette lists the blocks made in this program: rebuild it when they change */
  let defs = '';
  ws.addChangeListener((e: Blockly.Events.Abstract) => {
    if (e.isUiEvent || ws.isDragging()) return;
    const now = myBlockCodes(ws).join('\n');
    if (now !== defs) {
      defs = now;
      setTimeout(refreshPalette, 0);
    }
  });
  ws.updateToolbox(buildToolbox());
  attachSearch(ws, () => buildToolbox());
  if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(el);
  watchFlyout(el);
  addEventListener('resize', () => resize());
}
let unreadable: (dropped: number) => void = () => {};

/* While the palette's block list is open, the buttons floating over the code area (Blocks/MicroPython, zoom)
   step aside: on a narrow code area they would sit on top of the blocks the student is picking (owner's
   tablet screenshot, Dec 22). The list opens and closes by a style change on its SVG. */
function watchFlyout(el: HTMLElement): void {
  const sync = () => document.body.classList.toggle('flyopen', !!ws.getFlyout()?.isVisible());
  const watch = new MutationObserver(sync);
  for (const f of el.querySelectorAll('.blocklyFlyout'))
    watch.observe(f, { attributes: true, attributeFilter: ['style', 'display', 'class'] });
  ws.addChangeListener(() => setTimeout(sync, 0));
  sync();
}

export const resize = (): void => {
  Blockly.svgResize(ws);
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
/** rebuild the palette's blocks: their dropdowns (messages) follow the project */
export const refreshPalette = (): void => ws.getToolbox()?.refreshSelection();
export function setToolbox(): void {
  ws.updateToolbox(buildToolbox());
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

/** Variables: a make-variable button + blocks for the first variable + one getter per variable. */
export function varsFlyout(w: Blockly.WorkspaceSvg): Element[] {
  const out = [button(t('Make a Variable...'), 'KB_NEW_VAR')];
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
    for (const v of vars)
      out.push(Blockly.utils.xml.textToDom(`<block type="variables_get">${varField('VAR', v)}</block>`));
  }
  return out;
}

/** Arrays: a make-array button + every array block for the first array. */
export function listsFlyout(w: Blockly.WorkspaceSvg): Element[] {
  const out = [button(t('Make an Array...'), 'KB_NEW_LIST')];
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
      'ls_has'
    ])
      out.push(Blockly.utils.xml.textToDom(blockXml(t, varField('L', first))));
  }
  return out;
}

/** The "Make an Array" button: ask for a name, refuse names already used by another variable/list. */
export function newList(w: Blockly.WorkspaceSvg): void {
  Blockly.dialog.prompt(t('New array name:'), '', (text) => {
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
/** Contents of "Functions": the "Make a Function" button and one block for each function made in this program. */
export function myBlocksFlyout(w: Blockly.WorkspaceSvg): Element[] {
  const out = [button(t('Make a Function...'), 'KB_MAKE_BLOCK')];
  const defs = w.getBlocksByType('my_define', false).map(partsOf);
  defs.sort((a, b) => proccodeOf(a).localeCompare(proccodeOf(b)));
  for (const parts of defs) out.push(Blockly.utils.xml.textToDom(callXml(parts)));
  return out;
}

function registerDataCategories(w: Blockly.WorkspaceSvg) {
  w.registerToolboxCategoryCallback('KB_MYBLOCKS', myBlocksFlyout);
  w.registerButtonCallback('KB_MAKE_BLOCK', (b) => openMyBlockEditor(b.getTargetWorkspace(), null));
  w.registerToolboxCategoryCallback('KB_VARS', varsFlyout);
  w.registerToolboxCategoryCallback('KB_LISTS', listsFlyout);
  w.registerButtonCallback('KB_NEW_VAR', (b) =>
    Blockly.Variables.createVariableButtonHandler(b.getTargetWorkspace(), undefined, '')
  );
  w.registerButtonCallback('KB_NEW_LIST', (b) => newList(b.getTargetWorkspace()));
}

/* ---------- save & load ---------- */
/** The program as Blockly JSON (every variable is included, also ones no block uses yet); null when empty. */
export function saveJson(): object | null {
  const json = Blockly.serialization.workspaces.save(ws);
  const blocks = (json as { blocks?: { blocks?: unknown[] } }).blocks?.blocks ?? [];
  const vars = (json as { variables?: unknown[] }).variables ?? [];
  return blocks.length || vars.length ? json : null;
}

type JsonBlock = {
  type?: unknown;
  inputs?: Record<string, { block?: JsonBlock; shadow?: JsonBlock }>;
  next?: { block?: JsonBlock };
};
/** Leave out blocks this version doesn't know (e.g. from an earlier test version), with what hangs under them,
 *  so the rest of the program still loads. Returns how many were left out. */
export function dropUnknownBlocks(json: object): number {
  let dropped = 0;
  const known = (b: JsonBlock | undefined) => !!b && typeof b.type === 'string' && !!Blockly.Blocks[b.type];
  const clean = (b: JsonBlock) => {
    for (const inp of Object.values(b.inputs ?? {})) {
      for (const k of ['block', 'shadow'] as const) {
        const c = inp[k];
        if (!c) continue;
        if (known(c)) clean(c);
        else {
          if (k === 'block') delete inp.block;
          else delete inp.shadow;
          dropped++;
        }
      }
    }
    if (b.next?.block) {
      if (known(b.next.block)) clean(b.next.block);
      else {
        delete b.next;
        dropped++;
      }
    }
  };
  const top = (json as { blocks?: { blocks?: JsonBlock[] } }).blocks;
  if (top && Array.isArray(top.blocks)) {
    const before = top.blocks.length;
    top.blocks = top.blocks.filter(known);
    dropped += before - top.blocks.length;
    top.blocks.forEach(clean);
  }
  return dropped;
}

export interface LoadResult {
  ok: boolean;
  /** unknown blocks left out (with what hung under them) */
  dropped: number;
}
/** Load the program. Unknown blocks are left out and counted, so the caller can ask before saving. */
export function loadJson(json: object | null): LoadResult {
  let ok = true;
  let dropped = 0;
  if (json) {
    json = structuredClone(json);
    dropped = dropUnknownBlocks(json);
    if (dropped) ok = false;
  }
  /* events off: loading code is not a user change (no undo entry, doesn't clear the "unchanged example" state) */
  Blockly.Events.disable();
  try {
    ws.clear();
    if (json) {
      try {
        withLegacyPinOptions(() => Blockly.serialization.workspaces.load(json as Record<string, unknown>, ws));
      } catch (e) {
        console.warn('Some code could not be read', e);
        ok = false;
      }
    }
    /* blocks the board can't run are switched off and marked; they come back on another board */
    markUnsupported(ws, paletteBoard());
  } finally {
    Blockly.Events.enable();
  }
  ws.clearUndo();
  showStart();
  if (!ok) unreadable(dropped);
  return { ok, dropped };
}

/** Put in a program the code view read back from code: one step the student can undo, like any block change.
 *  The view (the blocks are hidden behind the code then) keeps its zoom and scroll. */
export function applyProgram(json: object): void {
  const copy = structuredClone(json);
  dropUnknownBlocks(copy);
  Blockly.Events.setGroup(true);
  try {
    ws.clear();
    withLegacyPinOptions(() =>
      Blockly.serialization.workspaces.load(copy as Record<string, unknown>, ws, { recordUndo: true })
    );
    markUnsupported(ws, paletteBoard());
    unstack();
  } finally {
    Blockly.Events.setGroup(false);
  }
}

/** a stack that grew from code can reach the one under it: move the lower one down, so no blocks overlap */
function unstack(): void {
  const tops = ws.getTopBlocks(true);
  for (let i = 1; i < tops.length; i++) {
    const b = tops[i] as Blockly.BlockSvg;
    for (let j = 0; j < i; j++) {
      const a = (tops[j] as Blockly.BlockSvg).getBoundingRectangle();
      const r = b.getBoundingRectangle();
      if (r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top)
        b.moveBy(0, a.bottom + 24 - r.top);
    }
  }
}

/** every block type in the program (for missions) */
export const usedBlockTypes = (): Set<string> => new Set(ws ? ws.getAllBlocks(false).map((b) => b.type) : []);
/** block types that would run: switched-off blocks (and blocks inside them) don't count for missions */
export const activeBlockTypes = (): Set<string> =>
  new Set(
    ws
      ? ws
          .getAllBlocks(false)
          .filter((b) => b.isEnabled() && !b.getInheritedDisabled())
          .map((b) => b.type)
      : []
  );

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
