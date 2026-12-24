/* Python view -> blocks: reads MicroPython a student typed back into blocks, with the patterns of
   pytemplates.ts (made from the real generator, per board).
   The shape of the program is the one micropython.ts writes: imports and setup lines (skipped), variables
   (x = 0), the "on start" code, then one `while True:` loop that holds "forever" and the event blocks.
   A student may also write it more freely: led = Pin(2, Pin.OUT) names the pin object of pin 2,
   display.scroll("Hi") needs no str(), and time.sleep(0.5) is "pause 500 ms".
   Code that has no block yet becomes a message with its line; the project's blocks then stay as they were. */
import { LED_NAMES } from '../blocks/register';
import { PROGRAM_NAMES } from '../codegen/micropython';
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
import { mergeIntoProject } from './merge';
import { nearest } from './near';
import { parsePython } from './pyparse';
import { keyOf, templatesFor, type BoardTemplates, type Template } from './pytemplates';

/* ---------- matching code against a pattern ---------- */
interface Binds {
  /** how many times a value had to be folded or unwrapped: an exact match beats a loose one */
  fuzz: number;
  h: Map<number, Expr>;
  s: Map<number, Stmt[]>;
  v: Map<number, string>;
  st: Map<string, string>;
  state: Set<string>;
}
const newBinds = (state: Set<string> = new Set()): Binds => ({
  fuzz: 0,
  h: new Map(),
  s: new Map(),
  v: new Map(),
  st: new Map(),
  state
});
const copy = (b: Binds): Binds => ({
  fuzz: b.fuzz,
  h: new Map(b.h),
  s: new Map(b.s),
  v: new Map(b.v),
  st: new Map(b.st),
  state: b.state
});
const restore = (b: Binds, from: Binds) => {
  b.fuzz = from.fuzz;
  b.h = from.h;
  b.s = from.s;
  b.v = from.v;
  b.st = from.st;
};
const HOLE = /^__H(\d+)__$/;
const SHOLE = /^__S(\d+)__$/;
const VHOLE = /^kbv(\d+)$/;
const same = (a: unknown, b: unknown) => keyOf(a) === keyOf(b);

/** a stand-in name hole: bind it, or check it is the same name as before */
function bindName(map: Map<string | number, string>, key: string | number, name: string): boolean {
  const was = map.get(key);
  if (was === undefined) {
    map.set(key, name);
    return true;
  }
  return was === name;
}

/** the value of a numeric pattern for x in its one hole (NaN when it is not plain arithmetic) */
function evalNum(t: Expr, x: number): number {
  switch (t.k) {
    case 'num':
      return t.v;
    case 'name':
      return HOLE.test(t.id) ? x : NaN;
    case 'un':
      return t.op === '-' ? -evalNum(t.e, x) : NaN;
    case 'bin': {
      const a = evalNum(t.a, x);
      const b = evalNum(t.b, x);
      switch (t.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return a / b;
        case '//':
          return Math.floor(a / b);
        case '%':
          return a % b;
        case '**':
          return a ** b;
      }
      return NaN;
    }
    case 'call': {
      const fn = dotted(t.fn);
      const args = t.args.map((a) => evalNum(a, x));
      if (t.kw.length) return NaN;
      if (fn === 'int' && args.length === 1) return Math.trunc(args[0] as number);
      if (fn === 'float' && args.length === 1) return args[0] as number;
      if (fn === 'round' && args.length === 1) return Math.round(args[0] as number);
      if (fn === 'abs' && args.length === 1) return Math.abs(args[0] as number);
      if (fn === 'max' && args.length) return Math.max(...args);
      if (fn === 'min' && args.length) return Math.min(...args);
      return NaN;
    }
  }
  return NaN;
}
const holesIn = (t: unknown): number[] => [...keyOf(t).matchAll(/"__H(\d+)__"/g)].map((m) => Number(m[1]));

