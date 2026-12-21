/* The "arduino" target generator: blocks -> Arduino C++ for an Uno, Nano or Mega 2560.
   It mirrors the MicroPython generator's shape (micropython.ts): a stand-in with an honest note for every
   block or pin the board cannot do, pin collectors that fill setup(), and hats that become setup()/loop().
   A pin from another board's project (GPIO2, P0, D0/D1 the USB serial pins, A7 as an output on a Nano) is
   never guessed: the block is skipped and named in the header comment and in `unsupported`.
   Decisions worth knowing:
   - Variables are typed by use: a variable that is ever set to text becomes String, everything else double
     (a yes/no value is 1/0 in a double). Values are converted where the types meet (String(x), x.toDouble()).
   - Lists are fixed arrays of 100 doubles or Strings with a length counter (no heap churn on an AVR);
     adding past 100 is ignored, reading outside the list gives the nearest stored slot.
   - My Blocks become void functions; an input is bool, or String when a call gives it text, else double.
   - PWM duty keeps the block's 0-1023 range and is mapped to analogWrite's 0-255 with map()+constrain().
   - Text length/substring count bytes, not Unicode characters, and String(double) prints two decimals:
     the places where Arduino C++ honestly differs from the browser simulator.
   Like the browser runtime, the program is made ONLY by this generator, never from text inside a project. */
import * as Blockly from 'blockly/core';
import { HAT_KINDS, ROWS, dynamicOptions, withLegacyPinOptions } from '../blocks/catalog';
import { argsOf, partsOf, proccodeOf, type ArgPart } from '../blocks/myblocks';
import {
  BOARDS,
  analogPinsOf,
  boardById,
  buttonPinsOf,
  digitalInPinsOf,
  outPinsOf,
  pinProfileOf,
  pinsOf,
  pinsWithRole,
  pullPinsOf,
  pwmPinsOf,
  touchPinsOf,
  type BoardProfile,
  type PinChoiceRole,
  type PinProfile,
  type PinRole
} from '../hardware/boards';
import { t } from '../i18n';
import '../blocks/register';

type B = Blockly.Block;
type ValType = 'double' | 'String' | 'bool';
const LIST_CAPACITY = 100;

/* A generator of our own: the JavaScript generator belongs to the browser runtime and must not be touched.
   Every reporter returns a fully parenthesised expression, so one order value (0) is enough. */
class ArduinoGenerator extends Blockly.CodeGenerator {
  constructor() {
    super('Arduino');
    this.INDENT = '  ';
  }
  override scrub_(block: B, code: string, thisOnly?: boolean): string {
    const next = block.nextConnection?.targetBlock() ?? null;
    if (thisOnly || !next) return code;
    const rest = this.blockToCode(next);
    return code + (typeof rest === 'string' ? rest : rest[0]);
  }
}
const gen = new ArduinoGenerator();
const ATOMIC = 0;

/* ---------- what one run of the generator collects ---------- */
let target: BoardProfile = boardById('uno');
/** names of blocks that can't run on the real board yet (shown as a note at the top) */
const notes = new Set<string>();
/** pin token (13, A0) -> the pinMode it gets in setup() */
const pinModes = new Map<string, string>();
/** pin token -> Servo object name */
const servos = new Map<string, string>();
/** small helper functions, by desired name */
const helpers = new Map<string, { name: string; code: string }>();
let serialUsed = false;
let tempCount = 0;
/** every C++ name handed out this run, so nothing collides */
const usedNames = new Set<string>();

interface VarInfo {
  id: string;
  cpp: string;
  list: boolean;
  /** the variable's type, or a list's element type */
  type: ValType;
  lenCpp?: string;
}
interface ParamInfo {
  part: ArgPart;
  cpp: string;
  type: ValType;
}
interface DefineInfo {
  block: B;
  name: string;
  params: ParamInfo[];
}
const varById = new Map<string, VarInfo>();
const varList: VarInfo[] = [];
const defineByCode = new Map<string, DefineInfo>();
const defineByBlockId = new Map<string, DefineInfo>();
/** the My Block whose body is being generated, so my_arg knows its parameter */
let currentDefine: DefineInfo | null = null;

const f = (b: B, name: string) => String(b.getFieldValue(name) ?? '');
const NUM = /^-?\d+(\.\d+)?$/;

/* ---------- C++ names and strings ---------- */
/* C++ keywords, Arduino names and our own generated names: a student's variable never takes one */
const RESERVED = new Set(
  (
    'alignas alignof and asm auto bitand bitor bool break case catch char char8_t char16_t char32_t class compl ' +
    'concept const consteval constexpr constinit continue co_await co_return co_yield decltype default delete do ' +
    'double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable ' +
    'namespace new noexcept not nullptr operator or private protected public reflexpr register reinterpret_cast ' +
    'requires return short signed sizeof static static_assert static_cast struct switch synchronized template this ' +
    'thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while ' +
    'xor setup loop Serial Servo String pinMode digitalWrite digitalRead analogWrite analogRead analogReference ' +
    'tone noTone delay delayMicroseconds millis micros pulseIn shiftIn shiftOut map constrain min max abs sq sqrt ' +
    'pow sin cos tan random randomSeed HIGH LOW INPUT OUTPUT INPUT_PULLUP LED_BUILTIN PI HALF_PI TWO_PI DEG_TO_RAD ' +
    'RAD_TO_DEG AREF DEFAULT INTERNAL EXTERNAL byte word boolean'
  ).split(' ')
);
const allocName = (desired: string): string => {
  let name = desired.replace(/[^A-Za-z0-9_]/g, '_');
  if (!name || /^\d/.test(name) || RESERVED.has(name) || /^A\d+$/.test(name)) name = name ? name + '_' : 'value_';
  if (/^\d/.test(name)) name = '_' + name;
  let candidate = name;
  for (let n = 2; usedNames.has(candidate); n++) candidate = `${name}_${n}`;
  usedNames.add(candidate);
  return candidate;
};
const tempName = (base: string) => allocName(`${base}${tempCount++}`);
/** a C++ string literal for the student's text, escaped so it can never break out of the quotes */
const cppString = (s: string): string =>
  '"' +
  Array.from(s, (c) => {
    switch (c) {
      case '\\':
        return '\\\\';
      case '"':
        return '\\"';
      case '\n':
        return '\\n';
      case '\r':
        return '\\r';
      case '\t':
        return '\\t';
      default:
        return c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127
          ? '\\' + c.charCodeAt(0).toString(8).padStart(3, '0')
          : c;
    }
  }).join('') +
  '"';

