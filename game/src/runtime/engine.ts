/* Execution engine: compiles blocks -> async scripts, the scheduler, and the per-sprite `api` object.
   Knows nothing about the UI; every effect outside the stage goes through RuntimeHost. */
import * as Blockly from 'blockly/core';
import { gen, gtValueCode, helperDefinitions } from '../codegen/js-runtime';
import { HAT_KINDS, type HatKind } from '../blocks/catalog';
import { BD_BY_ID } from '../assets/backdrops';
import { custom, spriteUri } from '../assets/sprites';
import { playSound, sndName, stopAllSounds, tone } from '../assets/sounds';
import { newStats, type Stats } from '../content/missions';
import { minZ, nextZ, resetLive, targets, type Project, type Target } from './model';
import { actors, project, rt } from './state';
import {
  clearPen,
  covers,
  dirty,
  drawSprite,
  isFace,
  pen,
  redraw,
  touchesColour,
  touchesEdge,
  touchesSprite,
  W,
  H,
  yieldReq
} from './stage';
import { loudness, stopMic } from './mic';

export interface RuntimeHost {
  /** highlight the running block (only for the target open in the editor) */
  highlight(blockId: string): void;
  /** show the answer box; call onOk with the answer. Returns a function that closes it. */
  openAsk(onOk: (answer: string) => void): () => void;
  led(colour: string): void;
  note(text: string): void;
  caption(text: string): void;
  costumeChanged(t: Target): void;
  backdropChanged(): void;
  /** a script started/finished: update buttons & status, check missions */
  changed(): void;
  error(e: unknown): void;
}
let host: RuntimeHost;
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
  /** > 0 inside a My Block set to "Run without screen refresh" */
  warp?: number;
}
export interface Script {
  sp: Target;
  kind: HatKind;
  arg: string | null;
  code: string;
  fn: AsyncFn;
  ctx?: Ctx;
  /** "when [loudness/timer] > (…)": the value to compare with, and whether it was above it last time */
  cond?: (api: Api, V: Record<string, unknown>) => Promise<unknown>;
  above?: boolean;
}
export type Api = ReturnType<typeof makeApi>;
const STOP = { stop: true };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const num = (v: unknown): number => {
  const n = Number(v);
  return isFinite(n) ? n : 0;
};
/** Scratch-style comparison: numbers as numbers ("10" > "9"), other text by letters, ignoring upper/lower case */
const compare = (a: unknown, b: unknown): number => {
  const isNum = (v: unknown) => typeof v === 'number' || (String(v).trim() !== '' && isFinite(Number(v)));
  if (isNum(a) && isNum(b)) return Number(a) - Number(b);
  const x = String(a).toLowerCase(),
    y = String(b).toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const MAX_CLONES = 300;
export const WARP_MAX_MS = 500;
const MAX_LIST = 200000;
let cloneSeq = 0;
const spriteNamed = (name: unknown): Target | undefined => project().sprites.find((s) => s.name === name);
/** target position: the mouse, a random position, or a named (original) sprite */
function targetPos(t: unknown): [number, number] | null {
  if (t === '_mouse_') return [mouse.x, mouse.y];
  if (t === '_random_') return [Math.round((Math.random() - 0.5) * 480), Math.round((Math.random() - 0.5) * 360)];
  const s = spriteNamed(t);
  return s ? [s.live.x, s.live.y] : null;
}
const MATH: Record<string, (x: number) => number> = {
  abs: Math.abs,
  floor: Math.floor,
  ceiling: Math.ceil,
  sqrt: Math.sqrt,
  sin: (x) => Math.round(Math.sin((x * Math.PI) / 180) * 1e10) / 1e10,
  cos: (x) => Math.round(Math.cos((x * Math.PI) / 180) * 1e10) / 1e10,
  tan: (x) => Math.tan((x * Math.PI) / 180),
  asin: (x) => (Math.asin(x) * 180) / Math.PI,
  acos: (x) => (Math.acos(x) * 180) / Math.PI,
  atan: (x) => (Math.atan(x) * 180) / Math.PI,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  pow10: (x) => Math.pow(10, x)
};
/** Scratch-style list index (starts at 1); "last" = the last item */
const listIndex = (l: unknown[], i: unknown): number =>
  String(i) === 'terakhir' || i === 'last' ? l.length - 1 : Math.floor(num(i)) - 1;
function showMonitor(kind: 'var' | 'list', name: unknown) {
  const n = String(name);
  if (!rt.monitors.some((m) => m.kind === kind && m.name === n)) rt.monitors.push({ kind, name: n });
  redraw();
}
function hideMonitor(kind: 'var' | 'list', name: unknown) {
  rt.monitors = rt.monitors.filter((m) => !(m.kind === kind && m.name === String(name)));
  redraw();
}
function backdropSwitched(id: string): Promise<void>[] {
  return run.scripts.filter((s) => s.kind === 'bd' && s.arg === id).map((s) => startScript(s));
}
/** the backdrop a menu choice means: a backdrop, or next / previous / random backdrop */
function backdropFor(b: unknown): string | null {
  const p = project(),
    l = p.stage.bds,
    i = l.indexOf(p.backdrop),
    id = String(b);
  if (id === '_next_') return l[(i + 1) % l.length] ?? null;
  if (id === '_prev_') return l[(i - 1 + l.length) % l.length] ?? null;
  if (id === '_random_') {
    const others = l.filter((x) => x !== p.backdrop);
    return others[Math.floor(Math.random() * others.length)] ?? p.backdrop;
  }
  return BD_BY_ID[id] || l.includes(id) ? id : null;
}
/** colour/saturation/brightness (0–100) of "#rrggbb" */
function hsvOf(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()),
    n = m?.[1] ? parseInt(m[1], 16) : 0;
  const r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h / 6) * 100, mx ? (d / mx) * 100 : 0, mx * 100];
}
/** pen colour from colour/saturation/brightness/transparency (0–100) */
function penCss([h, s, v, tr]: [number, number, number, number]): string {
  const f = (k: number) => {
    const x = (k + (h / 100) * 6) % 6;
    return (v / 100) * (1 - (s / 100) * Math.max(0, Math.min(x, 4 - x, 1)));
  };
  const c = (x: number) => Math.round(x * 255);
  return `rgba(${c(f(5))},${c(f(3))},${c(f(1))},${1 - tr / 100})`;
}
/** days since 1 Jan 2000, counted in local time like the familiar block */
function daysSince2000(): number {
  const start = new Date(2000, 0, 1),
    now = new Date();
  const ms = now.getTime() - start.getTime() - (now.getTimezoneOffset() - start.getTimezoneOffset()) * 60000;
  return ms / 86400000;
}