/** a literal number in the code against a pattern that folds its value (time.sleep((H) / 1000) and 0.5) */
function fold(t: Expr, y: number, b: Binds): boolean {
  const hs = [...new Set(holesIn(t))];
  if (hs.length !== 1 || t.k === 'name') return false;
  const h = hs[0] as number;
  const f = (x: number) => evalNum(t, x);
  const f0 = f(0);
  const slope = (f(1000) - f0) / 1000;
  if (!Number.isFinite(f0) || !Number.isFinite(slope)) return false;
  const guesses = [y];
  if (slope) {
    const x = (y - f0) / slope;
    guesses.unshift(Number(x.toFixed(6)), Math.round(x));
  }
  for (const x of guesses) {
    if (!Number.isFinite(x) || Math.abs(f(x) - y) > 1e-6) continue;
    const was = b.h.get(h);
    if (was && !(was.k === 'num' && Math.abs(was.v - x) < 1e-9)) return false;
    b.h.set(h, { k: 'num', v: x });
    return true;
  }
  return false;
}
/** the inside of a safety wrapper the generator adds (int(x), max(0, min(1023, x)), str(x) as a call value) */
function unwrap(t: Expr, arg: boolean): Expr | null {
  if (t.k !== 'call' || t.kw.length) return null;
  const fn = dotted(t.fn);
  if ((fn === 'int' || fn === 'float' || (fn === 'str' && arg)) && t.args.length === 1) return t.args[0] as Expr;
  if ((fn === 'max' || fn === 'min') && t.args.length === 2) {
    const [a, c] = t.args as [Expr, Expr];
    if (a.k === 'num' && c.k !== 'num') return c;
    if (c.k === 'num' && a.k !== 'num') return a;
  }
  return null;
}

