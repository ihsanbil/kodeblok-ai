/* The "micropython" target generator: blocks -> MicroPython for a real board. This file holds the shared program
   assembly and the ESP target (docs/adr/0010-esp32-micropython.md); the micro:bit target lives in
   micropython-microbit.ts and installs its handlers over these for one run.
   It is built on Blockly's pythonGenerator: the standard blocks (if, compare, and/or, numbers, text, repeat) use its
   own code; EduBlock's blocks get MicroPython code here. On the ESP, pins become objects set up once at the top of
   the program (machine.Pin, ADC, PWM), so the code reads the way students see it in MicroPython lessons.
   Like the browser runtime, the program is made ONLY by this generator, never from text inside a project. */
import * as Blockly from 'blockly/core';
import { pythonGenerator as gen, Order } from 'blockly/python';
import { HAT_KINDS, ROWS, dynamicOptions, withLegacyPinOptions } from '../blocks/catalog';
import { argsOf, partsOf, proccodeOf } from '../blocks/myblocks';
import {
  BOARDS,
  analogPinsOf,
  boardById,
  buttonPinsOf,
  digitalInPinsOf,
  outPinsOf,
  pinsOf,
  pinsWithRole,
  pullPinsOf,
  pwmPinsOf,
  touchPinsOf,
  type BoardProfile,
  type PinChoiceRole
} from '../hardware/boards';
import { t } from '../i18n';
import { MICROBIT_HATS, MICROBIT_RESERVED, installMicrobit, type MicrobitTarget } from './micropython-microbit';
import '../blocks/register';

type Gen = typeof gen;
type B = Blockly.Block;

/* ---------- what one run of the generator collects ---------- */
let target: BoardProfile = boardById('esp32');
/** `from machine import …` names */
const machine = new Set<string>();
/** other modules: time, random, esp32, network */
const modules = new Set<string>();
/** objects set up once, by name (e.g. led2 = Pin(2, Pin.OUT)) */
const setup = new Map<string, string>();
/** small helper functions, by name */
const helpers = new Map<string, string>();
/** names of blocks that can't run on the real board yet (shown as a note at the top) */
const notes = new Set<string>();
/** state kept between rounds of the main loop (edge of a touch pad, time of an "every" block) */
const loopState = new Map<string, string>();

const v = (b: B, g: Gen, name: string, dflt: string, order = Order.NONE) => g.valueToCode(b, name, order) || dflt;
const f = (b: B, name: string) => String(b.getFieldValue(name) ?? '');
const NUM = /^-?\d+(\.\d+)?$/;

/** GPIO number of a pin name like "GPIO13"; NaN when the name is not a GPIO */
export const gpio = (pin: string): number => {
  const m = /^GPIO(\d+)$/.exec(pin);
  return m ? Number(m[1]) : NaN;
};
const use = (name: string, line: string) => {
  if (!setup.has(name)) setup.set(name, line);
  return name;
};
/* the pin objects, one per pin and job */
const outPin = (n: number) => (machine.add('Pin'), use(`pin${n}`, `pin${n} = Pin(${n}, Pin.OUT)`));
const inPin = (n: number, pull = '') => (
  machine.add('Pin'),
  use(`pin_in${n}`, `pin_in${n} = Pin(${n}, Pin.IN${pull ? ', Pin.' + pull : ''})`)
);
const button = (n: number) => (machine.add('Pin'), use(`button${n}`, `button${n} = Pin(${n}, Pin.IN, Pin.PULL_UP)`));
const adc = (n: number) => {
  machine.add('Pin');
  machine.add('ADC');
  /* 11 dB attenuation: the pin reads the whole 0–3.3 V range as 0–4095 */
  return use(`adc${n}`, `adc${n} = ADC(Pin(${n}))\nadc${n}.atten(ADC.ATTN_11DB)`);
};
const pwm = (n: number) => {
  machine.add('Pin');
  machine.add('PWM');
  return use(`pwm${n}`, `pwm${n} = PWM(Pin(${n}), freq=1000)`);
};
const servo = (n: number) => {
  machine.add('Pin');
  machine.add('PWM');
  helpers.set(
    'servo_angle',
    [
      'def servo_angle(servo, angle):',
      '    # 0° = 0.5 ms, 180° = 2.5 ms of every 20 ms (50 Hz)',
      '    angle = max(0, min(180, angle))',
      '    servo.duty(int(26 + angle * 102 / 180))'
    ].join('\n')
  );
  return use(`servo${n}`, `servo${n} = PWM(Pin(${n}), freq=50)`);
};
const touch = (n: number) => {
  machine.add('Pin');
  machine.add('TouchPad');
  return use(`touch${n}`, `touch${n} = TouchPad(Pin(${n}))`);
};
const ticks = () => {
  modules.add('time');
  return use('start_ms', 'start_ms = time.ticks_ms()');
};
const unsupported = (b: B) => {
  notes.add(b.type);
};
/** "wait (ms)": time.sleep takes seconds */
const sleepMs = (code: string) => {
  modules.add('time');
  if (NUM.test(code)) return `time.sleep(${Math.max(0, Number(code)) / 1000})\n`;
  return `time.sleep((${code}) / 1000)\n`;
};
/** a number for a call that needs a whole number */
const int = (code: string) => (NUM.test(code) ? String(Math.round(Number(code))) : `int(${code})`);
const clamp = (code: string, lo: number, hi: number) =>
  NUM.test(code)
    ? String(Math.max(lo, Math.min(hi, Math.round(Number(code)))))
    : `max(${lo}, min(${hi}, int(${code})))`;

