/* A small JavaScript reader for the code view: the part of JavaScript that EduBlock's blocks can say
   (calls like basic.showNumber(5), event calls with a function, if / while / for, let). It reads text into the
   tree of ast.ts and never runs anything. A mistake becomes a CodeError with its line. */
import { t } from '../i18n';
import { CodeError, type Expr, type ParsedCode, type Stmt } from './ast';

type Tok =
  | { t: 'name'; v: string; line: number; nl: boolean }
  | { t: 'num'; v: number; line: number; nl: boolean }
  | { t: 'str'; v: string; line: number; nl: boolean }
  | { t: 'tmpl'; v: string; line: number; nl: boolean }
  | { t: 'op'; v: string; line: number; nl: boolean }
  | { t: 'eof'; line: number; nl: boolean };

const OPS = [
  '===',
  '!==',
  '**=',
  '=>',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '**',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '=',
  '!',
  '?',
  ':',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ',',
  '.',
  ';'
];
const RESERVED = new Set([
  'let',
  'const',
  'var',
  'if',
  'else',
  'while',
  'for',
  'of',
  'in',
  'function',
  'return',
  'break',
  'continue',
  'true',
  'false',
  'null',
  'undefined',
  'new',
  'class',
  'this',
  'typeof',
  'switch',
  'case',
  'do',
  'try',
  'catch',
  'async',
  'await',
  'import',
  'export'
]);
const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '`': '`', '0': '\0' };