/* ---------- variables, lists and My Block parameters: typed by use ---------- */
const varOf = (b: B, field: string, list = false): VarInfo => {
  const id = f(b, field);
  const found = varById.get(id) ?? varList.find((x) => x.cpp === id);
  if (found) return found;
  const info: VarInfo = { id, cpp: allocName(b.getField(field)?.getText() ?? 'value'), list, type: 'double' };
  if (list) info.lenCpp = allocName(info.cpp + '_len');
  varById.set(id, info);
  varList.push(info);
  return info;
};
const paramOf = (b: B): ParamInfo | undefined => {
  const name = f(b, 'A');
  if (currentDefine) return currentDefine.params.find((p) => p.part.name === name);
  let parent = b.getSurroundParent();
  while (parent && parent.type !== 'my_define') parent = parent.getSurroundParent();
  const own = parent ? defineByBlockId.get(parent.id)?.params.find((p) => p.part.name === name) : undefined;
  if (own) return own;
  for (const d of defineByCode.values()) {
    const p = d.params.find((x) => x.part.name === name);
    if (p) return p;
  }
  return undefined;
};
const STRING_BLOCKS = new Set([
  'text',
  'my_text',
  'tx_join',
  'tx_sub',
  'tx_char',
  'tx_str',
  'text_join',
  'wf_ip',
  'rd_str',
  'mq_msg',
  'mq_topic',
  'bt_msg',
  'ht_get'
]);
const BOOL_BLOCKS = new Set([
  'logic_boolean',
  'logic_compare',
  'logic_operation',
  'logic_negate',
  'bd_button',
  'tc_is',
  'ls_has',
  'mt_randbool',
  'mb_btnis',
  'mb_logois',
  'mb_pinis',
  'ld_point',
  'wf_ok',
  'bt_ok',
  'text_isEmpty'
]);
/** what type of value a reporter block gives (stand-ins give 0, so they read as double) */
const exprType = (b: B | null): ValType => {
  if (!b) return 'double';
  if (STRING_BLOCKS.has(b.type)) return 'String';
  if (BOOL_BLOCKS.has(b.type)) return 'bool';
  if (b.type === 'variables_get') return varOf(b, 'VAR').type;
  if (b.type === 'ls_item') return varOf(b, 'L', true).type;
  if (b.type === 'my_arg') return paramOf(b)?.type ?? 'double';
  if (b.type === 'my_argb') return 'bool';
  if (b.type === 'logic_ternary') {
    const a = exprType(inputBlock(b, 'THEN'));
    return a === 'String' || exprType(inputBlock(b, 'ELSE')) === 'String' ? 'String' : a;
  }
  return 'double';
};
const inputBlock = (b: B, name: string): B | null => b.getInput(name)?.connection?.targetBlock() ?? null;
const raw = (b: B, name: string, dflt: string) => gen.valueToCode(b, name, 99) || dflt;
/** the value of an input as a number: text is parsed, yes/no counts as 1/0 */
const num = (b: B, name: string, dflt = '0'): string => {
  const code = raw(b, name, dflt);
  return exprType(inputBlock(b, name)) === 'String' ? `String(${code}).toDouble()` : code;
};
/** the value of an input as text */
const str = (b: B, name: string, dflt = '""'): string => {
  const code = raw(b, name, dflt);
  const type = exprType(inputBlock(b, name));
  if (type === 'String') return code;
  return type === 'bool' ? `(${code} ? "true" : "false")` : `String(${code})`;
};
/** the value of an input as a condition */
const cond = (b: B, name: string, dflt = 'false'): string => {
  const code = raw(b, name, dflt);
  const type = exprType(inputBlock(b, name));
  if (type === 'bool') return code;
  return type === 'String' ? `String(${code}).length() > 0` : `(${code} != 0)`;
};
/** a value converted to the type it is stored in */
const convert = (code: string, from: ValType, to: ValType): string => {
  if (from === to) return code;
  if (to === 'String') return from === 'bool' ? `(${code} ? "true" : "false")` : `String(${code})`;
  if (from === 'String') return `String(${code}).toDouble()`;
  return code; /* bool <-> double converts on its own */
};
const stored = (b: B, name: string, to: ValType, dflt: string): string =>
  convert(raw(b, name, dflt), exprType(inputBlock(b, name)), to);
/** a whole number of milliseconds/Hz for delay()/tone(): a literal stays readable, the rest is clamped */
const duration = (code: string) =>
  NUM.test(code) ? String(Math.max(0, Math.round(Number(code)))) : `(unsigned long)max(0.0, ${code})`;
const stmt = (b: B, name: string) => gen.statementToCode(b, name);