/* ---------- every EduBlock block that has no MicroPython yet: a safe stand-in and a note ---------- */
const standIn = (b: B): string | [string, number] => {
  unsupported(b);
  const row = ROWS.find((r) => r[0] === b.type);
  if (row) {
    if (row[5] === 's') return `pass  # ${b.type}\n`;
    return [row[5] === 'b' ? 'False' : row[6] === 'String' ? "''" : '0', Order.ATOMIC];
  }
  /* a block outside the catalog (an extension block x_*, a procedure): a reporter stands in as 0 */
  return b.outputConnection ? ['0', Order.ATOMIC] : `pass  # ${b.type}\n`;
};
for (const [type] of ROWS) gen.forBlock[type] = standIn;
/* the two screen blocks outside ROWS, and Blockly procedures (EduBlock's own My Blocks are supported):
   on a board without them they are a stand-in with a note, never an error or a call to a missing function */
for (const type of [
  'mb_showleds',
  'mb_showicon',
  'procedures_defnoreturn',
  'procedures_defreturn',
  'procedures_callnoreturn',
  'procedures_callreturn',
  'procedures_ifreturn'
])
  gen.forBlock[type] = standIn;
type PinGen = (b: B, g: Gen, n: number) => string | [string, number];
/** a block with a pin field: a pin that isn't a GPIO gets the stand-in */
const withPin = (fn: PinGen) => (b: B, g: Gen) => {
  const n = gpio(f(b, 'P'));
  return Number.isFinite(n) ? fn(b, g, n) : standIn(b);
};
for (const type of Object.keys(HAT_KINDS)) gen.forBlock[type] = (b: B, g: Gen) => g.statementToCode(b, 'DO');

/* ---------- time ---------- */
const pause = (b: B, g: Gen) => sleepMs(v(b, g, 'MS', '0', Order.MULTIPLICATIVE));
gen.forBlock['mb_pause'] = pause;
gen.forBlock['bd_pause'] = pause;
const runMs = () => [`time.ticks_diff(time.ticks_ms(), ${ticks()})`, Order.FUNCTION_CALL] as [string, number];
gen.forBlock['mb_runtime'] = runMs;
gen.forBlock['bd_ms'] = runMs;
gen.forBlock['bd_sec'] = () => [`time.ticks_diff(time.ticks_ms(), ${ticks()}) // 1000`, Order.MULTIPLICATIVE];
gen.forBlock['dv_temp'] = () => {
  modules.add('esp32');
  /* the first ESP32 reports °F; the newer chips report °C */
  return target.id === 'esp32'
    ? ['round((esp32.raw_temperature() - 32) / 1.8)', Order.FUNCTION_CALL]
    : ['esp32.mcu_temperature()', Order.FUNCTION_CALL];
};

