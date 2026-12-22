/* Putting code that was read back into the project: the code view owns the blocks it shows (on start, forever
   and the events); every other top-level block of the project (a loose block, a My Block definition) is kept
   exactly as it was, so editing the code never deletes blocks the code does not show. */
import { chainOf, place, topBlocks, type JBlock, type JVar, type JWorkspace } from './blockjson';

/** the variable ids a block (and everything inside it or under it) uses */
function varIds(b: JBlock, out: Set<string>): void {
  for (const f of Object.values(b.fields ?? {})) {
    const id = (f as { id?: unknown } | null)?.id;
    if (typeof id === 'string') out.add(id);
  }
  for (const inp of Object.values(b.inputs ?? {})) {
    if (inp.block) varIds(inp.block, out);
    if (inp.shadow) varIds(inp.shadow, out);
  }
  if (b.next?.block) varIds(b.next.block, out);
}

/** the key that keeps a top block's place on the workspace: its type and the event it listens to */
export const placeKey = (b: JBlock): string =>
  `${b.type}|${['B', 'G', 'P', 'E'].map((f) => String(b.fields?.[f] ?? '')).join('|')}`;

/**
 * The project after reading code: the new top blocks from the code, the old top blocks the code does not own
 * (owns(type) is false for them), and the variables that either uses.
 */
export function mergeIntoProject(
  old: JWorkspace | null,
  tops: JBlock[],
  vars: JVar[],
  owns: (type: string) => boolean
): JWorkspace {
  const oldTops = topBlocks(old);
  const kept = oldTops.filter((b) => !owns(b.type));
  place(
    tops,
    oldTops.filter((b) => owns(b.type)),
    placeKey
  );
  const used = new Set<string>();
  for (const b of kept) varIds(b, used);
  const out = new Map<string, JVar>();
  for (const v of vars) out.set(v.id, v);
  for (const v of old?.variables ?? []) if (used.has(v.id) && !out.has(v.id)) out.set(v.id, v);
  return {
    blocks: { languageVersion: 0, blocks: [...tops, ...kept.map((b) => structuredClone(b))] },
    variables: [...out.values()]
  };
}

/** every block of a program, inner ones too (for tests and checks) */
export function allBlocks(ws: JWorkspace | null): JBlock[] {
  const out: JBlock[] = [];
  const walk = (b: JBlock) => {
    for (const c of chainOf(b)) {
      out.push(c);
      for (const inp of Object.values(c.inputs ?? {})) {
        if (inp.block) walk(inp.block);
        if (inp.shadow) walk(inp.shadow);
      }
    }
  };
  for (const b of topBlocks(ws)) walk(b);
  return out;
}