/* ---------- pins ---------- */
/** the Arduino token for a pad: D13 is 13, A15 stays A15 (the Mega's A pins are also digital pins) */
const pinToken = (p: PinProfile): string => {
  const m = /^D(\d+)$/.exec(p.id);
  return m ? (m[1] as string) : p.id;
};
const MODE_RANK: Record<string, number> = { INPUT: 1, INPUT_PULLUP: 2, OUTPUT: 3 };
const usePin = (token: string, mode: string) => {
  const old = pinModes.get(token);
  if (!old || (MODE_RANK[mode] ?? 0) > (MODE_RANK[old] ?? 0)) pinModes.set(token, mode);
  return token;
};
/** the pad a pin name means on this Arduino, when it is offered and can do one of the jobs.
    D0/D1 are the USB serial pins and are not exposed, so they land here as a stand-in too. */
const resolvePin = (name: string, jobs: readonly PinRole[]): PinProfile | undefined => {
  if (target.family !== 'avr') return undefined;
  const p = pinProfileOf(target, name);
  return p && p.exposed && jobs.some((j) => p.roles.includes(j)) ? p : undefined;
};
const unsupported = (b: B) => {
  notes.add(b.type);
};
/* ---------- every block with no Arduino code yet: a safe stand-in and a note ---------- */
const standIn = (b: B): string | [string, number] => {
  unsupported(b);
  const row = ROWS.find((r) => r[0] === b.type);
  if (row) {
    if (row[5] === 's') return `// ${b.type}: not supported on Arduino yet\n`;
    return [row[5] === 'b' ? 'false' : row[6] === 'String' ? 'String("")' : '0', ATOMIC];
  }
  /* a block outside the catalog (an extension block x_*, a procedure): a reporter stands in as 0 */
  return b.outputConnection ? ['0', ATOMIC] : `// ${b.type}: not supported on Arduino yet\n`;
};
for (const [type] of ROWS) gen.forBlock[type] = standIn;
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
for (const type of Object.keys(HAT_KINDS)) gen.forBlock[type] = (b: B) => stmt(b, 'DO');

type PinGen = (b: B, token: string, p: PinProfile) => string | [string, number];
/** a block with a pin field: the pin must exist on this Arduino and be able to do the job,
    otherwise the block gets the stand-in (a pin from another board's project is never guessed) */
const withPin =
  (jobs: readonly PinRole[], fn: PinGen) =>
  (b: B): string | [string, number] => {
    const p = resolvePin(f(b, 'P'), jobs);
    return p ? fn(b, pinToken(p), p) : standIn(b);
  };
const helper = (desired: string, make: (name: string) => string): string => {
  const found = helpers.get(desired);
  if (found) return found.name;
  const name = allocName(desired);
  helpers.set(desired, { name, code: make(name) });
  return name;
};

/* ---------- time ---------- */
const pause = (b: B) => `delay(${duration(num(b, 'MS'))});\n`;
gen.forBlock['mb_pause'] = pause;
gen.forBlock['bd_pause'] = pause;
gen.forBlock['mb_runtime'] = () => ['millis()', ATOMIC];
gen.forBlock['bd_ms'] = () => ['millis()', ATOMIC];
gen.forBlock['bd_sec'] = () => ['(millis() / 1000)', ATOMIC];

/* ---------- pins ---------- */
gen.forBlock['bd_level'] = (b: B) => [f(b, 'L') === '0' ? 'LOW' : 'HIGH', ATOMIC];
gen.forBlock['pn_led'] = (b: B) => {
  if (target.family !== 'avr' || !target.ledPin) return standIn(b);
  usePin('13', 'OUTPUT');
  return `digitalWrite(13, ${f(b, 'S') === '1' ? 'HIGH' : 'LOW'});\n`;
};
gen.forBlock['pn_dwrite'] = withPin(['digital-out'], (b, pin) => {
  usePin(pin, 'OUTPUT');
  const value = inputBlock(b, 'V');
  if (value?.type === 'bd_level') return `digitalWrite(${pin}, ${f(value, 'L') === '0' ? 'LOW' : 'HIGH'});\n`;
  if (value?.type === 'math_number' && NUM.test(f(value, 'NUM')))
    return `digitalWrite(${pin}, ${Number(f(value, 'NUM')) === 0 ? 'LOW' : 'HIGH'});\n`;
  return `digitalWrite(${pin}, (${num(b, 'V')}) ? HIGH : LOW);\n`;
});
gen.forBlock['bd_toggle'] = withPin(['digital-out'], (_b, pin) => {
  usePin(pin, 'OUTPUT');
  return `digitalWrite(${pin}, digitalRead(${pin}) == HIGH ? LOW : HIGH);\n`;
});
gen.forBlock['pn_dread'] = withPin(['digital-in'], (_b, pin) => {
  usePin(pin, 'INPUT');
  return [`digitalRead(${pin})`, ATOMIC];
});
gen.forBlock['bd_pull'] = withPin(['digital-in'], (b, pin, p) => {
  const want = f(b, 'U');
  /* an AVR has no internal pull-down resistor: asking for one is a stand-in, not wrong code */
  if (want === 'down' || (want === 'up' && !p.pullUp)) return standIn(b);
  const mode = want === 'up' ? 'INPUT_PULLUP' : 'INPUT';
  usePin(pin, mode);
  return `pinMode(${pin}, ${mode});\n`;
});
gen.forBlock['bd_button'] = withPin(['digital-in'], (b, pin, p) => {
  if (!p.pullUp) return standIn(b);
  usePin(pin, 'INPUT_PULLUP');
  return [`(digitalRead(${pin}) == LOW)`, ATOMIC];
});
const analogIn = (make: (pin: string) => string) =>
  withPin(['analog-in'], (_b, pin, p) => {
    /* A6/A7 on a Nano are analog-only: analogRead needs no pinMode, and pinMode could not drive them */
    if (p.roles.includes('digital-in')) usePin(pin, 'INPUT');
    return [make(pin), ATOMIC];
  });
