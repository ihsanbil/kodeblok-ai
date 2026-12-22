/* A small Python reader for the code view: the part of Python that EduBlock's blocks can say (and the
   MicroPython the blocks make). It reads text into the tree of ast.ts and never runs anything.
   A mistake becomes a CodeError with the line and a short message a student can act on. */
import { t } from '../i18n';
import { CodeError, type Expr, type ParsedCode, type Stmt } from './ast';

type Tok =
  | { t: 'name'; v: string; line: number }
  | { t: 'num'; v: number; line: number }
  | { t: 'str'; v: string; line: number }
  | { t: 'op'; v: string; line: number }
  | { t: 'nl'; line: number }
  | { t: 'indent'; line: number }
  | { t: 'dedent'; line: number }
  | { t: 'eof'; line: number };

const OPS = [
  '**=',
  '//=',
  '==',
  '!=',
  '<=',
  '>=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '**',
  '//',
  '->',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '=',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ',',
  ':',
  '.',
  ';'
];
const KEYWORDS = new Set([
  'if',
  'elif',
  'else',
  'while',
  'for',
  'in',
  'not',
  'and',
  'or',
  'is',
  'def',
  'return',
  'pass',
  'break',
  'continue',
  'import',
  'from',
  'global',
  'try',
  'except',
  'True',
  'False',
  'None',
  'lambda',
  'class',
  'with',
  'as',
  'del',
  'yield',
  'async',
  'await',
  'nonlocal',
  'raise',
  'finally',
  'assert'
]);
const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '0': '\0' };

function tokenize(src: string, comments: Map<number, string>): Tok[] {
  const out: Tok[] = [];
  const indents = [0];
  let line = 1;
  let i = 0;
  let depth = 0; /* inside ( [ { a new line does not end the statement */
  let atLineStart = true;
  const n = src.length;
  while (i < n) {
    if (atLineStart && depth === 0) {
      /* measure the indent of a line that holds code */
      let col = 0;
      let j = i;
      while (j < n && (src[j] === ' ' || src[j] === '\t')) {
        col += src[j] === '\t' ? 4 : 1;
        j++;
      }
      if (j >= n) break;
      if (src[j] === '\n' || src[j] === '\r' || src[j] === '#') {
        /* an empty line or a comment line does not change the indent */
        i = j;
        atLineStart = false;
        continue;
      }
      const top = indents[indents.length - 1] ?? 0;
      if (col > top) {
        indents.push(col);
        out.push({ t: 'indent', line });
      } else {
        while (col < (indents[indents.length - 1] ?? 0)) {
          indents.pop();
          out.push({ t: 'dedent', line });
        }
        if (col !== (indents[indents.length - 1] ?? 0))
          throw new CodeError(line, t('The spaces at the start of this line do not match the lines above.'));
      }
      i = j;
      atLineStart = false;
    }
    const c = src[i] as string;
    if (c === '\r') {
      i++;
      continue;
    }
    if (c === '\n') {
      if (depth === 0 && out.length && out[out.length - 1]?.t !== 'nl' && out[out.length - 1]?.t !== 'indent')
        out.push({ t: 'nl', line });
      line++;
      i++;
      atLineStart = true;
      continue;
    }
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (c === '\\' && src[i + 1] === '\n') {
      i += 2;
      line++;
      continue;
    }
    if (c === '#') {
      let j = i + 1;
      while (j < n && src[j] !== '\n') j++;
      comments.set(line, src.slice(i + 1, j).trim());
      i = j;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|(\d[\d_]*)?\.?\d[\d_]*([eE][+-]?\d+)?)/.exec(src.slice(i));
      const raw = m?.[0] ?? c;
      const clean = raw.replace(/_/g, '');
      const v = /^0[bB]/.test(clean) ? parseInt(clean.slice(2), 2) : Number(clean);
      if (!Number.isFinite(v)) throw new CodeError(line, t('This number can not be read: {text}', { text: raw }));
      out.push({ t: 'num', v, line });
      i += raw.length;
      if (/[A-Za-z_]/.test(src[i] ?? ''))
        throw new CodeError(line, t('A name can not start with a number: {text}', { text: raw + (src[i] ?? '') }));
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j] ?? '')) j++;
      const word = src.slice(i, j);
      if ((src[j] === "'" || src[j] === '"') && /^[fFrRbBuU]{1,2}$/.test(word)) {
        if (/[fF]/.test(word)) throw new CodeError(line, t('Text with f"…" is not supported yet. Join texts with +.'));
        i = j; /* r'…', u'…', b'…': read as plain text */
        continue;
      }
      out.push({ t: 'name', v: word, line });
      i = j;
      continue;
    }
    if (c === "'" || c === '"') {
      const triple = src.startsWith(c.repeat(3), i);
      const end = triple ? c.repeat(3) : c;
      let j = i + end.length;
      let s = '';
      const startLine = line;
      for (;;) {
        if (j >= n || (!triple && src[j] === '\n'))
          throw new CodeError(startLine, t('A text has no closing quote. Add {q} at its end.', { q: c }));
        if (src.startsWith(end, j)) break;
        const ch = src[j] as string;
        if (ch === '\\') {
          const nx = src[j + 1] ?? '';
          if (nx === '\n') line++;
          else s += ESC[nx] ?? '\\' + nx;
          j += 2;
          continue;
        }
        if (ch === '\n') line++;
        s += ch;
        j++;
      }
      out.push({ t: 'str', v: s, line: startLine });
      i = j + end.length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new CodeError(line, t('This sign can not be read here: {text}', { text: c }));
    if (op === '(' || op === '[' || op === '{') depth++;
    if (op === ')' || op === ']' || op === '}') depth = Math.max(0, depth - 1);
    out.push({ t: 'op', v: op, line });
    i += op.length;
  }
  if (out.length && out[out.length - 1]?.t !== 'nl') out.push({ t: 'nl', line });
  while (indents.length > 1) {
    indents.pop();
    out.push({ t: 'dedent', line });
  }
  out.push({ t: 'eof', line });
  return out;
}

