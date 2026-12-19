/* Which blocks work on which board. When a project moves to another board, blocks that board can't run are
   switched off and marked (not deleted), so the project stays whole and works again on the first board
   (owner 2026-12-19: palette and blocks follow the chosen board). */
import type * as Blockly from 'blockly/core';
import { BOARDS, boardById } from '../hardware/boards';
import { allExtensions } from '../extensions/registry';
import { catsFor } from './catalog';
import { t } from '../i18n';

/** categories every board has */
const SHARED = new Set(['loops', 'logic', 'variables', 'math', 'functions', 'arrays', 'text', 'serial']);
const typesIn = (items: readonly string[]) =>
  items.flatMap((x) => (x.startsWith('<') ? [...x.matchAll(/<block type="([^"]+)"/g)].map((m) => m[1] ?? '') : [x]));
const boardTypes = (id: string): Set<string> => {
  const b = boardById(id);
  const cats = catsFor(b.family === 'microbit' ? 'microbit' : 'other', b.caps).filter((c) => !SHARED.has(c.id));
  return new Set(cats.flatMap((c) => typesIn(c.items)));
};
const cache = new Map<string, Set<string>>();
const typesOf = (id: string) => {
  let s = cache.get(id);
  if (!s) cache.set(id, (s = boardTypes(id)));
  return s;
};
/** block types that only some boards have */
let specific: Set<string> | null = null;
const boardSpecific = () => (specific ??= new Set(BOARDS.flatMap((b) => [...typesOf(b.id)])));

/** does this block type work on the board? (blocks of every board, like loops and math, always do) */
export function supported(type: string, board: string): boolean {
  if (type.startsWith('x_')) {
    const id = boardById(board).id;
    return allExtensions().some((m) => type.startsWith(`x_${m.id.replace(/-/g, '_')}_`) && m.boards.includes(id));
  }
  return !boardSpecific().has(type) || typesOf(board).has(type);
}

const MARK = 'kb-unsupported';
/** switch off (and mark) the blocks the board can't run; switch back on the ones it can again.
 *  Returns how many blocks are switched off. */
export function markUnsupported(ws: Blockly.Workspace, board: string): number {
  let off = 0;
  const name = boardById(board).name;
  for (const b of ws.getAllBlocks(false)) {
    if (b.isShadow()) continue;
    const ok = supported(b.type, board);
    /* a reason of its own, kept in the project: a block the student switched off stays off */
    b.setDisabledReason(!ok, MARK);
    b.setWarningText(ok ? null : t('This block does not work on {board}.', { board: name }), MARK);
    if (!ok) off++;
  }
  return off;
}