gen.forBlock['pn_aread'] = analogIn((pin) => `analogRead(${pin})`);
gen.forBlock['ad_volts'] = analogIn((pin) => `(analogRead(${pin}) * 5.0 / 1023)`);
const pwmWrite = withPin(['pwm'], (b, pin) => {
  usePin(pin, 'OUTPUT');
  return `analogWrite(${pin}, constrain(map((long)(${num(b, 'V')}), 0, 1023, 0, 255), 0, 255));\n`;
});
gen.forBlock['pw_write'] = pwmWrite;
gen.forBlock['pn_awrite'] = pwmWrite;
/* analogWrite's frequency is fixed by the AVR timers; changing it would break delay()/millis() */
gen.forBlock['pw_freq'] = standIn;
const servoWrite = withPin(['digital-out'], (b, pin) => {
  usePin(pin, 'OUTPUT');
  let object = servos.get(pin);
  if (!object) {
    object = allocName(`servo${pin}`);
    servos.set(pin, object);
  }
  return `${object}.write(constrain((int)(${num(b, 'V', '90')}), 0, 180));\n`;
});
gen.forBlock['pw_servo'] = servoWrite;
gen.forBlock['pn_servo'] = servoWrite;
gen.forBlock['pw_tone'] = withPin(['digital-out'], (b, pin) => {
  usePin(pin, 'OUTPUT');
  const hz = num(b, 'F', '440');
  const ms = duration(num(b, 'MS', '500'));
  return `tone(${pin}, ${NUM.test(hz) ? Math.max(0, Math.round(Number(hz))) : `(unsigned int)max(0.0, ${hz})`}, ${ms});\ndelay(${ms});\n`;
});

/* ---------- serial: the USB serial port, 9600 baud ---------- */
const serial = (code: string) => {
  serialUsed = true;
  return code;
};
gen.forBlock['sr_line'] = (b: B) => serial(`Serial.println(${raw(b, 'T', '""')});\n`);
gen.forBlock['sr_num'] = (b: B) => serial(`Serial.print(${num(b, 'N')});\n`);
gen.forBlock['sr_str'] = (b: B) => serial(`Serial.print(${str(b, 'T')});\n`);
gen.forBlock['sr_value'] = (b: B) =>
  serial(`Serial.print(${str(b, 'K')});\nSerial.print(":");\nSerial.println(${num(b, 'V')});\n`);

/* ---------- standard Blockly: logic, math, text ---------- */
gen.forBlock['controls_if'] = (b: B) => {
  let code = '';
  for (let i = 0; b.getInput('IF' + i); i++)
    code += `${i ? ' else ' : ''}if (${cond(b, 'IF' + i)}) {\n${stmt(b, 'DO' + i)}}`;
  if (b.getInput('ELSE')) code += ` else {\n${stmt(b, 'ELSE')}}`;
  return code + '\n';
};
gen.forBlock['logic_compare'] = (b: B) => {
  const op = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' }[f(b, 'OP')] ?? '==';
  const text = exprType(inputBlock(b, 'A')) === 'String' || exprType(inputBlock(b, 'B')) === 'String';
  const [a, c] = text ? [str(b, 'A'), str(b, 'B')] : [num(b, 'A'), num(b, 'B')];
  return [`(${a} ${op} ${c})`, ATOMIC];
};
gen.forBlock['logic_operation'] = (b: B) => [
  `(${cond(b, 'A')} ${f(b, 'OP') === 'OR' ? '||' : '&&'} ${cond(b, 'B')})`,
  ATOMIC
];
gen.forBlock['logic_negate'] = (b: B) => [`(!${cond(b, 'BOOL')})`, ATOMIC];
gen.forBlock['logic_boolean'] = (b: B) => [f(b, 'BOOL') === 'TRUE' ? 'true' : 'false', ATOMIC];
gen.forBlock['logic_ternary'] = (b: B) => {
  const type = exprType(b);
  return [`(${cond(b, 'IF')} ? ${stored(b, 'THEN', type, '0')} : ${stored(b, 'ELSE', type, '0')})`, ATOMIC];
};
gen.forBlock['math_number'] = (b: B) => {
  const value = f(b, 'NUM');
  return [/^-?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(value) ? value : '0', ATOMIC];
};
gen.forBlock['math_arithmetic'] = (b: B) => {
  const [a, c] = [num(b, 'A'), num(b, 'B')];
  const op = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/' }[f(b, 'OP')];
  return [op ? `(${a} ${op} ${c})` : `pow(${a}, ${c})`, ATOMIC];
};
gen.forBlock['math_single'] = (b: B) => {
  const x = num(b, 'NUM');
  const fn = { ROOT: 'sqrt', ABS: 'fabs', LN: 'log', LOG10: 'log10', EXP: 'exp' }[f(b, 'OP')];
  if (fn) return [`${fn}(${x})`, ATOMIC];
  return [f(b, 'OP') === 'POW10' ? `pow(10, ${x})` : `(-${x})`, ATOMIC];
};
gen.forBlock['math_trig'] = (b: B) => {
  const x = num(b, 'NUM');
  const op = f(b, 'OP').toLowerCase();
  /* Blockly's trig blocks work in degrees; the C++ functions work in radians */
  return [op.startsWith('a') ? `(${op}(${x}) * RAD_TO_DEG)` : `${op}(${x} * DEG_TO_RAD)`, ATOMIC];
};
gen.forBlock['math_round'] = (b: B) => [
  `${{ ROUND: 'round', ROUNDUP: 'ceil', ROUNDDOWN: 'floor' }[f(b, 'OP')] ?? 'round'}(${num(b, 'NUM')})`,
  ATOMIC
];
gen.forBlock['math_modulo'] = (b: B) => [`fmod(${num(b, 'DIVIDEND')}, ${num(b, 'DIVISOR', '1')})`, ATOMIC];
gen.forBlock['math_constrain'] = (b: B) => [
  `constrain(${num(b, 'VALUE')}, ${num(b, 'LOW')}, ${num(b, 'HIGH')})`,
  ATOMIC
];
gen.forBlock['math_random_int'] = (b: B) => [
  `random((long)(${num(b, 'FROM')}), (long)(${num(b, 'TO', '10')}) + 1)`,
  ATOMIC
];
gen.forBlock['math_random_float'] = () => ['(random(0, 1000001) / 1000000.0)', ATOMIC];
gen.forBlock['text'] = (b: B) => [cppString(f(b, 'TEXT')), ATOMIC];
gen.forBlock['text_join'] = (b: B) => {
  const parts: string[] = [];
  for (let i = 0; b.getInput('ADD' + i); i++) parts.push(str(b, 'ADD' + i));
  return [parts.length ? `(${parts.join(' + ')})` : 'String("")', ATOMIC];
};
gen.forBlock['text_length'] = (b: B) => [`(int)${str(b, 'VALUE')}.length()`, ATOMIC];
gen.forBlock['text_isEmpty'] = (b: B) => [`(${str(b, 'VALUE')}.length() == 0)`, ATOMIC];
gen.forBlock['text_indexOf'] = (b: B) => [
  `(${str(b, 'VALUE')}.${f(b, 'END') === 'LAST' ? 'lastIndexOf' : 'indexOf'}(${str(b, 'FIND')}) + 1)`,
  ATOMIC
];