class Reader {
  private p = 0;
  constructor(private readonly toks: Tok[]) {}
  peek(o = 0): Tok {
    return this.toks[Math.min(this.p + o, this.toks.length - 1)] as Tok;
  }
  next(): Tok {
    const tk = this.peek();
    if (this.p < this.toks.length - 1) this.p++;
    return tk;
  }
  isOp(v: string, o = 0): boolean {
    const tk = this.peek(o);
    return tk.t === 'op' && tk.v === v;
  }
  isName(v: string, o = 0): boolean {
    const tk = this.peek(o);
    return tk.t === 'name' && tk.v === v;
  }
  eatOp(v: string): boolean {
    if (!this.isOp(v)) return false;
    this.next();
    return true;
  }
  eatName(v: string): boolean {
    if (!this.isName(v)) return false;
    this.next();
    return true;
  }
  expectOp(v: string): void {
    if (!this.eatOp(v)) throw new CodeError(this.peek().line, t('Expected {sign} here.', { sign: `"${v}"` }));
  }
  ident(): string {
    const tk = this.peek();
    if (tk.t !== 'name' || KEYWORDS.has(tk.v)) throw new CodeError(tk.line, t('Expected a name here.'));
    this.next();
    return tk.v;
  }

  /* ---------- statements ---------- */
  file(): Stmt[] {
    const body: Stmt[] = [];
    while (this.peek().t !== 'eof') {
      if (this.peek().t === 'nl') {
        this.next();
        continue;
      }
      if (this.peek().t === 'indent')
        throw new CodeError(
          this.peek().line,
          t('This line has spaces at its start but nothing above it opens a block.')
        );
      body.push(...this.statement());
    }
    return body;
  }
  block(): Stmt[] {
    const line = this.peek().line;
    this.expectOp(':');
    if (this.peek().t !== 'nl') return this.simpleLine();
    this.next();
    if (this.peek().t !== 'indent') throw new CodeError(line + 1, t('The lines inside need 4 spaces at their start.'));
    this.next();
    const body: Stmt[] = [];
    while (this.peek().t !== 'dedent' && this.peek().t !== 'eof') {
      if (this.peek().t === 'nl') {
        this.next();
        continue;
      }
      body.push(...this.statement());
    }
    if (this.peek().t === 'dedent') this.next();
    return body;
  }
  statement(): Stmt[] {
    const tk = this.peek();
    const line = tk.line;
    if (tk.t === 'name') {
      switch (tk.v) {
        case 'if':
          this.next();
          return [this.ifRest(line)];
        case 'while': {
          this.next();
          const test = this.expr();
          return [{ k: 'while', test, body: this.block(), line }];
        }
        case 'for': {
          this.next();
          const v = this.ident();
          if (!this.eatName('in')) throw new CodeError(line, t('Expected "in" after the name of a for loop.'));
          const iter = this.expr();
          return [{ k: 'for', v, iter, body: this.block(), line }];
        }
        case 'def': {
          this.next();
          const name = this.ident();
          this.expectOp('(');
          const params: string[] = [];
          while (!this.isOp(')')) {
            params.push(this.ident());
            if (!this.eatOp(',')) break;
          }
          this.expectOp(')');
          return [{ k: 'def', name, params, body: this.block(), line }];
        }
        case 'try': {
          this.next();
          const body = this.block();
          const handlers: { type: Expr | null; body: Stmt[] }[] = [];
          while (this.isName('except')) {
            this.next();
            const type = this.isOp(':') ? null : this.expr();
            if (this.eatName('as')) this.ident();
            handlers.push({ type, body: this.block() });
          }
          if (!handlers.length) throw new CodeError(line, t('A try needs an except part.'));
          return [{ k: 'try', body, handlers, line }];
        }
        case 'elif':
        case 'else':
          throw new CodeError(line, t('This {word} has no if above it at the same indent.', { word: tk.v }));
        case 'class':
        case 'with':
        case 'lambda':
        case 'yield':
        case 'async':
        case 'await':
        case 'raise':
        case 'del':
        case 'assert':
        case 'nonlocal':
          throw new CodeError(line, t('"{word}" is not supported in EduBlock yet.', { word: tk.v }));
      }
    }
    return this.simpleLine();
  }
  ifRest(line: number): Stmt {
    const test = this.expr();
    const body = this.block();
    let orelse: Stmt[] = [];
    const elifLine = this.peek().line;
    if (this.eatName('elif')) orelse = [this.ifRest(elifLine)];
    else if (this.eatName('else')) orelse = this.block();
    return { k: 'if', test, body, orelse, line };
  }
  /** one line of simple statements, split by ; */
  simpleLine(): Stmt[] {
    const out: Stmt[] = [this.simple()];
    while (this.eatOp(';')) if (this.peek().t !== 'nl') out.push(this.simple());
    const tk = this.peek();
    if (tk.t === 'nl') this.next();
    else if (tk.t !== 'eof' && tk.t !== 'dedent')
      throw new CodeError(tk.line, t('Something extra follows on this line. Put it on a line of its own.'));
    return out;
  }
  simple(): Stmt {
    const tk = this.peek();
    const line = tk.line;
    if (tk.t === 'name') {
      switch (tk.v) {
        case 'pass':
          this.next();
          return { k: 'pass', line };
        case 'break':
          this.next();
          return { k: 'break', line };
        case 'continue':
          this.next();
          return { k: 'continue', line };
        case 'return': {
          this.next();
          const e = this.peek().t === 'nl' || this.peek().t === 'eof' ? null : this.expr();
          return { k: 'return', e, line };
        }
        case 'global': {
          this.next();
          const names = [this.ident()];
          while (this.eatOp(',')) names.push(this.ident());
          return { k: 'global', names, line };
        }
        case 'import':
        case 'from': {
          let text = '';
          while (this.peek().t !== 'nl' && this.peek().t !== 'eof') {
            const x = this.next();
            text += 'v' in x ? String(x.v) + ' ' : '';
          }
          return { k: 'import', text: text.trim(), line };
        }
      }
    }
    const first = this.exprList();
    const aug = ['+=', '-=', '*=', '/=', '%=', '//=', '**='].find((o) => this.isOp(o));
    if (aug) {
      this.next();
      checkTarget(first, line);
      return { k: 'assign', target: first, value: this.exprList(), op: aug.slice(0, -1), line };
    }
    if (this.eatOp('=')) {
      checkTarget(first, line);
      let value = this.exprList();
      if (this.isOp('='))
        throw new CodeError(line, t('Give one name a value at a time: a = 1 on one line, b = 1 on the next.'));
      if (value.k === 'tuple' && first.k !== 'tuple') value = { k: 'tuple', items: value.items };
      return { k: 'assign', target: first, value, op: '', line };
    }
    if (this.isOp(':') && first.k === 'name')
      throw new CodeError(line, t('This line ends with ":" but "{word}" can not start a block.', { word: first.id }));
    return { k: 'expr', e: first, line };
  }