/* ---------- pins ---------- */
gen.forBlock['bd_level'] = (b: B) => [f(b, 'L') === '0' ? '0' : '1', Order.ATOMIC];
gen.forBlock['pn_led'] = (b: B) => {
  const n = gpio(target.ledPin ?? '');
  if (!Number.isFinite(n)) return (unsupported(b), 'pass  # pn_led\n');
  const on = f(b, 'S') === '1';
  return `${outPin(n)}.value(${target.ledActiveLow ? (on ? 0 : 1) : on ? 1 : 0})\n`;
};
gen.forBlock['pn_dwrite'] = withPin((b, g, n) => `${outPin(n)}.value(${v(b, g, 'V', '0')})\n`);
gen.forBlock['bd_toggle'] = withPin((_b, _g, n) => `${outPin(n)}.value(not ${outPin(n)}.value())\n`);
gen.forBlock['pn_dread'] = withPin((_b, _g, n) => [`${inPin(n)}.value()`, Order.FUNCTION_CALL]);
gen.forBlock['bd_pull'] = withPin((b, _g, n) => {
  const pull = { up: 'PULL_UP', down: 'PULL_DOWN' }[f(b, 'U')] ?? '';
  machine.add('Pin');
  setup.delete(`pin_in${n}`);
  return `pin_in${n} = Pin(${n}, Pin.IN${pull ? ', Pin.' + pull : ''})\n`;
});
gen.forBlock['bd_button'] = withPin((_b, _g, n) => [`${button(n)}.value() == 0`, Order.RELATIONAL]);
gen.forBlock['pn_aread'] = withPin((_b, _g, n) => [`${adc(n)}.read()`, Order.FUNCTION_CALL]);
gen.forBlock['ad_volts'] = withPin((_b, _g, n) => [`round(${adc(n)}.read() * 3.3 / 4095, 2)`, Order.FUNCTION_CALL]);
gen.forBlock['pw_write'] = withPin((b, g, n) => `${pwm(n)}.duty(${clamp(v(b, g, 'V', '0'), 0, 1023)})\n`);
gen.forBlock['pn_awrite'] = gen.forBlock['pw_write'];
gen.forBlock['pw_freq'] = withPin((b, g, n) => `${pwm(n)}.freq(${int(v(b, g, 'F', '1000'))})\n`);
const servoWrite = withPin((b, g, n) => `servo_angle(${servo(n)}, ${v(b, g, 'V', '90')})\n`);
gen.forBlock['pw_servo'] = servoWrite;
gen.forBlock['pn_servo'] = servoWrite;
gen.forBlock['pw_tone'] = withPin((b, g, n) => {
  machine.add('Pin');
  machine.add('PWM');
  modules.add('time');
  helpers.set(
    'play_tone',
    [
      'def play_tone(pin, hz, ms):',
      '    buzzer = PWM(Pin(pin), freq=max(1, int(hz)), duty=512)',
      '    time.sleep(ms / 1000)',
      '    buzzer.deinit()'
    ].join('\n')
  );
  return `play_tone(${n}, ${v(b, g, 'F', '440')}, ${v(b, g, 'MS', '500')})\n`;
});
gen.forBlock['tc_read'] = withPin((_b, _g, n) => [`${touch(n)}.read()`, Order.FUNCTION_CALL]);
gen.forBlock['tc_is'] = withPin((_b, _g, n) => [`${touch(n)}.read() < 200`, Order.RELATIONAL]);