/* ---------- EduBlock math and text ---------- */
gen.forBlock['mt_rem'] = (b: B) => [`fmod(${num(b, 'A')}, ${num(b, 'B', '1')})`, ATOMIC];
gen.forBlock['mt_minmax'] = (b: B) => [
  `${f(b, 'F') === 'max' ? 'max' : 'min'}(${num(b, 'A')}, ${num(b, 'B')})`,
  ATOMIC
];
gen.forBlock['mt_abs'] = (b: B) => [`fabs(${num(b, 'N')})`, ATOMIC];
const MATH_FN: Record<string, string> = {
  sqrt: 'sqrt',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  ceiling: 'ceil',
  floor: 'floor',
  truncate: 'trunc',
  round: 'round'
};
const mathOp = (b: B): [string, number] => [`${MATH_FN[f(b, 'F')] ?? 'fabs'}(${num(b, 'N')})`, ATOMIC];
gen.forBlock['mt_op'] = mathOp;
gen.forBlock['mt_round'] = mathOp;
gen.forBlock['mt_random'] = (b: B) => {
  const [a, c] = [num(b, 'A'), num(b, 'B', '10')];
  return [`random((long)min(${a}, ${c}), (long)max(${a}, ${c}) + 1)`, ATOMIC];
};
gen.forBlock['mt_randbool'] = () => ['(random(0, 2) == 1)', ATOMIC];
gen.forBlock['mt_map'] = (b: B) => [
  `((${num(b, 'V')} - ${num(b, 'A')}) * (${num(b, 'D', '1')} - ${num(b, 'C')}) / (${num(b, 'B', '1')} - ${num(b, 'A')}) + ${num(b, 'C')})`,
  ATOMIC
];
gen.forBlock['mt_constrain'] = (b: B) => [`constrain(${num(b, 'V')}, ${num(b, 'A')}, ${num(b, 'B')})`, ATOMIC];
gen.forBlock['tx_join'] = (b: B) => [`(${str(b, 'A')} + ${str(b, 'B')})`, ATOMIC];
gen.forBlock['tx_len'] = (b: B) => [`(int)${str(b, 'T')}.length()`, ATOMIC];
gen.forBlock['tx_compare'] = (b: B) => {
  const name = helper(
    'edublock_compare_text',
    (n) => `int ${n}(String a, String b) {\n  if (a < b) return -1;\n  if (a > b) return 1;\n  return 0;\n}`
  );
  return [`${name}(${str(b, 'A')}, ${str(b, 'B')})`, ATOMIC];
};
gen.forBlock['tx_sub'] = (b: B) => [
  `${str(b, 'T')}.substring(max(0, (int)(${num(b, 'S')})), max(0, (int)(${num(b, 'S')})) + max(0, (int)(${num(b, 'L')})))`,
  ATOMIC
];
gen.forBlock['tx_char'] = (b: B) => {
  const name = helper(
    'edublock_char_at',
    (n) =>
      `String ${n}(String text, int index) {\n  if (index < 0 || index >= (int)text.length()) return "";\n  return text.substring(index, index + 1);\n}`
  );
  return [`${name}(${str(b, 'T')}, (int)(${num(b, 'I')}))`, ATOMIC];
};
gen.forBlock['tx_parse'] = (b: B) => [`${str(b, 'T', '"0"')}.toDouble()`, ATOMIC];
gen.forBlock['tx_str'] = (b: B) => [str(b, 'N'), ATOMIC];