/* ---------- state of one run ---------- */
export const run = {
  scripts: [] as Script[],
  V: {} as Record<string, unknown>,
  stats: newStats() as Stats,
  answer: '',
  lists: {} as Record<string, unknown[]>,
  /** the last code that ran (File -> View JavaScript code) */
  lastJs: '',
  /** Turbo mode: scripts don't wait for the screen after every move, only every few milliseconds */
  turbo: false
};
let tempoBpm = 60,
  instr: OscillatorType = 'triangle',
  speechLang = 'id-ID',
  speechVoice = 'alto',
  timerT0 = Date.now();
let cancelAsk: (() => void) | null = null,
  askOwner: Ctx | null = null,
  askChain: Promise<void> = Promise.resolve();
export const keys = new Set<string>();
export const mouse = { x: 0, y: 0, down: false };

export function resetRuntime(): void {
  rt.face = 'off';
  rt.score = 0;
  rt.lives = 3;
  rt.hud = false;
  tempoBpm = 60;
  instr = 'triangle';
  speechLang = 'id-ID';
  speechVoice = 'alto';
  timerT0 = Date.now();
}
/** reset in place: running scripts keep writing to the same object */
export const resetStats = (): void => {
  Object.assign(run.stats, newStats());
};

/** like Scratch, a sound menu (or a block put in its place) can name a sound of this sprite by its id, its name or
    its number in the Sounds tab */
export function whichSound(sp: Target, v: unknown): string | null {
  const s = String(v ?? ''),
    list = sp.sounds;
  if (list.includes(s)) return s;
  const byName = list.find((id) => sndName(id) === s);
  if (byName) return byName;
  const n = Number(s);
  if (s.trim() && Number.isFinite(n) && list.length) {
    const i = (((Math.round(n) - 1) % list.length) + list.length) % list.length;
    return list[i] ?? null;
  }
  /* a sound chosen in the menu while another sprite was open (the menu lists the whole project's sounds) */
  return s || null;
}

