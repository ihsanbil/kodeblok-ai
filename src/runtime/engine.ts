/* Mesin eksekusi: kompilasi blok -> skrip async, penjadwal, dan objek `api` per sprite.
   Tidak tahu apa-apa tentang UI; semua efek ke luar panggung lewat RuntimeHost. */
import * as Blockly from 'blockly/core';
import { gen, helperDefinitions } from '../codegen/js-runtime';
import { HAT_KINDS, type HatKind } from '../blocks/catalog';
import { BD_BY_ID } from '../assets/backdrops';
import { img, spriteUri } from '../assets/sprites';
import { playSound, tone } from '../assets/sounds';
import { category, reply, sentiment, translate, words } from '../ai/text';
import { newStats, type Stats } from '../content/missions';
import { resetLive, targets, type Project, type Target } from './model';
import { project, rt } from './state';
import { clearPen, dirty, isFace, pen, redraw, W, H, yieldReq } from './stage';

export interface RuntimeHost {
  /** sorot blok yang sedang berjalan (hanya untuk target yang terbuka di editor) */
  highlight(blockId: string): void;
  /** tampilkan kolom jawaban; panggil onOk dengan jawabannya. Kembalikan fungsi penutup. */
  openAsk(onOk: (answer: string) => void): () => void;
  led(colour: string): void;
  note(text: string): void;
  caption(text: string): void;
  costumeChanged(t: Target): void;
  backdropChanged(): void;
  /** ada skrip mulai/selesai: perbarui tombol & status, periksa misi */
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
  /** waktu terakhir memberi giliran ke browser */
  ly: number;
}
export interface Script {
  sp: Target;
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
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* ---------- keadaan satu kali jalan ---------- */
export const run = {
  scripts: [] as Script[],
  V: {} as Record<string, unknown>,
  stats: newStats() as Stats,
  answer: '',
  /** teks kode terakhir yang dijalankan (Berkas -> Lihat kode JavaScript) */
  lastJs: ''
};
let volume = 100,
  tempoBpm = 120,
  instr: OscillatorType = 'triangle',
  speechLang = 'id-ID',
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
  volume = 100;
  tempoBpm = 120;
  instr = 'triangle';
  speechLang = 'id-ID';
  timerT0 = Date.now();
}
/** reset di tempat: skrip yang sedang berjalan tetap menulis ke objek yang sama */
export const resetStats = (): void => {
  Object.assign(run.stats, newStats());
};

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
      pen.strokeStyle = L.pc;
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
  const beats = (b: unknown, min: number) => Math.max(min, (num(b) * 60) / tempoBpm) * 1000;
  return {
    hl(id: string) {
      if (sp === rt.selected) host.highlight(id);
    },
    async tick() {
      chk();
      if (yieldReq || performance.now() - ctx.ly > 12) {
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
          startScript(s);
        });
    },
    /* gerak */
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
    /* tampilan */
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
      const id = String(b);
      if (BD_BY_ID[id]) {
        project().backdrop = id;
        host.backdropChanged();
        dirty();
      }
    },
    async nextBackdrop() {
      chk();
      const p = project(),
        l = p.stage.bds;
      p.backdrop = l[(l.indexOf(p.backdrop) + 1) % l.length] ?? p.backdrop;
      host.backdropChanged();
      dirty();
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
    /* suara */
    async play(id: unknown) {
      chk();
      stats.sounds++;
      playSound(String(id), volume);
    },
    async playWait(id: unknown) {
      chk();
      stats.sounds++;
      await slp(playSound(String(id), volume));
    },
    async volume(n: unknown) {
      chk();
      volume = clamp(num(n), 0, 100);
    },
    getVolume: () => volume,
    /* sensor */
    ask(q: unknown): Promise<void> {
      chk();
      stats.asked++;
      /* beberapa sprite boleh bertanya bersamaan: pertanyaan diantre, bukan saling membatalkan */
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
    key: (k: unknown) => keys.has(String(k)),
    touch(name: unknown) {
      const o = project().sprites.find((s) => s.name === name && s !== sp);
      if (!o || !L.show || !o.live.show) return false;
      return Math.hypot(L.x - o.live.x, L.y - o.live.y) < (34 * L.size) / 100 + (34 * o.live.size) / 100;
    },
    touchEdge: () => Math.abs(L.x) >= 236 || Math.abs(L.y) >= 176,
    mouseX: () => Math.round(mouse.x),
    mouseY: () => Math.round(mouse.y),
    mouseDown: () => mouse.down,
    timer: () => Math.round((Date.now() - timerT0) / 100) / 10,
    async resetTimer() {
      timerT0 = Date.now();
    },
    /* pena */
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
    },
    async penSize(n: unknown) {
      chk();
      L.ps = clamp(num(n), 1, 60);
    },
    async clearPen() {
      chk();
      clearPen();
      dirty();
    },
    async stamp() {
      chk();
      const im = img(L.costume);
      if (!im.complete) return;
      const sz = (80 * L.size) / 100;
      pen.save();
      pen.translate(240 + L.x, 180 - L.y);
      pen.rotate(((L.dir - 90) * Math.PI) / 180);
      pen.drawImage(im, -sz / 2, -sz / 2, sz, sz);
      pen.restore();
      dirty();
    },
    /* musik */
    async note(n: unknown, b: unknown) {
      chk();
      const d = Math.max(0.05, (num(b) * 60) / tempoBpm),
        f = 440 * Math.pow(2, (num(n) - 69) / 12);
      stats.notes++;
      tone(instr, f, f, Math.max(0.05, d * 0.95), (0.2 * volume) / 100, 0);
      await slp(d * 1000);
    },
    async rest(b: unknown) {
      chk();
      await slp(beats(b, 0.02));
    },
    async drum(id: unknown, b: unknown) {
      chk();
      playSound(String(id), volume);
      stats.notes++;
      await slp(beats(b, 0.02));
    },
    async instrument(i: unknown) {
      chk();
      instr = String(i) as OscillatorType;
    },
    async tempo(n: unknown) {
      chk();
      tempoBpm = clamp(num(n) || 120, 20, 400);
    },
    /* bicara & AI */
    async speak(t: unknown) {
      chk();
      const s = String(t);
      host.caption(s);
      try {
        const u = new SpeechSynthesisUtterance(s);
        u.lang = speechLang;
        u.volume = volume / 100;
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      } catch {
        /* suara bicara tidak tersedia: teks tetap tampil */
      }
      await slp(Math.min(6000, 500 + s.length * 70));
    },
    async lang(l: unknown) {
      chk();
      speechLang = String(l);
    },
    sentiment(t: unknown) {
      stats.sentiment++;
      return sentiment(t);
    },
    category: (t: unknown) => category(t),
    translate: (t: unknown, to: unknown) => translate(t, String(to)),
    words: (t: unknown) => words(t).length,
    reply: (t: unknown) => reply(t),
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
      tone('square', num(freq), num(freq), s, (0.14 * volume) / 100, 0);
      await slp(s * 1000);
      host.note('–');
    },
    /* bentuk & teks */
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
    /* skor & fisika */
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