/** does the code `e` have the shape of the pattern `t`? root: the pattern of a reporter (no folding there) */
function matchExpr(t: Expr, e: Expr, b: Binds, arg = false, root = false): boolean {
  if (t.k === 'name') {
    const h = HOLE.exec(t.id);
    if (h) {
      const n = Number(h[1]);
      const was = b.h.get(n);
      if (was) return same(was, e);
      b.h.set(n, e);
      return true;
    }
    const v = VHOLE.exec(t.id);
    if (v) return e.k === 'name' && bindName(b.v as Map<string | number, string>, Number(v[1]), e.id);
    if (b.state.has(t.id)) return e.k === 'name' && bindName(b.st as Map<string | number, string>, t.id, e.id);
  }
  const before = copy(b);
  if (structural(t, e, b)) return true;
  restore(b, before);
  if (root) return false;
  if (e.k === 'num' && fold(t, e.v, b)) {
    b.fuzz++;
    return true;
  }
  restore(b, copy(before));
  const inner = unwrap(t, arg);
  if (inner && matchExpr(inner, e, b, arg)) {
    b.fuzz++;
    return true;
  }
  restore(b, before);
  return false;
}
function structural(t: Expr, e: Expr, b: Binds): boolean {
  if (t.k !== e.k) return false;
  switch (t.k) {
    case 'num':
      return Math.abs(t.v - (e as { v: number }).v) < 1e-9;
    case 'str':
    case 'tmpl':
    case 'bool':
      return t.v === (e as { v: unknown }).v;
    case 'none':
      return true;
    case 'name':
      return t.id === (e as { id: string }).id;
    case 'attr': {
      const x = e as typeof t;
      return t.name === x.name && matchExpr(t.obj, x.obj, b);
    }
    case 'call': {
      const x = e as typeof t;
      if (t.args.length !== x.args.length || t.kw.length !== x.kw.length) return false;
      if (!matchExpr(t.fn, x.fn, b)) return false;
      for (let i = 0; i < t.args.length; i++)
        if (!matchExpr(t.args[i] as Expr, x.args[i] as Expr, b, true)) return false;
      for (const [k, tv] of t.kw) {
        const xv = x.kw.find(([n]) => n === k)?.[1];
        if (!xv || !matchExpr(tv, xv, b, true)) return false;
      }
      return true;
    }
    case 'index': {
      const x = e as typeof t;
      return matchExpr(t.obj, x.obj, b) && matchExpr(t.idx, x.idx, b);
    }
    case 'slice': {
      const x = e as typeof t;
      const part = (p: Expr | null, q: Expr | null) => (p === null ? q === null : q !== null && matchExpr(p, q, b));
      return matchExpr(t.obj, x.obj, b) && part(t.lo, x.lo) && part(t.hi, x.hi);
    }
    case 'un': {
      const x = e as typeof t;
      return t.op === x.op && matchExpr(t.e, x.e, b);
    }
    case 'bin':
    case 'cmp':
    case 'logic': {
      const x = e as typeof t;
      return t.op === x.op && matchExpr(t.a, x.a, b) && matchExpr(t.b, x.b, b);
    }
    case 'cond': {
      const x = e as typeof t;
      return matchExpr(t.c, x.c, b) && matchExpr(t.a, x.a, b) && matchExpr(t.b, x.b, b);
    }
    case 'list':
    case 'tuple': {
      const x = e as typeof t;
      return t.items.length === x.items.length && t.items.every((it, i) => matchExpr(it, x.items[i] as Expr, b));
    }
    case 'dict': {
      const x = e as typeof t;
      return (
        t.items.length === x.items.length &&
        t.items.every(
          ([k, v], i) =>
            matchExpr(k, (x.items[i] as [Expr, Expr])[0], b) && matchExpr(v, (x.items[i] as [Expr, Expr])[1], b)
        )
      );
    }
    case 'func':
      return false;
  }
}
const noPass = (l: Stmt[]) => l.filter((s) => s.k !== 'pass');
function matchList(tl: Stmt[], sl: Stmt[], b: Binds): boolean {
  const tt = noPass(tl);
  const ss = noPass(sl);
  const last = tt[tt.length - 1];
  const hole = last?.k === 'expr' && last.e.k === 'name' ? SHOLE.exec(last.e.id) : null;
  if (hole) {
    const head = tt.length - 1;
    if (ss.length < head) return false;
    for (let i = 0; i < head; i++) if (!matchStmt(tt[i] as Stmt, ss[i] as Stmt, b)) return false;
    b.s.set(Number(hole[1]), ss.slice(head));
    return true;
  }
  if (tt.length !== ss.length) return false;
  return tt.every((s, i) => matchStmt(s, ss[i] as Stmt, b));
}
function matchStmt(t: Stmt, s: Stmt, b: Binds): boolean {
  if (t.k !== s.k) return false;
  switch (t.k) {
    case 'expr':
      return matchExpr(t.e, (s as typeof t).e, b);
    case 'assign': {
      const x = s as typeof t;
      return t.op === x.op && matchExpr(t.target, x.target, b) && matchExpr(t.value, x.value, b);
    }
    case 'if': {
      const x = s as typeof t;
      return matchExpr(t.test, x.test, b) && matchList(t.body, x.body, b) && matchList(t.orelse, x.orelse, b);
    }
    case 'while': {
      const x = s as typeof t;
      return matchExpr(t.test, x.test, b) && matchList(t.body, x.body, b);
    }
    case 'for': {
      const x = s as typeof t;
      const v = VHOLE.exec(t.v);
      const okVar = v ? bindName(b.v as Map<string | number, string>, Number(v[1]), x.v) : t.v === x.v;
      return okVar && matchExpr(t.iter, x.iter, b) && matchList(t.body, x.body, b);
    }
    case 'try': {
      const x = s as typeof t;
      return (
        matchList(t.body, x.body, b) &&
        t.handlers.length === x.handlers.length &&
        t.handlers.every((h, i) => {
          const o = x.handlers[i] as (typeof x.handlers)[number];
          return (
            (h.type === null ? o.type === null : o.type !== null && matchExpr(h.type, o.type, b)) &&
            matchList(h.body, o.body, b)
          );
        })
      );
    }
    case 'pass':
    case 'break':
    case 'continue':
      return true;
    default:
      return same(t, s);
  }
}

