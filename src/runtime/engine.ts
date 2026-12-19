/* Execution engine (browser / Live mode): compiles blocks -> async scripts, the scheduler, and the `api` object.
   Knows nothing about the UI; every effect goes through RuntimeHost. On a board, the same blocks are later turned
   into MicroPython by another generator (docs/ARCHITECTURE.md §4). */
import * as Blockly from 'blockly/core';
import { gen, helperDefinitions } from '../codegen/js-runtime';
import { HAT_KINDS, type HatKind } from '../blocks/catalog';
import { newStats, type Stats } from '../content/missions';

export interface RuntimeHost {
  /** highlight the running block in the editor */
  highlight(blockId: string): void;
  /** a line from the "print" block (the Console in the board panel) */
  print(text: string): void;
  /** a script started/finished: update buttons & status, check missions */
  changed(): void;
  error(e: unknown): void;
}
const noHost: RuntimeHost = { highlight() {}, print() {}, changed() {}, error() {} };
let host: RuntimeHost = noHost;
export const setHost = (h: RuntimeHost): void => {
  host = h;
};

type AsyncFn = (api: Api, V: Record<string, unknown>) => Promise<void>;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => AsyncFn;
interface Ctx {
  alive: boolean;
  done: boolean;
  /** the last time we yielded to the browser */
  ly: number;
  /** > 0 inside a My Block set to "Run without pauses" */
  warp?: number;
}
export interface Script {
  kind: HatKind;
  arg: string | null;
  code: string;
  fn: AsyncFn;
  ctx?: Ctx;
}
export type Api = ReturnType<typeof makeApi>;
const STOP = { stop: true };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const num = (v: unknown): number => {
  const n = Number(v);
  return isFinite(n) ? n : 0;
};
/** comparison like students expect: numbers as numbers ("10" > "9"), other text by letters, ignoring case */
const compare = (a: unknown, b: unknown): number => {
  const isNum = (v: unknown) => typeof v === 'number' || (String(v).trim() !== '' && isFinite(Number(v)));
  if (isNum(a) && isNum(b)) return Number(a) - Number(b);
  const x = String(a).toLowerCase(),
    y = String(b).toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
};
export const WARP_MAX_MS = 500;
/** lines kept in the console; older lines are dropped so a fast loop can't fill the memory */
export const MAX_PRINT = 500;
const MAX_LIST = 200000;
const MATH: Record<string, (x: number) => number> = {
  abs: Math.abs,
  floor: Math.floor,
  ceiling: Math.ceil,
  sqrt: Math.sqrt,
  sin: (x) => Math.round(Math.sin((x * Math.PI) / 180) * 1e10) / 1e10,
  cos: (x) => Math.round(Math.cos((x * Math.PI) / 180) * 1e10) / 1e10,
  tan: (x) => Math.tan((x * Math.PI) / 180),
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  pow10: (x) => Math.pow(10, x)
};
/** list index starts at 1; "last" = the last item */
const listIndex = (l: unknown[], i: unknown): number =>
  String(i) === 'terakhir' || i === 'last' ? l.length - 1 : Math.floor(num(i)) - 1;

/* ---------- state of one run ---------- */
export const run = {
  scripts: [] as Script[],
  V: {} as Record<string, unknown>,
  stats: newStats() as Stats,
  lists: {} as Record<string, unknown[]>,
  /** the program was started and still listens for messages */
  armed: false,
  /** the last code that ran (File -> See JavaScript code) */
  lastJs: '',
  /** Turbo mode: loops don't pause every few milliseconds to keep the page responsive */
  turbo: false
};
let timerT0 = Date.now(),
  startT0 = Date.now();
/** reset in place: running scripts keep writing to the same object */
export const resetStats = (): void => {
  Object.assign(run.stats, newStats());
};

