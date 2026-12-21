/* Execution engine (browser / Live mode): compiles blocks -> async scripts, the scheduler, and the `api` object.
   Knows nothing about the UI; every effect goes through RuntimeHost. In the browser the micro:bit's screen, buttons
   and speaker are the on-screen simulator. On a board, the same blocks are later turned into MicroPython by another
   generator (docs/ARCHITECTURE.md §4). */
import * as Blockly from 'blockly/core';
import { gen, helperDefinitions } from '../codegen/js-runtime';
import { HAT_ARG, HAT_KINDS, withLegacyPinOptions, type HatKind } from '../blocks/catalog';
import { newStats, type Stats } from '../content/missions';
import { ARROWS, ICONS, glyph } from '../hardware/microbit-data';
import { extBlock, extById } from '../extensions/registry';
import { COLOR_HEX } from './colors';
import { boardById, type BoardProfile } from '../hardware/boards';
import {
  clearProgramOutputs,
  clearServo,
  clearTone,
  markProgramOutputsStale,
  peekPinState,
  setPull,
  setSimulatorAnalog,
  setSimulatorDigital,
  writeDigital,
  writePwmDuty,
  writePwmFrequency,
  writeServo,
  writeTone,
  type PinPull,
  type PinStates
} from '../hardware/pin-state';
export type { PinState, PinStates } from '../hardware/pin-state';

export interface RuntimeHost {
  /** highlight the running block in the editor */
  highlight(blockId: string): void;
  /** a line written to the serial port (the Console in the board panel) */
  print(text: string): void;
  /** the 25 LEDs changed (brightness 0–255, row by row) */
  display(leds: readonly number[]): void;
  /** play a tone in Hz on the speaker; 0 = silence */
  tone(hz: number): void;
  /** the simulated modules (extensions), the network or the board's pins changed: redraw them */
  modules(): void;
  /** a script started/finished: update buttons & status, check missions */
  changed(): void;
  error(e: unknown): void;
}
const noHost: RuntimeHost = {
  highlight() {},
  print() {},
  display() {},
  tone() {},
  modules() {},
  changed() {},
  error() {}
};
let host: RuntimeHost = noHost;
export const setHost = (h: RuntimeHost): void => {
  host = h;
};

/** A real board the browser drives live (Arduino Firmata, ADR-0015): the program still runs here,
    pin writes are mirrored to the board and pin reads come from its latest reports. A read that
    returns null has no report yet and falls back to the simulator value. */