function makeApi(sp: Target, ctx: Ctx) {
  const L = sp.live,
    stats = run.stats;
  const chk = () => {
    if (!ctx.alive) throw STOP;
  };
  const slp = async (ms: number) => {
    await sleep(ms);
    chk();
  };
  const moveTo = (x: number, y: number) => {
    x = clamp(x, -420, 420);
    y = clamp(y, -340, 340);
    if (L.pen) {
      pen.strokeStyle = L.phsv ? penCss(L.phsv) : L.pc;
      pen.lineWidth = L.ps;
      pen.lineCap = 'round';
      pen.beginPath();
      pen.moveTo(240 + L.x, 180 - L.y);
      pen.lineTo(240 + x, 180 - y);
      pen.stroke();
      stats.lines++;
    }
    stats.moved += Math.hypot(x - L.x, y - L.y);
    L.x = Math.round(x * 100) / 100;
    L.y = Math.round(y * 100) / 100;
    dirty();
  };
  const colorFill = (c: string) => {
    pen.fillStyle = c;
    pen.strokeStyle = c;
  };
  const bubbleSet = async (t: unknown, sec: unknown, think: boolean) => {
    chk();
    const s = String(t);
    L.say = s;
    L.think = think;
    stats.said++;
    dirty();
    if (sec !== undefined) {
      await slp(num(sec) * 1000);
      if (L.say === s) L.say = '';
      dirty();
    }
  };
  const list = (n: unknown): unknown[] => (run.lists[String(n)] ??= []);
  /* graphic effects: the number each effect block works with */
  const FX_KEY = {
    color: 'color',
    brightness: 'bright',
    ghost: 'ghost',
    fisheye: 'fish',
    whirl: 'whirl',
    pixelate: 'pix',
    mosaic: 'mosaic'
  } as const;
  const fxOf = (e: string): number => (e in FX_KEY ? L[FX_KEY[e as keyof typeof FX_KEY]] : 0);
  const setFx = (e: string, v: number) => {
    if (!(e in FX_KEY)) return;
    const k = FX_KEY[e as keyof typeof FX_KEY];
    L[k] = k === 'bright' ? clamp(v, -100, 100) : k === 'ghost' ? clamp(v, 0, 100) : v;
    dirty();
  };
  /* the stage's own volume and sound effects live on the stage target, a sprite's on the sprite */
  const sound = (id: unknown) => {
    const s = whichSound(sp, id);
    return s ? playSound(s, L.vol, L.pitch, L.pan) : 0;
  };
  /** pen colour, saturation, brightness or transparency: colour goes round (0–100), the others stop at 0 and 100 */
  const penParam = (p: string, f: (old: number) => number) => {
    const [h, s0, v] = hsvOf(L.pc);
    const cur: [number, number, number, number] = L.phsv ? [...L.phsv] : [h, s0, v, 0];
    const i = ['color', 'saturation', 'brightness', 'transparency'].indexOf(p);
    if (i < 0) return;
    const x = f(cur[i] ?? 0);
    cur[i] = i === 0 ? ((x % 100) + 100) % 100 : clamp(x, 0, 100);
    L.phsv = cur;
  };
  const beats = (b: unknown, min: number) => Math.max(min, (num(b) * 60) / tempoBpm) * 1000;
  return {
    hl(id: string) {
      if (sp === rt.selected) host.highlight(id);
    },
    /** Scratch-style numbers: empty/non-number text = 0 */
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
    stopThis(): never {
      throw STOP;
    },
    async sendWait(m: unknown) {
      chk();
      const msg = String(m);
      stats.msgs++;
      const started = run.scripts
        .filter((s) => s.kind === 'msg' && s.arg === msg)
        .map((s) => {
          if (s.sp !== sp) stats.team++;
          return startScript(s);
        });
      await Promise.all(started);
      chk();
    },
    async stopOthers() {
      chk();
      for (const s of run.scripts) if (s.sp === sp && s.ctx && s.ctx !== ctx) s.ctx.alive = false;
    },
    /* clones */
    async clone(which: unknown) {
      chk();
      const src = which === '_self_' ? sp : spriteNamed(which);
      if (!src || src.isStage || rt.clones.length >= MAX_CLONES) return;
      const base = src.cloneOf ?? src;
      const c: Target = { ...src, id: base.id + '~' + ++cloneSeq, live: { ...src.live, say: '', z: 0 }, cloneOf: base };
      c.live.z = src.live.z - 0.5; /* a clone appears right behind its parent */
      rt.clones.push(c);
      const scs = run.scripts
        .filter((s) => s.sp === base && s.kind !== 'flag')
        .map((s): Script => ({ ...s, sp: c, ctx: undefined }));
      run.scripts.push(...scs);
      scs.filter((s) => s.kind === 'clone').forEach((s) => void startScript(s));
      dirty();
    },
    deleteClone() {
      if (!sp.cloneOf) return;
      rt.clones = rt.clones.filter((c) => c !== sp);
      for (const s of run.scripts) if (s.sp === sp && s.ctx) s.ctx.alive = false;
      run.scripts = run.scripts.filter((s) => s.sp !== sp);
      dirty();
      throw STOP;
    },
    async pointTowards(t: unknown) {
      chk();
      const p = targetPos(t);
      if (!p) return;
      const dx = p[0] - L.x,
        dy = p[1] - L.y;
      if (dx || dy) L.dir = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
      dirty();
    },
    async gotoTarget(t: unknown) {
      chk();
      const p = targetPos(t);
      if (p) moveTo(p[0], p[1]);
    },
    async glideTo(s: unknown, t: unknown) {
      chk();
      const p = targetPos(t);
      if (!p) return;
      const t0 = Date.now(),
        x0 = L.x,
        y0 = L.y,
        d = Math.max(0.01, num(s)) * 1000;
      for (;;) {
        const k = Math.min(1, (Date.now() - t0) / d);
        moveTo(x0 + (p[0] - x0) * k, y0 + (p[1] - y0) * k);
        if (k >= 1) break;
        await slp(16);
      }
    },
    async rotStyle(r: unknown) {
      chk();
      if (r === 'all' || r === 'lr' || r === 'none') L.rot = r;
      dirty();
    },
    async setEffect(e: unknown, n: unknown) {
      chk();
      setFx(String(e), num(n));
    },
    async changeEffect(e: unknown, n: unknown) {
      chk();
      setFx(String(e), fxOf(String(e)) + num(n));
    },
    async clearEffects() {
      chk();
      L.color = L.bright = L.ghost = L.fish = L.whirl = L.pix = L.mosaic = 0;
      dirty();
    },
    async layerTo(pos: unknown) {
      chk();
      L.z = pos === 'back' ? minZ() : nextZ();
      dirty();
    },
    async layerBy(n: unknown) {
      chk();
      const all = actors(),
        i = all.indexOf(sp),
        j = clamp(i + Math.round(num(n)), 0, all.length - 1);
      const other = all[j];
      if (!other || other === sp) return;
      L.z = num(n) > 0 ? other.live.z + 0.5 : other.live.z - 0.5;
      dirty();
    },
    async layerGo(d: unknown, n: unknown) {
      chk();
      const by = Math.round(num(n)) * (d === 'backward' ? -1 : 1);
      if (!by) return;
      const all = actors(),
        i = all.indexOf(sp),
        j = clamp(i + by, 0, all.length - 1);
      const other = all[j];
      if (!other || other === sp) return;
      L.z = by > 0 ? other.live.z + 0.5 : other.live.z - 0.5;
      dirty();
    },
    costumeInfo: (k: unknown) => (k === 'name' ? L.costume : sp.costumes.indexOf(L.costume) + 1),
    backdropInfo(k: unknown) {
      const p = project();
      return k === 'name'
        ? (BD_BY_ID[p.backdrop]?.name ?? custom[p.backdrop]?.name ?? p.backdrop)
        : p.stage.bds.indexOf(p.backdrop) + 1;
    },
    async stopSounds() {
      chk();
      stopAllSounds();
    },
    distanceTo(t: unknown) {
      const p = targetPos(t);
      return p ? Math.round(Math.hypot(p[0] - L.x, p[1] - L.y) * 100) / 100 : 10000;
    },
    propOf(prop: unknown, name: unknown) {
      const p = project();
      if (name === '_stage_') {
        if (prop === 'volume') return p.stage.live.vol;
        if (prop === 'backdropname') return BD_BY_ID[p.backdrop]?.name ?? custom[p.backdrop]?.name ?? p.backdrop;
        return p.stage.bds.indexOf(p.backdrop) + 1;
      }
      const o = spriteNamed(name);
      if (!o) return 0;
      const l = o.live;
      switch (prop) {
        case 'x':
          return l.x;
        case 'y':
          return l.y;
        case 'dir':
          return l.dir;
        case 'size':
          return l.size;
        case 'volume':
          return l.vol;
        case 'costumename':
          return l.costume;
        default:
          return o.costumes.indexOf(l.costume) + 1;
      }
    },
    daysSince2000,
    username: () => '',
    loudness,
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
    /* operators */
    random(a: unknown, b: unknown) {
      const x = num(a),
        y = num(b),
        lo = Math.min(x, y),
        hi = Math.max(x, y);
      const whole = (v: unknown) => Number.isInteger(num(v)) && !String(v).includes('.');
      return whole(a) && whole(b) ? lo + Math.floor(Math.random() * (hi - lo + 1)) : lo + Math.random() * (hi - lo);
    },
    mod(a: unknown, b: unknown) {
      const x = num(a),
        y = num(b);
      const r = x % y;
      return y && r && Math.sign(r) !== Math.sign(y) ? r + y : r;
    },
    round: (a: unknown) => Math.round(num(a)),
    join: (a: unknown, b: unknown) => String(a ?? '') + String(b ?? ''),
    letter: (i: unknown, t: unknown) => Array.from(String(t))[Math.floor(num(i)) - 1] ?? '',
    length: (t: unknown) => Array.from(String(t)).length,
    contains: (a: unknown, b: unknown) => String(a).toLowerCase().includes(String(b).toLowerCase()),
    mathop(f: unknown, x: unknown) {
      const r = (MATH[String(f)] ?? ((v: number) => v))(num(x));
      return isFinite(r) ? r : 0;
    },
    /* variables & lists */
    async showVar(n: unknown) {
      chk();
      showMonitor('var', n);
    },
    async hideVar(n: unknown) {
      chk();
      hideMonitor('var', n);
    },
    async showList(n: unknown) {
      chk();
      showMonitor('list', n);
    },
    async hideList(n: unknown) {
      chk();
      hideMonitor('list', n);
    },
    async listAdd(item: unknown, n: unknown) {
      chk();
      const l = list(n);
      if (l.length < MAX_LIST) l.push(item);
      redraw();
    },
    async listDelete(i: unknown, n: unknown) {
      chk();
      const l = list(n),
        k = listIndex(l, i);
      if (k >= 0 && k < l.length) l.splice(k, 1);
      redraw();
    },
    async listClear(n: unknown) {
      chk();
      list(n).length = 0;
      redraw();
    },
    async listInsert(item: unknown, i: unknown, n: unknown) {
      chk();
      const l = list(n),
        k = listIndex(l, i);
      if (k >= 0 && k <= l.length && l.length < MAX_LIST) l.splice(k, 0, item);
      redraw();
    },
    async listReplace(i: unknown, n: unknown, item: unknown) {
      chk();
      const l = list(n),
        k = listIndex(l, i);
      if (k >= 0 && k < l.length) l[k] = item;
      redraw();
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
    /** a list as one text: items joined by spaces, or without them when every item is a single letter */
    listContents(n: unknown) {
      const l = list(n).map((x) => String(x));
      return l.every((x) => x.length === 1) ? l.join('') : l.join(' ');
    },
    listContains: (n: unknown, item: unknown) =>
      list(n).some((x) => String(x).toLowerCase() === String(item).toLowerCase()),
    warpIn() {
      ctx.warp = (ctx.warp ?? 0) + 1;
    },
    warpOut() {
      ctx.warp = Math.max(0, (ctx.warp ?? 0) - 1);
    },
    async tick() {
      chk();
      /* "Run without screen refresh" skips frames, but never longer than WARP_MAX_MS, so the app can't freeze */
      if (ctx.warp && performance.now() - ctx.ly < WARP_MAX_MS) return;
      if ((yieldReq && !run.turbo) || performance.now() - ctx.ly > 12) {
        await slp(16);
        ctx.ly = performance.now();
      }
    },
    async wait(s: unknown) {
      await slp(Math.max(0, num(s) * 1000));
    },
    halt(): never {
      stopAll();
      throw STOP;
    },
    async send(m: unknown) {
      chk();
      const msg = String(m);
      stats.msgs++;
      run.scripts
        .filter((s) => s.kind === 'msg' && s.arg === msg)
        .forEach((s) => {
          if (s.sp !== sp) stats.team++;
          void startScript(s);
        });
    },
    /* motion */
    async move(n: unknown) {
      chk();
      const r = (L.dir * Math.PI) / 180;
      moveTo(L.x + Math.sin(r) * num(n), L.y + Math.cos(r) * num(n));
    },
    async turnR(d: unknown) {
      chk();
      L.dir = (((L.dir + num(d)) % 360) + 360) % 360;
      dirty();
    },
    async turnL(d: unknown) {
      chk();
      L.dir = (((L.dir - num(d)) % 360) + 360) % 360;
      dirty();
    },
    async point(d: unknown) {
      chk();
      L.dir = num(d);
      dirty();
    },
    async goto(x: unknown, y: unknown) {
      chk();
      moveTo(num(x), num(y));
    },
    async randpos() {
      chk();
      moveTo(Math.round((Math.random() - 0.5) * 400), Math.round((Math.random() - 0.5) * 300));
    },
    async glide(s: unknown, x: unknown, y: unknown) {
      chk();
      const t0 = Date.now(),
        x0 = L.x,
        y0 = L.y,
        d = Math.max(0.01, num(s)) * 1000;
      for (;;) {
        const k = Math.min(1, (Date.now() - t0) / d);
        moveTo(x0 + (num(x) - x0) * k, y0 + (num(y) - y0) * k);
        if (k >= 1) break;
        await slp(16);
      }
    },
    async changeX(n: unknown) {
      chk();
      moveTo(L.x + num(n), L.y);
    },
    async changeY(n: unknown) {
      chk();
      moveTo(L.x, L.y + num(n));
    },
    async setX(n: unknown) {
      chk();
      moveTo(num(n), L.y);
    },
    async setY(n: unknown) {
      chk();
      moveTo(L.x, num(n));
    },
    async edge() {
      chk();
      let hx = false,
        hy = false;
      if (L.x > 240) {
        L.x = 240;
        hx = true;
      }
      if (L.x < -240) {
        L.x = -240;
        hx = true;
      }
      if (L.y > 180) {
        L.y = 180;
        hy = true;
      }
      if (L.y < -180) {
        L.y = -180;
        hy = true;
      }
      if (hx) L.dir = (360 - L.dir) % 360;
      if (hy) L.dir = (((180 - L.dir) % 360) + 360) % 360;
      dirty();
    },
    getX: () => L.x,
    getY: () => L.y,
    getDir: () => L.dir,
    /* looks */
    say: (t: unknown, s?: unknown) => bubbleSet(t, s, false),
    think: (t: unknown, s?: unknown) => bubbleSet(t, s, true),
    async costume(c: unknown) {
      chk();
      const id = String(c);
      if (spriteUri(id)) {
        L.costume = id;
        if (!sp.costumes.includes(id)) sp.costumes.push(id);
        dirty();
        host.costumeChanged(sp);
      }
    },
    async nextCostume() {
      chk();
      const i = sp.costumes.indexOf(L.costume);
      const next = sp.costumes[(i + 1) % sp.costumes.length];
      if (next) {
        L.costume = next;
        dirty();
        host.costumeChanged(sp);
      }
    },
    async backdrop(b: unknown) {
      chk();
      const id = backdropFor(b);
      if (!id) return;
      project().backdrop = id;
      host.backdropChanged();
      dirty();
      void backdropSwitched(id);
    },
    async backdropWait(b: unknown) {
      chk();
      const id = backdropFor(b);
      if (!id) return;
      project().backdrop = id;
      host.backdropChanged();
      dirty();
      await Promise.all(backdropSwitched(id));
      chk();
    },
    async nextBackdrop() {
      chk();
      const p = project(),
        l = p.stage.bds;
      p.backdrop = l[(l.indexOf(p.backdrop) + 1) % l.length] ?? p.backdrop;
      host.backdropChanged();
      dirty();
      void backdropSwitched(p.backdrop);
    },
    async size(n: unknown) {
      chk();
      L.size = clamp(num(n), 5, 500);
      dirty();
    },
    async changeSize(n: unknown) {
      chk();
      L.size = clamp(L.size + num(n), 5, 500);
      dirty();
    },
    async ghost(n: unknown) {
      chk();
      L.ghost = clamp(num(n), 0, 100);
      dirty();
    },
    async show() {
      chk();
      L.show = true;
      dirty();
    },
    async hide() {
      chk();
      L.show = false;
      dirty();
    },
    getSize: () => L.size,
    /* sound */
    async play(id: unknown) {
      chk();
      stats.sounds++;
      sound(id);
    },
    async playWait(id: unknown) {
      chk();
      stats.sounds++;
      await slp(sound(id));
    },
    async volume(n: unknown) {
      chk();
      L.vol = clamp(num(n), 0, 100);
    },
    async changeVolume(n: unknown) {
      chk();
      L.vol = clamp(L.vol + num(n), 0, 100);
    },
    getVolume: () => L.vol,
    async setSoundEffect(e: unknown, n: unknown) {
      chk();
      if (e === 'pitch') L.pitch = clamp(num(n), -360, 360);
      else if (e === 'pan') L.pan = clamp(num(n), -100, 100);
    },
    async changeSoundEffect(e: unknown, n: unknown) {
      chk();
      if (e === 'pitch') L.pitch = clamp(L.pitch + num(n), -360, 360);
      else if (e === 'pan') L.pan = clamp(L.pan + num(n), -100, 100);
    },
    async clearSoundEffects() {
      chk();
      L.pitch = L.pan = 0;
    },
    /* sensing */
    ask(q: unknown): Promise<void> {
      chk();
      stats.asked++;
      /* several sprites may ask at once: questions are queued, not cancelling each other */
      const p = askChain
        .then(() => {
          chk();
          askOwner = ctx;
          L.say = String(q);
          L.think = false;
          dirty();
          return new Promise<void>((res, rej) => {
            let close: () => void = () => {};
            const fin = () => {
              close();
              cancelAsk = null;
              askOwner = null;
              L.say = '';
              dirty();
            };
            close = host.openAsk((answer) => {
              run.answer = answer;
              fin();
              res();
            });
            cancelAsk = () => {
              fin();
              rej(STOP);
            };
          });
        })
        .then(() => chk());
      askChain = p.catch(() => {});
      return p;
    },
    getAnswer: () => run.answer,
    key: (k: unknown) => (k === 'any' ? keys.size > 0 : keys.has(String(k))),
    /* the touching blocks look at the sprites' pictures, not just where they stand */
    touch(name: unknown) {
      if (!L.show || sp.isStage) return false;
      if (name === '_mouse_') return covers(sp, mouse.x, mouse.y);
      if (name === '_edge_') return touchesEdge(sp);
      return actors().some((o) => o !== sp && (o.cloneOf ?? o).name === name && touchesSprite(sp, o));
    },
    touchEdge: () => !sp.isStage && touchesEdge(sp),
    touchColour: (c: unknown) => !sp.isStage && touchesColour(sp, String(c)),
    colourTouchingColour: (c1: unknown, c2: unknown) => !sp.isStage && touchesColour(sp, String(c2), String(c1)),
    async dragMode(m: unknown) {
      chk();
      L.drag = m === 'draggable';
    },
    mouseX: () => Math.round(mouse.x),
    mouseY: () => Math.round(mouse.y),
    mouseDown: () => mouse.down,
    timer: () => Math.round((Date.now() - timerT0) / 100) / 10,
    async resetTimer() {
      timerT0 = Date.now();
    },
    /* pen */
    async penDown() {
      chk();
      L.pen = true;
    },
    async penUp() {
      chk();
      L.pen = false;
    },
    async penColor(c: unknown) {
      chk();
      L.pc = String(c);
      L.phsv = null;
    },
    async setPenParam(p: unknown, n: unknown) {
      chk();
      penParam(String(p), () => num(n));
    },
    async changePenParam(p: unknown, n: unknown) {
      chk();
      penParam(String(p), (old) => old + num(n));
    },
    async penSize(n: unknown) {
      chk();
      L.ps = clamp(num(n), 1, 1200);
    },
    async changePenSize(n: unknown) {
      chk();
      L.ps = clamp(L.ps + num(n), 1, 1200);
    },
    async clearPen() {
      chk();
      clearPen();
      dirty();
    },
    async stamp() {
      chk();
      drawSprite(pen, sp, true);
      dirty();
    },
    /* music */
    async note(n: unknown, b: unknown) {
      chk();
      const d = Math.max(0.05, (num(b) * 60) / tempoBpm),
        f = 440 * Math.pow(2, (num(n) - 69) / 12);
      stats.notes++;
      tone(instr, f, f, Math.max(0.05, d * 0.95), (0.2 * L.vol) / 100, 0, L.pan);
      await slp(d * 1000);
    },
    async rest(b: unknown) {
      chk();
      await slp(beats(b, 0.02));
    },
    async drum(id: unknown, b: unknown) {
      chk();
      /* "clap" is the hand-clap sound */
      playSound(id === 'clap' ? 'tepuk' : String(id), L.vol, 0, L.pan);
      stats.notes++;
      await slp(beats(b, 0.02));
    },
    async instrument(i: unknown) {
      chk();
      instr = String(i) as OscillatorType;
    },
    async tempo(n: unknown) {
      chk();
      tempoBpm = clamp(num(n), 20, 500);
    },
    async changeTempo(n: unknown) {
      chk();
      tempoBpm = clamp(tempoBpm + num(n), 20, 500);
    },
    getTempo: () => tempoBpm,
    /* speech */
    async speak(t: unknown) {
      chk();
      const s = String(t);
      host.caption(s);
      try {
        /* the voices: alto and tenor speak normally (tenor lower), squeak high and quick, giant low and slow,
           kitten says "meow" for every word */
        const said = speechVoice === 'kitten' ? s.replace(/\S+/g, 'meow') : s;
        const u = new SpeechSynthesisUtterance(said);
        u.lang = speechLang;
        u.volume = L.vol / 100;
        const V: Record<string, [number, number]> = {
          alto: [1, 1],
          tenor: [0.7, 1],
          squeak: [2, 1.3],
          giant: [0.2, 0.8],
          kitten: [1.8, 1.2]
        };
        const [pitch, rate] = V[speechVoice] ?? [1, 1];
        u.pitch = pitch;
        u.rate = rate;
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      } catch {
        /* speech not available: the text is still shown */
      }
      await slp(Math.min(6000, 500 + s.length * 70));
    },
    async lang(l: unknown) {
      chk();
      speechLang = String(l);
    },
    async voice(v: unknown) {
      chk();
      speechVoice = String(v);
    },
    /* robot */
    async face(f: unknown) {
      chk();
      const s = String(f);
      if (isFace(s)) rt.face = s;
      stats.face++;
      dirty();
    },
    async led(c: unknown) {
      chk();
      host.led(String(c));
    },
    async beep(freq: unknown, sec: unknown) {
      chk();
      const s = Math.max(0.05, num(sec));
      host.note(Math.round(num(freq)) + ' Hz');
      tone('square', num(freq), num(freq), s, (0.14 * L.vol) / 100, 0, L.pan);
      await slp(s * 1000);
      host.note('–');
    },
    /* shapes & text */
    async rect(x: unknown, y: unknown, w: unknown, h: unknown, c: unknown) {
      chk();
      colorFill(String(c));
      pen.fillRect(240 + num(x), 180 - num(y), num(w), num(h));
      dirty();
    },
    async circle(x: unknown, y: unknown, r: unknown, c: unknown) {
      chk();
      colorFill(String(c));
      pen.beginPath();
      pen.arc(240 + num(x), 180 - num(y), Math.max(0, num(r)), 0, 7);
      pen.fill();
      dirty();
    },
    async line(x: unknown, y: unknown, x2: unknown, y2: unknown, c: unknown) {
      chk();
      colorFill(String(c));
      pen.lineWidth = L.ps;
      pen.lineCap = 'round';
      pen.beginPath();
      pen.moveTo(240 + num(x), 180 - num(y));
      pen.lineTo(240 + num(x2), 180 - num(y2));
      pen.stroke();
      dirty();
    },
    async text(t: unknown, x: unknown, y: unknown, s: unknown, c: unknown) {
      chk();
      colorFill(String(c));
      pen.font = `800 ${Math.max(6, num(s))}px "DM Sans",system-ui,sans-serif`;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillText(String(t), 240 + num(x), 180 - num(y));
      dirty();
    },
    /* score & physics */
    async scoreSet(n: unknown) {
      chk();
      rt.score = num(n);
      stats.score = Math.max(stats.score, rt.score);
      redraw();
    },
    async scoreAdd(n: unknown) {
      chk();
      rt.score += num(n);
      stats.score = Math.max(stats.score, rt.score);
      redraw();
    },
    scoreGet: () => rt.score,
    async livesSet(n: unknown) {
      chk();
      rt.lives = num(n);
      redraw();
    },
    async livesAdd(n: unknown) {
      chk();
      rt.lives += num(n);
      redraw();
    },
    livesGet: () => rt.lives,
    async hud(v: unknown) {
      chk();
      rt.hud = v === '1';
      dirty();
    },
    async setV(x: unknown, y: unknown) {
      chk();
      L.vx = num(x);
      L.vy = num(y);
    },
    async jump(n: unknown) {
      chk();
      if (L.y <= L.floor + 0.5) L.vy = num(n);
    },
    async physics(g: unknown) {
      chk();
      L.vy -= num(g);
      moveTo(L.x + L.vx, L.y + L.vy);
      if (L.y <= L.floor) {
        L.y = L.floor;
        L.vy = 0;
      }
      dirty();
    },
    async floor(n: unknown) {
      chk();
      L.floor = num(n);
    },
    onGround: () => L.y <= L.floor + 0.5
  };
}

/** Compile every target. `loose` = the number of block stacks not attached to a hat block. */
export function compile(p: Project): { scripts: Script[]; loose: number } {
  const out: Script[] = [];
  const hw = new Blockly.Workspace();
  let loose = 0;
  try {
    for (const sp of targets(p)) {
      hw.clear();
      if (sp.xml) {
        try {
          Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(sp.xml), hw);
        } catch {
          /* unreadable code was already reported when loaded */
        }
      }
      gen.init(hw);
      const tops: { kind: HatKind; arg: string | null; cond?: string; code: string }[] = [];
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
        const field = kind === 'key' ? 'K' : kind === 'msg' ? 'M' : kind === 'bd' ? 'B' : kind === 'gt' ? 'W' : null;
        const arg = field ? String(b.getFieldValue(field)) : null;
        const cond = kind === 'gt' ? `return (${gtValueCode(b)});` : undefined;
        tops.push({ kind, arg, cond, code: String(gen.blockToCode(b)) });
      }
      const defs = helperDefinitions();
      for (const t of tops) {
        const code = (defs ? defs + '\n' : '') + t.code;
        const sc: Script = { sp, kind: t.kind, arg: t.arg, code, fn: new AsyncFunction('api', 'V', code) };
        if (t.cond) sc.cond = new AsyncFunction('api', 'V', (defs ? defs + '\n' : '') + t.cond);
        out.push(sc);
      }
    }
  } finally {
    hw.dispose();
  }
  return { scripts: out, loose };
}

