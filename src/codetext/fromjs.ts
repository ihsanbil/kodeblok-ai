/* JavaScript view -> blocks: reads the code a student typed (the form js-text.ts writes) back into blocks.
   Code that has no block yet becomes a message with its line; the project's blocks then stay as they were. */
import { ROWS, type Arg, type Row } from '../blocks/catalog';
import { ICONS } from '../hardware/microbit-data';
import { LED_NAMES } from '../blocks/register';
import { FIELD_NAMED, JS_HATS, extCall, rowCall } from '../codegen/js-text';
import { allExtensions } from '../extensions/registry';
import { extBlockType, type ExtBlock, type Manifest } from '../extensions/manifest';
import { t } from '../i18n';
import { CodeError, type CodeIssue, type Expr, type Stmt } from './ast';
import {
  Vars,
  asInput,
  chain,
  dotted,
  exprText,
  numShadow,
  type JBlock,
  type JInput,
  type JWorkspace,
  type ReadResult
} from './blockjson';
import { parseJavaScript } from './jsparse';
import { mergeIntoProject } from './merge';
import { nearest } from './near';

type Target = { kind: 'row'; row: Row; field?: [string, string] } | { kind: 'ext'; m: Manifest; b: ExtBlock };

/** option values of a catalog dropdown (null when the list follows the board and any value is allowed) */
const optionValues = (a: Arg): string[] | null => (Array.isArray(a.options) ? a.options.map((o) => o[1]) : null);
const fnOptionValues = (a: Arg): string[] =>
  typeof a.options === 'function' ? a.options().map((o) => o[1]) : (optionValues(a) ?? []);

function callTable(): Map<string, Target> {
  const out = new Map<string, Target>();
  for (const row of ROWS) {
    const f = FIELD_NAMED[row[0]];
    if (f) {
      const arg = row[2].find((a) => a.name === f);
      for (const v of arg ? fnOptionValues(arg) : []) out.set(rowCall(row, v), { kind: 'row', row, field: [f, v] });
    } else if (!out.has(rowCall(row))) out.set(rowCall(row), { kind: 'row', row });
  }
  for (const m of allExtensions()) for (const b of m.blocks) out.set(extCall(m, b), { kind: 'ext', m, b });
  return out;
}
const HAT_BY_CALL = new Map(Object.entries(JS_HATS).map(([type, h]) => [h.call, { type, ...h }]));
const ARITH: Record<string, string> = { '+': 'ADD', '-': 'MINUS', '*': 'MULTIPLY', '/': 'DIVIDE', '**': 'POWER' };
const COMPARE: Record<string, string> = { '==': 'EQ', '!=': 'NEQ', '<': 'LT', '<=': 'LTE', '>': 'GT', '>=': 'GTE' };
const JS_OWNS = new Set(['mb_onstart', ...Object.keys(JS_HATS)]);