export interface LiveBoardSink {
  digitalWrite(pin: string, value: number): void;
  analogWrite(pin: string, duty1023: number): void;
  servoWrite(pin: string, angle: number): void;
  builtinLed(on: boolean): void;
  pinPull(pin: string, pull: PinPull): void;
  /** false when the board cannot make a tone live (Firmata has no tone command) */
  pinTone(pin: string, hz: number, ms: number): boolean;
  digitalRead(pin: string): number | null;
  analogRead(pin: string): number | null;
  pinButton(pin: string): boolean | null;
  /** a serial line the program wrote; the board link may forward it */
  serial(text: string): void;
  /** Stop/disconnect: outputs back to a safe state, the board keeps its last pin values otherwise */
  stopOutputs(): void;
}
let liveSink: LiveBoardSink | null = null;
export function setLiveBoard(sink: LiveBoardSink | null): void {
  liveSink = sink;
}
export const liveBoard = (): LiveBoardSink | null => liveSink;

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
  /** events that came while the script was still running: they run after it, like on the board */
  queued?: number;
}
/** at most this many events wait for a busy event script */
const MAX_QUEUED = 8;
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
    accel: { x: 0, y: 0, z: -1023 } as Record<string, number>,
    /** analog values set from the board panel (0 to analogMax) */
    analog: {} as Record<string, number>
  },
  /** the highest analog value of the chosen board: 1023, or 4095 on an ESP32 (set by the app) */
  analogMax: 1023,
  /** the board profile pin names resolve against (aliases share one physical state) */
  profile: boardById('microbit') as BoardProfile,
  /** explicit pin state per physical pad (R4.5); replaces the old single-number pinValues */
  pinStates: {} as PinStates,
  tempo: 120,
  radioGroup: 1,
  /** simulated network of a board with WiFi or Bluetooth: nothing leaves the browser */
  net: newNet(),
  /** simulated modules of the project's extensions */
  ext: newExt()
};
/* ---------- explicit pin state (R4.5) ---------- */
/** Point the runtime at a board profile. Changing boards clears pin state: pad identities differ. */
export function setBoardProfile(profile: BoardProfile): void {
  if (board.profile.id !== profile.id) {
    board.pinStates = {};
    board.input.pins = { P0: false, P1: false, P2: false };
    board.input.analog = {};
    board.net.touched = {};
  }
  board.profile = profile;
  board.analogMax = profile.analogMax;
}
export const pinState = (pin: string) => peekPinState(board.pinStates, board.profile, pin);
/** Simulator button/slider input: active input wins for reads, program output is kept underneath. */
export function simulatorDigital(pin: string, value: 0 | 1 | null): void {
  setSimulatorDigital(board.pinStates, board.profile, pin, value);
  board.input.pins[pin] = value === 1;
  host.modules();
}
export function simulatorAnalog(pin: string, raw: number | null): void {
  const state = setSimulatorAnalog(board.pinStates, board.profile, pin, raw);
  if (raw === null) Reflect.deleteProperty(board.input.analog, pin);
  else board.input.analog[pin] = state.input?.analogRaw ?? 0;
  host.modules();
}
export function simulatorTouch(pin: string, down: boolean): void {
  board.net.touched[pin] = down;
  setSimulatorDigital(board.pinStates, board.profile, pin, down ? 1 : null);
  host.modules();
}
function newNet() {
  return {
    wifi: false,
    ssid: '',
    hotspot: '',
    mqtt: '',
    subs: [] as string[],
    topic: '',
    message: '',
    ble: '',
    bleMessage: '',
    bleConnected: false,
    /** set from the board panel */
    temperature: 27,
    touched: {} as Record<string, boolean>
  };
}
export interface Strip {
  colors: string[];
  brightness: number;
}
function newExt() {
  return {
    strips: {} as Record<string, Strip>,
    servos: {} as Record<string, number>,
    motors: {} as Record<string, number>,
    lights: {} as Record<string, boolean>,
    /** simulated sensor values, set from the panel; key = extension:sensor[:value] */
    sensors: {} as Record<string, number>,
    /** sensors a program has read (the panel shows a control for each) */
    read: [] as string[]
  };
}
/** MQTT topic filter (+ = one level, # = the rest) */
export const topicMatches = (filter: string, topic: string): boolean => {
  const f = filter.split('/'),
    tp = topic.split('/');
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true;
    if (f[i] !== '+' && f[i] !== tp[i]) return false;
  }
  return f.length === tp.length;
};
/** a message on the simulated MQTT broker: programs that subscribed to the topic get it */
export function mqttDeliver(topic: string, message: string): boolean {
  if (!board.net.mqtt || !board.net.subs.some((f) => topicMatches(f, topic))) return false;
  board.net.topic = topic;
  board.net.message = message;
  host.modules();
  fireEvent('mqtt', null);
  return true;
}
/** text sent to the board over simulated Bluetooth */
export function bleDeliver(text: string): boolean {
  if (!board.net.ble) return false;
  board.net.bleConnected = true;
  board.net.bleMessage = text;
  host.modules();
  fireEvent('ble', null);
  return true;
}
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
    liveSink?.serial(run.serialLine + text);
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
    pinIs: (p: unknown) => pinState(String(p))?.input?.digital === 1,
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
    /* Pins: explicit PinState per physical pad (R4.5). Simulator input wins for reads while active;
       program output is retained underneath and restored when the input is released. */
    async digitalWrite(p: unknown, v: unknown) {
      chk();
      writeDigital(board.pinStates, board.profile, String(p), num(v));
      liveSink?.digitalWrite(String(p), num(v));
      host.modules();
    },
    digitalRead: (p: unknown) => {
      const live = liveSink?.digitalRead(String(p));
      if (live !== null && live !== undefined) return live;
      const state = pinState(String(p));
      if (state?.input?.active && state.input.digital !== null) return state.input.digital;
      if (state?.output?.mode === 'output') return state.output.digital ?? 0;
      if (state?.pull === 'up') return 1;
      return 0;
    },
    async analogWrite(p: unknown, v: unknown) {
      chk();
      writePwmDuty(board.pinStates, board.profile, String(p), num(v));
      liveSink?.analogWrite(String(p), num(v));
      host.modules();
    },
    analogRead: (p: unknown) => {
      const live = liveSink?.analogRead(String(p));
      if (live !== null && live !== undefined) return live;
      const state = pinState(String(p));
      if (state?.input?.active && state.input.analogRaw !== null) return state.input.analogRaw;
      if (state?.input?.active && state.input.digital !== null) return state.input.digital ? board.analogMax : 0;
      /* No simulator input means unknown, reported as 0. Never fall back to a PWM/servo output value. */
      return 0;
    },
    /** HIGH = 1, LOW = 0 */
    level: (l: unknown) => (num(l) ? 1 : 0),
    /** a push button wired to ground, read with the pull-up resistor: pressed in the simulator */
    pinButton: (p: unknown) => {
      const live = liveSink?.pinButton(String(p));
      if (live !== null && live !== undefined) return live;
      return pinState(String(p))?.input?.digital === 1;
    },
    async servoWrite(p: unknown, v: unknown) {
      chk();
      writeServo(board.pinStates, board.profile, String(p), num(v));
      liveSink?.servoWrite(String(p), num(v));
      host.modules();
    },
    async builtinLed(on: unknown) {
      chk();
      /* Boards with a known LED pin share that pad's state; others use a synthetic LED state. */
      writeDigital(
        board.pinStates,
        board.profile,
        board.profile.ledPin ?? 'LED',
        board.profile.ledActiveLow ? (num(on) ? 0 : 1) : num(on)
      );
      liveSink?.builtinLed(!!num(on));
      host.modules();
    },
    /* the other boards' pins, PWM, touch, time */
    async digitalToggle(p: unknown) {
      chk();
      const pin = String(p);
      const current = pinState(pin)?.output?.mode === 'output' ? (pinState(pin)?.output?.digital ?? 0) : 0;
      writeDigital(board.pinStates, board.profile, pin, current ? 0 : 1);
      liveSink?.digitalWrite(pin, current ? 0 : 1);
      host.modules();
    },
    async pinPull(u: unknown, p: unknown) {
      chk();
      const pull: PinPull = u === 'up' || u === 'down' ? u : 'none';
      setPull(board.pinStates, board.profile, String(p), pull);
      liveSink?.pinPull(String(p), pull);
      host.modules();
    },
    analogVolts: (p: unknown) => {
      const live = liveSink?.analogRead(String(p));
      if (live !== null && live !== undefined)
        return Math.round((live * board.profile.volt * 100) / board.analogMax) / 100;
      const state = pinState(String(p));
      if (state?.input?.active && state.input.analogVolts !== null) return state.input.analogVolts;
      if (state?.input?.active && state.input.digital !== null) return state.input.digital ? board.profile.volt : 0;
      return 0;
    },
    async pwmWrite(p: unknown, v: unknown) {
      chk();
      writePwmDuty(board.pinStates, board.profile, String(p), num(v));
      liveSink?.analogWrite(String(p), num(v));
      host.modules();
    },
    async pwmFreq(p: unknown, f: unknown) {
      chk();
      writePwmFrequency(board.pinStates, board.profile, String(p), num(f));
      host.modules();
    },
    async pinTone(p: unknown, hz: unknown, ms: unknown) {
      chk();
      const pin = String(p);
      const state = writeTone(board.pinStates, board.profile, pin, num(hz), num(ms));
      liveSink?.pinTone(pin, num(hz), num(ms));
      const until = state.output?.toneUntil ?? null;
      host.tone(num(hz));
      host.modules();
      try {
        await slp(Math.max(0, num(ms)));
      } finally {
        clearTone(board.pinStates, board.profile, pin, until);
        host.tone(0);
        host.modules();
      }
    },
    touchRead: (p: unknown) => (pinState(String(p))?.input?.digital === 1 ? 20 : 400),
    touchIs: (p: unknown) => pinState(String(p))?.input?.digital === 1,
    seconds: () => Math.floor((Date.now() - startT0) / 1000),
    boardTemp: () => board.net.temperature,
    /* WiFi, web, MQTT and Bluetooth are simulated in the browser: nothing is sent anywhere */
    async wifiConnect(ssid: unknown) {
      chk();
      const name = String(ssid ?? '').trim();
      serial(name ? `WiFi: connecting to ${name}…` : 'WiFi: no network name');
      await slp(600);
      board.net.wifi = !!name;
      board.net.ssid = name;
      if (name) serial('WiFi: connected (simulated)');
      host.modules();
    },
    wifiConnected: () => board.net.wifi,
    wifiIp: () => (board.net.wifi ? '192.168.1.42' : board.net.hotspot ? '192.168.4.1' : '0.0.0.0'),
    async wifiHotspot(ssid: unknown) {
      chk();
      board.net.hotspot = String(ssid ?? '').slice(0, 32);
      serial(`WiFi: hotspot ${board.net.hotspot} started (simulated)`);
      host.modules();
    },
    async wifiDisconnect() {
      chk();
      board.net.wifi = false;
      board.net.mqtt = '';
      host.modules();
    },
    httpGet(url: unknown) {
      if (!board.net.wifi) {
        serial('Web: WiFi is not connected');
        return '';
      }
      serial(`Web: get ${String(url ?? '')} (simulated, nothing is sent)`);
      return 'OK';
    },
    async httpPost(data: unknown, url: unknown) {
      chk();
      serial(
        board.net.wifi
          ? `Web: send "${String(data ?? '')}" to ${String(url ?? '')} (simulated, nothing is sent)`
          : 'Web: WiFi is not connected'
      );
    },
    async mqttConnect(host_: unknown) {
      chk();
      if (!board.net.wifi) {
        serial('MQTT: WiFi is not connected');
        return;
      }
      board.net.mqtt = String(host_ ?? '').slice(0, 80) || 'broker';
      serial(`MQTT: connected to ${board.net.mqtt} (simulated)`);
      host.modules();
    },
    async mqttSubscribe(topic: unknown) {
      chk();
      const tp = String(topic ?? '').slice(0, 80);
      if (!board.net.mqtt) serial('MQTT: not connected');
      else if (tp && !board.net.subs.includes(tp) && board.net.subs.length < 20) board.net.subs.push(tp);
      host.modules();
    },
    async mqttPublish(msg: unknown, topic: unknown) {
      chk();
      if (!board.net.mqtt) {
        serial('MQTT: not connected');
        return;
      }
      const tp = String(topic ?? '').slice(0, 80),
        m = String(msg ?? '').slice(0, 200);
      serial(`MQTT ▶ ${tp}: ${m}`);
      await slp(20);
      /* the simulated broker sends it back to a program that subscribed to the topic */
      mqttDeliver(tp, m);
    },
    mqttMessage: () => board.net.message,
    mqttTopic: () => board.net.topic,
    async bleStart(name: unknown) {
      chk();
      board.net.ble = String(name ?? '').slice(0, 30) || 'EduBlock';
      serial(`Bluetooth: ${board.net.ble} is ready (simulated)`);
      host.modules();
    },
    async bleSend(text: unknown) {
      chk();
      serial(board.net.ble ? `Bluetooth ▶ ${String(text ?? '')}` : 'Bluetooth: not started');
    },
    bleConnected: () => board.net.bleConnected,
    bleMessage: () => board.net.bleMessage,
    /** a block of an extension: its simulator action, from a fixed list (no code from the extension runs) */
    ext(extId: unknown, blockId: unknown, vals: unknown[]) {
      return extAction(String(extId), String(blockId), Array.isArray(vals) ? vals : [], serial);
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
        withLegacyPinOptions(() => Blockly.serialization.workspaces.load(blocks as Record<string, unknown>, hw));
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
      if (ctx.alive && sc.queued && run.armed) {
        sc.queued--;
        void startScript(sc);
        return;
      }
      sc.queued = 0;
      if (!isActive() && !listens()) run.armed = false;
      host.changed();
    });
  host.changed();
  return done;
}