export const isActive = (): boolean => run.scripts.some((s) => s.ctx && s.ctx.alive && !s.ctx.done);

export function startScript(sc: Script): Promise<void> {
  if (sc.ctx) {
    sc.ctx.alive = false;
    if (askOwner === sc.ctx && cancelAsk) cancelAsk();
  }
  const ctx: Ctx = { alive: true, done: false, ly: performance.now() };
  sc.ctx = ctx;
  const done = sc
    .fn(makeApi(sc.sp, ctx), run.V)
    .catch((e: unknown) => {
      if (e !== STOP) {
        stopAll();
        host.error(e);
      }
    })
    .finally(() => {
      ctx.done = true;
      if (!isActive() && !run.scripts.some((s) => s.kind !== 'flag')) rt.armed = false;
      host.changed();
      dirty();
    });
  host.changed();
  return done;
}

export function stopAll(): void {
  for (const s of run.scripts) if (s.ctx) s.ctx.alive = false;
  rt.armed = false;
  stopWatch();
  stopMic();
  /* clones disappear on stop, like in Scratch */
  run.scripts = run.scripts.filter((s) => !s.sp.cloneOf);
  rt.clones = [];
  stopAllSounds();
  if (cancelAsk) cancelAsk();
  try {
    speechSynthesis.cancel();
  } catch {
    /* not available */
  }
  host.changed();
  dirty();
}

