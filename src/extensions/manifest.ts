/* Extensions: extra block categories (modules, sensors, kits, IoT) described by a manifest.
   A manifest is DATA ONLY: names, colours, block words and argument types, plus what each block does in the
   simulator, picked from a fixed list of actions (SIM_ACTIONS). No code from an extension ever runs in the browser.
   An optional "python" text per block is kept for uploading to a board (phase R1); it is never run here.
   Every manifest, built in or loaded from a file or a link, goes through parseManifest(). See
   docs/adr/0009-extensions.md. */

export type Lang = 'en' | 'id';
export type Text = Partial<Record<Lang, string>> & { en: string };
export type ArgType = 'number' | 'text' | 'pin' | 'color' | 'dropdown';
/** what a pin argument is for; absent means any general pin, as older manifests expect */
export type PinArgRole = 'any' | 'digital' | 'digital-in' | 'digital-out' | 'analog-in' | 'pwm' | 'touch' | 'button';
export const PIN_ARG_ROLES: readonly PinArgRole[] = [
  'any',
  'digital',
  'digital-in',
  'digital-out',
  'analog-in',
  'pwm',
  'touch',
  'button'
];
export interface ExtArg {
  type: ArgType;
  /** only for type 'pin': which pins the dropdown may offer */
  pinRole?: PinArgRole;
  default?: number | string;
  /** dropdown choices: [label, value] */
  options?: [Text, string][];
}
/** what a block does in the browser simulator */
export const SIM_ACTIONS = [
  /** write a line to the Console; "format" may use %1, %2… for the block's values */
  'print',
  /** the block's value from a simulated sensor (sensor name in "sensor", start value in "value") */
  'sensor',
  'pinWrite',
  'pinRead',
  'servo',
  /** NeoPixel strip in the simulator: set up, set one pixel, fill, clear */
  'stripInit',
  'stripPixel',
  'stripFill',
  'stripClear',
  'stripRainbow',
  'stripBrightness',
  /** a motor: values channel, speed and (optional) direction; "all" turns every channel in the dropdown */
  'motor',
  /** a robot car's two motors: values (direction, speed) or (left speed, right speed); no values = stop */
  'drive',
  /** a light (LED, headlight): values channel and on/off; no on/off = toggle */
  'light',
  /** nothing happens in the browser (works on the board only) */
  'none'
] as const;
export type SimAction = (typeof SIM_ACTIONS)[number];
export interface Sim {
  action: SimAction;
  /** for print: the line, with %1… for the values */
  format?: string;
  /** for sensor: which simulated value, and its start value (for strips: the number of LEDs of a fixed strip) */
  sensor?: string;
  value?: number;
  /** which of the block's values (0 = first) go to the action, in order */
  args?: number[];
}
export interface ExtBlock {
  id: string;
  kind: 'statement' | 'reporter' | 'boolean';
  text: Text;
  args: ExtArg[];
  sim: Sim;
  /** MicroPython for the board, with %1… for the values (phase R1; never run in the browser) */
  python?: string;
}
export interface Manifest {
  id: string;
  name: Text;
  description: Text;
  color: string;
  /** board ids the extension works with */
  boards: string[];
  blocks: ExtBlock[];
  /** a kit drawn in the simulator (rekabit, zoombit, edubit) */
  kit?: string;
  /** built into EduBlock (true) or loaded from a file or link */
  builtin?: boolean;
}

export class ManifestError extends Error {}
const MAX_BLOCKS = 40;
const MAX_TEXT = 120;
const ID = /^[a-z][a-z0-9-]{1,30}$/;
const BLOCK_ID = /^[a-z][a-z0-9]{0,30}$/;
/** kits the simulator can draw */
export const KITS_DRAWN = ['rekabit', 'zoombit', 'edubit'];
const SENSOR = /^[a-z][a-z0-9-]{0,30}$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const fail = (why: string): never => {
  throw new ManifestError(why);
};
function text(v: unknown, what: string, max = MAX_TEXT): Text {
  if (typeof v === 'string') v = { en: v };
  if (!isObj(v) || typeof v.en !== 'string' || !v.en.trim()) return fail(`${what}: English text is missing`);
  const out: Text = { en: v.en.slice(0, max) };
  if (typeof v.id === 'string' && v.id.trim()) out.id = v.id.slice(0, max);
  return out;
}
const count = (s: string) => new Set([...s.matchAll(/%(\d)/g)].map((m) => m[1])).size;

