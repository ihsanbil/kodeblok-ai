/* The patterns of the MicroPython the blocks make, per board, so typed Python can be read back into blocks.
   They are not written by hand: each block is put through the real generator (micropython.ts) once with
   placeholders in its sockets (__H0__ for a value, __S0__ for the blocks inside, kbv0 for a variable) and with
   every choice of its dropdowns. The code that comes out, read with pyparse.ts, is the pattern. So a block's
   Python and its reading back can never drift apart, on any board.
   The setup lines of the program (pin2 = Pin(2, Pin.OUT), the helpers) are collected the same way: the reader
   skips them, and a student's own name for a pin object (led = Pin(2, Pin.OUT)) is read as that object. */
import * as Blockly from 'blockly/core';
import { Order } from 'blockly/python';
import { HAT_ARG, ROWS, catsFor, dynamicOptions, type Arg, type DropdownOptions } from '../blocks/catalog';
import { ICONS } from '../hardware/microbit-data';
import { boardOptions, toMicroPython } from '../codegen/micropython';
import { boardById } from '../hardware/boards';
import type { Expr, Stmt } from './ast';
import type { JBlock, JInput, JWorkspace } from './blockjson';
import { parsePython } from './pyparse';

/* ---------- the placeholder blocks (only ever used here, never in a project) ---------- */
Blockly.common.defineBlocksWithJsonArray([
  { type: 'kb_hole_e', message0: '%1', args0: [{ type: 'field_input', name: 'N', text: '0' }], output: null },
  {
    type: 'kb_hole_s',
    message0: '%1',
    args0: [{ type: 'field_input', name: 'N', text: '0' }],
    previousStatement: null,
    nextStatement: null
  },
  {
    type: 'kb_probe',
    message0: '%1',
    args0: [{ type: 'input_value', name: 'X' }],
    previousStatement: null,
    nextStatement: null
  }
]);
type B = Blockly.Block;
type G = { valueToCode: (b: B, name: string, order: number) => string };
const PROBES = {
  kb_hole_e: (b: B) => [`__H${String(b.getFieldValue('N'))}__`, Order.ATOMIC] as [string, number],
  kb_hole_s: (b: B) => `__S${String(b.getFieldValue('N'))}__\n`,
  kb_probe: (b: B, g: unknown) => `__PX__(${(g as G).valueToCode(b, 'X', Order.NONE) || '0'})\n`
};

/** one block as a pattern */
export interface Template {
  type: string;
  /** the dropdown values this pattern was made with */
  fields: Record<string, string>;
  /** __H<i>__ fills this value input */
  holes: string[];
  /** kbv<i> is this variable field, with its variable type ('' or 'List') */
  vars: [string, string][];
  /** __S<i>__ holds the blocks of this statement input */
  stmts: string[];
  /** the statements of the pattern (a reporter: none) */
  body: Stmt[];
  /** a reporter's pattern */
  expr?: Expr;
  /** names of loop state the pattern keeps (an event: _btn_a_was); they match any name, the same each time */
  state: Set<string>;
  /** a bigger pattern is tried first */
  size: number;
  /** the block is in this board's palette (two blocks with the same code: the palette one wins) */
  palette: boolean;
  /** what kind of value each hole expects (Number / other), to break ties */
  checks: string[];
}
export interface BoardTemplates {
  board: string;
  statements: Template[];
  reporters: Template[];
  hats: Template[];
  /** setup lines: the key of the value -> the name the generator gives it (pin2 for Pin(2, Pin.OUT)) */
  canonical: Map<string, string>;
  /** the keys of every setup statement (skipped when read back) */
  setup: Set<string>;
  /** helper functions the generator writes itself (servo_angle, _show_number, …) */
  helpers: Set<string>;
  /** the keys of the lines at the top of every round of the loop (new MQTT and Bluetooth messages) */
  round: Set<string>;
}

/** a key for comparing code: the tree without line numbers */
export const keyOf = (x: unknown): string => JSON.stringify(x, (k, v: unknown) => (k === 'line' ? undefined : v));