function makeApi(ctx: Ctx) {
  const stats = run.stats;
  const chk = () => {
    if (!ctx.alive) throw STOP;
  };
  const slp = async (ms: number) => {
    await sleep(ms);
    chk();
  };
  const list = (n: unknown): unknown[] => (run.lists[String(n)] ??= []);
  const fire = (m: unknown) => {
    const msg = String(m);
    stats.msgs++;
    return run.scripts.filter((s) => s.kind === 'msg' && s.arg === msg).map((s) => startScript(s));
  };
  return {
    hl(id: string) {
      host.highlight(id);
    },
    /** numbers: empty/non-number text = 0 */
    n: num,
    add: (a: unknown, b: unknown) => num(a) + num(b),
    sub: (a: unknown, b: unknown) => num(a) - num(b),
    mul: (a: unknown, b: unknown) => num(a) * num(b),
    div: (a: unknown, b: unknown) => num(a) / num(b),
    gt: (a: unknown, b: unknown) => compare(a, b) > 0,
    lt: (a: unknown, b: unknown) => compare(a, b) < 0,
    eq: (a: unknown, b: unknown) => compare(a, b) === 0,
    and: (a: unknown, b: unknown) => Boolean(a) && Boolean(b),
    or: (a: unknown, b: unknown) => Boolean(a) || Boolean(b),
    not: (a: unknown) => !a,
    join: (a: unknown, b: unknown) => String(a ?? '') + String(b ?? ''),
    letter: (i: unknown, t: unknown) => Array.from(String(t))[Math.floor(num(i)) - 1] ?? '',
    length: (t: unknown) => Array.from(String(t)).length,
    contains: (a: unknown, b: unknown) => String(a).toLowerCase().includes(String(b).toLowerCase()),
    mathop(f: unknown, x: unknown) {
      const r = (MATH[String(f)] ?? ((v: number) => v))(num(x));
      return isFinite(r) ? r : 0;
    },
    /** like Arduino's map(): v from the range a–b to the range c–d */
    map(v: unknown, a: unknown, b: unknown, c: unknown, d: unknown) {
      const lo = num(a),
        hi = num(b);
      if (lo === hi) return num(c);
      return num(c) + ((num(v) - lo) * (num(d) - num(c))) / (hi - lo);
    },
    constrain(v: unknown, a: unknown, b: unknown) {
      const lo = Math.min(num(a), num(b)),
        hi = Math.max(num(a), num(b));
      return Math.max(lo, Math.min(hi, num(v)));
    },
    /* events & control */
    stopThis(): never {
      throw STOP;
    },
    halt(): never {
      stopAll();
      throw STOP;
    },
    async send(m: unknown) {
      chk();
      void fire(m);
    },
    async sendWait(m: unknown) {
      chk();
      await Promise.all(fire(m));
      chk();
    },
    async stopOthers() {
      chk();
      for (const s of run.scripts) if (s.ctx && s.ctx !== ctx) s.ctx.alive = false;
    },
    warpIn() {
      ctx.warp = (ctx.warp ?? 0) + 1;
    },
    warpOut() {
      ctx.warp = Math.max(0, (ctx.warp ?? 0) - 1);
    },
    async tick() {
      chk();
      /* "Run without pauses" skips pauses, but never longer than WARP_MAX_MS, so the app can't freeze */
      if (ctx.warp && performance.now() - ctx.ly < WARP_MAX_MS) return;
      if (performance.now() - ctx.ly > (run.turbo ? 40 : 12)) {
        await slp(run.turbo ? 0 : 16);
        ctx.ly = performance.now();
      }
    },
    async wait(s: unknown) {
      await slp(Math.max(0, num(s) * 1000));
    },
    async waitMs(ms: unknown) {
      await slp(Math.max(0, num(ms)));
    },
    /* serial */
    async print(t: unknown) {
      chk();
      stats.printed++;
      host.print(String(t ?? ''));
      ctx.ly -= 4; /* printing is slow for the page: pause a little sooner in fast loops */
    },
    /* time */
    timer: () => Math.round((Date.now() - timerT0) / 100) / 10,
    async resetTimer() {
      chk();
      timerT0 = Date.now();
    },
    millis: () => Date.now() - startT0,
    now(p: unknown) {
      const d = new Date();
      const m: Record<string, number> = {
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        date: d.getDate(),
        day: d.getDay() + 1,
        hour: d.getHours(),
        minute: d.getMinutes(),
        second: d.getSeconds()
      };
      return m[String(p)] ?? 0;
    },
    /* lists */
    async listAdd(item: unknown, n: unknown) {
      chk();
      const l = list(n);
      if (l.length < MAX_LIST) l.push(item);
    },
    async listDelete(i: unknown, n: unknown) {
      chk();
      const l = list(n),
        k = listIndex(l, i);
      if (k >= 0 && k < l.length) l.splice(k, 1);
    },
    async listClear(n: unknown) {
      chk();
      list(n).length = 0;
    },
    async listInsert(item: unknown, i: unknown, n: unknown) {
      chk();
      const l = list(n),
        k = listIndex(l, i);
      if (k >= 0 && k <= l.length && l.length < MAX_LIST) l.splice(k, 0, item);
    },
    async listReplace(i: unknown, n: unknown, item: unknown) {
      chk();
      const l = list(n),
        k = listIndex(l, i);
      if (k >= 0 && k < l.length) l[k] = item;
    },
    listItem(i: unknown, n: unknown) {
      const l = list(n);
      return l[listIndex(l, i)] ?? '';
    },
    listIndex(item: unknown, n: unknown) {
      const s = String(item).toLowerCase();
      return list(n).findIndex((x) => String(x).toLowerCase() === s) + 1;
    },
    listLength: (n: unknown) => list(n).length,
    listContains: (n: unknown, item: unknown) =>
      list(n).some((x) => String(x).toLowerCase() === String(item).toLowerCase())
  };
}

