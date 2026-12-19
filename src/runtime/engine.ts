/* Execution engine (browser / Live mode): compiles blocks -> async scripts, the scheduler, and the `api` object.
   Knows nothing about the UI; every effect goes through RuntimeHost. In the browser the micro:bit's screen, buttons
   and speaker are the on-screen simulator. On a board, the same blocks are later turned into MicroPython by another
   generator (docs/ARCHITECTURE.md §4). */
import * as Blockly from 'blockly/core';
import { gen, helperDefinitions } from '../codegen/js-runtime';
import { HAT_ARG, HAT_KINDS, type HatKind } from '../blocks/catalog';
import { newStats, type Stats } from '../content/missions';
import { ARROWS, ICONS, glyph } from '../hardware/microbit-data';

export interface RuntimeHost {
  /** highlight the running block in the editor */
  highlight(blockId: string): void;
  /** a line written to the serial port (the Console in the board panel) */
  print(text: string): void;
  /** the 25 LEDs changed (brightness 0–255, row by row) */
  display(leds: readonly number[]): void;
  /** play a tone in Hz on the speaker; 0 = silence */
  tone(hz: number): void;
  /** a script started/finished: update buttons & status, check missions */
  changed(): void;
  error(e: unknown): void;
}
const noHost: RuntimeHost = { highlight() {}, print() {}, display() {}, tone() {}, changed() {}, error() {} };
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
  /** > 0 inside a function set to "Run without pauses" */
  warp?: number;
}
export interface Script {
  kind: HatKind;
  /** the event it listens to (button A, shake…), or null */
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
export const WARP_MAX_MS = 500;
/** lines kept in the console; older lines are dropped so a fast loop can't fill the memory */
export const MAX_PRINT = 500;
const MAX_LIST = 200000;
/** how long a picture stays before the next block, like on the board */
export const SHOW_MS = { leds: 400, icon: 600, scroll: 150 };
const MATH: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  round: Math.round,
  ceiling: Math.ceil,
  floor: Math.floor,
  truncate: Math.trunc
};

/* ---------- the micro:bit's state in the browser (the simulator shows it and sets the inputs) ---------- */
export const board = {
  leds: new Array<number>(25).fill(0),
  brightness: 255,
  input: {
    buttons: { A: false, B: false } as Record<string, boolean>,
    logo: false,
    pins: { P0: false, P1: false, P2: false } as Record<string, boolean>,
    temperature: 21,
    light: 128,
    compass: 90,
    accel: { x: 0, y: 0, z: -1023 } as Record<string, number>
  },
  pinValues: {} as Record<string, number>,
  tempo: 120,
  radioGroup: 1
};
const showLeds = () => host.display(board.leds.map((v) => Math.round((v * board.brightness) / 255)));
function setPicture(bits: string) {
  for (let i = 0; i < 25; i++) board.leds[i] = bits[i] === '1' ? 255 : 0;
  showLeds();
}
const inScreen = (x: number, y: number) => x >= 0 && x < 5 && y >= 0 && y < 5;