interface Spec {
  type: string;
  kind: 's' | 'r';
  args: Arg[];
  stmts: string[];
}
/** the blocks outside the catalog table that have a fixed Python form */
const EXTRA_SPECS: Spec[] = [
  {
    type: 'mb_showicon',
    kind: 's',
    args: [{ type: 'field_dropdown', name: 'I', options: () => ICONS.map(([name]): [string, string] => [name, name]) }],
    stmts: []
  },
  { type: 'lp_while', kind: 's', args: [{ type: 'input_value', name: 'C' }], stmts: ['DO'] },
  {
    type: 'lp_for',
    kind: 's',
    args: [
      { type: 'field_variable', name: 'VAR' },
      { type: 'input_value', name: 'TO' }
    ],
    stmts: ['DO']
  },
  {
    type: 'lp_foreach',
    kind: 's',
    args: [
      { type: 'field_variable', name: 'VAR' },
      { type: 'field_variable', name: 'L', defaultType: 'List' }
    ],
    stmts: ['DO']
  },
  {
    type: 'math_change',
    kind: 's',
    args: [
      { type: 'field_variable', name: 'VAR' },
      { type: 'input_value', name: 'DELTA' }
    ],
    stmts: []
  }
];
const HAT_SPECS: Spec[] = [
  { type: 'mb_onbutton', kind: 's', args: [], stmts: ['DO'] },
  { type: 'mb_ongesture', kind: 's', args: [], stmts: ['DO'] },
  { type: 'mb_onpin', kind: 's', args: [], stmts: ['DO'] },
  { type: 'mb_onlogo', kind: 's', args: [], stmts: ['DO'] },
  { type: 'lp_every', kind: 's', args: [{ type: 'input_value', name: 'MS' }], stmts: ['DO'] },
  { type: 'bd_ontouch', kind: 's', args: [], stmts: ['DO'] },
  { type: 'mq_onmsg', kind: 's', args: [], stmts: ['DO'] },
  { type: 'bt_onrecv', kind: 's', args: [], stmts: ['DO'] }
];

const options = (a: Arg): DropdownOptions =>
  typeof a.options === 'function' ? a.options() : Array.isArray(a.options) ? a.options : [];
/** every combination of the dropdowns of a block (at most `cap`) */
function combos(args: Arg[], cap = 600): Record<string, string>[] {
  let out: Record<string, string>[] = [{}];
  for (const a of args) {
    if (a.type !== 'field_dropdown') continue;
    const vals = [...new Set(options(a).map((o) => o[1]))];
    out = out.flatMap((c) => vals.map((v) => ({ ...c, [a.name]: v }))).slice(0, cap);
  }
  return out;
}

/** the block of one variant, with placeholders in its sockets */
function variantBlock(
  spec: Spec,
  fields: Record<string, string>
): { block: JBlock; meta: Omit<Template, 'body' | 'size' | 'palette' | 'state'> } {
  const holes: string[] = [];
  const vars: [string, string][] = [];
  const checks: string[] = [];
  const f: Record<string, unknown> = { ...fields };
  const inputs: Record<string, JInput> = {};
  for (const a of spec.args) {
    if (a.type === 'input_value') {
      inputs[a.name] = { block: { type: 'kb_hole_e', fields: { N: String(holes.length) } } };
      holes.push(a.name);
      checks.push(a.check ?? '');
    } else if (a.type === 'field_variable') {
      const list = a.defaultType === 'List';
      f[a.name] = { id: list ? 'kbvar1' : 'kbvar0' };
      vars.push([a.name, list ? 'List' : '']);
    }
  }
  spec.stmts.forEach((s, i) => (inputs[s] = { block: { type: 'kb_hole_s', fields: { N: String(i) } } }));
  return {
    block: { type: spec.type, fields: f, inputs },
    meta: { type: spec.type, fields, holes, vars, stmts: spec.stmts, checks }
  };
}
const VARS = [
  { name: 'kbv0', id: 'kbvar0' },
  { name: 'kbv1', id: 'kbvar1', type: 'List' }
];
const chainBlocks = (blocks: JBlock[]): JBlock | undefined => {
  for (let i = blocks.length - 2; i >= 0; i--) (blocks[i] as JBlock).next = { block: blocks[i + 1] as JBlock };
  return blocks[0];
};
const dedent = (code: string) => code.replace(/^ {4}/gm, '');