/* ---------- WiFi (the student's own network, from their own board) ---------- */
const wlan = () => {
  modules.add('network');
  return use('wlan', 'wlan = network.WLAN(network.STA_IF)');
};
gen.forBlock['wf_connect'] = (b: B, g: Gen) => {
  const w = wlan();
  modules.add('time');
  helpers.set(
    'wifi_connect',
    [
      'def wifi_connect(name, password):',
      `    ${w}.active(True)`,
      `    ${w}.connect(name, password)`,
      '    for _ in range(100):  # up to 10 seconds',
      `        if ${w}.isconnected():`,
      '            break',
      '        time.sleep(0.1)'
    ].join('\n')
  );
  return `wifi_connect(${v(b, g, 'S', "''")}, ${v(b, g, 'K', "''")})\n`;
};
gen.forBlock['wf_ok'] = () => [`${wlan()}.isconnected()`, Order.FUNCTION_CALL];
gen.forBlock['wf_ip'] = () => [`${wlan()}.ifconfig()[0]`, Order.MEMBER];
gen.forBlock['wf_off'] = () => `${wlan()}.disconnect()\n`;
gen.forBlock['wf_ap'] = (b: B, g: Gen) => {
  modules.add('network');
  const ap = use('hotspot', 'hotspot = network.WLAN(network.AP_IF)');
  return `${ap}.active(True)\n${ap}.config(essid=${v(b, g, 'S', "''")}, password=${v(b, g, 'K', "''")})\n`;
};

/* ---------- serial: print() goes to the Serial Monitor ---------- */
gen.forBlock['sr_line'] = (b: B, g: Gen) => `print(${v(b, g, 'T', "''")})\n`;
gen.forBlock['sr_num'] = (b: B, g: Gen) => `print(${v(b, g, 'N', '0')}, end='')\n`;
gen.forBlock['sr_str'] = (b: B, g: Gen) => `print(${v(b, g, 'T', "''")}, end='')\n`;
gen.forBlock['sr_value'] = (b: B, g: Gen) => `print(str(${v(b, g, 'K', "''")}) + ':' + str(${v(b, g, 'V', '0')}))\n`;

/* ---------- math ---------- */
gen.forBlock['mt_rem'] = (b: B, g: Gen) => [
  `${v(b, g, 'A', '0', Order.MULTIPLICATIVE)} % ${v(b, g, 'B', '1', Order.MULTIPLICATIVE)}`,
  Order.MULTIPLICATIVE
];
gen.forBlock['mt_minmax'] = (b: B, g: Gen) => [
  `${f(b, 'F') === 'max' ? 'max' : 'min'}(${v(b, g, 'A', '0')}, ${v(b, g, 'B', '0')})`,
  Order.FUNCTION_CALL
];
gen.forBlock['mt_abs'] = (b: B, g: Gen) => [`abs(${v(b, g, 'N', '0')})`, Order.FUNCTION_CALL];
const MATH_FN: Record<string, string> = {
  sqrt: 'math.sqrt',
  sin: 'math.sin',
  cos: 'math.cos',
  tan: 'math.tan',
  ceiling: 'math.ceil',
  floor: 'math.floor',
  truncate: 'int',
  round: 'round'
};
const mathOp = (b: B, g: Gen): [string, number] => {
  const fn = MATH_FN[f(b, 'F')] ?? 'abs';
  if (fn.startsWith('math.')) modules.add('math');
  return [`${fn}(${v(b, g, 'N', '0')})`, Order.FUNCTION_CALL];
};
gen.forBlock['mt_op'] = mathOp;
gen.forBlock['mt_round'] = mathOp;
gen.forBlock['mt_random'] = (b: B, g: Gen) => {
  modules.add('random');
  return [`random.randint(${int(v(b, g, 'A', '0'))}, ${int(v(b, g, 'B', '10'))})`, Order.FUNCTION_CALL];
};
gen.forBlock['mt_randbool'] = () => {
  modules.add('random');
  return ['random.getrandbits(1) == 1', Order.RELATIONAL];
};
gen.forBlock['mt_map'] = (b: B, g: Gen) => {
  const [x, a, c] = ['V', 'A', 'C'].map((n) => v(b, g, n, '0', Order.ADDITIVE));
  const [hi, lo2] = [v(b, g, 'B', '1', Order.ADDITIVE), v(b, g, 'D', '1', Order.ADDITIVE)];
  return [`(${x} - ${a}) * (${lo2} - ${c}) / (${hi} - ${a}) + ${c}`, Order.ADDITIVE];
};
gen.forBlock['mt_constrain'] = (b: B, g: Gen) => [
  `min(max(${v(b, g, 'V', '0')}, ${v(b, g, 'A', '0')}), ${v(b, g, 'B', '0')})`,
  Order.FUNCTION_CALL
];
gen.forBlock['math_change'] = (b: B, g: Gen) => {
  const name = gen.getVariableName(b.getFieldValue('VAR') as string);
  return `${name} = ${name} + ${v(b, g, 'DELTA', '1', Order.ADDITIVE)}\n`;
};