/** the pattern of the statements at list[i…]: a trailing sleep of a picture (sleep(600)) may be left out */
function matchAt(tpl: Template, list: Stmt[], i: number): { binds: Binds; len: number } | null {
  const lens = [tpl.body.length];
  const last = tpl.body[tpl.body.length - 1];
  if (
    tpl.body.length > 1 &&
    last?.k === 'expr' &&
    last.e.k === 'call' &&
    dotted(last.e.fn) === 'sleep' &&
    last.e.args[0]?.k === 'num'
  )
    lens.push(tpl.body.length - 1);
  for (const len of lens) {
    if (i + len > list.length) continue;
    const b = newBinds(tpl.state);
    let ok = true;
    for (let j = 0; j < len && ok; j++) ok = matchStmt(tpl.body[j] as Stmt, list[i + j] as Stmt, b);
    if (ok) return { binds: b, len };
  }
  return null;
}
/** how well the values found fit the block's sockets (a number in a Number socket), to pick among equal patterns */
function fit(tpl: Template, b: Binds): number {
  let score = tpl.palette ? 10 : 0;
  tpl.checks.forEach((c, i) => {
    const v = b.h.get(i);
    if (!v) return;
    if ((v.k === 'num') === (c === 'Number')) score++;
  });
  return score;
}
/** the root key of an expression, to try only the patterns that can match */
function rootKeys(e: Expr): string[] {
  if (e.k === 'call') {
    const keys = ['c:' + dotted(e.fn)];
    if (e.fn.k === 'attr') keys.push('m:' + e.fn.name);
    return keys;
  }
  if (e.k === 'bin' || e.k === 'cmp' || e.k === 'logic' || e.k === 'un') return [`${e.k}:${e.op}`];
  if (e.k === 'name') return ['n:' + e.id];
  return [e.k];
}
function tplKey(e: Expr): string {
  if (e.k === 'call') {
    if (e.fn.k === 'attr' && e.fn.obj.k === 'name' && (VHOLE.test(e.fn.obj.id) || HOLE.test(e.fn.obj.id)))
      return 'm:' + e.fn.name;
    return 'c:' + dotted(e.fn);
  }
  return rootKeys(e)[0] as string;
}
const stmtKey = (s: Stmt): string[] => (s.k === 'expr' ? rootKeys(s.e) : [s.k]);
const stmtTplKey = (s: Stmt | undefined): string => (s?.k === 'expr' ? tplKey(s.e) : (s?.k ?? ''));

interface Index {
  reporters: Map<string, Template[]>;
  statements: Map<string, Template[]>;
}
const indexes = new WeakMap<BoardTemplates, Index>();
function indexOf(T: BoardTemplates): Index {
  const hit = indexes.get(T);
  if (hit) return hit;
  const add = (m: Map<string, Template[]>, k: string, tpl: Template) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k)?.push(tpl);
  };
  const idx: Index = { reporters: new Map(), statements: new Map() };
  for (const tpl of T.reporters) add(idx.reporters, tplKey(tpl.expr as Expr), tpl);
  for (const tpl of T.statements) add(idx.statements, stmtTplKey(tpl.body[0]), tpl);
  indexes.set(T, idx);
  return idx;
}
/** the best of the patterns that match: the most exact one (least folding), then the biggest, then the better fit */
function best<R>(cands: Template[], tryOne: (tpl: Template) => R | null, binds: (r: R) => Binds): [Template, R] | null {
  let found: [Template, R] | null = null;
  const better = (tpl: Template, r: R, than: [Template, R]) => {
    const [a, b] = [binds(r), binds(than[1])];
    if (a.fuzz !== b.fuzz) return a.fuzz < b.fuzz;
    if (tpl.size !== than[0].size) return tpl.size > than[0].size;
    return fit(tpl, a) > fit(than[0], b);
  };
  for (const tpl of cands) {
    if (found && binds(found[1]).fuzz === 0 && tpl.size < found[0].size) break;
    const r = tryOne(tpl);
    if (!r) continue;
    if (!found || better(tpl, r, found)) found = [tpl, r];
  }
  return found;
}
const merged = (idx: Map<string, Template[]>, keys: string[]): Template[] =>
  keys.flatMap((k) => idx.get(k) ?? []).sort((a, b) => b.size - a.size || Number(b.palette) - Number(a.palette));

/** rename names everywhere in a piece of the tree (a student's own name for a pin object) */
function rename<T>(node: T, map: ReadonlyMap<string, string>): T {
  if (!map.size) return node;
  return JSON.parse(
    JSON.stringify(node, (_k, v: unknown) => {
      if (v && typeof v === 'object' && (v as { k?: string }).k === 'name') {
        const id = (v as { id: string }).id;
        const to = map.get(id);
        return to ? { k: 'name', id: to } : v;
      }
      return v;
    })
  ) as T;
}

const SKIPPED_STATE = /^(every\d+|touch\d+_was)$/;

