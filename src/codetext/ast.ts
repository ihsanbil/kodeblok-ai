/* The syntax tree shared by the Python and JavaScript readers (src/codetext/pyparse.ts, jsparse.ts).
   It only holds what EduBlock's blocks can say: numbers, text, names, calls, operators, if/while/for and
   functions passed to event calls. Every statement keeps its line, so a message can name the line a student
   has to fix. Nothing in this tree is ever run: it is turned into blocks, and the blocks make the code. */

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  /** a JavaScript `template` text without ${…} (the LED picture of show leds) */
  | { k: 'tmpl'; v: string }
  | { k: 'bool'; v: boolean }
  | { k: 'none' }
  | { k: 'name'; id: string }
  | { k: 'attr'; obj: Expr; name: string }
  | { k: 'call'; fn: Expr; args: Expr[]; kw: [string, Expr][] }
  | { k: 'index'; obj: Expr; idx: Expr }
  | { k: 'slice'; obj: Expr; lo: Expr | null; hi: Expr | null }
  /** - x, not x (Python) / !x (JavaScript, written as 'not') */
  | { k: 'un'; op: '-' | 'not'; e: Expr }
  /** + - * / // % ** */
  | { k: 'bin'; op: string; a: Expr; b: Expr }
  /** == != < <= > >= in, not in, is, is not */
  | { k: 'cmp'; op: string; a: Expr; b: Expr }
  /** and / or (&& and || in JavaScript) */
  | { k: 'logic'; op: 'and' | 'or'; a: Expr; b: Expr }
  /** a if c else b */
  | { k: 'cond'; c: Expr; a: Expr; b: Expr }
  | { k: 'list'; items: Expr[] }
  | { k: 'dict'; items: [Expr, Expr][] }
  | { k: 'tuple'; items: Expr[] }
  /** a JavaScript function () { … } or () => { … } given to an event call */
  | { k: 'func'; params: string[]; body: Stmt[] };

export interface Located {
  /** first line, counted from 1 */
  line: number;
}
export type Stmt = Located &
  (
    | { k: 'expr'; e: Expr }
    /** x = e, x += e (op '+'), and JavaScript `let x = e` (decl true) */
    | { k: 'assign'; target: Expr; value: Expr; op: string; decl?: boolean }
    /** elif / else if is an `if` alone in `orelse` */
    | { k: 'if'; test: Expr; body: Stmt[]; orelse: Stmt[] }
    | { k: 'while'; test: Expr; body: Stmt[] }
    /** Python for x in …: and JavaScript for (x of …) */
    | { k: 'for'; v: string; iter: Expr; body: Stmt[] }
    /** JavaScript for (let i = a; i < / <= b; i++) */
    | { k: 'cfor'; v: string; from: Expr; cmp: '<' | '<='; to: Expr; body: Stmt[]; decl: boolean }
    | { k: 'def'; name: string; params: string[]; body: Stmt[] }
    | { k: 'try'; body: Stmt[]; handlers: { type: Expr | null; body: Stmt[] }[] }
    | { k: 'pass' }
    | { k: 'break' }
    | { k: 'continue' }
    | { k: 'return'; e: Expr | null }
    | { k: 'import'; text: string }
    | { k: 'global'; names: string[] }
  );

/** a place in the code that can't be read or can't become blocks; the message is already in the app language */
export interface CodeIssue {
  line: number;
  message: string;
}
export class CodeError extends Error {
  constructor(
    readonly line: number,
    message: string
  ) {
    super(message);
  }
}

export interface ParsedCode {
  body: Stmt[];
  /** the comments of the code by line (Python # …, JavaScript // …), without the mark */
  comments: Map<number, string>;
}
