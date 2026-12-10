/* Message names (broadcast / when I receive) found in a project's saved block code. */
const unXml = (t: string) =>
  t
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
/** Message names in saved block XML: "when I receive" and message menus (field M), plus text typed into a
 *  broadcast by older projects. `extra` = names from the blocks open in the editor right now. */
export function messagesIn(xmls: readonly string[], extra: readonly string[] = []): string[] {
  const out = new Set(extra);
  for (const x of xmls) {
    if (!x) continue;
    for (const m of x.matchAll(/<field name="M">([^<]*)<\/field>/g)) out.add(unXml(m[1] ?? ''));
    for (const m of x.matchAll(
      /<block type="ct_send(?:wait)?"[^>]*>\s*<value name="T">\s*<(?:shadow|block) type="text"[^>]*>\s*<field name="TEXT">([^<]*)<\/field>/g
    ))
      out.add(unXml(m[1] ?? ''));
  }
  out.delete('');
  return [...out];
}
