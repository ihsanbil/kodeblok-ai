/* Drag a script out of the code area and drop it on another sprite's tile to copy it there, like in Scratch. */
import * as Blockly from 'blockly/core';
import { project } from '../app/state';
import { checkEmpty, saveCur } from '../app/project';
import { copyBlockXml, loadFrom, markChanged, ws } from '../editor/workspace';
import { targets, type Target } from '../runtime/model';
import { rt } from '../runtime/state';
import { t } from '../i18n';
import { toast } from './dom';

let dragging: string | null = null;
let dragStart: { id: string; x: number; y: number; scrollX: number; scrollY: number } | null = null;
let hovered: HTMLElement | null = null;

const EMPTY = '<xml xmlns="https://developers.google.com/blockly/xml"></xml>';

/** the sprite tiles, in the same order as the project's sprites */
const tiles = (): { el: HTMLElement; target: Target | undefined }[] =>
  Array.from(document.querySelectorAll<HTMLElement>('#spriteList .stile')).map((el) => ({
    el,
    target: project().sprites[Number(el.dataset.idx)] as Target | undefined
  }));

function tileAt(x: number, y: number): { el: HTMLElement; target: Target } | null {
  for (const { el, target } of tiles()) {
    const r = el.getBoundingClientRect();
    if (target && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { el, target };
  }
  return null;
}

function markTile(el: HTMLElement | null): void {
  if (hovered === el) return;
  hovered?.classList.remove('droptarget');
  hovered = el;
  hovered?.classList.add('droptarget');
}

/** add a top-level block (XML) to a stored target without renumbering anything else */
function addBlock(dest: string, block: Element): string {
  const dom = Blockly.utils.xml.textToDom(dest || EMPTY);
  dom.appendChild(block);
  return Blockly.Xml.domToText(dom);
}

/** remove the top-level block with this id from a stored target */
function cutBlock(dest: string, id: string): { xml: string; block: Element } | null {
  const dom = Blockly.utils.xml.textToDom(dest || EMPTY);
  const block = Array.from(dom.children).find(
    (el) => el.tagName.toLowerCase() === 'block' && el.getAttribute('id') === id
  );
  if (!block) return null;
  block.remove();
  return { xml: Blockly.Xml.domToText(dom), block };
}

/** copy the script that was just dropped on `to`; the source keeps its script and the toast can remove the copy */
function copy(id: string, to: Target): void {
  const from = rt.selected,
    block = ws.getBlockById(id) as Blockly.BlockSvg | null;
  if (!from || !block) return;
  if (from === to) {
    /* dropped back on its own sprite: put the script back where it came from instead of leaving it off-canvas */
    if (dragStart?.id === id) {
      const now = block.getRelativeToSurfaceXY();
      block.moveBy(dragStart.x - now.x, dragStart.y - now.y);
      ws.scroll(dragStart.scrollX, dragStart.scrollY);
    }
    return;
  }
  saveCur(); /* save the source's latest code and the script's position */
  const copied = copyBlockXml(block);
  to.xml = addBlock(to.xml, Blockly.utils.xml.textToDom(copied.xml));
  markChanged(); /* the project changed, even though the source workspace did not */
  toast(t('Script copied to {name}.', { name: to.name }), () => {
    saveCur(); /* keep edits made since the copy */
    const all = targets(project());
    if (!all.includes(to)) return;
    const cut = cutBlock(to.xml, copied.id);
    if (!cut) return;
    to.xml = cut.xml;
    if (rt.selected === to) {
      loadFrom(to, all);
      checkEmpty();
    }
    markChanged();
    toast(t('Script copy removed.'));
  });
}

/** Start watching block drags. Called once, after the editor and the sprite tiles exist. */
export function initBlockDragToSprites(): void {
  ws.addChangeListener((e: Blockly.Events.Abstract) => {
    if (e.type !== Blockly.Events.BLOCK_DRAG) return;
    const d = e as Blockly.Events.BlockDrag;
    if (d.isStart) {
      dragging = d.blockId ?? null;
      if (!dragging) return;
      document.body.classList.add('dragging-script');
      if (dragStart?.id !== dragging) {
        /* keyboard drag: there was no pointerdown, so remember where the block is now */
        const block = ws.getBlockById(dragging) as Blockly.BlockSvg | null;
        const xy = block?.getRelativeToSurfaceXY();
        dragStart = block && xy ? { id: block.id, x: xy.x, y: xy.y, scrollX: ws.scrollX, scrollY: ws.scrollY } : null;
      }
      return;
    }
    /* a drag can also end without a pointerup (Escape, keyboard): drop the highlight next tick */
    const id = dragging;
    setTimeout(() => {
      document.body.classList.remove('dragging-script');
      if (dragging === id) {
        dragging = null;
        markTile(null);
      }
    }, 0);
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('.blocklyDraggable[data-id]');
      if (!el || el.closest('.blocklyFlyout')) return;
      const block = ws.getBlockById(el.getAttribute('data-id') ?? '') as Blockly.BlockSvg | null;
      const xy = block?.getRelativeToSurfaceXY();
      dragStart = block && xy ? { id: block.id, x: xy.x, y: xy.y, scrollX: ws.scrollX, scrollY: ws.scrollY } : null;
    },
    true
  );
  document.addEventListener(
    'pointermove',
    (e) => {
      if (dragging) markTile(tileAt(e.clientX, e.clientY)?.el ?? null);
    },
    true
  );
  document.addEventListener(
    'pointerup',
    (e) => {
      if (!dragging) return;
      const id = dragging,
        to = tileAt(e.clientX, e.clientY)?.target ?? null;
      dragging = null;
      markTile(null);
      setTimeout(() => document.body.classList.remove('dragging-script'), 0);
      if (to) setTimeout(() => copy(id, to), 0);
    },
    true
  );
}