/** the dotted names of the calls the patterns know (display.scroll, pin2.value, …) */
const callNames = new WeakMap<BoardTemplates, Set<string>>();
function knownCalls(T: BoardTemplates): Set<string> {
  const hit = callNames.get(T);
  if (hit) return hit;
  const out = new Set<string>();
  const walk = (x: unknown) => {
    if (!x || typeof x !== 'object') return;
    const e = x as Expr;
    if (e.k === 'call') {
      const n = dotted(e.fn);
      if (n && !/__|kbv/.test(n)) out.add(n);
    }
    for (const v of Object.values(x)) walk(v);
  };
  for (const tpl of [...T.statements, ...T.reporters]) walk(tpl.expr ?? tpl.body);
  callNames.set(T, out);
  return out;
}
/** "There is no block for display.scrol(…) yet." and, for a slip, "Did you mean display.scroll?" */
function noBlock(e: Expr, T: BoardTemplates): string {
  const msg = t('There is no block for {code} yet.', { code: exprText(e) });
  const name = e.k === 'call' ? dotted(e.fn) : '';
  const near = name ? nearest(name, knownCalls(T)) : null;
  return near ? `${msg} ${t('Did you mean {name}?', { name: near })}` : msg;
}

/** Read the Python view into the project's blocks for a board. `old` is the project as it is. */
export function fromPython(code: string, board: string, old: JWorkspace | null): ReadResult {
  let parsed: ReturnType<typeof parsePython>;
  try {
    parsed = parsePython(code);
  } catch (e) {
    if (e instanceof CodeError) return { json: null, issues: [{ line: e.line, message: e.message }] };
    throw e;
  }
  const T = templatesFor(board);
  const idx = indexOf(T);
  const issues: CodeIssue[] = [];
  const vars = new Vars(old?.variables ?? []);
  const fail = (line: number, message: string): never => {
    throw new CodeError(line, message);
  };
  const note = (e: unknown) => {
    if (!(e instanceof CodeError)) throw e;
    issues.push({ line: e.line, message: e.message });
  };

  /* ---------- the shape of the program ---------- */
  const startWord = new Set([t('on start'), 'on start']);
  const boundary = [...parsed.comments].find(([, text]) => startWord.has(text))?.[0] ?? null;
  const body = parsed.body;
  const lastStmt = body[body.length - 1];
  const mainLoop = lastStmt?.k === 'while' && lastStmt.test.k === 'bool' && lastStmt.test.v ? lastStmt : null;
  const before = mainLoop ? body.slice(0, -1) : body;
  const aliases = new Map<string, string>();
  const objects = new Set(T.canonical.values());
  const start: Stmt[] = [];
  let header = true;
  for (const raw of before) {
    const s = rename(raw, aliases);
    if (boundary !== null && s.line > boundary) header = false;
    if (header && headerLine(s)) continue;
    if (boundary === null) header = false;
    start.push(s);
  }
  function headerLine(s: Stmt): boolean {
    if (s.k === 'import' || s.k === 'global') return true;
    if (s.k === 'def') {
      if (T.helpers.has(s.name)) return true;
      return false;
    }
    if (T.setup.has(keyOf(s))) return true;
    if (s.k === 'assign' && !s.op && s.target.k === 'name') {
      const name = s.target.id;
      const canon = T.canonical.get(keyOf(s.value));
      if (canon) {
        if (canon !== name) aliases.set(name, canon);
        return true;
      }
      if ((s.value.k === 'num' && s.value.v === 0) || (s.value.k === 'list' && !s.value.items.length)) {
        vars.get(name, s.value.k === 'list' ? 'List' : '');
        return true;
      }
    }
    return false;
  }
  const loop = mainLoop ? rename(mainLoop, aliases) : null;

  /* the program's variables: every name it gives a value (not the objects and names the program uses itself) */
  const internal = (n: string) =>
    PROGRAM_NAMES.has(n) || objects.has(n) || aliases.has(n) || T.helpers.has(n) || SKIPPED_STATE.test(n);
  const programVars = new Set(vars.all().map((v) => v.name));
  const collect = (list: Stmt[]) => {
    for (const s of list) {
      if (s.k === 'assign' && s.target.k === 'name' && !internal(s.target.id)) programVars.add(s.target.id);
      if (s.k === 'if') {
        collect(s.body);
        collect(s.orelse);
      }
      if (s.k === 'while' || s.k === 'for') collect(s.body);
    }
  };
  collect(start);
  if (loop) collect(loop.body);
  const isVar = (n: string) => programVars.has(n) || vars.has(n);

  /* ---------- expressions ---------- */
  const value = (e: Expr, line: number): JInput => asInput(expr(e, line));
  function expr(e: Expr, line: number): JBlock {
    switch (e.k) {
      case 'num':
        return { type: 'math_number', fields: { NUM: e.v } };
      case 'str':
        return { type: 'text', fields: { TEXT: e.v } };
      case 'bool':
        return { type: 'logic_boolean', fields: { BOOL: e.v ? 'TRUE' : 'FALSE' } };
      case 'name':
        if (isVar(e.id)) return { type: 'variables_get', fields: { VAR: { id: vars.get(e.id).id } } };
    }
    const found = best(
      merged(idx.reporters, rootKeys(e)),
      (tpl) => {
        const b = newBinds(tpl.state);
        return matchExpr(tpl.expr as Expr, e, b, false, true) ? b : null;
      },
      (b) => b
    );
    if (found) return fromTemplate(found[0], found[1], line);
    switch (e.k) {
      case 'name':
        return fail(line, t('"{name}" is not a variable yet. Give it a value first: {name} = 0', { name: e.id }));
      case 'cmp': {
        const op = { '==': 'EQ', '!=': 'NEQ', '<': 'LT', '<=': 'LTE', '>': 'GT', '>=': 'GTE' }[e.op];
        if (op)
          return { type: 'logic_compare', fields: { OP: op }, inputs: { A: value(e.a, line), B: value(e.b, line) } };
        break;
      }
      case 'logic':
        return {
          type: 'logic_operation',
          fields: { OP: e.op === 'and' ? 'AND' : 'OR' },
          inputs: { A: value(e.a, line), B: value(e.b, line) }
        };
      case 'un':
        if (e.op === 'not') return { type: 'logic_negate', inputs: { BOOL: value(e.e, line) } };
        return { type: 'math_arithmetic', fields: { OP: 'MINUS' }, inputs: { A: numShadow(0), B: value(e.e, line) } };
      case 'bin': {
        const op = { '+': 'ADD', '-': 'MINUS', '*': 'MULTIPLY', '/': 'DIVIDE', '**': 'POWER' }[e.op];
        if (op)
          return { type: 'math_arithmetic', fields: { OP: op }, inputs: { A: value(e.a, line), B: value(e.b, line) } };
        break;
      }
    }
    return fail(line, noBlock(e, T));
  }
  function fromTemplate(tpl: Template, b: Binds, line: number): JBlock {
    const out: JBlock = { type: tpl.type, fields: { ...tpl.fields }, inputs: {} };
    const inputs = out.inputs as Record<string, JInput>;
    tpl.holes.forEach((name, i) => {
      const v = b.h.get(i);
      inputs[name] = v ? value(v, line) : numShadow(0);
    });
    tpl.vars.forEach(([field, type], i) => {
      const name = b.v.get(i);
      if (name) (out.fields as Record<string, unknown>)[field] = { id: vars.get(name, type).id };
    });
    tpl.stmts.forEach((name, i) => {
      const inner = chain(seq(b.s.get(i) ?? []));
      if (inner) inputs[name] = { block: inner };
    });
    return out;
  }

  /* ---------- statements ---------- */
  /** the blocks of a list of lines; a line that can't become a block is noted, the others are still read */
  function seq(list: Stmt[]): JBlock[] {
    const out: JBlock[] = [];
    for (let i = 0; i < list.length;) {
      try {
        const [blocks, used] = at(list, i);
        out.push(...blocks);
        i += used;
      } catch (e) {
        note(e);
        i++;
      }
    }
    return out;
  }
  /** the blocks of the lines at list[i…], and how many lines they took */
  function at(list: Stmt[], i: number): [JBlock[], number] {
    const s = list[i] as Stmt;
    if (s.k === 'pass') return [[], 1];
    /* for count in range(4): with a name that is no variable of the program is "repeat 4 times" */
    if (s.k === 'for' && s.iter.k === 'call' && dotted(s.iter.fn) === 'range' && !isVar(s.v)) return [std(s), 1];
    const found = best(
      merged(idx.statements, stmtKey(s)),
      (tpl) => matchAt(tpl, list, i),
      (r) => r.binds
    );
    if (found) return [[fromTemplate(found[0], found[1].binds, s.line)], found[1].len];
    const leds = showLeds(s);
    if (leds) {
      const nx = list[i + 1];
      const pause =
        nx?.k === 'expr' && nx.e.k === 'call' && dotted(nx.e.fn) === 'sleep' && same(nx.e.args, [{ k: 'num', v: 400 }]);
      return [[leds], pause ? 2 : 1];
    }
    return [std(s), 1];
  }
  function showLeds(s: Stmt): JBlock | null {
    if (s.k !== 'expr' || s.e.k !== 'call' || dotted(s.e.fn) !== 'display.show' || s.e.args.length !== 1) return null;
    const img = s.e.args[0] as Expr;
    if (img.k !== 'call' || dotted(img.fn) !== 'Image' || img.args.length !== 1 || img.args[0]?.k !== 'str')
      return null;
    const rows = (img.args[0] as { v: string }).v;
    if (!/^[0-9]{5}(:[0-9]{5}){4}$/.test(rows)) return null;
    const dots = rows.replace(/:/g, '');
    const fields: Record<string, unknown> = {};
    LED_NAMES.forEach((n, k) => (fields[n] = dots[k] !== '0'));
    return { type: 'mb_showleds', fields };
  }
  const bodyInput = (list: Stmt[], name = 'DO'): Record<string, JInput> => {
    const b = chain(seq(list));
    return b ? { [name]: { block: b } } : {};
  };
  function std(s: Stmt): JBlock[] {
    switch (s.k) {
      case 'assign': {
        if (s.target.k !== 'name')
          return fail(s.line, t('There is no block for {code} yet.', { code: exprText(s.target) + ' = …' }));
        if (internal(s.target.id))
          return fail(s.line, t('"{name}" is a name EduBlock uses itself. Pick another name.', { name: s.target.id }));
        const v = { id: vars.get(s.target.id, s.value.k === 'list' ? 'List' : '').id };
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
        const inputs = b.inputs as Record<string, JInput>;
        let n = 0;
        let cur = s;
        for (;;) {
          inputs['IF' + n] = value(cur.test, cur.line);
          Object.assign(inputs, bodyInput(cur.body, 'DO' + n));
          const only = cur.orelse.length === 1 ? cur.orelse[0] : undefined;
          if (only?.k === 'if') {
            n++;
            cur = only;
            continue;
          }
          if (cur.orelse.length) Object.assign(inputs, bodyInput(cur.orelse, 'ELSE'));
          if (n || cur.orelse.length)
            b.extraState = { ...(n ? { elseIfCount: n } : {}), ...(cur.orelse.length ? { hasElse: true } : {}) };
          return [b];
        }
      }
      case 'while':
        return [{ type: 'lp_while', inputs: { C: value(s.test, s.line), ...bodyInput(s.body) } }];
      case 'for': {
        const it = s.iter;
        if (it.k === 'call' && dotted(it.fn) === 'range' && it.args.length === 1 && !isVar(s.v)) {
          const n = it.args[0] as Expr;
          const times = n.k === 'call' && dotted(n.fn) === 'int' && n.args.length === 1 ? (n.args[0] as Expr) : n;
          return [{ type: 'controls_repeat_ext', inputs: { TIMES: value(times, s.line), ...bodyInput(s.body) } }];
        }
        if (it.k === 'call' && dotted(it.fn) === 'range')
          return fail(s.line, t('A loop over range( ) goes from 0: write for {name} in range(5):', { name: s.v }));
        if (it.k === 'name')
          return [
            {
              type: 'lp_foreach',
              fields: { VAR: { id: vars.get(s.v).id }, L: { id: vars.get(it.id, 'List').id } },
              inputs: bodyInput(s.body)
            }
          ];
        return fail(s.line, t('There is no block for this loop yet.'));
      }
      case 'break':
      case 'continue':
        return [{ type: 'controls_flow_statements', fields: { FLOW: s.k === 'break' ? 'BREAK' : 'CONTINUE' } }];
      case 'expr':
        return fail(s.line, noBlock(s.e, T));
      case 'def':
        return fail(s.line, t('Making your own functions in code is not supported yet. Use My Blocks.'));
      case 'import':
        return [];
      case 'global':
        return [];
      default:
        return fail(s.line, t('There is no block for this line yet.'));
    }
  }

  /* ---------- the main loop: radio first, then the events, the rest is "forever" ---------- */
  const tops: JBlock[] = [];
  const forever: JBlock[] = [];
  let hasForever = false;
  const states = new Set<string>();
  if (loop) {
    const list = loop.body.slice();
    const tail = list[list.length - 1];
    if (
      tail &&
      (same(tail, { ...tail, k: 'expr', e: callOf('sleep', 20) }) ||
        same(tail, { ...tail, k: 'expr', e: callOf('time.sleep', 0.02) }))
    )
      list.pop();
    let i = 0;
    if (radioPrefix(list)) i = 2;
    /* the lines that take new MQTT and Bluetooth messages belong to their event blocks */
    while (i < list.length && T.round.has(keyOf(list[i] as Stmt))) i++;
    while (i < list.length) {
      const s = list[i] as Stmt;
      if (s.k === 'pass') {
        hasForever = true;
        i++;
        continue;
      }
      let hat: [Template, { binds: Binds; len: number }] | null = null;
      for (const tpl of T.hats) {
        const r = matchAt(tpl, list, i);
        if (r) {
          hat = [tpl, r];
          break;
        }
      }
      if (hat) {
        try {
          const [tpl, r] = hat;
          tops.push(fromTemplate(tpl, r.binds, s.line));
          for (const name of r.binds.st.values()) states.add(name);
        } catch (e) {
          note(e);
        }
        i += hat[1].len;
        continue;
      }
      hasForever = true;
      try {
        const [blocks, used] = at(list, i);
        forever.push(...blocks);
        i += used;
      } catch (e) {
        note(e);
        i++;
      }
    }
  }
  /** micro:bit radio: the receive dispatcher at the top of the loop holds the "on radio received" blocks */
  function radioPrefix(list: Stmt[]): boolean {
    const [a, b] = list;
    if (a?.k !== 'assign' || !same(a.target, { k: 'name', id: '_mb_msg' }) || !same(a.value, callOf('radio.receive')))
      return false;
    if (b?.k !== 'if' || b.test.k !== 'cmp' || b.test.op !== 'is not') return false;
    let branch: Stmt[] = b.body;
    while (branch.length) {
      const c = branch[0] as Stmt;
      if (c.k !== 'if' || c.test.k !== 'call' || c.test.fn.k !== 'attr' || c.test.fn.name !== 'startswith') break;
      const kind = c.test.args[0]?.k === 'str' ? c.test.args[0].v : '';
      const inner = c.body.slice(1);
      /* the branch is also there for a "received number" block alone; an empty event is there only when the
         value is not read anywhere else */
      const holder = kind === 'N:' ? '"_radio_num"' : '"_radio_str"';
      const readElsewhere = keyOf([start, list]).split(holder).length - 1 > 1;
      if (inner.length || !readElsewhere) {
        try {
          const blocks = seq(inner);
          const first = chain(blocks);
          tops.push({ type: kind === 'N:' ? 'rd_onnum' : 'rd_onstr', inputs: first ? { DO: { block: first } } : {} });
        } catch (e) {
          note(e);
        }
      }
      branch = c.orelse;
    }
    return true;
  }

  /* ---------- "on start": the lines before the loop (loop state set up there is skipped) ---------- */
  const startCode = start.filter(
    (s) => !(s.k === 'assign' && s.target.k === 'name' && (states.has(s.target.id) || SKIPPED_STATE.test(s.target.id)))
  );
  const startBlocks = seq(startCode);
  if (issues.length) return { json: null, issues: issues.sort((a, b) => a.line - b.line) };

  const oldTops = old?.blocks?.blocks ?? [];
  const out: JBlock[] = [];
  if (startBlocks.length || oldTops.some((b) => b.type === 'mb_onstart')) {
    const first = chain(startBlocks);
    out.push({ type: 'mb_onstart', inputs: first ? { DO: { block: first } } : {} });
  }
  if (hasForever || forever.length) {
    const first = chain(forever);
    out.push({ type: 'mb_forever', inputs: first ? { DO: { block: first } } : {} });
  }
  out.push(...tops);
  const owned = new Set(['mb_onstart', 'mb_forever', 'rd_onnum', 'rd_onstr', ...T.hats.map((h) => h.type)]);
  return { json: mergeIntoProject(old, out, vars.all(), (type) => owned.has(type)), issues };
}

const callOf = (fn: string, ...args: number[]): Expr => ({
  k: 'call',
  fn: fn
    .split('.')
    .reduce<Expr | null>((o, part) => (o ? { k: 'attr', obj: o, name: part } : { k: 'name', id: part }), null) as Expr,
  args: args.map((v) => ({ k: 'num', v })),
  kw: []
});