/** size of a pattern without its placeholders: one that spells out more is more particular and is tried
    first (pin2.value(1), "built-in LED on", before pin2.value(__H0__), "digital write pin 2") */
const sizeOf = (x: unknown): number =>
  JSON.stringify(x, (k, v: unknown) => {
    if (k === 'line') return undefined;
    const id = (v as { k?: string; id?: string } | null)?.k === 'name' ? (v as { id: string }).id : '';
    return /^(__H\d+__|__S\d+__|kbv\d+)$/.test(id) ? 0 : v;
  }).length;

function paletteTypes(board: string): Set<string> {
  const p = boardById(board);
  const out = new Set<string>();
  for (const c of catsFor(p.family, p.caps))
    for (const item of c.items) out.add(/type="([^"]+)"/.exec(item)?.[1] ?? item);
  return out;
}

const cache = new Map<string, BoardTemplates>();
/** the patterns of a board (made once, then kept) */
export function templatesFor(board: string): BoardTemplates {
  const hit = cache.get(board);
  if (hit) return hit;
  const target = boardById(board);
  const saved = { ...dynamicOptions };
  Object.assign(dynamicOptions, boardOptions(target));
  try {
    const made = build(board);
    cache.set(board, made);
    return made;
  } finally {
    Object.assign(dynamicOptions, saved);
  }
}

