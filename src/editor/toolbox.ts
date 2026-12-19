/* Palette (toolbox) contents for the chosen board: categories in order, the project's extensions after them, and
   "Advanced" folding the rest away. Variables, Arrays and Functions are filled by callbacks. */
import { COLORS, ROW_BY_TYPE, catsFor, nb, tb, type Category } from '../blocks/catalog';
import { boardById } from '../hardware/boards';
import { extCategories } from '../extensions/registry';
import { t as tr } from '../i18n';

/** the board whose blocks the palette shows (set by the app when the board changes) */
let board = 'microbit';
let extensions: readonly string[] = [];
export const setPaletteBoard = (id: string): void => {
  board = id;
};
export const paletteBoard = (): string => board;
/** the project's extensions (their categories come after the board's own) */
export const setPaletteExtensions = (ids: readonly string[]): void => {
  extensions = [...ids];
};

export function blockXml(t: string, fields = ''): string {
  if (t.startsWith('<')) return t;
  const r = ROW_BY_TYPE[t];
  let inner = '';
  for (const a of r?.[2] ?? []) {
    if (a.type === 'input_value' && a.shadow)
      inner += `<value name="${a.name}"><shadow type="${a.shadow}"></shadow></value>`;
    else if (a.type === 'input_value' && a.d !== undefined)
      inner += `<value name="${a.name}">${a.check === 'Number' ? nb(a.d) : tb(tr(String(a.d)))}</value>`;
  }
  return `<block type="${t}">${fields}${inner}</block>`;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const catXml = (c: Category, withDynamic: boolean): string => {
  if (c.custom && !withDynamic) return '';
  const body = c.items.map((t) => blockXml(t)).join('');
  const name = c.id.startsWith('x-') ? c.name : tr(c.name);
  return `<category toolboxitemid="cat-${c.id}" name="${esc(name)}" colour="${c.c}"${c.custom ? ` custom="${c.custom}"` : ''}>${body}</category>`;
};

/** the categories of a board (by id) */
export const boardCategories = (id: string): Category[] => {
  const b = boardById(id);
  return catsFor(b.family === 'microbit' ? 'microbit' : 'other', b.caps);
};

/** withDynamic = false leaves out categories filled by a callback (used before the callbacks are registered) */
export function buildToolbox(withDynamic = true, id = board, exts = extensions): string {
  const cats = boardCategories(id);
  const main = cats.filter((c) => !c.advanced).map((c) => catXml(c, withDynamic));
  const ext = extCategories(exts, boardById(id).id).map((c) => catXml(c, withDynamic));
  const more = cats.filter((c) => c.advanced).map((c) => catXml(c, withDynamic));
  return (
    '<xml>' +
    main.join('') +
    ext.join('') +
    `<category toolboxitemid="cat-advanced" name="${tr('Advanced')}" colour="${COLORS.advanced}" expanded="false">${more.join('')}</category>` +
    '</xml>'
  );
}