/* ---------- variables ---------- */
gen.forBlock['variables_get'] = (b: B) => [varOf(b, 'VAR').cpp, ATOMIC];
gen.forBlock['variables_set'] = (b: B) => {
  const info = varOf(b, 'VAR');
  return `${info.cpp} = ${stored(b, 'VALUE', info.type, info.type === 'String' ? '""' : '0')};\n`;
};
gen.forBlock['math_change'] = (b: B) => {
  const info = varOf(b, 'VAR');
  const delta = num(b, 'DELTA', '1');
  return info.type === 'String'
    ? `${info.cpp} = String(${info.cpp}.toDouble() + ${delta});\n`
    : `${info.cpp} = ${info.cpp} + ${delta};\n`;
};

/* ---------- arrays (lists): fixed arrays, see the header note ---------- */
const listHelper = (verb: string, type: ValType, make: (name: string, elem: string) => string): string =>
  helper(`edublock_list_${verb}_${type === 'String' ? 'text' : 'number'}`, (name) => make(name, type));
gen.forBlock['ls_add'] = (b: B) => {
  const info = varOf(b, 'L', true);
  return `if (${info.lenCpp} < ${LIST_CAPACITY}) ${info.cpp}[${info.lenCpp}++] = ${stored(b, 'T', info.type, '""')};\n`;
};
gen.forBlock['ls_del'] = (b: B) => {
  const info = varOf(b, 'L', true);
  const name = listHelper(
    'remove',
    info.type,
    (n, elem) =>
      `void ${n}(${elem} list[], int &length, int index) {\n  if (index < 0 || index >= length) return;\n  for (int i = index; i < length - 1; i++) list[i] = list[i + 1];\n  length--;\n}`
  );
  return `${name}(${info.cpp}, ${info.lenCpp}, (int)(${num(b, 'N')}));\n`;
};
gen.forBlock['ls_clear'] = (b: B) => `${varOf(b, 'L', true).lenCpp} = 0;\n`;
gen.forBlock['ls_insert'] = (b: B) => {
  const info = varOf(b, 'L', true);
  const name = listHelper(
    'insert',
    info.type,
    (n, elem) =>
      `void ${n}(${elem} list[], int &length, int index, ${elem} value) {\n  if (length >= ${LIST_CAPACITY}) return;\n  if (index < 0) index = 0;\n  if (index > length) index = length;\n  for (int i = length; i > index; i--) list[i] = list[i - 1];\n  list[index] = value;\n  length++;\n}`
  );
  return `${name}(${info.cpp}, ${info.lenCpp}, (int)(${num(b, 'N')}), ${stored(b, 'T', info.type, '""')});\n`;
};
gen.forBlock['ls_replace'] = (b: B) => {
  const info = varOf(b, 'L', true);
  const name = listHelper(
    'set',
    info.type,
    (n, elem) =>
      `void ${n}(${elem} list[], int length, int index, ${elem} value) {\n  if (index >= 0 && index < length) list[index] = value;\n}`
  );
  return `${name}(${info.cpp}, ${info.lenCpp}, (int)(${num(b, 'N')}), ${stored(b, 'T', info.type, '""')});\n`;
};
gen.forBlock['ls_item'] = (b: B) => {
  const info = varOf(b, 'L', true);
  return [`${info.cpp}[constrain((int)(${num(b, 'N')}), 0, ${LIST_CAPACITY - 1})]`, ATOMIC];
};
gen.forBlock['ls_index'] = (b: B) => {
  const info = varOf(b, 'L', true);
  const name = listHelper(
    'index',
    info.type,
    (n, elem) =>
      `int ${n}(${elem} list[], int length, ${elem} value) {\n  for (int i = 0; i < length; i++) {\n    if (list[i] == value) return i;\n  }\n  return -1;\n}`
  );
  return [`${name}(${info.cpp}, ${info.lenCpp}, ${stored(b, 'T', info.type, '""')})`, ATOMIC];
};
gen.forBlock['ls_len'] = (b: B) => [varOf(b, 'L', true).lenCpp as string, ATOMIC];
gen.forBlock['ls_has'] = (b: B) => {
  const info = varOf(b, 'L', true);
  const name = listHelper(
    'contains',
    info.type,
    (n, elem) =>
      `bool ${n}(${elem} list[], int length, ${elem} value) {\n  for (int i = 0; i < length; i++) {\n    if (list[i] == value) return true;\n  }\n  return false;\n}`
  );
  return [`${name}(${info.cpp}, ${info.lenCpp}, ${stored(b, 'T', info.type, '""')})`, ATOMIC];
};

/* ---------- loops ---------- */
gen.forBlock['controls_repeat_ext'] = (b: B) => {
  const [i, end] = [tempName('i'), tempName('repeat_end')];
  return `for (double ${i} = 0, ${end} = ${num(b, 'TIMES')}; ${i} < ${end}; ${i}++) {\n${stmt(b, 'DO')}}\n`;
};
gen.forBlock['lp_while'] = (b: B) => `while (${cond(b, 'C')}) {\n${stmt(b, 'DO')}}\n`;
gen.forBlock['controls_whileUntil'] = (b: B) =>
  `while (${f(b, 'MODE') === 'UNTIL' ? '!' : ''}${cond(b, 'BOOL')}) {\n${stmt(b, 'DO')}}\n`;