  /* ---------- expressions ---------- */
  exprList(): Expr {
    const e = this.expr();
    if (!this.isOp(',')) return e;
    const items = [e];
    while (this.eatOp(',')) {
      if (this.peek().t === 'nl' || this.isOp('=') || this.isOp(')')) break;
      items.push(this.expr());
    }
    return { k: 'tuple', items };
  }
  expr(): Expr {
    const a = this.or();
    if (this.isName('if')) {
      this.next();
      const c = this.or();
      if (!this.eatName('else')) throw new CodeError(this.peek().line, t('Expected "else" in "a if test else b".'));
      return { k: 'cond', c, a, b: this.expr() };
    }
    return a;
  }
  or(): Expr {
    let a = this.and();
    while (this.eatName('or')) a = { k: 'logic', op: 'or', a, b: this.and() };
    return a;
  }
  and(): Expr {
    let a = this.not();
    while (this.eatName('and')) a = { k: 'logic', op: 'and', a, b: this.not() };
    return a;
  }
  not(): Expr {
    if (this.eatName('not')) return { k: 'un', op: 'not', e: this.not() };
    return this.compare();
  }
  compare(): Expr {
    const a = this.sum();
    const op = this.cmpOp();
    if (!op) return a;
    const b = this.sum();
    if (this.cmpOp(true))
      throw new CodeError(this.peek().line, t('Compare two things at a time: write a < b and b < c.'));
    return { k: 'cmp', op, a, b };
  }
  cmpOp(peekOnly = false): string | null {
    for (const o of ['==', '!=', '<=', '>=', '<', '>'])
      if (this.isOp(o)) {
        if (!peekOnly) this.next();
        return o;
      }
    if (this.isName('in')) {
      if (!peekOnly) this.next();
      return 'in';
    }
    if (this.isName('not') && this.isName('in', 1)) {
      if (!peekOnly) {
        this.next();
        this.next();
      }
      return 'not in';
    }
    if (this.isName('is')) {
      if (peekOnly) return 'is';
      this.next();
      return this.eatName('not') ? 'is not' : 'is';
    }
    return null;
  }
  sum(): Expr {
    let a = this.term();
    for (;;) {
      const op = this.isOp('+') ? '+' : this.isOp('-') ? '-' : null;
      if (!op) return a;
      this.next();
      a = { k: 'bin', op, a, b: this.term() };
    }
  }
  term(): Expr {
    let a = this.unary();
    for (;;) {
      const op = ['*', '//', '/', '%'].find((o) => this.isOp(o));
      if (!op) return a;
      this.next();
      a = { k: 'bin', op, a, b: this.unary() };
    }
  }
  unary(): Expr {
    if (this.eatOp('-')) {
      const e = this.unary();
      return e.k === 'num' ? { k: 'num', v: -e.v } : { k: 'un', op: '-', e };
    }
    if (this.eatOp('+')) return this.unary();
    return this.power();
  }
  power(): Expr {
    const a = this.postfix();
    if (this.eatOp('**')) return { k: 'bin', op: '**', a, b: this.unary() };
    return a;
  }
  postfix(): Expr {
    let e = this.atom();
    for (;;) {
      if (this.eatOp('.')) {
        e = { k: 'attr', obj: e, name: this.ident() };
      } else if (this.isOp('(')) {
        this.next();
        const args: Expr[] = [];
        const kw: [string, Expr][] = [];
        while (!this.isOp(')')) {
          if (this.peek().t === 'name' && this.isOp('=', 1)) {
            const k = this.ident();
            this.next();
            kw.push([k, this.expr()]);
          } else {
            if (kw.length) throw new CodeError(this.peek().line, t('Named values like a=1 go after the others.'));
            args.push(this.expr());
          }
          if (!this.eatOp(',')) break;
        }
        this.expectClose(')');
        e = { k: 'call', fn: e, args, kw };
      } else if (this.isOp('[')) {
        this.next();
        const lo = this.isOp(':') ? null : this.expr();
        if (this.eatOp(':')) {
          const hi = this.isOp(']') ? null : this.expr();
          this.expectClose(']');
          e = { k: 'slice', obj: e, lo, hi };
        } else {
          this.expectClose(']');
          e = { k: 'index', obj: e, idx: lo as Expr };
        }
      } else return e;
    }
  }
  expectClose(v: string): void {
    if (!this.eatOp(v))
      throw new CodeError(this.peek().line, t('A bracket is not closed. Add {sign}.', { sign: `"${v}"` }));
  }
  atom(): Expr {
    const tk = this.next();
    if (tk.t === 'num') return { k: 'num', v: tk.v };
    if (tk.t === 'str') {
      let v = tk.v;
      while (this.peek().t === 'str') v += (this.next() as { v: string }).v;
      return { k: 'str', v };
    }
    if (tk.t === 'name') {
      if (tk.v === 'True' || tk.v === 'False') return { k: 'bool', v: tk.v === 'True' };
      if (tk.v === 'None') return { k: 'none' };
      if (KEYWORDS.has(tk.v)) throw new CodeError(tk.line, t('"{word}" can not be used here.', { word: tk.v }));
      return { k: 'name', id: tk.v };
    }
    if (tk.t === 'op') {
      if (tk.v === '(') {
        if (this.eatOp(')')) return { k: 'tuple', items: [] };
        const e = this.expr();
        if (this.isOp(',')) {
          const items = [e];
          while (this.eatOp(',') && !this.isOp(')')) items.push(this.expr());
          this.expectClose(')');
          return { k: 'tuple', items };
        }
        this.expectClose(')');
        return e;
      }
      if (tk.v === '[') {
        const items: Expr[] = [];
        while (!this.isOp(']')) {
          items.push(this.expr());
          if (!this.eatOp(',')) break;
        }
        this.expectClose(']');
        return { k: 'list', items };
      }
      if (tk.v === '{') {
        const items: [Expr, Expr][] = [];
        while (!this.isOp('}')) {
          const key = this.expr();
          this.expectOp(':');
          items.push([key, this.expr()]);
          if (!this.eatOp(',')) break;
        }
        this.expectClose('}');
        return { k: 'dict', items };
      }
    }
    if (tk.t === 'nl' || tk.t === 'eof')
      throw new CodeError(tk.line, t('This line stops too early. Something is missing at its end.'));
    if (tk.t === 'indent')
      throw new CodeError(tk.line, t('This line has more spaces at its start than the line above.'));
    throw new CodeError(tk.line, t('Something is missing here.'));
  }
}

function checkTarget(e: Expr, line: number): void {
  if (e.k === 'name' || e.k === 'attr' || e.k === 'index') return;
  if (e.k === 'tuple' && e.items.every((x) => x.k === 'name')) return;
  throw new CodeError(line, t('Only a name can get a value with =. To compare, use ==.'));
}

/** Read Python text into the syntax tree. Throws CodeError with the line of the first mistake. */
export function parsePython(src: string): ParsedCode {
  const comments = new Map<number, string>();
  const toks = tokenize(src.replace(/\t/g, '    '), comments);
  return { body: new Reader(toks).file(), comments };
}
