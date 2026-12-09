/* Palet (toolbox) dinamis: kategori inti + ekstensi aktif; panggung hanya mendapat blok yang berfungsi untuknya. */
import { CATS, ROW_BY_TYPE, nb, tb } from '../blocks/catalog';
import { t as tr } from '../i18n';

export function blockXml(t: string, fields = ''): string {
  if (t.startsWith('<')) return t;
  const r = ROW_BY_TYPE[t];
  let inner = '';
  for (const a of r?.[2] ?? []) {
    if (a.type === 'input_value' && a.d !== undefined)
      inner += `<value name="${a.name}">${a.check === 'Number' ? nb(a.d) : tb(tr(String(a.d)))}</value>`;
  }
  return `<block type="${t}">${fields}${inner}</block>`;
}

export function buildToolbox(isStage: boolean, exts: ReadonlySet<string>): string {
  let x = '<xml>';
  for (const c of CATS) {
    if (c.ext && !exts.has(c.id)) continue;
    if (isStage && c.noStage) continue;
    const items = isStage && c.stageItems ? c.stageItems : c.items;
    x += `<category name="${tr(c.name)}" colour="${c.c}"${c.custom ? ` custom="${c.custom}"` : ''}>${items.map((t) => blockXml(t)).join('')}</category>`;
  }
  return x + '</xml>';
}