gen.forBlock['lp_for'] = (b: B) => {
  const info = varOf(b, 'VAR');
  const to = num(b, 'TO');
  if (info.type === 'String') {
    const i = tempName('i');
    return `for (double ${i} = 0; ${i} <= ${to}; ${i}++) {\n  ${info.cpp} = String(${i});\n${stmt(b, 'DO')}}\n`;
  }
  return `for (${info.cpp} = 0; ${info.cpp} <= ${to}; ${info.cpp}++) {\n${stmt(b, 'DO')}}\n`;
};
gen.forBlock['controls_for'] = (b: B) => {
  const info = varOf(b, 'VAR');
  const i = tempName('i');
  const [from, to, by] = [num(b, 'FROM'), num(b, 'TO'), num(b, 'BY', '1')];
  const assign = info.type === 'String' ? `String(${i})` : i;
  return `for (double ${i} = ${from}; (${by}) >= 0 ? ${i} <= ${to} : ${i} >= ${to}; ${i} += ${by}) {\n  ${info.cpp} = ${assign};\n${stmt(b, 'DO')}}\n`;
};
gen.forBlock['lp_foreach'] = (b: B) => {
  const info = varOf(b, 'VAR');
  const list = varOf(b, 'L', true);
  const [i, end] = [tempName('i'), tempName('list_end')];
  const value = convert(`${list.cpp}[${i}]`, list.type, info.type);
  return `for (int ${i} = 0, ${end} = ${list.lenCpp}; ${i} < ${end}; ${i}++) {\n  ${info.cpp} = ${value};\n${stmt(b, 'DO')}}\n`;
};
gen.forBlock['controls_flow_statements'] = (b: B) => `${f(b, 'FLOW') === 'CONTINUE' ? 'continue' : 'break'};\n`;

/* ---------- My Blocks: a void function with typed parameters ---------- */
gen.forBlock['my_text'] = (b: B) => [cppString(f(b, 'TEXT')), ATOMIC];
gen.forBlock['my_call'] = (b: B) => {
  const define = defineByCode.get(proccodeOf(partsOf(b)));
  if (!define) return standIn(b);
  const args = argsOf(partsOf(b)).map((part, i) => {
    const param = define.params[i];
    return param ? stored(b, part.id, param.type, param.type === 'bool' ? 'false' : '""') : raw(b, part.id, '0');
  });
  return `${define.name}(${args.join(', ')});\n`;
};
const myArg = (wantBool: boolean) => (b: B) => {
  const param = paramOf(b);
  if (!param || !currentDefine) return standIn(b);
  return [convert(param.cpp, param.type, wantBool ? 'bool' : param.type), ATOMIC] as [string, number];
};
gen.forBlock['my_arg'] = myArg(false);
gen.forBlock['my_argb'] = myArg(true);

export interface ArduinoCode {
  /** the program, ready to paste into the Arduino IDE or upload */
  code: string;
  /** block types that can't run on the real board yet */
  unsupported: string[];
}

/** the words of blocks, as the student sees them (e.g. "connect to WiFi … password …") */
const blockNames = (types: readonly string[]): string =>
  types
    .map((type) => {
      const row = ROWS.find((r) => r[0] === type);
      return row ? t(row[1]).replace(/%\d+/g, '…') : type.replace(/[^\w-]/g, '');
    })
    .join(', ');