function tokenize(src: string, comments: Map<number, string>): Tok[] {
  const out: Tok[] = [];
  let line = 1;
  let nl = true;
  let i = 0;
  const n = src.length;
  const push = (tk: Tok extends infer U ? (U extends Tok ? Omit<U, 'nl'> : never) : never) => {
    out.push({ ...tk, nl } as Tok);
    nl = false;
  };
  while (i < n) {
    const c = src[i] as string;
    if (c === '\n') {
      line++;
      nl = true;
      i++;
      continue;
    }
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (src.startsWith('//', i)) {
      let j = i + 2;
      while (j < n && src[j] !== '\n') j++;
      comments.set(line, src.slice(i + 2, j).trim());
      i = j;
      continue;
    }
    if (src.startsWith('/*', i)) {
      const j = src.indexOf('*/', i + 2);
      if (j < 0) throw new CodeError(line, t('A comment is not closed. Add */ at its end.'));
      for (let k = i; k < j; k++) if (src[k] === '\n') line++;
      i = j + 2;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(0[xX][0-9a-fA-F]+|(\d+)?\.?\d+([eE][+-]?\d+)?)/.exec(src.slice(i));
      const raw = m?.[0] ?? c;
      push({ t: 'num', v: Number(raw), line });
      i += raw.length;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(src[j] ?? '')) j++;
      push({ t: 'name', v: src.slice(i, j), line });
      i = j;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      let s = '';
      const start = line;
      for (;;) {
        if (j >= n || (c !== '`' && src[j] === '\n'))
          throw new CodeError(start, t('A text has no closing quote. Add {q} at its end.', { q: c }));
        const ch = src[j] as string;
        if (ch === c) break;
        if (c === '`' && ch === '$' && src[j + 1] === '{')
          throw new CodeError(line, t('${…} inside `text` is not supported yet. Join texts with +.'));
        if (ch === '\\') {
          const nx = src[j + 1] ?? '';
          if (nx === '\n') line++;
          else s += ESC[nx] ?? nx;
          j += 2;
          continue;
        }
        if (ch === '\n') line++;
        s += ch;
        j++;
      }
      push({ t: c === '`' ? 'tmpl' : 'str', v: s, line: start });
      i = j + 1;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new CodeError(line, t('This sign can not be read here: {text}', { text: c }));
    push({ t: 'op', v: op, line });
    i += op.length;
  }
  out.push({ t: 'eof', line, nl: true });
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
    if (tk.t !== 'name' || RESERVED.has(tk.v)) throw new CodeError(tk.line, t('Expected a name here.'));
    this.next();
    return tk.v;
  }
  /** a statement ends with ;, a new line, } or the end */
  endStmt(): void {
    if (this.eatOp(';')) return;
    const tk = this.peek();
    if (tk.t === 'eof' || tk.nl || this.isOp('}')) return;
    throw new CodeError(tk.line, t('Something extra follows on this line. Put it on a line of its own.'));
  }

  file(): Stmt[] {
    const body: Stmt[] = [];
    while (this.peek().t !== 'eof') {
      if (this.eatOp(';')) continue;
      if (this.isOp('}')) throw new CodeError(this.peek().line, t('This } has no { above it.'));
      body.push(this.statement());
    }
    return body;
  }
  blockBody(): Stmt[] {
    if (!this.isOp('{')) return [this.statement()];
    const line = this.peek().line;
    this.next();
    const body: Stmt[] = [];
    while (!this.isOp('}')) {
      if (this.peek().t === 'eof') throw new CodeError(line, t('A { is not closed. Add } at the end of its block.'));
      if (this.eatOp(';')) continue;
      body.push(this.statement());
    }
    this.next();
    return body;
  }
  paren(): Expr {
    this.expectOp('(');
    const e = this.expr();
    this.expectOp(')');
    return e;
  }
  statement(): Stmt {
    const tk = this.peek();
    const line = tk.line;
    if (tk.t === 'name') {
      switch (tk.v) {
        case 'let':
        case 'const':
        case 'var': {
          this.next();
          const name = this.ident();
          if (this.eatOp(':')) this.typeName();
          const value: Expr = this.eatOp('=') ? this.expr() : { k: 'num', v: 0 };
          if (this.isOp(',')) throw new CodeError(line, t('Make one name at a time: one let on each line.'));
          this.endStmt();
          return { k: 'assign', target: { k: 'name', id: name }, value, op: '', decl: true, line };
        }
        case 'if': {
          this.next();
          const test = this.paren();
          const body = this.blockBody();
          let orelse: Stmt[] = [];
          if (this.eatName('else')) {
            const elseLine = this.peek().line;
            orelse = this.isName('if') ? [this.statement()] : this.blockBody();
            /* an empty else { } is still an else */
            if (!orelse.length) orelse = [{ k: 'pass', line: elseLine }];
          }
          return { k: 'if', test, body, orelse, line };
        }
        case 'while': {
          this.next();
          const test = this.paren();
          return { k: 'while', test, body: this.blockBody(), line };
        }
        case 'for':
          this.next();
          return this.forRest(line);
        case 'function': {
          this.next();
          const name = this.ident();
          const params = this.params();
          return { k: 'def', name, params, body: this.blockBody(), line };
        }
        case 'return': {
          this.next();
          const nx = this.peek();
          const e = this.isOp(';') || this.isOp('}') || nx.t === 'eof' || nx.nl ? null : this.expr();
          this.endStmt();
          return { k: 'return', e, line };
        }
        case 'break':
        case 'continue':
          this.next();
          this.endStmt();
          return { k: tk.v, line };
        case 'else':
          throw new CodeError(line, t('This {word} has no if above it at the same indent.', { word: 'else' }));
        case 'class':
        case 'switch':
        case 'do':
        case 'try':
        case 'async':
        case 'await':
        case 'import':
        case 'export':
        case 'new':
          throw new CodeError(line, t('"{word}" is not supported in EduBlock yet.', { word: tk.v }));
      }
    }
    if (this.isOp('{')) throw new CodeError(line, t('A { block needs an if, while or for in front of it.'));
    const e = this.expr();
    for (const op of ['+=', '-=', '*=', '/=', '%=', '**=']) {
      if (this.eatOp(op)) {
        checkTarget(e, line);
        const value = this.expr();
        this.endStmt();
        return { k: 'assign', target: e, value, op: op.slice(0, -1), line };
      }
    }
    if (this.isOp('++') || this.isOp('--')) {
      const op = (this.next() as { v: string }).v[0] as string;
      checkTarget(e, line);
      this.endStmt();
      return { k: 'assign', target: e, value: { k: 'num', v: 1 }, op, line };
    }
    if (this.eatOp('=')) {
      checkTarget(e, line);
      const value = this.expr();
      this.endStmt();
      return { k: 'assign', target: e, value, op: '', line };
    }
    this.endStmt();
    return { k: 'expr', e, line };
  }
  typeName(): void {
    this.ident();
    while (this.eatOp('[')) this.expectOp(']');
  }
  params(): string[] {
    this.expectOp('(');
    const out: string[] = [];
    while (!this.isOp(')')) {
      out.push(this.ident());
      if (this.eatOp(':')) this.typeName();
      if (!this.eatOp(',')) break;
    }
    this.expectOp(')');
    return out;
  }
  forRest(line: number): Stmt {
    this.expectOp('(');
    const decl = this.eatName('let') || this.eatName('const') || this.eatName('var');
    const v = this.ident();
    if (this.eatName('of')) {
      const iter = this.expr();
      this.expectOp(')');
      return { k: 'for', v, iter, body: this.blockBody(), line };
    }
    const shape = t('Write the loop like this: for (let i = 0; i < 4; i++)');
    if (!this.eatOp('=')) throw new CodeError(line, shape);
    const from = this.expr();
    this.expectOp(';');
    if (!this.isName(v)) throw new CodeError(line, shape);
    this.next();
    const cmp = this.eatOp('<') ? '<' : this.eatOp('<=') ? '<=' : null;
    if (!cmp) throw new CodeError(line, shape);
    const to = this.expr();
    this.expectOp(';');
    if (!this.isName(v)) throw new CodeError(line, shape);
    this.next();
    if (!this.eatOp('++')) {
      if (!(this.eatOp('+=') && this.peek().t === 'num' && (this.next() as { v: number }).v === 1))
        throw new CodeError(line, shape);
    }
    this.expectOp(')');
    return { k: 'cfor', v, from, cmp, to, body: this.blockBody(), decl, line };
  }

  /* ---------- expressions ---------- */
  expr(): Expr {
    const c = this.or();
    if (this.eatOp('?')) {
      const a = this.expr();
      this.expectOp(':');
      return { k: 'cond', c, a, b: this.expr() };
    }
    return c;
  }
  or(): Expr {
    let a = this.and();
    while (this.eatOp('||')) a = { k: 'logic', op: 'or', a, b: this.and() };
    return a;
  }
  and(): Expr {
    let a = this.equality();
    while (this.eatOp('&&')) a = { k: 'logic', op: 'and', a, b: this.equality() };
    return a;
  }
  equality(): Expr {
    let a = this.relational();
    for (;;) {
      const op = ['===', '!==', '==', '!='].find((o) => this.isOp(o));
      if (!op) return a;
      this.next();
      a = { k: 'cmp', op: op.startsWith('!') ? '!=' : '==', a, b: this.relational() };
    }
  }
  relational(): Expr {
    let a = this.sum();
    for (;;) {
      const op = ['<=', '>=', '<', '>'].find((o) => this.isOp(o));
      if (!op) return a;
      this.next();
      a = { k: 'cmp', op, a, b: this.sum() };
    }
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
      const op = ['*', '/', '%'].find((o) => this.isOp(o));
      if (!op) return a;
      this.next();
      a = { k: 'bin', op, a, b: this.unary() };
    }
  }
  unary(): Expr {
    if (this.eatOp('!')) return { k: 'un', op: 'not', e: this.unary() };
    if (this.eatOp('-')) {
      const e = this.unary();
      return e.k === 'num' ? { k: 'num', v: -e.v } : { k: 'un', op: '-', e };
    }
    if (this.eatOp('+')) return this.unary();
    const a = this.postfix();
    if (this.eatOp('**')) return { k: 'bin', op: '**', a, b: this.unary() };
    return a;
  }
  postfix(): Expr {
    let e = this.atom();
    for (;;) {
      if (this.eatOp('.')) {
        const tk = this.next();
        if (tk.t !== 'name') throw new CodeError(tk.line, t('Expected a name here.'));
        e = { k: 'attr', obj: e, name: tk.v };
      } else if (this.isOp('(')) {
        this.next();
        const args: Expr[] = [];
        while (!this.isOp(')')) {
          args.push(this.expr());
          if (!this.eatOp(',')) break;
        }
        if (!this.eatOp(')'))
          throw new CodeError(this.peek().line, t('A bracket is not closed. Add {sign}.', { sign: '")"' }));
        e = { k: 'call', fn: e, args, kw: [] };
      } else if (this.isOp('[')) {
        this.next();
        const idx = this.expr();
        if (!this.eatOp(']'))
          throw new CodeError(this.peek().line, t('A bracket is not closed. Add {sign}.', { sign: '"]"' }));
        e = { k: 'index', obj: e, idx };
      } else return e;
    }
  }
  arrowAhead(): boolean {
    /* ( ) =>   ( a ) =>   ( a, b ) => */
    let o = 1;
    while (!this.isOp(')', o)) {
      if (this.peek(o).t !== 'name' && !this.isOp(',', o)) return false;
      o++;
    }
    return this.isOp('=>', o + 1);
  }
  atom(): Expr {
    const tk = this.peek();
    if (tk.t === 'op' && tk.v === '(' && this.arrowAhead()) {
      const params = this.params();
      this.expectOp('=>');
      if (!this.isOp('{'))
        throw new CodeError(tk.line, t('Put the code of an arrow function inside {braces}.', { braces: '{ }' }));
      return { k: 'func', params, body: this.blockBody() };
    }
    this.next();
    if (tk.t === 'num') return { k: 'num', v: tk.v };
    if (tk.t === 'str') return { k: 'str', v: tk.v };
    if (tk.t === 'tmpl') return { k: 'tmpl', v: tk.v };
    if (tk.t === 'name') {
      if (tk.v === 'true' || tk.v === 'false') return { k: 'bool', v: tk.v === 'true' };
      if (tk.v === 'null' || tk.v === 'undefined') return { k: 'none' };
      if (tk.v === 'function') {
        if (this.peek().t === 'name') this.next();
        const params = this.params();
        return { k: 'func', params, body: this.blockBody() };
      }
      if (RESERVED.has(tk.v)) throw new CodeError(tk.line, t('"{word}" can not be used here.', { word: tk.v }));
      if (this.isOp('=>')) {
        this.next();
        return { k: 'func', params: [tk.v], body: this.blockBody() };
      }
      return { k: 'name', id: tk.v };
    }
    if (tk.t === 'op') {
      if (tk.v === '(') {
        const e = this.expr();
        if (!this.eatOp(')'))
          throw new CodeError(this.peek().line, t('A bracket is not closed. Add {sign}.', { sign: '")"' }));
        return e;
      }
      if (tk.v === '[') {
        const items: Expr[] = [];
        while (!this.isOp(']')) {
          items.push(this.expr());
          if (!this.eatOp(',')) break;
        }
        this.expectOp(']');
        return { k: 'list', items };
      }
    }
    if (tk.t === 'eof') throw new CodeError(tk.line, t('This line stops too early. Something is missing at its end.'));
    throw new CodeError(tk.line, t('Something is missing here.'));
  }
}

function checkTarget(e: Expr, line: number): void {
  if (e.k === 'name' || e.k === 'index' || e.k === 'attr') return;
  throw new CodeError(line, t('Only a name can get a value with =. To compare, use ==.'));
}

/** Read JavaScript text into the syntax tree. Throws CodeError with the line of the first mistake. */
export function parseJavaScript(src: string): ParsedCode {
  const comments = new Map<number, string>();
  const toks = tokenize(src, comments);
  return { body: new Reader(toks).file(), comments };
}