/** Compile the program's blocks (Blockly JSON). `loose` = the number of block stacks not under an Events block. */
export function compile(blocks: object | null): { scripts: Script[]; loose: number } {
  const out: Script[] = [];
  const hw = new Blockly.Workspace();
  let loose = 0;
  Blockly.Events.disable();
  try {
    if (blocks) {
      try {
        Blockly.serialization.workspaces.load(blocks as Record<string, unknown>, hw);
      } catch {
        /* unreadable code was already reported when it was loaded */
      }
    }
    gen.init(hw);
    const tops: { kind: HatKind; arg: string | null; code: string }[] = [];
    for (const b of hw.getTopBlocks(true)) {
      if (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn' || b.type === 'my_define') {
        gen.blockToCode(b); /* registers functions in definitions_ */
        continue;
      }
      const kind = HAT_KINDS[b.type];
      if (!kind) {
        loose++;
        continue;
      }
      const arg = kind === 'msg' ? String(b.getFieldValue('M')) : null;
      tops.push({ kind, arg, code: String(gen.blockToCode(b)) });
    }
    const defs = helperDefinitions();
    for (const t of tops) {
      const code = (defs ? defs + '\n' : '') + t.code;
      out.push({ kind: t.kind, arg: t.arg, code, fn: new AsyncFunction('api', 'V', code) });
    }
  } finally {
    Blockly.Events.enable();
    hw.dispose();
  }
  return { scripts: out, loose };
}

export const isActive = (): boolean => run.scripts.some((s) => s.ctx && s.ctx.alive && !s.ctx.done);

export function startScript(sc: Script): Promise<void> {
  if (sc.ctx) sc.ctx.alive = false;
  const ctx: Ctx = { alive: true, done: false, ly: performance.now() };
  sc.ctx = ctx;
  const done = sc
    .fn(makeApi(ctx), run.V)
    .catch((e: unknown) => {
      if (e !== STOP) {
        stopAll();
        host.error(e);
      }
    })
    .finally(() => {
      ctx.done = true;
      if (!isActive() && !run.scripts.some((s) => s.kind === 'msg')) run.armed = false;
      host.changed();
    });
  host.changed();
  return done;
}

export function stopAll(): void {
  for (const s of run.scripts) if (s.ctx) s.ctx.alive = false;
  run.armed = false;
  host.changed();
}

const describe = (s: Script) => (s.kind === 'start' ? 'when program starts' : 'when I receive ' + s.arg);

/** Start the program: run every "when program starts" script; message scripts wait for a broadcast. */
export function start(compiled: Script[]): void {
  stopAll();
  run.scripts = compiled;
  run.V = {};
  run.stats = newStats();
  run.lists = {};
  timerT0 = startT0 = Date.now();
  run.lastJs = compiled.map((s) => `// ${describe(s)}\n` + s.code).join('\n');
  run.armed = true;
  compiled.filter((s) => s.kind === 'start').forEach((s) => void startScript(s));
  host.changed();
}