/* ---------- text ---------- */
gen.forBlock['tx_join'] = (b: B, g: Gen) => [`str(${v(b, g, 'A', "''")}) + str(${v(b, g, 'B', "''")})`, Order.ADDITIVE];
gen.forBlock['tx_len'] = (b: B, g: Gen) => [`len(str(${v(b, g, 'T', "''")}))`, Order.FUNCTION_CALL];
gen.forBlock['tx_compare'] = (b: B, g: Gen) => {
  const a = v(b, g, 'A', "''"),
    c = v(b, g, 'B', "''");
  return [`(str(${a}) > str(${c})) - (str(${a}) < str(${c}))`, Order.ADDITIVE];
};
gen.forBlock['tx_sub'] = (b: B, g: Gen) => {
  const s = int(v(b, g, 'S', '0'));
  return [`str(${v(b, g, 'T', "''")})[${s}:${s} + ${int(v(b, g, 'L', '0'))}]`, Order.MEMBER];
};
gen.forBlock['tx_char'] = (b: B, g: Gen) => [`str(${v(b, g, 'T', "''")})[${int(v(b, g, 'I', '0'))}]`, Order.MEMBER];
gen.forBlock['tx_parse'] = (b: B, g: Gen) => [`float(${v(b, g, 'T', "'0'")})`, Order.FUNCTION_CALL];
gen.forBlock['tx_str'] = (b: B, g: Gen) => [`str(${v(b, g, 'N', '0')})`, Order.FUNCTION_CALL];

/* ---------- arrays (lists) ---------- */
const lst = (b: B) => gen.getVariableName(b.getFieldValue('L') as string);
gen.forBlock['ls_add'] = (b: B, g: Gen) => `${lst(b)}.append(${v(b, g, 'T', "''")})\n`;
gen.forBlock['ls_del'] = (b: B, g: Gen) => `${lst(b)}.pop(${int(v(b, g, 'N', '0'))})\n`;
gen.forBlock['ls_clear'] = (b: B) => `${lst(b)}.clear()\n`;
gen.forBlock['ls_insert'] = (b: B, g: Gen) => `${lst(b)}.insert(${int(v(b, g, 'N', '0'))}, ${v(b, g, 'T', "''")})\n`;
gen.forBlock['ls_replace'] = (b: B, g: Gen) => `${lst(b)}[${int(v(b, g, 'N', '0'))}] = ${v(b, g, 'T', "''")}\n`;
gen.forBlock['ls_item'] = (b: B, g: Gen) => [`${lst(b)}[${int(v(b, g, 'N', '0'))}]`, Order.MEMBER];
gen.forBlock['ls_index'] = (b: B, g: Gen) => {
  const x = v(b, g, 'T', "''");
  return [`(${lst(b)}.index(${x}) if ${x} in ${lst(b)} else -1)`, Order.ATOMIC];
};
gen.forBlock['ls_len'] = (b: B) => [`len(${lst(b)})`, Order.FUNCTION_CALL];
gen.forBlock['ls_has'] = (b: B, g: Gen) => [`${v(b, g, 'T', "''", Order.RELATIONAL)} in ${lst(b)}`, Order.RELATIONAL];

