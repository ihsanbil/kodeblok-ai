/* Palette (toolbox) contents for the chosen board: categories in order, with "Advanced" folding the rest away.
   Variables, Arrays and Functions are filled by callbacks. */
import { COLORS, ROW_BY_TYPE, catsFor, nb, tb, type Category } from '../blocks/catalog';
import { t as tr } from '../i18n';

/** the board family whose blocks the palette shows (set by the app when the board changes) */
let family = 'microbit';
export const setPaletteFamily = (f: string): void => {
  family = f;
};
export const paletteFamily = (): string => family;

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

const catXml = (c: Category, withDynamic: boolean): string => {
  if (c.custom && !withDynamic) return '';
  const body = c.items.map((t) => blockXml(t)).join('');
  return `<category toolboxitemid="cat-${c.id}" name="${tr(c.name)}" colour="${c.c}"${c.custom ? ` custom="${c.custom}"` : ''}>${body}</category>`;
};

/** withDynamic = false leaves out categories filled by a callback (used before the callbacks are registered) */
export function buildToolbox(withDynamic = true, fam = family): string {
  const cats = catsFor(fam);
  const main = cats.filter((c) => !c.advanced).map((c) => catXml(c, withDynamic));
  const more = cats.filter((c) => c.advanced).map((c) => catXml(c, withDynamic));
  return (
    '<xml>' +
    main.join('') +
    `<category toolboxitemid="cat-advanced" name="${tr('Advanced')}" colour="${COLORS.advanced}" expanded="false">${more.join('')}</category>` +
    '</xml>'
  );
}