/** Turn a project's blocks (the saved workspace JSON) into an Arduino C++ program for the board. */
export function toArduino(blocks: object | null, boardId: string): ArduinoCode {
  target = boardById(boardId);
  notes.clear();
  pinModes.clear();
  servos.clear();
  helpers.clear();
  usedNames.clear();
  varById.clear();
  varList.length = 0;
  defineByCode.clear();
  defineByBlockId.clear();
  serialUsed = false;
  tempCount = 0;
  currentDefine = null;
  /* the pin lists of the board, so the project's pin names load as they were saved; the general list also
     carries every other board's pin names, so a foreign pin (GPIO2 on an Uno) survives loading and is then
     reported as unsupported instead of being silently rewritten to this board's first pin */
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
  const startBodies: string[] = [];
  const loopBodies: string[] = [];
  const timers: { name: string; ms: string; body: string }[] = [];
  const defineBodies: string[] = [];
  Blockly.Events.disable();
  try {
    if (blocks) {
      try {
        withLegacyPinOptions(() => Blockly.serialization.workspaces.load(blocks as Record<string, unknown>, hw));
      } catch {
        /* unreadable code was already reported when it was loaded */
      }
    }
    /* a block type with no handler at all (an extension block x_*): a stand-in, never an error */
    for (const b of hw.getAllBlocks(false)) if (!gen.forBlock[b.type]) gen.forBlock[b.type] = standIn;
    /* variables first, so their names win over generated names */
    for (const model of hw.getVariableMap().getAllVariables()) {
      const list = model.getType() === 'List';
      const info: VarInfo = { id: model.getId(), cpp: allocName(model.getName()), list, type: 'double' };
      if (list) info.lenCpp = allocName(info.cpp + '_len');
      varById.set(info.id, info);
      varList.push(info);
    }
    const tops = hw.getTopBlocks(true).filter((b) => b.isEnabled() && !b.isShadow());
    for (const b of tops) {
      if (b.type !== 'my_define') continue;
      const parts = partsOf(b);
      const base =
        'my_' +
        Array.from(proccodeOf(parts).replace(/%[sb]/g, ''), (c) => (/[A-Za-z0-9]/.test(c) ? c.toLowerCase() : '_'))
          .join('')
          .replace(/_+/g, '_')
          .replace(/_$/, '');
      const define: DefineInfo = {
        block: b,
        name: allocName(base === 'my_' ? 'my_block' : base),
        params: argsOf(parts).map((part) => ({
          part,
          cpp: allocName(part.name + '_arg'),
          type: part.kind === 'b' ? 'bool' : 'double'
        }))
      };
      defineByCode.set(proccodeOf(parts), define);
      defineByBlockId.set(b.id, define);
    }
    /* type inference over the blocks that will really be generated, until nothing changes */
    const reachable: B[] = [];
    for (const b of tops) {
      const kind = HAT_KINDS[b.type];
      if (b.type === 'my_define' || kind === 'start' || kind === 'forever' || kind === 'every')
        reachable.push(...b.getDescendants(false));
    }
    const TEXT_CONTEXT = new Set(['tx_join', 'tx_len', 'tx_sub', 'tx_char', 'tx_compare', 'sr_line', 'sr_str']);
    for (let round = 0; round < 10; round++) {
      let changed = false;
      const mark = (info: { type: ValType }) => {
        if (info.type !== 'String') {
          info.type = 'String';
          changed = true;
        }
      };
      for (const b of reachable) {
        if (b.type === 'variables_set' && exprType(inputBlock(b, 'VALUE')) === 'String') mark(varOf(b, 'VAR'));
        else if (b.type === 'lp_foreach' && varOf(b, 'L', true).type === 'String') mark(varOf(b, 'VAR'));
        else if (
          (b.type === 'ls_add' || b.type === 'ls_insert' || b.type === 'ls_replace') &&
          exprType(inputBlock(b, 'T')) === 'String'
        )
          mark(varOf(b, 'L', true));
        else if (b.type === 'my_call') {
          const define = defineByCode.get(proccodeOf(partsOf(b)));
          argsOf(partsOf(b)).forEach((part, i) => {
            const param = define?.params[i];
            if (param && part.kind === 's' && exprType(inputBlock(b, part.id)) === 'String') mark(param);
          });
        } else if (b.type === 'my_arg' && TEXT_CONTEXT.has(b.getParent()?.type ?? '')) {
          const param = paramOf(b);
          if (param && param.part.kind === 's') mark(param);
        }
      }
      if (!changed) break;
    }
    /* generate the bodies; the collectors (pins, servos, serial, helpers) fill up along the way */
    for (const b of tops) {
      if (b.type === 'my_define') {
        const define = defineByBlockId.get(b.id) as DefineInfo;
        currentDefine = define;
        const next = b.getNextBlock();
        const inner = next ? String(gen.blockToCode(next)) : '';
        currentDefine = null;
        const params = define.params.map((p) => `${p.type} ${p.cpp}`).join(', ');
        defineBodies.push(`void ${define.name}(${params}) {\n${inner ? gen.prefixLines(inner, gen.INDENT) : ''}}`);
        continue;
      }
      const kind = HAT_KINDS[b.type];
      /* a loose block, or an event this board has no code for: say so instead of dropping it quietly */
      if (kind !== 'start' && kind !== 'forever' && kind !== 'every') {
        unsupported(b);
        continue;
      }
      const body = stmt(b, 'DO');
      if (kind === 'start') startBodies.push(body);
      else if (kind === 'forever') loopBodies.push(body);
      else timers.push({ name: allocName(`every${timers.length}_last`), ms: duration(num(b, 'MS', '500')), body });
    }
  } finally {
    Blockly.Events.enable();
    hw.dispose();
    Object.assign(dynamicOptions, saved);
  }
  /* ---------- assemble the sketch ---------- */
  const out: string[] = [`// EduBlock program for ${target.name} (Arduino C++)`];
  if (target.family !== 'avr')
    out.push('// Pin blocks need an Arduino board (Uno, Nano or Mega) and are skipped here.');
  if (notes.size)
    out.push(
      `// ${t('Some blocks do not run on the real board yet and are skipped: {names}', { names: blockNames([...notes]) })}`
    );
  if (servos.size) out.push('', '#include <Servo.h>');
  const sec = (lines: string[]) => {
    if (lines.length) out.push('', ...lines);
  };
  sec([...servos.values()].map((name) => `Servo ${name};`));
  sec(
    varList.map((info) =>
      info.list
        ? `${info.type} ${info.cpp}[${LIST_CAPACITY}];\nint ${info.lenCpp} = 0;`
        : info.type === 'String'
          ? `String ${info.cpp} = "";`
          : `double ${info.cpp} = 0;`
    )
  );
  sec(timers.map((timer) => `unsigned long ${timer.name} = 0;`));
  sec([...helpers.values()].flatMap((h, i) => (i ? ['', h.code] : [h.code])));
  sec(defineBodies.flatMap((d, i) => (i ? ['', d] : [d])));
  const pinSort = (a: string, c: string) => {
    const rank = (pin: string) => (/^\d+$/.test(pin) ? Number(pin) : 100 + Number(pin.slice(1)));
    return rank(a) - rank(c);
  };
  const setupLines: string[] = [];
  if (serialUsed) setupLines.push('  Serial.begin(9600);');
  for (const pin of [...pinModes.keys()].sort(pinSort)) setupLines.push(`  pinMode(${pin}, ${pinModes.get(pin)});`);
  for (const [pin, name] of [...servos.entries()].sort((a, c) => pinSort(a[0], c[0])))
    setupLines.push(`  ${name}.attach(${pin});`);
  out.push('', 'void setup() {', ...setupLines, ...startBodies.map((s) => s.trimEnd()).filter(Boolean), '}');
  const loopLines: string[] = loopBodies.map((s) => s.trimEnd()).filter(Boolean);
  for (const timer of timers) {
    loopLines.push(
      `  if (millis() - ${timer.name} >= ${timer.ms}) {`,
      `    ${timer.name} = millis();`,
      ...(timer.body ? [gen.prefixLines(timer.body, gen.INDENT).trimEnd()] : []),
      '  }'
    );
  }
  out.push('', 'void loop() {', ...loopLines, '}');
  return { code: out.join('\n') + '\n', unsupported: [...notes] };
}