/** Read the JavaScript view into the project's blocks. `old` is the project as it is (ids, places, loose blocks). */
export function fromJavaScript(code: string, old: JWorkspace | null): ReadResult {
  let parsed: ReturnType<typeof parseJavaScript>;
  try {
    parsed = parseJavaScript(code);
  } catch (e) {
    if (e instanceof CodeError) return { json: null, issues: [{ line: e.line, message: e.message }] };
    throw e;
  }
  const calls = callTable();
  const vars = new Vars(old?.variables ?? []);
  const issues: CodeIssue[] = [];
  const fail = (line: number, message: string): never => {
    throw new CodeError(line, message);
  };
  /* every name the program gives a value is a variable; a list starts as [] */
  const declare = (s: Stmt) => {
    if (s.k === 'assign' && s.target.k === 'name') vars.get(s.target.id, s.value.k === 'list' ? 'List' : '');
    if (s.k === 'for' || s.k === 'cfor') {
      if (s.k === 'cfor' && s.cmp === '<' && !vars.has(s.v)) return;
      vars.get(s.v);
    }
  };
  const walk = (list: Stmt[]) => {
    for (const s of list) {
      declare(s);
      if ('body' in s && Array.isArray(s.body)) walk(s.body);
      if (s.k === 'if') walk(s.orelse);
      if (s.k === 'expr' && s.e.k === 'call') for (const a of s.e.args) if (a.k === 'func') walk(a.body);
    }
  };
  /* declarations first (let x = 0 at the top), so a loop over a name declared later still finds it */
  for (const s of parsed.body) if (s.k === 'assign' && s.decl && s.target.k === 'name') declare(s);
  walk(parsed.body);

  /** "There is no block for basic.showNumbr(…) yet." and, for a slip, "Did you mean basic.showNumber?" */
  const noBlock = (e: Expr): string => {
    const msg = t('There is no block for {code} yet.', { code: exprText(e) });
    const name = e.k === 'call' ? dotted(e.fn) : '';
    const near = name
      ? nearest(name, [...calls.keys(), ...HAT_BY_CALL.keys(), 'basic.showLeds', 'basic.showIcon'])
      : null;
    return near ? `${msg} ${t('Did you mean {name}?', { name: near })}` : msg;
  };
  const varField = (e: Expr, line: number, type = ''): { id: string } => {
    if (e.k !== 'name') fail(line, t('Expected the name of a variable here.'));
    const n = (e as { id: string }).id;
    if (!vars.has(n))
      fail(line, t('"{name}" is not a variable yet. Give it a value first: let {name} = 0', { name: n }));
    return { id: vars.get(n, type).id };
  };

  /* ---------- expressions ---------- */
  function value(e: Expr, line: number): JInput {
    return asInput(expr(e, line));
  }
  function expr(e: Expr, line: number): JBlock {
    switch (e.k) {
      case 'num':
        return { type: 'math_number', fields: { NUM: e.v } };
      case 'str':
      case 'tmpl':
        return { type: 'text', fields: { TEXT: e.v } };
      case 'bool':
        return { type: 'logic_boolean', fields: { BOOL: e.v ? 'TRUE' : 'FALSE' } };
      case 'name':
        return { type: 'variables_get', fields: { VAR: varField(e, line) } };
      case 'bin':
        if (e.op === '%') return { type: 'mt_rem', inputs: { A: value(e.a, line), B: value(e.b, line) } };
        if (ARITH[e.op])
          return {
            type: 'math_arithmetic',
            fields: { OP: ARITH[e.op] },
            inputs: { A: value(e.a, line), B: value(e.b, line) }
          };
        break;
      case 'un':
        if (e.op === 'not') return { type: 'logic_negate', inputs: { BOOL: value(e.e, line) } };
        return { type: 'math_arithmetic', fields: { OP: 'MINUS' }, inputs: { A: numShadow(0), B: value(e.e, line) } };
      case 'cmp':
        if (COMPARE[e.op])
          return {
            type: 'logic_compare',
            fields: { OP: COMPARE[e.op] },
            inputs: { A: value(e.a, line), B: value(e.b, line) }
          };
        break;
      case 'logic':
        return {
          type: 'logic_operation',
          fields: { OP: e.op === 'and' ? 'AND' : 'OR' },
          inputs: { A: value(e.a, line), B: value(e.b, line) }
        };
      case 'call': {
        const b = callBlock(e, line, false);
        if (b) return b;
        break;
      }
    }
    return fail(line, noBlock(e));
  }

  /** a catalog or extension call as a block; null when the call is not one of them */
  function callBlock(e: Extract<Expr, { k: 'call' }>, line: number, statement: boolean): JBlock | null {
    const name = dotted(e.fn);
    const target = calls.get(name);
    if (!target) return null;
    const isStmt = target.kind === 'row' ? target.row[5] === 's' : target.b.kind === 'statement';
    if (isStmt !== statement)
      fail(
        line,
        statement
          ? t('{name} gives a value. Use it inside another block, for example in an if.', { name })
          : t('{name} does something but gives no value. Put it on a line of its own.', { name })
      );
    if (target.kind === 'row') {
      const args = target.row[2].filter((a) => a.name !== target.field?.[0]);
      if (e.args.length !== args.length)
        fail(line, t('{name} needs {n} values between ( and ).', { name, n: String(args.length) }));
      const b: JBlock = { type: target.row[0], fields: {}, inputs: {} };
      if (target.field) (b.fields as Record<string, unknown>)[target.field[0]] = target.field[1];
      args.forEach((a, i) => {
        const x = e.args[i] as Expr;
        if (a.type === 'input_value') (b.inputs as Record<string, JInput>)[a.name] = value(x, line);
        else if (a.type === 'field_variable')
          (b.fields as Record<string, unknown>)[a.name] = varField(x, line, a.defaultType ?? '');
        else (b.fields as Record<string, unknown>)[a.name] = choice(x, a, line, name);
      });
      return b;
    }
    const { m, b: eb } = target;
    if (e.args.length !== eb.args.length)
      fail(line, t('{name} needs {n} values between ( and ).', { name, n: String(eb.args.length) }));
    const b: JBlock = { type: extBlockType(m.id, eb.id), fields: {}, inputs: {} };
    eb.args.forEach((a, i) => {
      const x = e.args[i] as Expr;
      if (a.type === 'number' || a.type === 'text') (b.inputs as Record<string, JInput>)[`A${i}`] = value(x, line);
      else {
        if (x.k !== 'str') fail(line, t('Write this choice in quotes, like "{v}".', { v: String(a.default ?? '') }));
        const v = (x as { v: string }).v;
        if (a.type === 'dropdown' && a.options && !a.options.some((o) => o[1] === v))
          fail(line, t('"{v}" is not one of the choices of {name}.', { v, name }));
        (b.fields as Record<string, unknown>)[`A${i}`] = v;
      }
    });
    return b;
  }
  function choice(x: Expr, a: Arg, line: number, name: string): string {
    if (x.k !== 'str')
      return fail(line, t('Write this choice in quotes, like "{v}".', { v: fnOptionValues(a)[0] ?? 'A' }));
    const allowed = optionValues(a);
    if (allowed && !allowed.includes(x.v))
      fail(line, t('"{v}" is not one of the choices of {name}.', { v: x.v, name }));
    return x.v;
  }

  /* ---------- statements ---------- */
  /** the blocks of a list of lines; a line that can't become a block is noted and the others still are read */
  function body(list: Stmt[]): JBlock | undefined {
    const out: JBlock[] = [];
    for (const s of list) {
      try {
        out.push(...stmt(s));
      } catch (e) {
        if (!(e instanceof CodeError)) throw e;
        issues.push({ line: e.line, message: e.message });
      }
    }
    return chain(out);
  }
  const stmtInput = (list: Stmt[]): Record<string, JInput> => {
    const b = body(list);
    return b ? { DO: { block: b } } : {};
  };
  function stmt(s: Stmt): JBlock[] {
    switch (s.k) {
      case 'pass':
        return [];
      case 'assign': {
        if (s.target.k !== 'name') return fail(s.line, t('Only a name can get a value with =. To compare, use ==.'));
        const v = varField(s.target, s.line, s.value.k === 'list' ? 'List' : '');
        if (s.value.k === 'list') {
          if (s.value.items.length) fail(s.line, t('A list starts empty here: write [] and add values with blocks.'));
          return [];
        }
        if (s.op === '+')
          return [{ type: 'math_change', fields: { VAR: v }, inputs: { DELTA: value(s.value, s.line) } }];
        if (s.op === '-' && s.value.k === 'num')
          return [{ type: 'math_change', fields: { VAR: v }, inputs: { DELTA: numShadow(-s.value.v) } }];
        const val: Expr = s.op ? { k: 'bin', op: s.op, a: s.target, b: s.value } : s.value;
        return [{ type: 'variables_set', fields: { VAR: v }, inputs: { VALUE: value(val, s.line) } }];
      }
      case 'if': {
        const b: JBlock = { type: 'controls_if', inputs: {} };
        let n = 0;
        let cur: Stmt = s;
        const inputs = b.inputs as Record<string, JInput>;
        for (;;) {
          const c = cur as Extract<Stmt, { k: 'if' }>;
          inputs['IF' + n] = value(c.test, c.line);
          const inner = body(c.body);
          if (inner) inputs['DO' + n] = { block: inner };
          const only = c.orelse.length === 1 ? c.orelse[0] : undefined;
          if (only && only.k === 'if') {
            n++;
            cur = only;
            continue;
          }
          if (c.orelse.length) {
            const e = body(c.orelse.filter((x) => x.k !== 'pass'));
            if (e) inputs.ELSE = { block: e };
          }
          b.extraState = { ...(n ? { elseIfCount: n } : {}), ...(c.orelse.length ? { hasElse: true } : {}) };
          if (!n && !c.orelse.length) delete b.extraState;
          return [b];
        }
      }
      case 'while':
        return [{ type: 'lp_while', inputs: { C: value(s.test, s.line), ...stmtInput(s.body) } }];
      case 'cfor': {
        if (s.from.k !== 'num' || s.from.v !== 0) fail(s.line, t('A loop here counts from 0: write let i = 0.'));
        if (s.cmp === '<' && !vars.has(s.v))
          return [{ type: 'controls_repeat_ext', inputs: { TIMES: value(s.to, s.line), ...stmtInput(s.body) } }];
        return [
          {
            type: 'lp_for',
            fields: { VAR: { id: vars.get(s.v).id } },
            inputs: {
              TO: value(s.cmp === '<=' ? s.to : { k: 'bin', op: '-', a: s.to, b: { k: 'num', v: 1 } }, s.line),
              ...stmtInput(s.body)
            }
          }
        ];
      }
      case 'for':
        return [
          {
            type: 'lp_foreach',
            fields: { VAR: { id: vars.get(s.v).id }, L: varField(s.iter, s.line, 'List') },
            inputs: stmtInput(s.body)
          }
        ];
      case 'break':
      case 'continue':
        return [{ type: 'controls_flow_statements', fields: { FLOW: s.k === 'break' ? 'BREAK' : 'CONTINUE' } }];
      case 'expr': {
        if (s.e.k !== 'call') return fail(s.line, t('This line does nothing. Call a block like basic.showNumber(1).'));
        const name = dotted(s.e.fn);
        if (HAT_BY_CALL.has(name))
          return fail(s.line, t('{name}( … ) goes at the left edge, not inside other code.', { name }));
        if (name === 'basic.showLeds') return [showLeds(s.e, s.line)];
        if (name === 'basic.showIcon') {
          const a = s.e.args[0];
          if (s.e.args.length !== 1 || a?.k !== 'str' || !ICONS.some(([n]) => n === a.v))
            fail(s.line, t('Write the name of an icon in quotes, like basic.showIcon("Heart").'));
          return [{ type: 'mb_showicon', fields: { I: (a as { v: string }).v } }];
        }
        const b = callBlock(s.e, s.line, true);
        if (b) return [b];
        return fail(s.line, noBlock(s.e));
      }
      case 'def':
        return fail(s.line, t('Making your own functions in code is not supported yet. Use My Blocks.'));
      default:
        return fail(s.line, t('There is no block for this line yet.'));
    }
  }
  function showLeds(e: Extract<Expr, { k: 'call' }>, line: number): JBlock {
    const a = e.args[0];
    const marks = a && (a.k === 'tmpl' || a.k === 'str') ? a.v.replace(/\s+/g, '') : '';
    if (e.args.length !== 1 || !/^[#.]{25}$/.test(marks))
      fail(line, t('show leds needs 5 rows of 5 marks: # is on, . is off.'));
    const fields: Record<string, unknown> = {};
    LED_NAMES.forEach((n, i) => (fields[n] = marks[i] === '#'));
    return { type: 'mb_showleds', fields };
  }

  /* ---------- the whole program ---------- */
  const start: JBlock[] = [];
  const tops: JBlock[] = [];
  for (const s of parsed.body) {
    try {
      if (s.k === 'assign' && s.decl) {
        /* let x = 0 (and let list = []) only make the variable; another value also sets it */
        if ((s.value.k === 'num' && s.value.v === 0) || s.value.k === 'list') {
          if (s.value.k === 'list' && s.value.items.length)
            fail(s.line, t('A list starts empty here: write [] and add values with blocks.'));
          continue;
        }
        start.push(...stmt({ ...s, decl: false }));
        continue;
      }
      if (s.k === 'expr' && s.e.k === 'call' && HAT_BY_CALL.has(dotted(s.e.fn))) {
        const hat = HAT_BY_CALL.get(dotted(s.e.fn)) as (typeof JS_HATS)[string] & { type: string };
        const want = hat.args.length + (hat.input ? 1 : 0) + 1;
        const fn = s.e.args[want - 1];
        if (s.e.args.length !== want || fn?.k !== 'func')
          fail(s.line, t('{name} needs its code inside function () {braces}.', { name: hat.call, braces: '{ }' }));
        const b: JBlock = { type: hat.type, fields: {}, inputs: {} };
        hat.args.forEach((f, i) => {
          const x = (s.e as { args: Expr[] }).args[i] as Expr;
          if (x.k !== 'str') fail(s.line, t('Write this choice in quotes, like "{v}".', { v: 'A' }));
          (b.fields as Record<string, unknown>)[f] = (x as { v: string }).v;
        });
        if (hat.input)
          (b.inputs as Record<string, JInput>)[hat.input] = value(s.e.args[hat.args.length] as Expr, s.line);
        const inner = body((fn as { body: Stmt[] }).body);
        if (inner) (b.inputs as Record<string, JInput>).DO = { block: inner };
        tops.push(b);
        continue;
      }
      start.push(...stmt(s));
    } catch (e) {
      if (!(e instanceof CodeError)) throw e;
      issues.push({ line: e.line, message: e.message });
    }
  }
  if (issues.length) return { json: null, issues };
  const hadStart = (old?.blocks?.blocks ?? []).some((b) => b.type === 'mb_onstart');
  if (start.length || hadStart) {
    const first = chain(start);
    tops.unshift({ type: 'mb_onstart', inputs: first ? { DO: { block: first } } : {} });
  }
  return { json: mergeIntoProject(old, tops, vars.all(), (type) => JS_OWNS.has(type)), issues };
}
