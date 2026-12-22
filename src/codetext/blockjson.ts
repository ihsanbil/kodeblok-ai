/* Blockly's saved-workspace JSON, as the code view reads and writes it, and a builder for it.
   The code readers (frompython.ts, fromjs.ts) turn code into this JSON; the app then loads it like a saved
   project. Literal numbers, texts and true/false go into inputs as shadow blocks, as in the palette, so a
   student can still drop a block over them. */
import type { CodeIssue, Expr } from './ast';

export interface JInput {
  block?: JBlock;
  shadow?: JBlock;
}
export interface JBlock {
  type: string;
  id?: string;
  x?: number;
  y?: number;
  fields?: Record<string, unknown>;
  inputs?: Record<string, JInput>;
  next?: { block?: JBlock };
  extraState?: unknown;
  enabled?: boolean;
  collapsed?: boolean;
}
export interface JVar {
  name: string;
  id: string;
  type?: string;
}
export interface JWorkspace {
  blocks?: { languageVersion: number; blocks: JBlock[] };
  variables?: JVar[];
}

export const topBlocks = (ws: JWorkspace | null | undefined): JBlock[] => ws?.blocks?.blocks ?? [];

/** the blocks of a statement chain, in order */
export function chainOf(b: JBlock | undefined): JBlock[] {
  const out: JBlock[] = [];
  for (let c = b; c; c = c.next?.block) out.push(c);
  return out;
}
/** join statement blocks into one chain (the first one comes back) */
export function chain(blocks: JBlock[]): JBlock | undefined {
  for (let i = blocks.length - 2; i >= 0; i--) (blocks[i] as JBlock).next = { block: blocks[i + 1] as JBlock };
  const last = blocks[blocks.length - 1];
  if (last) delete last.next;
  return blocks[0];
}
/** the block (or else the shadow) in an input */
export const inputBlock = (b: JBlock, name: string): JBlock | undefined =>
  b.inputs?.[name]?.block ?? b.inputs?.[name]?.shadow;

/** the program's variables while code is read: names keep the ids they had in the project */
export class Vars {
  private byName = new Map<string, JVar>();
  private n = 0;
  constructor(private readonly old: readonly JVar[] = []) {}
  /** the variable of a name (made when it is new); a list variable has the type 'List' */
  get(name: string, type = ''): JVar {
    const key = name;
    let v = this.byName.get(key);
    if (!v) {
      const was = this.old.find((o) => o.name === name);
      v = { name, id: was?.id ?? `kbvar_${name}_${this.n++}`, ...(type ? { type } : {}) };
      if (!was && type) v.type = type;
      else if (was?.type) v.type = was.type;
      this.byName.set(key, v);
    } else if (type && !v.type) v.type = type;
    return v;
  }
  has(name: string): boolean {
    return this.byName.has(name);
  }
  typeOf(name: string): string {
    return this.byName.get(name)?.type ?? '';
  }
  all(): JVar[] {
    return [...this.byName.values()];
  }
}

export const numShadow = (v: number): JInput => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
export const textShadow = (s: string): JInput => ({ shadow: { type: 'text', fields: { TEXT: s } } });
export const boolShadow = (on: boolean): JInput => ({
  shadow: { type: 'logic_boolean', fields: { BOOL: on ? 'TRUE' : 'FALSE' } }
});
/** a value in an input: a literal as a shadow, anything else as a block */
export function asInput(b: JBlock): JInput {
  if (b.type === 'math_number' || b.type === 'text' || b.type === 'logic_boolean') return { shadow: b };
  return { block: b };
}

/** what a code reader gives back */
export interface ReadResult {
  /** the program as blocks; null when the code has a mistake (see issues) */
  json: JWorkspace | null;
  issues: CodeIssue[];
}

/** a short readable form of an expression for a message */
export function exprText(e: Expr): string {
  switch (e.k) {
    case 'num':
      return String(e.v);
    case 'str':
    case 'tmpl':
      return JSON.stringify(e.v);
    case 'bool':
      return String(e.v);
    case 'none':
      return 'None';
    case 'name':
      return e.id;
    case 'attr':
      return `${exprText(e.obj)}.${e.name}`;
    case 'call':
      return `${exprText(e.fn)}(…)`;
    case 'index':
    case 'slice':
      return `${exprText(e.obj)}[…]`;
    default:
      return '…';
  }
}
/** a dotted name like display.scroll, or '' */
export function dotted(e: Expr): string {
  if (e.k === 'name') return e.id;
  if (e.k === 'attr') {
    const o = dotted(e.obj);
    return o ? `${o}.${e.name}` : '';
  }
  return '';
}

/** place the top blocks: blocks of a kind that was in the project keep its place, new ones go in a column */
export function place(tops: JBlock[], old: readonly JBlock[], key: (b: JBlock) => string): void {
  const spots = new Map<string, { x: number; y: number }[]>();
  let maxY = 20;
  for (const o of old) {
    const k = key(o);
    if (!spots.has(k)) spots.set(k, []);
    spots.get(k)?.push({ x: o.x ?? 20, y: o.y ?? 20 });
    maxY = Math.max(maxY, (o.y ?? 20) + 160);
  }
  let col = 0;
  for (const b of tops) {
    const s = spots.get(key(b))?.shift();
    if (s) {
      b.x = s.x;
      b.y = s.y;
    } else {
      b.x = 30 + (col % 2) * 380;
      b.y = maxY + Math.floor(col / 2) * 220;
      col++;
    }
  }
}