const describe = (s: Script) =>
  s.kind === 'flag'
    ? 'when green flag clicked'
    : s.kind === 'key'
      ? 'when key ' + s.arg
      : s.kind === 'msg'
        ? 'when I receive ' + s.arg
        : s.kind === 'bd'
          ? 'when backdrop ' + s.arg
          : s.kind === 'clone'
            ? 'when I start as a clone'
            : s.kind === 'gt'
              ? 'when ' + s.arg + ' > …'
              : 'when clicked';

/** Start the program: restore starting positions, then run every "when green flag clicked" script. */
export function start(compiled: Script[]): void {
  const p = project();
  run.scripts = compiled;
  run.V = {};
  run.stats = newStats();
  run.answer = '';
  run.lists = {};
  rt.vars = run.V;
  rt.lists = run.lists;
  rt.clones = [];
  rt.monitors = p.monitors.map((m) => ({ ...m }));
  targets(p).forEach(resetLive);
  clearPen();
  resetRuntime();
  p.backdrop = p.bdHome;
  run.lastJs = compiled.map((s) => `// ${s.sp.name}: ${describe(s)}\n` + s.code).join('\n');
  rt.armed = true;
  compiled.filter((s) => s.kind === 'flag').forEach((s) => void startScript(s));
  watchGreaterThan();
  host.changed();
  dirty();
}

