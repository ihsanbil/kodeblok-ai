/* The JavaScript view of a program: blocks -> JavaScript a student reads and edits, in the style of the micro:bit
   block editors (basic.showNumber(5), basic.forever(function () { … })). It is a text form of the blocks, one
   call per block, so src/codetext/fromjs.ts can read it back into the same blocks.
   This text is never run. The browser runs the program from the blocks (js-runtime.ts), and a board gets
   MicroPython made from the blocks (micropython.ts). */
import { HAT_KINDS, ROWS, type Row } from '../blocks/catalog';
import { LED_NAMES } from '../blocks/register';
import { allExtensions } from '../extensions/registry';
import { extBlockType, type ExtBlock, type Manifest } from '../extensions/manifest';
import type { JBlock, JInput, JWorkspace } from '../codetext/blockjson';

/* ---------- the names of the calls (shared with the reader) ---------- */
/** blocks with a mouth: the event call that holds their code, and the fields it passes first */
export const JS_HATS: Readonly<Record<string, { call: string; args: string[]; input?: string }>> = {
  mb_forever: { call: 'basic.forever', args: [] },
  mb_onbutton: { call: 'input.onButtonPressed', args: ['B'] },
  mb_ongesture: { call: 'input.onGesture', args: ['G'] },
  mb_onpin: { call: 'input.onPinPressed', args: ['P'] },
  mb_onlogo: { call: 'input.onLogo', args: ['E'] },
  rd_onnum: { call: 'radio.onReceivedNumber', args: [] },
  rd_onstr: { call: 'radio.onReceivedString', args: [] },
  lp_every: { call: 'loops.every', args: [], input: 'MS' },
  bd_ontouch: { call: 'touch.onTouched', args: ['P'] },
  mq_onmsg: { call: 'mqtt.onMessage', args: [] },
  bt_onrecv: { call: 'ble.onReceived', args: [] }
};
/** catalog blocks whose call name comes from a dropdown (math.sqrt(x) reads better than math.mathop("sqrt", x)) */
export const FIELD_NAMED: Readonly<Record<string, string>> = { mt_op: 'F', mt_round: 'F', mt_minmax: 'F' };
const camel = (s: string) => s.replace(/[-_]+([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());
/** the call of an extension block, e.g. zoombit.moveForward */
export const extCall = (m: Manifest, b: ExtBlock): string => `${camel(m.id)}.${camel(b.id)}`;
/** the call of a catalog block, e.g. basic.showNumber; for FIELD_NAMED blocks the dropdown value fills the name */
export const rowCall = (row: Row, field = ''): string => `${row[3]}.${FIELD_NAMED[row[0]] ? field : row[4]}`;

export interface JsText {
  code: string;
  /** block types that have no JavaScript form yet (the view is read only while the program holds one) */
  unsupported: string[];
}

/* operator strength, so brackets go only where they are needed */
const P = { atom: 20, call: 19, unary: 15, pow: 14, mul: 13, add: 12, rel: 10, eq: 9, and: 5, or: 4, none: 0 };
type Code = [string, number];

const ARITH: Record<string, [string, number]> = {
  ADD: ['+', P.add],
  MINUS: ['-', P.add],
  MULTIPLY: ['*', P.mul],
  DIVIDE: ['/', P.mul],
  POWER: ['**', P.pow]
};
const COMPARE: Record<string, [string, number]> = {
  EQ: ['==', P.eq],
  NEQ: ['!=', P.eq],
  LT: ['<', P.rel],
  LTE: ['<=', P.rel],
  GT: ['>', P.rel],
  GTE: ['>=', P.rel]
};
const IND = '    ';
const ROW_BY = new Map(ROWS.map((r) => [r[0], r]));

/** Turn a project's blocks (the saved workspace JSON) into the JavaScript view. */
export function toJavaScriptText(json: object | null): JsText {
  const ws = (json ?? {}) as JWorkspace;
  const names = new Map<string, string>();
  const types = new Map<string, string>();
  for (const v of ws.variables ?? []) {
    names.set(v.id, v.name);
    types.set(v.id, v.type ?? '');
  }
  const exts = new Map<string, { m: Manifest; b: ExtBlock }>();
  for (const m of allExtensions()) for (const b of m.blocks) exts.set(extBlockType(m.id, b.id), { m, b });
  const unsupported = new Set<string>();
  let repeatDepth = 0;

  const varName = (b: JBlock, field: string): string => {
    const f = b.fields?.[field] as { id?: string } | undefined;
    return (f?.id && names.get(f.id)) || 'item';
  };
  const field = (b: JBlock, name: string): string => String(b.fields?.[name] ?? '');
  const input = (b: JBlock, name: string, dflt: string, need = P.none): string => {
    const inp: JInput | undefined = b.inputs?.[name];
    const blk = inp?.block ?? inp?.shadow;
    if (!blk) return dflt;
    const [code, strength] = expr(blk);
    return strength < need ? `(${code})` : code;
  };
  const num = (v: unknown): string => {
    const n = Number(v);
    return Number.isFinite(n) ? String(n) : '0';
  };

  function expr(b: JBlock): Code {
    switch (b.type) {
      case 'math_number':
        return [num(b.fields?.NUM), Number(b.fields?.NUM) < 0 ? P.unary : P.atom];
      case 'text':
        return [JSON.stringify(String(b.fields?.TEXT ?? '')), P.atom];
      case 'logic_boolean':
        return [field(b, 'BOOL') === 'TRUE' ? 'true' : 'false', P.atom];
      case 'variables_get':
        return [varName(b, 'VAR'), P.atom];
      case 'math_arithmetic': {
        const [op, s] = ARITH[field(b, 'OP')] ?? ['+', P.add];
        /* left-to-right: the right side needs brackets at the same strength (a - (b - c)); ** is the other way */
        const left = op === '**' ? s + 1 : s;
        const right = op === '**' ? s : s + 1;
        return [`${input(b, 'A', '0', left)} ${op} ${input(b, 'B', '0', right)}`, s];
      }
      case 'logic_compare': {
        const [op, s] = COMPARE[field(b, 'OP')] ?? ['==', P.eq];
        return [`${input(b, 'A', '0', s + 1)} ${op} ${input(b, 'B', '0', s + 1)}`, s];
      }
      case 'logic_operation': {
        const and = field(b, 'OP') !== 'OR';
        const s = and ? P.and : P.or;
        return [`${input(b, 'A', 'false', s)} ${and ? '&&' : '||'} ${input(b, 'B', 'false', s + 1)}`, s];
      }
      case 'logic_negate':
        return [`!${input(b, 'BOOL', 'false', P.unary)}`, P.unary];
    }
    const call = blockCall(b);
    if (call !== null) return [call, P.call];
    unsupported.add(b.type);
    return ['0', P.atom];
  }

  /** a catalog or extension block as a call; null when the block is neither */
  function blockCall(b: JBlock): string | null {
    const row = ROW_BY.get(b.type);
    if (row) {
      const fieldName = FIELD_NAMED[row[0]];
      const args = row[2]
        .filter((a) => a.name !== fieldName)
        .map((a) =>
          a.type === 'input_value'
            ? input(b, a.name, a.check === 'Number' ? '0' : '""')
            : a.type === 'field_variable'
              ? varName(b, a.name)
              : JSON.stringify(field(b, a.name))
        );
      return `${rowCall(row, fieldName ? field(b, fieldName) : '')}(${args.join(', ')})`;
    }
    const ext = exts.get(b.type);
    if (ext) {
      const args = ext.b.args.map((a, i) =>
        a.type === 'number' || a.type === 'text'
          ? input(b, `A${i}`, a.type === 'number' ? '0' : '""')
          : JSON.stringify(field(b, `A${i}`))
      );
      return `${extCall(ext.m, ext.b)}(${args.join(', ')})`;
    }
    return null;
  }

  const body = (b: JBlock | undefined, name: string, depth: number): string => {
    const inner = b?.inputs?.[name]?.block;
    return inner ? stmts(inner, depth) : '';
  };
  /** a block in its block: { … } */
  const braces = (inner: string, depth: number) => `{\n${inner}${IND.repeat(depth)}}`;

  function stmt(b: JBlock, depth: number): string {
    const pad = IND.repeat(depth);
    switch (b.type) {
      case 'variables_set':
        return `${pad}${varName(b, 'VAR')} = ${input(b, 'VALUE', '0')}\n`;
      case 'math_change':
        return `${pad}${varName(b, 'VAR')} += ${input(b, 'DELTA', '1')}\n`;
      case 'controls_if': {
        const st = (b.extraState ?? {}) as { elseIfCount?: number; hasElse?: boolean };
        let out = '';
        for (let i = 0; i <= (st.elseIfCount ?? 0); i++) {
          out += `${i ? ' else if' : pad + 'if'} (${input(b, 'IF' + i, 'false')}) ${braces(body(b, 'DO' + i, depth + 1), depth)}`;
        }
        if (st.hasElse) out += ` else ${braces(body(b, 'ELSE', depth + 1), depth)}`;
        return out + '\n';
      }
      case 'controls_repeat_ext': {
        const v = repeatDepth ? `index${repeatDepth + 1}` : 'index';
        repeatDepth++;
        const inner = body(b, 'DO', depth + 1);
        repeatDepth--;
        return `${pad}for (let ${v} = 0; ${v} < ${input(b, 'TIMES', '0', P.rel + 1)}; ${v}++) ${braces(inner, depth)}\n`;
      }
      case 'lp_while':
        return `${pad}while (${input(b, 'C', 'false')}) ${braces(body(b, 'DO', depth + 1), depth)}\n`;
      case 'lp_for': {
        const v = varName(b, 'VAR');
        return `${pad}for (${v} = 0; ${v} <= ${input(b, 'TO', '0', P.rel + 1)}; ${v}++) ${braces(body(b, 'DO', depth + 1), depth)}\n`;
      }
      case 'lp_foreach':
        return `${pad}for (${varName(b, 'VAR')} of ${varName(b, 'L')}) ${braces(body(b, 'DO', depth + 1), depth)}\n`;
      case 'controls_flow_statements':
        return `${pad}${field(b, 'FLOW') === 'CONTINUE' ? 'continue' : 'break'}\n`;
      case 'mb_showleds': {
        const rows = Array.from({ length: 5 }, (_, r) =>
          LED_NAMES.slice(r * 5, r * 5 + 5)
            .map((n) => (isOn(b.fields?.[n]) ? '#' : '.'))
            .join(' ')
        );
        return `${pad}basic.showLeds(\`\n${rows.map((r) => pad + IND + r).join('\n')}\n${pad}\`)\n`;
      }
      case 'mb_showicon':
        return `${pad}basic.showIcon(${JSON.stringify(field(b, 'I'))})\n`;
    }
    const call = blockCall(b);
    if (call !== null) return `${pad}${call}\n`;
    unsupported.add(b.type);
    return `${pad}// ${b.type}\n`;
  }
  function stmts(first: JBlock, depth: number): string {
    let out = '';
    for (let b: JBlock | undefined = first; b; b = b.next?.block) {
      /* a switched-off block has no text form: the view stays read only so it is never lost */
      if (b.enabled === false) unsupported.add(b.type);
      out += stmt(b, depth);
    }
    return out;
  }

  /* ---------- the whole program: variables, the "on start" code, then the events ---------- */
  const parts: string[] = [];
  const decls = (ws.variables ?? []).map((v) => `let ${v.name} = ${v.type === 'List' ? '[]' : '0'}`);
  const start: string[] = [];
  const events: string[] = [];
  for (const top of ws.blocks?.blocks ?? []) {
    if (top.enabled === false) {
      if (top.type in HAT_KINDS) unsupported.add(top.type);
      continue;
    }
    if (top.type === 'mb_onstart') {
      const code = body(top, 'DO', 0);
      if (code) start.push(code.trimEnd());
      continue;
    }
    const hat = JS_HATS[top.type];
    if (hat) {
      const args = hat.args.map((a) => JSON.stringify(field(top, a)));
      if (hat.input) args.push(input(top, hat.input, '500'));
      args.push(`function () ${braces(body(top, 'DO', 1), 0)}`);
      events.push(`${hat.call}(${args.join(', ')})`);
      continue;
    }
    /* a block with a mouth that has no JavaScript form, or My Blocks; a loose block runs nowhere and is kept
       as it is when the code is read back (see codetext/merge.ts) */
    if (top.type in HAT_KINDS || top.type.startsWith('my_') || top.type.startsWith('procedures_'))
      unsupported.add(top.type);
  }
  if (decls.length) parts.push(decls.join('\n'));
  if (start.length) parts.push(start.join('\n'));
  parts.push(...events);
  return { code: parts.length ? parts.join('\n\n') + '\n' : '', unsupported: [...unsupported] };
}

const isOn = (v: unknown) => v === true || v === 'TRUE' || v === 'true';
/** is a top-level block one the JavaScript view can show (an event, "on start", or a loose block that runs nowhere) */
export const jsTopKinds = (): string[] => ['mb_onstart', ...Object.keys(JS_HATS)];