/* ---------- state of one run ---------- */
export const run = {
  scripts: [] as Script[],
  V: {} as Record<string, unknown>,
  stats: newStats() as Stats,
  lists: {} as Record<string, unknown[]>,
  /** the program was started and still listens for events */
  armed: false,
  /** the last code that ran (File -> See JavaScript code) */
  lastJs: '',
  /** Turbo mode: loops don't pause every few milliseconds to keep the page responsive */
  turbo: false,
  /** text written with "serial write string/number" that has no line end yet */
  serialLine: ''
};
let startT0 = Date.now();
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
  const listIndex = (i: unknown) => Math.floor(num(i));
  const beatMs = (beats: unknown) => (60000 / Math.max(1, board.tempo)) * num(beats);
  const serial = (text: string) => {
    host.print(run.serialLine + text);
    run.serialLine = '';
    stats.printed++;
  };
  /** scroll text across the screen from right to left */
  async function scroll(text: string) {
    const chars = Array.from(text);
    if (chars.length === 1) {
      const g = glyph(chars[0] ?? ' ');
      setPicture(g.flat().join(''));
      await slp(SHOW_MS.leds);
      return;
    }
    /* columns of every character with one blank column between, then a blank screen at the end */
    const cols: number[][] = [];
    for (const ch of chars) {
      const g = glyph(ch);
      for (let c = 0; c < 5; c++) cols.push(g.map((row) => row[c] ?? 0));
      cols.push([0, 0, 0, 0, 0]);
    }
    for (let i = 0; i < 5; i++) cols.push([0, 0, 0, 0, 0]);
    for (let start = -5; start < cols.length - 5; start++) {
      for (let x = 0; x < 5; x++) {
        const col = cols[start + x] ?? [0, 0, 0, 0, 0];
        for (let y = 0; y < 5; y++) board.leds[y * 5 + x] = col[y] ? 255 : 0;
      }
      showLeds();
      await slp(SHOW_MS.scroll);
    }
  }
  return {
    hl(id: string) {
      host.highlight(id);
    },
    /** numbers: empty/non-number text = 0 */
    n: num,
    /* math */
    remainder: (a: unknown, b: unknown) => (num(b) === 0 ? 0 : num(a) % num(b)),
    minmax: (f: unknown, a: unknown, b: unknown) => (f === 'max' ? Math.max(num(a), num(b)) : Math.min(num(a), num(b))),
    abs: (x: unknown) => Math.abs(num(x)),
    mathop(f: unknown, x: unknown) {
      const r = (MATH[String(f)] ?? ((v: number) => v))(num(x));
      return isFinite(r) ? r : 0;
    },
    /** whole numbers from a to b, both included */
    random(a: unknown, b: unknown) {
      const lo = Math.ceil(Math.min(num(a), num(b))),
        hi = Math.floor(Math.max(num(a), num(b)));
      return lo + Math.floor(Math.random() * (hi - lo + 1));
    },
    randomBool: () => Math.random() < 0.5,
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
    /* text */
    join: (a: unknown, b: unknown) => String(a ?? '') + String(b ?? ''),
    length: (t: unknown) => Array.from(String(t ?? '')).length,
    compareText: (a: unknown, b: unknown) => {
      const x = String(a),
        y = String(b);
      return x < y ? -1 : x > y ? 1 : 0;
    },
    substr: (t: unknown, s: unknown, l: unknown) =>
      Array.from(String(t ?? ''))
        .slice(Math.max(0, num(s)), Math.max(0, num(s)) + Math.max(0, num(l)))
        .join(''),
    charAt: (t: unknown, i: unknown) => Array.from(String(t ?? ''))[Math.floor(num(i))] ?? '',
    parseNumber: (t: unknown) => {
      const n = parseFloat(String(t));
      return isFinite(n) ? n : 0;
    },
    str: (x: unknown) => String(x ?? ''),
    /* control */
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
    /** between two rounds of "forever" */
    async foreverPause() {
      await slp(20);
      ctx.ly = performance.now();
    },
    async waitMs(ms: unknown) {
      await slp(Math.max(0, num(ms)));
      ctx.ly = performance.now();
    },
    async pause(ms: unknown) {
      await slp(Math.max(0, num(ms)));
      ctx.ly = performance.now();
    },
    /* Basic: the screen */
    async showNumber(n: unknown) {
      chk();
      stats.shown++;
      const x = num(n);
      await scroll(String(Math.round(x * 100) / 100));
    },
    async showString(t: unknown) {
      chk();
      stats.shown++;
      await scroll(String(t ?? ''));
    },
    async showLeds(bits: string) {
      chk();
      stats.shown++;
      setPicture(bits);
      await slp(SHOW_MS.leds);
    },
    async showIcon(name: string) {
      chk();
      stats.shown++;
      setPicture(ICONS.find((i) => i[0] === name)?.[2] ?? '');
      await slp(SHOW_MS.icon);
    },
    async showArrow(name: unknown) {
      chk();
      stats.shown++;
      setPicture(ARROWS.find((i) => i[0] === name)?.[2] ?? '');
      await slp(SHOW_MS.icon);
    },
    async clearScreen() {
      chk();
      board.leds.fill(0);
      showLeds();
    },
    /* LED */
    async plot(x: unknown, y: unknown) {
      chk();
      const X = Math.floor(num(x)),
        Y = Math.floor(num(y));
      if (inScreen(X, Y)) board.leds[Y * 5 + X] = 255;
      showLeds();
    },
    async unplot(x: unknown, y: unknown) {
      chk();
      const X = Math.floor(num(x)),
        Y = Math.floor(num(y));
      if (inScreen(X, Y)) board.leds[Y * 5 + X] = 0;
      showLeds();
    },
    async toggle(x: unknown, y: unknown) {
      chk();
      const X = Math.floor(num(x)),
        Y = Math.floor(num(y));
      if (inScreen(X, Y)) board.leds[Y * 5 + X] = board.leds[Y * 5 + X] ? 0 : 255;
      showLeds();
    },
    point(x: unknown, y: unknown) {
      const X = Math.floor(num(x)),
        Y = Math.floor(num(y));
      return inScreen(X, Y) && (board.leds[Y * 5 + X] ?? 0) > 0;
    },
    /** light up rows from the bottom: value 0 → nothing, value = high → all 25 */
    async barGraph(v: unknown, high: unknown) {
      chk();
      const h = num(high) > 0 ? num(high) : Math.max(1, Math.abs(num(v)));
      const lit = Math.round((Math.max(0, Math.min(num(v), h)) / h) * 25);
      for (let i = 0; i < 25; i++) board.leds[24 - i] = i < lit ? 255 : 0;
      showLeds();
    },
    async setBrightness(v: unknown) {
      chk();
      board.brightness = Math.max(0, Math.min(255, Math.round(num(v))));
      showLeds();
    },
    brightness: () => board.brightness,
    /* Input */
    buttonIs: (b: unknown) =>
      b === 'AB' ? !!board.input.buttons.A && !!board.input.buttons.B : !!board.input.buttons[String(b)],
    logoIs: () => board.input.logo,
    pinIs: (p: unknown) => !!board.input.pins[String(p)],
    acceleration(d: unknown) {
      const a = board.input.accel;
      if (d === 'strength') return Math.round(Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0));
      return a[String(d)] ?? 0;
    },
    lightLevel: () => board.input.light,
    compass: () => board.input.compass,
    temperature: () => board.input.temperature,
    runningTime: () => Date.now() - startT0,
    /* Music */
    async playTone(hz: unknown, beats: unknown) {
      chk();
      stats.tones++;
      host.tone(num(hz));
      try {
        await slp(beatMs(beats));
      } finally {
        host.tone(0);
      }
    },
    async ringTone(hz: unknown) {
      chk();
      stats.tones++;
      host.tone(num(hz));
    },
    async rest(beats: unknown) {
      chk();
      host.tone(0);
      await slp(beatMs(beats));
    },
    async setTempo(bpm: unknown) {
      chk();
      board.tempo = Math.max(4, Math.min(400, num(bpm)));
    },
    async changeTempo(bpm: unknown) {
      chk();
      board.tempo = Math.max(4, Math.min(400, board.tempo + num(bpm)));
    },
    tempo: () => board.tempo,
    async stopSounds() {
      chk();
      host.tone(0);
    },
    /* Radio: needs a second micro:bit; in the browser nothing receives it */
    async radioSendNumber() {
      chk();
    },
    async radioSendString() {
      chk();
    },
    async radioGroup(g: unknown) {
      chk();
      board.radioGroup = Math.max(0, Math.min(255, Math.round(num(g))));
    },
    receivedNumber: () => 0,
    receivedString: () => '',
    /* Pins: in the browser a pin remembers the last value written to it */
    async digitalWrite(p: unknown, v: unknown) {
      chk();
      board.pinValues[String(p)] = num(v) ? 1 : 0;
    },
    digitalRead: (p: unknown) => (board.input.pins[String(p)] ? 1 : (board.pinValues[String(p)] ?? 0) ? 1 : 0),
    async analogWrite(p: unknown, v: unknown) {
      chk();
      board.pinValues[String(p)] = Math.max(0, Math.min(1023, Math.round(num(v))));
    },
    analogRead: (p: unknown) => (board.input.pins[String(p)] ? 1023 : (board.pinValues[String(p)] ?? 0)),
    async servoWrite(p: unknown, v: unknown) {
      chk();
      board.pinValues[String(p)] = Math.max(0, Math.min(180, Math.round(num(v))));
    },
    async builtinLed(on: unknown) {
      chk();
      board.pinValues.LED = num(on) ? 1 : 0;
    },
    /* Serial */
    async writeLine(t: unknown) {
      chk();
      serial(String(t ?? ''));
    },
    async writeNumber(n: unknown) {
      chk();
      run.serialLine += String(num(n));
    },
    async writeString(t: unknown) {
      chk();
      run.serialLine += String(t ?? '');
    },
    async writeValue(k: unknown, v: unknown) {
      chk();
      serial(`${String(k ?? '')}:${String(num(v))}`);
    },
    /* arrays: positions start at 0 */
    async listAdd(item: unknown, n: unknown) {
      chk();
      const l = list(n);
      if (l.length < MAX_LIST) l.push(item);
    },
    async listDelete(i: unknown, n: unknown) {
      chk();
      const l = list(n),
        k = listIndex(i);
      if (k >= 0 && k < l.length) l.splice(k, 1);
    },
    async listClear(n: unknown) {
      chk();
      list(n).length = 0;
    },
    async listInsert(item: unknown, i: unknown, n: unknown) {
      chk();
      const l = list(n),
        k = listIndex(i);
      if (k >= 0 && k <= l.length && l.length < MAX_LIST) l.splice(k, 0, item);
    },
    async listReplace(i: unknown, n: unknown, item: unknown) {
      chk();
      const l = list(n),
        k = listIndex(i);
      if (k >= 0 && k < l.length) l[k] = item;
    },
    listItem(i: unknown, n: unknown) {
      return list(n)[listIndex(i)] ?? 0;
    },
    listIndex(item: unknown, n: unknown) {
      const s = String(item);
      return list(n).findIndex((x) => String(x) === s);
    },
    listLength: (n: unknown) => list(n).length,
    listContains: (n: unknown, item: unknown) => list(n).some((x) => String(x) === String(item)),
    /** a copy, so "for element" isn't confused when the loop changes the list */
    listCopy: (n: unknown) => [...list(n)]
  };
}