/* "when [loudness/timer] > (…)": looked at 20 times a second; starts its script each time the value goes above */
let watch = 0;
function stopWatch() {
  clearInterval(watch);
  watch = 0;
}
function watchGreaterThan() {
  stopWatch();
  if (!run.scripts.some((s) => s.kind === 'gt')) return;
  let busy = false;
  watch = window.setInterval(() => {
    if (!rt.armed || busy) return;
    busy = true;
    const ctx: Ctx = { alive: true, done: false, ly: performance.now() };
    void Promise.all(
      run.scripts
        .filter((s) => s.kind === 'gt')
        .map(async (s) => {
          const limit = num(s.cond ? await s.cond(makeApi(s.sp, ctx), run.V).catch(() => 0) : 0);
          const v = s.arg === 'timer' ? (Date.now() - timerT0) / 1000 : loudness();
          const above = v > limit;
          if (above && !s.above && !(s.ctx && s.ctx.alive && !s.ctx.done)) void startScript(s);
          s.above = above;
        })
    ).finally(() => {
      busy = false;
    });
  }, 50);
}

/** An event from the user (key, sprite/stage click). Returns true if any script was started. */
export function trigger(match: (s: Script) => boolean): boolean {
  if (!rt.armed) return false;
  const m = run.scripts.filter(match);
  m.forEach((s) => void startScript(s));
  return m.length > 0;
}

export { W, H };