/* ---------- loops ---------- */
const body = (b: B, g: Gen, name = 'DO') => g.statementToCode(b, name) || g.INDENT + 'pass\n';
gen.forBlock['lp_while'] = (b: B, g: Gen) => `while ${v(b, g, 'C', 'False')}:\n${body(b, g)}`;
gen.forBlock['lp_for'] = (b: B, g: Gen) => {
  const name = gen.getVariableName(b.getFieldValue('VAR') as string);
  return `for ${name} in range(${int(v(b, g, 'TO', '0'))} + 1):\n${body(b, g)}`;
};
gen.forBlock['lp_foreach'] = (b: B, g: Gen) => {
  const name = gen.getVariableName(b.getFieldValue('VAR') as string);
  return `for ${name} in list(${gen.getVariableName(b.getFieldValue('L') as string)}):\n${body(b, g)}`;
};

/* ---------- My Blocks: a function that takes its inputs in a dictionary ---------- */
const myName = (b: B) =>
  'my_' +
  Array.from(proccodeOf(partsOf(b)), (c) => (/[A-Za-z0-9]/.test(c) ? c.toLowerCase() : '_'))
    .join('')
    .replace(/_+/g, '_')
    .replace(/_$/, '');
let globalsLine = '';
gen.forBlock['my_define'] = (b: B, g: Gen) => {
  const next = b.getNextBlock();
  const inner = next ? String(g.blockToCode(next)) : '';
  const code = inner ? g.prefixLines(inner, g.INDENT) : g.INDENT + 'pass\n';
  const glob = globalsLine ? g.INDENT + globalsLine + '\n' : '';
  (g as unknown as { definitions_: Record<string, string> }).definitions_['%' + myName(b)] =
    `def ${myName(b)}(inputs):\n${glob}${code}`;
  return null;
};
gen.forBlock['my_call'] = (b: B, g: Gen) => {
  const a = argsOf(partsOf(b)).map(
    (p) => `${JSON.stringify(p.name)}: ${v(b, g, p.id, p.kind === 'b' ? 'False' : "''")}`
  );
  return `${myName(b)}({${a.join(', ')}})\n`;
};
const myArg = (dflt: string) => (b: B) =>
  [`inputs.get(${JSON.stringify(f(b, 'A'))}, ${dflt})`, Order.FUNCTION_CALL] as [string, number];
gen.forBlock['my_text'] = (b: B) => [JSON.stringify(f(b, 'TEXT')), Order.ATOMIC];
gen.forBlock['my_arg'] = myArg("''");
gen.forBlock['my_argb'] = myArg('False');

/* ---------- the whole program ---------- */
gen.INDENT = '    ';
/* names the program uses itself: a variable of the student never takes them */
gen.addReservedWords(
  'machine,Pin,ADC,PWM,TouchPad,time,random,math,esp32,network,wlan,hotspot,start_ms,servo_angle,play_tone,wifi_connect,inputs,now'
);
/* The handlers above are the ESP target. The micro:bit target (micropython-microbit.ts) installs its own over
   them for one run; this snapshot puts the ESP handlers back, so the targets never leak into each other.
   The reserved words work the same way: the micro:bit names (display, sleep, pin0, ...) are only reserved
   for a micro:bit run, so a student's variable keeps its name on the ESP32. */
const espHandlers = { ...gen.forBlock };
const espReserved = (gen as unknown as { RESERVED_WORDS_: string }).RESERVED_WORDS_;
const ESP_HATS: ReadonlySet<string> = new Set(['start', 'forever', 'every', 'touch']);

export interface MicroPython {
  /** the program, ready to send to the board */
  code: string;
  /** block types that can't run on the real board yet */
  unsupported: string[];
}

