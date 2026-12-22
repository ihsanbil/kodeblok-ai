/* Dynamic palette (toolbox): core categories + active extensions; the stage only gets blocks that work for it. */
import { CATS, ROW_BY_TYPE, nb, tb } from '../blocks/catalog';
import { t as tr } from '../i18n';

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

/** withDynamic = false leaves out categories filled by a callback (used before the callbacks are registered) */
export function buildToolbox(isStage: boolean, exts: ReadonlySet<string>, withDynamic = true): string {
  let x = '<xml>';
  for (const c of CATS) {
    if (c.custom && !withDynamic) continue;
    if (c.ext && !exts.has(c.id)) continue;
    if (isStage && c.noStage) continue;
    const items = isStage && c.stageItems ? c.stageItems : c.items;
    /* a small gap between blocks keeps the always-open palette compact */
    const body = items.map((t) => blockXml(t)).join('<sep gap="14"/>');
    x += `<category toolboxitemid="cat-${c.id}" name="${tr(c.name)}" colour="${c.c}"${c.custom ? ` custom="${c.custom}"` : ''}>${body}</category>`;
  }
  return x + '</xml>';
}