export function stopAll(): void {
  for (const s of run.scripts) if (s.ctx) s.ctx.alive = false;
  run.armed = false;
  /* Outputs become last-known (stale) data instead of looking live after Stop. */
  markProgramOutputsStale(board.pinStates);
  liveSink?.stopOutputs();
  host.tone(0);
  host.modules();
  host.changed();
}

/** An event from the simulator (button A pressed, shake…): start the scripts that wait for it. If a script is
 *  still running from the last time, the event waits and runs after it, like on the board. */
export function fireEvent(kind: HatKind, arg: string | null): void {
  if (!run.armed) return;
  for (const s of run.scripts) {
    if (s.kind !== kind || s.arg !== arg) continue;
    run.stats.events++;
    if (s.ctx && s.ctx.alive && !s.ctx.done) s.queued = Math.min(MAX_QUEUED, (s.queued ?? 0) + 1);
    else void startScript(s);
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
  clearProgramOutputs(board.pinStates);
  const temperature = board.net.temperature,
    touched = board.net.touched,
    sensors = board.ext.sensors;
  board.net = Object.assign(newNet(), { temperature, touched });
  board.ext = Object.assign(newExt(), { sensors });
  showLeds();
  host.modules();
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

/* ---------- extension blocks in the simulator ---------- */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const RAINBOW = ['#FF0000', '#FF8000', '#FFD000', '#00C000', '#0050FF', '#4B0082', '#9000FF'];
/** the channels of a dropdown, without "all" (for blocks like "brake motor all") */
function channels(ext: string, block: string, arg: number): string[] {
  const a = extBlock(ext, block)?.args[arg];
  return (a?.options ?? []).map(([, v]) => v).filter((v) => v !== 'all' && v !== 'none');
}
function extAction(extId: string, blockId: string, vals: unknown[], serial: (t: string) => void): unknown {
  const m = extById(extId),
    b = extBlock(extId, blockId);
  if (!m || !b) return 0;
  const sim = b.sim;
  /* the values the action uses, in its order */
  const order = sim.args ?? vals.map((_, i) => i);
  const v = order.map((i) => vals[i]);
  const argOf = (k: number) => (sim.args ?? vals.map((_, i) => i))[k] ?? k;
  const X = board.ext;
  const strip = (): Strip => {
    const n = clamp(Math.round(sim.value ?? 8), 1, 64);
    let s = X.strips[extId];
    if (!s) s = X.strips[extId] = { colors: new Array<string>(n).fill('#000000'), brightness: 255 };
    return s;
  };
  const hex = (c: unknown) => COLOR_HEX(String(c ?? ''));
  /* channels are kept per extension: "zoombit:left" */
  const all = (ch: unknown, k: number) =>
    (String(ch) === 'all' ? channels(extId, blockId, argOf(k)) : [String(ch ?? '')].filter(Boolean)).map(
      (c) => `${extId}:${c}`
    );
  let out: unknown = undefined;
  switch (sim.action) {
    case 'print': {
      const line = (sim.format ?? '%1').replace(/%(\d)/g, (_, d: string) => String(vals[Number(d) - 1] ?? ''));
      serial(line);
      break;
    }
    case 'sensor': {
      const key = [extId, sim.sensor, ...v.map(String)].join(':');
      if (!X.read.includes(key) && X.read.length < 30) X.read.push(key);
      const val = X.sensors[key] ?? sim.value ?? 0;
      out = b.kind === 'boolean' ? !!val : val;
      break;
    }
    case 'pinWrite': {
      /* Extension pin writes are digital for 0/1 and PWM duty above that; the mode stays explicit. */
      const value = num(v[1]);
      if (value === 0 || value === 1) {
        writeDigital(board.pinStates, board.profile, String(v[0]), value);
        liveSink?.digitalWrite(String(v[0]), value);
      } else {
        writePwmDuty(board.pinStates, board.profile, String(v[0]), value);
        liveSink?.analogWrite(String(v[0]), value);
      }
      break;
    }
    case 'pinRead': {
      const state = pinState(String(v[0]));
      out =
        state?.input?.active && state.input.analogRaw !== null
          ? state.input.analogRaw
          : state?.input?.active && state.input.digital !== null
            ? state.input.digital
            : state?.output?.mode === 'pwm'
              ? Math.round((state.output.pwmDuty ?? 0) * 1023)
              : state?.output?.mode === 'servo'
                ? (state.output.servoAngle ?? 0)
                : (state?.output?.digital ?? 0);
      break;
    }
    case 'servo': {
      for (const ch of all(v[0], 0)) {
        if (v.length > 1) X.servos[ch] = clamp(Math.round(num(v[1])), 0, 180);
        else Reflect.deleteProperty(X.servos, ch);
      }
      /* The built-in Servo extension drives a real board pin: mirror it into PinState.
         Kit servo channels (S1, S2, ...) are driver-chip channels, not board pads. */
      if (b.args[argOf(0)]?.type === 'pin') {
        if (v.length > 1) {
          writeServo(board.pinStates, board.profile, String(v[0]), num(v[1]));
          liveSink?.servoWrite(String(v[0]), num(v[1]));
        } else clearServo(board.pinStates, board.profile, String(v[0]));
      }
      break;
    }
    case 'stripInit': {
      const n = clamp(Math.round(num(v[v.length - 1] ?? 8)), 1, 64);
      X.strips[extId] = { colors: new Array<string>(n).fill('#000000'), brightness: 255 };
      break;
    }
    case 'stripPixel': {
      const s = strip(),
        i = Math.floor(num(v[0]));
      if (i >= 0 && i < s.colors.length) s.colors[i] = hex(v[1]);
      break;
    }
    case 'stripFill':
      strip().colors.fill(hex(v[0]));
      break;
    case 'stripClear':
      strip().colors.fill('#000000');
      break;
    case 'stripRainbow': {
      const s = strip();
      s.colors = s.colors.map((_, i) => RAINBOW[i % RAINBOW.length] ?? '#FFFFFF');
      break;
    }
    case 'stripBrightness':
      strip().brightness = clamp(Math.round(num(v[0])), 0, 255);
      break;
    case 'motor': {
      const speed = v.length > 1 ? clamp(Math.round(num(v[1])), 0, 255) : (sim.value ?? 0);
      const sign = String(v[2] ?? 'forward') === 'backward' ? -1 : 1;
      for (const ch of all(v[0], 0)) X.motors[ch] = sign * speed;
      break;
    }
    case 'drive': {
      let l = 0,
        r = 0;
      if (v.length >= 2 && b.args[order[0] ?? 0]?.type === 'number') {
        l = clamp(num(v[0]), -255, 255);
        r = clamp(num(v[1]), -255, 255);
      } else if (v.length >= 2) {
        const s = clamp(num(v[1]), 0, 255),
          d = String(v[0]);
        [l, r] = d === 'backward' ? [-s, -s] : d === 'left' ? [-s, s] : d === 'right' ? [s, -s] : [s, s];
      }
      X.motors[`${extId}:left`] = Math.round(l);
      X.motors[`${extId}:right`] = Math.round(r);
      break;
    }
    case 'light':
      for (const ch of all(v[0], 0)) X.lights[ch] = v.length > 1 ? String(v[1]) === 'on' : !X.lights[ch];
      break;
    case 'none':
      if (b.args[argOf(0)]?.type === 'pin') clearServo(board.pinStates, board.profile, String(v[0]));
      break;
  }
  if (sim.action !== 'sensor' && sim.action !== 'pinRead' && sim.action !== 'print') host.modules();
  if (out === undefined) return b.kind === 'statement' ? undefined : 0;
  return out;
}