/** Compile the program's blocks (Blockly JSON). `loose` = the number of block stacks outside "on start",
 *  "forever" or an event block. */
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
        if (b.isEnabled() && !b.outputConnection) loose++;
        continue;
      }
      const field = HAT_ARG[b.type];
      const arg = field ? String(b.getFieldValue(field)) : null;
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
/** the program keeps going after "on start": it has loops or scripts that wait for an event (a button, shake…) */
const listens = () => run.scripts.some((s) => s.kind !== 'start');
/** counts the runs, so the loops of an old run never start in a new one */
let runId = 0;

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
      if (!isActive() && !listens()) run.armed = false;
      host.changed();
    });
  host.changed();
  return done;
}

export function stopAll(): void {
  for (const s of run.scripts) if (s.ctx) s.ctx.alive = false;
  run.armed = false;
  host.tone(0);
  host.changed();
}

/** An event from the simulator (button A pressed, shake…): start the scripts that wait for it. A script that is
 *  still running from the last time is not started again, like on the board. */
export function fireEvent(kind: HatKind, arg: string): void {
  if (!run.armed) return;
  for (const s of run.scripts) {
    if (s.kind !== kind || s.arg !== arg) continue;
    if (s.ctx && s.ctx.alive && !s.ctx.done) continue;
    run.stats.events++;
    void startScript(s);
  }
}

const describe = (s: Script) => s.kind + (s.arg ? ' ' + s.arg : '');

/** Start the program: "on start" runs first; then "forever" and "every" begin, and events are listened to. */
export function start(compiled: Script[]): void {
  stopAll();
  run.scripts = compiled;
  run.V = {};
  run.stats = newStats();
  run.lists = {};
  run.serialLine = '';
  board.leds.fill(0);
  board.brightness = 255;
  board.tempo = 120;
  board.pinValues = {};
  showLeds();
  startT0 = Date.now();
  run.lastJs = compiled.map((s) => `// ${describe(s)}\n` + s.code).join('\n');
  run.armed = true;
  const id = ++runId;
  const loops = () => {
    if (!run.armed || id !== runId) return;
    compiled.filter((s) => s.kind === 'forever' || s.kind === 'every').forEach((s) => void startScript(s));
  };
  const first = compiled.filter((s) => s.kind === 'start').map((s) => startScript(s));
  if (first.length) void Promise.all(first).then(loops);
  else loops();
  host.changed();
}