function arg(v: unknown, where: string): ExtArg {
  if (!isObj(v)) return fail(`${where}: bad argument`);
  const type = v.type;
  if (type !== 'number' && type !== 'text' && type !== 'pin' && type !== 'color' && type !== 'dropdown')
    return fail(`${where}: unknown argument type`);
  const out: ExtArg = { type };
  if (type === 'number' && typeof v.default === 'number' && isFinite(v.default)) out.default = v.default;
  if (type === 'text' && typeof v.default === 'string') out.default = v.default.slice(0, 60);
  // An unknown role falls back to the old general pin list instead of rejecting the whole manifest.
  if (type === 'pin' && typeof v.pinRole === 'string' && (PIN_ARG_ROLES as readonly string[]).includes(v.pinRole))
    out.pinRole = v.pinRole as PinArgRole;
  if (type === 'dropdown') {
    if (!Array.isArray(v.options) || !v.options.length || v.options.length > 30)
      return fail(`${where}: a dropdown needs 1 to 30 choices`);
    out.options = v.options.map((o): [Text, string] => {
      if (!Array.isArray(o) || typeof o[1] !== 'string' || o[1].length > 40) return fail(`${where}: bad choice`);
      return [text(o[0], where, 40), o[1]];
    });
  }
  return out;
}

function sim(v: unknown, nArgs: number, where: string): Sim {
  if (!isObj(v)) return { action: 'none' };
  const action = v.action;
  if (typeof action !== 'string' || !(SIM_ACTIONS as readonly string[]).includes(action))
    return fail(`${where}: unknown simulator action`);
  const out: Sim = { action: action as SimAction };
  if (typeof v.format === 'string') out.format = v.format.slice(0, MAX_TEXT);
  if (typeof v.sensor === 'string') {
    if (!SENSOR.test(v.sensor)) return fail(`${where}: bad sensor name`);
    out.sensor = v.sensor;
  }
  if (typeof v.value === 'number' && isFinite(v.value)) out.value = v.value;
  if (Array.isArray(v.args)) {
    if (!v.args.every((i) => Number.isInteger(i) && i >= 0 && i < nArgs)) return fail(`${where}: bad value numbers`);
    out.args = (v.args as number[]).slice(0, 8);
  }
  if (out.action === 'sensor' && !out.sensor) return fail(`${where}: a sensor block needs a sensor name`);
  return out;
}

/** Check a manifest from anywhere (built in, a file, a link). Throws ManifestError with the reason. */
export function parseManifest(raw: unknown, builtin = false): Manifest {
  if (!isObj(raw)) return fail('not an extension');
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) return fail('the extension id must be like "my-sensor"');
  const color = typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color) ? raw.color : '#607D8B';
  const boards = Array.isArray(raw.boards)
    ? raw.boards.filter((b): b is string => typeof b === 'string' && ID.test(b))
    : [];
  if (!boards.length) return fail('the extension must say which boards it works with');
  if (!Array.isArray(raw.blocks) || !raw.blocks.length || raw.blocks.length > MAX_BLOCKS)
    return fail(`an extension has 1 to ${MAX_BLOCKS} blocks`);
  const ids = new Set<string>();
  const blocks = raw.blocks.map((b, i): ExtBlock => {
    const where = `block ${i + 1}`;
    if (!isObj(b) || typeof b.id !== 'string' || !BLOCK_ID.test(b.id)) return fail(`${where}: bad block id`);
    if (ids.has(b.id)) return fail(`${where}: the block id is used twice`);
    ids.add(b.id);
    const kind = b.kind === 'reporter' || b.kind === 'boolean' ? b.kind : 'statement';
    const args = Array.isArray(b.args) ? b.args.slice(0, 8).map((a) => arg(a, where)) : [];
    const words = text(b.text, where);
    for (const t of [words.en, words.id])
      if (t !== undefined && count(t) !== args.length) return fail(`${where}: the words need %1… for each value`);
    const out: ExtBlock = { id: b.id, kind, text: words, args, sim: sim(b.sim, args.length, where) };
    if (typeof b.python === 'string') out.python = b.python.slice(0, 400);
    return out;
  });
  return {
    id: raw.id,
    name: text(raw.name, 'name', 40),
    description: text(raw.description ?? raw.name, 'description', 200),
    color,
    boards: [...new Set(boards)],
    blocks,
    ...(typeof raw.kit === 'string' && KITS_DRAWN.includes(raw.kit) ? { kit: raw.kit } : {}),
    ...(builtin ? { builtin: true } : {})
  };
}

/** the Blockly block type of an extension block */
export const extBlockType = (ext: string, block: string): string => `x_${ext.replace(/-/g, '_')}_${block}`;