/** Turn a project's blocks (the saved workspace JSON) into a MicroPython program for the board. */
export function toMicroPython(blocks: object | null, boardId: string): MicroPython {
  target = boardById(boardId);
  const isMicrobit = target.family === 'microbit';
  for (const s of [machine, modules, notes]) s.clear();
  for (const m of [setup, helpers, loopState]) m.clear();
  /* the pin lists of the board, so the project's pin names load as they were saved. The general list also
     carries every other board's pin names: loading widens the dropdowns to the union (withLegacyPinOptions),
     so a pin from another board's project (GPIO2 on a micro:bit, P0 on an ESP32) survives loading and is then
     reported as unsupported, instead of being silently rewritten to this board's first pin. */
  const saved = { ...dynamicOptions };
  const otherPins = BOARDS.flatMap((b) => [
    ...pinsOf(b),
    ...analogPinsOf(b),
    ...touchPinsOf(b),
    ...outPinsOf(b),
    ...buttonPinsOf(b),
    ...digitalInPinsOf(b),
    ...pullPinsOf(b),
    ...pwmPinsOf(b)
  ]);
  Object.assign(dynamicOptions, {
    pins: () => [...pinsOf(target), ...otherPins],
    analogPins: () => [...analogPinsOf(target)],
    touchPins: () => [...touchPinsOf(target)],
    outPins: () => [...outPinsOf(target)],
    buttonPins: () => [...buttonPinsOf(target)],
    inputPins: () => [...digitalInPinsOf(target)],
    pullPins: () => [...pullPinsOf(target)],
    pwmPins: () => [...pwmPinsOf(target)],
    pinRole: (role: string) => [...pinsWithRole(target, role as PinChoiceRole)]
  });
  const hw = new Blockly.Workspace();
  const start: string[] = [];
  const loop: string[] = [];
  Blockly.Events.disable();
  try {
    if (blocks) {
      try {
        withLegacyPinOptions(() => Blockly.serialization.workspaces.load(blocks as Record<string, unknown>, hw));
      } catch {
        /* unreadable code was already reported when it was loaded */
      }
    }
    /* the target's handlers and reserved words for this run only (see espHandlers above) */
    for (const type of Object.keys(gen.forBlock))
      if (!(type in espHandlers)) Reflect.deleteProperty(gen.forBlock, type);
    Object.assign(gen.forBlock, espHandlers);
    const mb: MicrobitTarget | null = isMicrobit
      ? installMicrobit(
          { gen, v, f, clamp, int, standIn, unsupported, use, helpers, modules, loopState },
          hw.getTopBlocks(true)
        )
      : null;
    /* a block type with no handler at all (an extension block x_*): a stand-in, never an error */
    for (const b of hw.getAllBlocks(false)) if (!gen.forBlock[b.type]) gen.forBlock[b.type] = standIn;
    const genState = gen as unknown as { RESERVED_WORDS_: string; nameDB_?: unknown };
    genState.RESERVED_WORDS_ = isMicrobit ? `${espReserved},${MICROBIT_RESERVED}` : espReserved;
    genState.nameDB_ = undefined; /* so init() rebuilds it from this run's reserved words */
    gen.init(hw);
    const vars = hw.getVariableMap().getAllVariables();
    const plain = vars.filter((x) => x.getType() !== 'List').map((x) => gen.getVariableName(x.getId()));
    /* a My Block that sets the tempo assigns the program's _tempo, not a local of its own */
    if (mb?.tempoAssigned) plain.push('_tempo');
    globalsLine = plain.length ? `global ${plain.join(', ')}` : '';
    const defs = gen as unknown as { definitions_: Record<string, string> };
    /* variables start at 0 (like in the simulator), arrays start empty */
    defs.definitions_['variables'] = vars
      .map((x) => `${gen.getVariableName(x.getId())} = ${x.getType() === 'List' ? '[]' : '0'}`)
      .join('\n');
    let n = 0;
    for (const b of hw.getTopBlocks(true)) {
      if (!b.isEnabled() || b.isShadow()) continue;
      if (b.type === 'my_define') {
        gen.blockToCode(b);
        continue;
      }
      const kind = HAT_KINDS[b.type];
      /* a loose block (or a Blockly procedure definition) runs nowhere: say so instead of dropping it quietly */
      if (!kind || !(isMicrobit ? MICROBIT_HATS.has(kind) : ESP_HATS.has(kind))) {
        unsupported(b);
        continue;
      }
      const code = gen.statementToCode(b, 'DO');
      if (kind === 'start') start.push(code.replace(/^ {4}/gm, ''));
      else if (kind === 'forever') loop.push(code || gen.INDENT + 'pass\n');
      else if (mb) {
        const entry = mb.loopEntry(kind, b, code);
        if (entry) loop.push(entry);
      } else if (kind === 'every') {
        const name = `every${n++}`;
        modules.add('time');
        const ms = v(b, gen, 'MS', '500');
        loopState.set(name, `${name} = time.ticks_ms()`);
        loop.push(
          `${gen.INDENT}if time.ticks_diff(time.ticks_ms(), ${name}) >= ${ms}:\n` +
            `${gen.INDENT}${gen.INDENT}${name} = time.ticks_ms()\n` +
            gen.prefixLines(code || gen.INDENT + 'pass\n', gen.INDENT)
        );
      } else if (kind === 'touch') {
        const p = gpio(String(b.getFieldValue('P')));
        if (!Number.isFinite(p)) {
          unsupported(b);
          continue;
        }
        const pad = touch(p);
        const was = `${pad}_was`;
        loopState.set(was, `${was} = False`);
        loop.push(
          `${gen.INDENT}now = ${pad}.read() < 200\n` +
            `${gen.INDENT}if now and not ${was}:\n` +
            gen.prefixLines(code || gen.INDENT + 'pass\n', gen.INDENT) +
            `${gen.INDENT}${was} = now\n`
        );
      } else unsupported(b);
    }
    /* radio receive is checked first in every round of the loop */
    if (mb) loop.unshift(...mb.loopPrefix(loop.length > 0));
  } finally {
    Blockly.Events.enable();
    hw.dispose();
    Object.assign(dynamicOptions, saved);
  }
  const defs = (gen as unknown as { definitions_: Record<string, string> }).definitions_;
  const myDefs = Object.keys(defs)
    .filter((k) => k.startsWith('%'))
    .map((k) => defs[k]);
  const out: string[] = [`# ${t('EduBlock program for {board} (MicroPython)', { board: target.name })}`];
  if (notes.size)
    out.push(
      `# ${t('Some blocks do not run on the real board yet and are skipped: {names}', { names: blockNames([...notes]) })}`
    );
  if (isMicrobit) out.push('from microbit import *');
  else if (machine.size) out.push(`from machine import ${[...machine].sort().join(', ')}`);
  for (const m of [...modules].sort()) out.push(`import ${m}`);
  const sec = (lines: string[]) => {
    if (lines.length) out.push('', ...lines);
  };
  sec([...setup.values()]);
  sec([...helpers.values()].flatMap((h, i) => (i ? ['', h] : [h])));
  sec(defs['variables'] ? [defs['variables']] : []);
  sec(myDefs.flatMap((d, i) => (i ? ['', String(d).trimEnd()] : [String(d).trimEnd()])));
  if (start.some(Boolean)) sec([`# ${t('on start')}`, ...start.map((s) => s.trimEnd()).filter(Boolean)]);
  if (loop.length) {
    if (!isMicrobit) modules.add('time');
    sec([
      ...loopState.values(),
      `# ${t('forever')}`,
      'while True:',
      ...loop.map((s) => s.trimEnd()),
      /* one round every 20 ms, as in the simulator; sleep() takes milliseconds on the micro:bit */
      isMicrobit ? `${gen.INDENT}sleep(20)` : `${gen.INDENT}time.sleep(0.02)`
    ]);
  }
  return { code: fixImports(out).join('\n') + '\n', unsupported: [...notes] };
}

/** the words of blocks, as the student sees them (e.g. "web get …") */
export const blockNames = (types: readonly string[]): string =>
  types
    .map((type) => {
      const row = ROWS.find((r) => r[0] === type);
      return row ? t(row[1]).replace(/%\d+/g, '…') : type;
    })
    .join(', ');

/** the import of time can be needed only once the loop is known: put every import in its place */
function fixImports(lines: string[]): string[] {
  const rest = lines.filter((l) => !l.startsWith('import '));
  const head = rest.findIndex(
    (l) => !l.startsWith('#') && !l.startsWith('from machine') && !l.startsWith('from microbit')
  );
  const imports = [...modules].sort().map((m) => `import ${m}`);
  const at = head < 0 ? rest.length : head;
  return [...rest.slice(0, at), ...imports, ...rest.slice(at)];
}