/** Kompilasi semua target. `loose` = jumlah tumpukan blok yang tidak terpasang di blok topi. */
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
          /* kode yang tidak terbaca sudah dilaporkan saat dimuat */
        }
      }
      gen.init(hw);
      const tops: { kind: HatKind; arg: string | null; code: string }[] = [];
      for (const b of hw.getTopBlocks(true)) {
        const kind = HAT_KINDS[b.type];
        if (!kind) {
          loose++;
          continue;
        }
        const arg =
          kind === 'key' ? String(b.getFieldValue('K')) : kind === 'msg' ? String(b.getFieldValue('M')) : null;
        tops.push({ kind, arg, code: String(gen.blockToCode(b)) });
      }
      const defs = helperDefinitions();
      for (const t of tops) {
        const code = (defs ? defs + '\n' : '') + t.code;
        out.push({ sp, kind: t.kind, arg: t.arg, code, fn: new AsyncFunction('api', 'V', code) });
      }
    }
  } finally {
    hw.dispose();
  }
  return { scripts: out, loose };
}

export const isActive = (): boolean => run.scripts.some((s) => s.ctx && s.ctx.alive && !s.ctx.done);

export function startScript(sc: Script): void {
  if (sc.ctx) {
    sc.ctx.alive = false;
    if (askOwner === sc.ctx && cancelAsk) cancelAsk();
  }
  const ctx: Ctx = { alive: true, done: false, ly: performance.now() };
  sc.ctx = ctx;
  sc.fn(makeApi(sc.sp, ctx), run.V)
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
}

export function stopAll(): void {
  for (const s of run.scripts) if (s.ctx) s.ctx.alive = false;
  rt.armed = false;
  if (cancelAsk) cancelAsk();
  try {
    speechSynthesis.cancel();
  } catch {
    /* tidak tersedia */
  }
  host.changed();
  dirty();
}

const describe = (s: Script) =>
  s.kind === 'flag'
    ? 'saat ▶ diklik'
    : s.kind === 'key'
      ? 'saat tombol ' + s.arg
      : s.kind === 'msg'
        ? 'saat pesan ' + s.arg
        : 'saat diklik';

/** Mulai program: pulihkan posisi awal, lalu jalankan semua skrip "saat ▶ diklik". */
export function start(compiled: Script[]): void {
  const p = project();
  run.scripts = compiled;
  run.V = {};
  run.stats = newStats();
  run.answer = '';
  targets(p).forEach(resetLive);
  clearPen();
  resetRuntime();
  p.backdrop = p.bdHome;
  run.lastJs = compiled.map((s) => `// ${s.sp.name}: ${describe(s)}\n` + s.code).join('\n');
  rt.armed = true;
  compiled.filter((s) => s.kind === 'flag').forEach(startScript);
  host.changed();
  dirty();
}

/** Peristiwa dari pengguna (tombol, klik sprite/panggung). Kembalikan true bila ada skrip yang dijalankan. */
export function trigger(match: (s: Script) => boolean): boolean {
  if (!rt.armed) return false;
  const m = run.scripts.filter(match);
  m.forEach(startScript);
  return m.length > 0;
}

export { W, H };