function build(board: string): BoardTemplates {
  const palette = paletteTypes(board);
  const out: BoardTemplates = {
    board,
    statements: [],
    reporters: [],
    hats: [],
    canonical: new Map(),
    setup: new Set(),
    round: new Set(),
    helpers: new Set()
  };
  const seen = new Set<string>();
  const collectSetup = (parts: ReturnType<typeof toMicroPython>['parts']) => {
    for (const [name, text] of parts.setup) {
      try {
        const body = parsePython(text).body;
        const first = body[0];
        /* only objects (Pin(2, Pin.OUT), ADC(…)): a plain value like _tempo = 120 names nothing */
        const made = first?.k === 'assign' && (first.value.k === 'call' || first.value.k === 'attr');
        if (made && first.target.k === 'name' && first.target.id === name && !first.op) {
          const k = keyOf(first.value);
          if (!out.canonical.has(k)) out.canonical.set(k, name);
        }
        for (const s of body) out.setup.add(keyOf(s));
      } catch {
        /* a setup line the reader can't read is never typed back either */
      }
    }
    /* a helper can hold several functions (MQTT: connect, send, listen, poll): each is the program's own */
    for (const [name, text] of parts.helpers) {
      out.helpers.add(name);
      for (const m of String(text).matchAll(/^def (\w+)\(/gm)) if (m[1]) out.helpers.add(m[1]);
    }
  };

  /* ---------- statements and reporters: one run per batch, the variants split by marker lines ---------- */
  const specs: Spec[] = [
    ...ROWS.map((r): Spec => ({ type: r[0], kind: r[5] === 's' ? 's' : 'r', args: r[2], stmts: [] })),
    ...EXTRA_SPECS
  ];
  /* a pin the program also toggles is written another way on the micro:bit: those go in a run of their own */
  /* and "set pull" takes the pin's setup line out of the setup: it goes in a run of its own too, so the setup
     lines of the other runs stay whole */
  const alone = new Set(['bd_toggle', 'bd_pull']);
  const batches = [
    specs.filter((s) => !alone.has(s.type)),
    specs.filter((s) => s.type === 'bd_toggle' || s.type === 'pn_dwrite'),
    specs.filter((s) => s.type === 'bd_pull')
  ];
  for (const batch of batches) {
    const metas: Omit<Template, 'body' | 'size' | 'palette' | 'state'>[] = [];
    const kinds: ('s' | 'r')[] = [];
    const blocks: JBlock[] = [];
    for (const spec of batch) {
      for (const fields of combos(spec.args)) {
        const { block, meta } = variantBlock(spec, fields);
        blocks.push({ type: 'kb_hole_s', fields: { N: `M${metas.length}` } });
        blocks.push(spec.kind === 's' ? block : { type: 'kb_probe', inputs: { X: { block } } });
        metas.push(meta);
        kinds.push(spec.kind);
      }
    }
    const ws: JWorkspace = {
      blocks: {
        languageVersion: 0,
        blocks: [{ type: 'mb_onstart', inputs: { DO: { block: chainBlocks(blocks) as JBlock } } }]
      },
      variables: VARS
    };
    const res = toMicroPython(ws, board, PROBES);
    if (!batch.some((x) => x.type === 'bd_pull')) collectSetup(res.parts);
    /* the on start code comes already without its indent */
    const code = res.parts.start.join('');
    const chunks = new Map<number, string[]>();
    let cur = -1;
    for (const line of code.split('\n')) {
      const m = /^__SM(\d+)__$/.exec(line);
      if (m) {
        cur = Number(m[1]);
        chunks.set(cur, []);
      } else if (cur >= 0) chunks.get(cur)?.push(line);
    }
    metas.forEach((meta, i) => {
      const text = (chunks.get(i) ?? []).join('\n');
      let body: Stmt[];
      try {
        body = parsePython(text).body;
      } catch {
        return;
      }
      const isPalette = palette.has(meta.type);
      if (kinds[i] === 's') {
        /* a stand-in (pass  # type) is no pattern: the block does not run on this board */
        if (!body.length || body.every((s) => s.k === 'pass')) return;
        const k = 's' + meta.type + keyOf(body);
        if (seen.has(k)) return;
        seen.add(k);
        out.statements.push({ ...meta, body, size: sizeOf(body), palette: isPalette, state: new Set() });
      } else {
        const only = body[0];
        if (body.length !== 1 || only?.k !== 'expr' || only.e.k !== 'call' || only.e.args.length !== 1) return;
        const expr = only.e.args[0] as Expr;
        /* a literal is a stand-in (or bd_level's 1 and 0): it would turn every 1 in the code into that block */
        if (expr.k === 'num' || expr.k === 'str' || expr.k === 'bool') return;
        if (expr.k === 'name' && !expr.id.startsWith('_')) return;
        const k = 'r' + meta.type + keyOf(expr);
        if (seen.has(k)) return;
        seen.add(k);
        out.reporters.push({ ...meta, body: [], expr, size: sizeOf(expr), palette: isPalette, state: new Set() });
      }
    });
  }

  /* ---------- events: one run per variant (their loop entries can't be split by markers) ---------- */
  for (const spec of HAT_SPECS) {
    const arg = HAT_ARG[spec.type];
    const fieldArgs: Arg[] = [];
    if (arg) {
      const def = Blockly.Blocks[spec.type] ? hatOptions(spec.type, arg) : [];
      fieldArgs.push({ type: 'field_dropdown', name: arg, options: def });
    }
    for (const fields of combos(fieldArgs)) {
      const { block, meta } = variantBlock({ ...spec, args: [...fieldArgs, ...spec.args] }, fields);
      const ws: JWorkspace = { blocks: { languageVersion: 0, blocks: [block] }, variables: VARS };
      const res = toMicroPython(ws, board, PROBES);
      if (res.unsupported.length || res.parts.loop.length !== 1) continue;
      collectSetup(res.parts);
      for (const line of res.parts.round)
        try {
          for (const s of parsePython(dedent(line)).body) out.round.add(keyOf(s));
        } catch {
          /* never typed back either */
        }
      let body: Stmt[];
      try {
        body = parsePython(dedent(res.parts.loop[0] as string)).body;
      } catch {
        continue;
      }
      out.hats.push({
        ...meta,
        body,
        size: sizeOf(body),
        palette: palette.has(spec.type),
        state: new Set(res.parts.loopState.map(([n]) => n))
      });
    }
  }
  const order = (a: Template, b: Template) => b.size - a.size || Number(b.palette) - Number(a.palette);
  out.statements.sort(order);
  out.reporters.sort(order);
  out.hats.sort(order);
  return out;
}

/** the dropdown choices of an event block's field, read from its definition */
function hatOptions(type: string, field: string): DropdownOptions {
  const ws = new Blockly.Workspace();
  try {
    const b = ws.newBlock(type);
    const f = b.getField(field) as unknown as { getOptions?: (cache: boolean) => DropdownOptions } | null;
    return f?.getOptions?.(false) ?? [];
  } catch {
    /* a board without such pins (touch pads on a micro:bit): no choices, so no pattern */
    return [];
  } finally {
    ws.dispose();
  }
}
