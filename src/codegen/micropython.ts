/* The "micropython" target generator: blocks -> MicroPython for a real board. This file holds the shared program
   assembly and the Web Serial targets (ESP32 family, ESP8266/D1 mini, Pico/Pico W; docs/adr/0010 and
   docs/adr/0013); the micro:bit target lives in micropython-microbit.ts and installs its handlers over these
   for one run.
   It is built on Blockly's pythonGenerator: the standard blocks (if, compare, and/or, numbers, text, repeat) use its
   own code; EduBlock's blocks get MicroPython code here. Pins become objects set up once at the top of
   the program (machine.Pin, ADC, PWM), so the code reads the way students see it in MicroPython lessons.
   Pin names resolve through the board's pin metadata (R4.4): D1 on an ESP8266 is GPIO5, GP26 on a Pico is
   Pin(26), A0 is the ESP8266 ADC. A pin the board does not have, or cannot do the job, becomes a stand-in
   with a note instead of wrong code.
   Like the browser runtime, the program is made ONLY by this generator, never from text inside a project. */
import * as Blockly from 'blockly/core';
import { pythonGenerator as gen, Order } from 'blockly/python';
import { HAT_KINDS, ROWS, dynamicOptions, withLegacyPinOptions } from '../blocks/catalog';
import { argsOf, partsOf, proccodeOf } from '../blocks/myblocks';
import {
  DHT,
  DRIVER_NAMES,
  LCD_SETUP,
  MOTOR_SETUP,
  NEOPIXEL,
  NEOPIXEL_SETUP,
  OLED_SETUP,
  lcd,
  motors,
  oled,
  type Bus
} from './micropython-drivers';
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
/* which chip family the target is: the MicroPython pin APIs differ between them */
const isEsp8266 = () => target.id === 'esp8266' || target.id === 'd1mini';
const isRp2 = () => target.family === 'rp2';
/** the pad a pin name means on the target board, when it is exposed and can do one of the jobs */
const resolvePin = (name: string, jobs: readonly PinRole[]): PinProfile | undefined => {
  const p = pinProfileOf(target, name);
  return p && p.exposed && jobs.some((j) => p.roles.includes(j)) ? p : undefined;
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
  machine.add('ADC');
  if (isEsp8266()) {
    /* the ESP8266 has one ADC channel, read as ADC(0); there is no atten() on this chip */
    return use('adc0', 'adc0 = ADC(0)');
  }
  machine.add('Pin');
  if (isRp2()) return use(`adc${n}`, `adc${n} = ADC(Pin(${n}))`);
  /* 11 dB attenuation: the pin reads the whole 0–3.3 V range as 0–4095 */
  return use(`adc${n}`, `adc${n} = ADC(Pin(${n}))\nadc${n}.atten(ADC.ATTN_11DB)`);
};
/** an analog reading in the block's range: 0–1023 on ESP8266/Pico, 0–4095 on the ESP32 family */
const adcRead = (n: number) => (isRp2() ? `${adc(n)}.read_u16() // 64` : `${adc(n)}.read()`);
/** an analog reading as volts at the pad */
const adcVolts = (n: number) =>
  isEsp8266()
    ? `round(${adc(n)}.read() * 3.2 / 1023, 2)` /* the board divider makes A0 full scale about 3.2 V */
    : isRp2()
      ? `round(${adc(n)}.read_u16() * 3.3 / 65535, 2)`
      : `round(${adc(n)}.read() * 3.3 / 4095, 2)`;
const pwm = (n: number) => {
  machine.add('Pin');
  machine.add('PWM');
  return use(`pwm${n}`, `pwm${n} = PWM(Pin(${n}), freq=1000)`);
};
/** set a PWM duty from the block's 0–1023 value: duty() on ESP chips, duty_u16() on the RP2040 */
const pwmDuty = (n: number, code: string) => {
  if (!isRp2()) return `${pwm(n)}.duty(${clamp(code, 0, 1023)})`;
  const duty = NUM.test(code)
    ? String(Math.round((Math.max(0, Math.min(1023, Number(code))) * 65535) / 1023))
    : `max(0, min(65535, int((${code}) * 65535 / 1023)))`;
  return `${pwm(n)}.duty_u16(${duty})`;
};
const servo = (n: number) => {
  machine.add('Pin');
  machine.add('PWM');
  helpers.set(
    'servo_angle',
    isRp2()
      ? [
          'def servo_angle(servo, angle):',
          '    # 0° = 0.5 ms, 180° = 2.5 ms of every 20 ms (50 Hz)',
          '    angle = max(0, min(180, angle))',
          '    servo.duty_u16(int(1638 + angle * 6554 / 180))'
        ].join('\n')
      : [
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
type PinGen = (b: B, g: Gen, n: number, p: PinProfile) => string | [string, number];
/** a block with a pin field: the pin must exist on the target board and be able to do the job,
    otherwise the block gets the stand-in (a pin from another board's project is never guessed) */
const withPin =
  (jobs: readonly PinRole[], fn: PinGen) =>
  (b: B, g: Gen): string | [string, number] => {
    const p = resolvePin(f(b, 'P'), jobs);
    if (!p) return standIn(b);
    /* the ESP8266 A0 pad has no GPIO number: its ADC is channel 0 */
    const n = p.gpio ?? (isEsp8266() && jobs.includes('analog-in') ? 0 : NaN);
    return Number.isFinite(n) ? fn(b, g, n, p) : standIn(b);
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
gen.forBlock['dv_temp'] = (b: B) => {
  if (!target.caps.includes('temp')) return standIn(b);
  if (isRp2()) {
    /* the RP2040 temperature sensor is ADC channel 4 (the Pico datasheet formula) */
    machine.add('ADC');
    const sensor = use('temp_adc', 'temp_adc = ADC(4)');
    return [`round(27 - (${sensor}.read_u16() * 3.3 / 65535 - 0.706) / 0.001721)`, Order.FUNCTION_CALL];
  }
  modules.add('esp32');
  /* the first ESP32 reports °F; the newer chips report °C */
  return target.id === 'esp32'
    ? ['round((esp32.raw_temperature() - 32) / 1.8)', Order.FUNCTION_CALL]
    : ['esp32.mcu_temperature()', Order.FUNCTION_CALL];
};

/* ---------- pins ---------- */
gen.forBlock['bd_level'] = (b: B) => [f(b, 'L') === '0' ? '0' : '1', Order.ATOMIC];
gen.forBlock['pn_led'] = (b: B) => {
  const on = f(b, 'S') === '1';
  const value = target.ledActiveLow ? (on ? 0 : 1) : on ? 1 : 0;
  if (target.id === 'picow') {
    /* on the Pico W the LED hangs on the wireless chip: Pin('LED'), never GP25 */
    machine.add('Pin');
    return `${use('pin_led', "pin_led = Pin('LED', Pin.OUT)")}.value(${value})\n`;
  }
  const p = target.ledPin ? pinProfileOf(target, target.ledPin) : undefined;
  if (!p || p.gpio === undefined) return (unsupported(b), 'pass  # pn_led\n');
  return `${outPin(p.gpio)}.value(${value})\n`;
};
gen.forBlock['pn_dwrite'] = withPin(['digital-out'], (b, g, n) => `${outPin(n)}.value(${v(b, g, 'V', '0')})\n`);
gen.forBlock['bd_toggle'] = withPin(['digital-out'], (_b, _g, n) => `${outPin(n)}.value(not ${outPin(n)}.value())\n`);
gen.forBlock['pn_dread'] = withPin(['digital-in'], (_b, _g, n) => [`${inPin(n)}.value()`, Order.FUNCTION_CALL]);
gen.forBlock['bd_pull'] = withPin(['digital-in'], (b, _g, n, p) => {
  const want = f(b, 'U');
  /* a pull resistor the chip does not have on this pin (D0 has no pull-up) is a stand-in, not wrong code */
  if ((want === 'up' && !p.pullUp) || (want === 'down' && !p.pullDown)) return standIn(b);
  const pull = { up: 'PULL_UP', down: 'PULL_DOWN' }[want] ?? '';
  machine.add('Pin');
  setup.delete(`pin_in${n}`);
  return `pin_in${n} = Pin(${n}, Pin.IN${pull ? ', Pin.' + pull : ''})\n`;
});
gen.forBlock['bd_button'] = withPin(['digital-in'], (b, _g, n, p) =>
  p.pullUp ? [`${button(n)}.value() == 0`, Order.RELATIONAL] : standIn(b)
);
gen.forBlock['pn_aread'] = withPin(['analog-in'], (_b, _g, n) => [adcRead(n), Order.FUNCTION_CALL]);
gen.forBlock['ad_volts'] = withPin(['analog-in'], (_b, _g, n) => [adcVolts(n), Order.FUNCTION_CALL]);
gen.forBlock['pw_write'] = withPin(['pwm'], (b, g, n) => `${pwmDuty(n, v(b, g, 'V', '0'))}\n`);
gen.forBlock['pn_awrite'] = gen.forBlock['pw_write'];
gen.forBlock['pw_freq'] = withPin(['pwm'], (b, g, n) => {
  /* the ESP8266 PWM clock only goes to 1000 Hz; asking for more is an error on the board */
  const hz = isEsp8266() ? clamp(v(b, g, 'F', '1000'), 1, 1000) : int(v(b, g, 'F', '1000'));
  return `${pwm(n)}.freq(${hz})\n`;
});
const servoWrite = withPin(['pwm'], (b, g, n) => `servo_angle(${servo(n)}, ${v(b, g, 'V', '90')})\n`);
gen.forBlock['pw_servo'] = servoWrite;
gen.forBlock['pn_servo'] = servoWrite;
gen.forBlock['pw_tone'] = withPin(['pwm'], (b, g, n) => {
  machine.add('Pin');
  machine.add('PWM');
  modules.add('time');
  helpers.set(
    'play_tone',
    isRp2()
      ? [
          'def play_tone(pin, hz, ms):',
          '    buzzer = PWM(Pin(pin), freq=max(1, int(hz)), duty_u16=32768)',
          '    time.sleep(ms / 1000)',
          '    buzzer.deinit()'
        ].join('\n')
      : isEsp8266()
        ? [
            'def play_tone(pin, hz, ms):',
            '    buzzer = PWM(Pin(pin), freq=max(1, min(1000, int(hz))), duty=512)',
            '    time.sleep(ms / 1000)',
            '    buzzer.deinit()'
          ].join('\n')
        : [
            'def play_tone(pin, hz, ms):',
            '    buzzer = PWM(Pin(pin), freq=max(1, int(hz)), duty=512)',
            '    time.sleep(ms / 1000)',
            '    buzzer.deinit()'
          ].join('\n')
  );
  return `play_tone(${n}, ${v(b, g, 'F', '440')}, ${v(b, g, 'MS', '500')})\n`;
});
const touchRead = (expr: (n: number) => [string, number]) =>
  withPin(['touch'], (b, _g, n) => (target.caps.includes('touch') ? expr(n) : standIn(b)));
gen.forBlock['tc_read'] = touchRead((n) => [`${touch(n)}.read()`, Order.FUNCTION_CALL]);
gen.forBlock['tc_is'] = touchRead((n) => [`${touch(n)}.read() < 200`, Order.RELATIONAL]);

/* ---------- WiFi (the student's own network, from their own board) ---------- */
const wlan = () => {
  modules.add('network');
  return use('wlan', 'wlan = network.WLAN(network.STA_IF)');
};
/* a board without WiFi (the Pico without W) has no network module: stand-in, not wrong code */
const wifi = (fn: (b: B, g: Gen) => string | [string, number]) => (b: B, g: Gen) =>
  target.caps.includes('wifi') ? fn(b, g) : standIn(b);
gen.forBlock['wf_connect'] = wifi((b, g) => {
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
});
gen.forBlock['wf_ok'] = wifi(() => [`${wlan()}.isconnected()`, Order.FUNCTION_CALL]);
gen.forBlock['wf_ip'] = wifi(() => [`${wlan()}.ifconfig()[0]`, Order.MEMBER]);
gen.forBlock['wf_off'] = wifi(() => `${wlan()}.disconnect()\n`);
gen.forBlock['wf_ap'] = wifi((b, g) => {
  modules.add('network');
  const ap = use('hotspot', 'hotspot = network.WLAN(network.AP_IF)');
  return `${ap}.active(True)\n${ap}.config(essid=${v(b, g, 'S', "''")}, password=${v(b, g, 'K', "''")})\n`;
});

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
  'machine,Pin,ADC,PWM,TouchPad,time,random,math,esp32,network,wlan,hotspot,start_ms,servo_angle,play_tone,wifi_connect,inputs,now,sonar_cm,time_pulse_us,SoftI2C,I2C,' +
    DRIVER_NAMES
);
/* The handlers above are the ESP target. The micro:bit target (micropython-microbit.ts) installs its own over
   them for one run; this snapshot puts the ESP handlers back, so the targets never leak into each other.
   The reserved words work the same way: the micro:bit names (display, sleep, pin0, ...) are only reserved
   for a micro:bit run, so a student's variable keeps its name on the ESP32. */
/* ---------- extension: ultrasonic distance sensor (HC-SR04), x_sonar_distance ---------- */
/** Lines of the shared distance helper. With nothing in front the echo never comes back and time_pulse_us gives a
    negative number: that is the sensor's far end (400 cm), never 0, so "if distance < 20" stays false when the way
    is clear (class feedback 2026-12: the LED stayed on because a missing reading counted as 0). The median of three
    readings drops one wild echo; 60 ms between pings (the HC-SR04 datasheet's cycle) so an old echo is not read again. Shared with the micro:bit target, which passes its own pin calls. */
export const sonarHelper = (
  name: string,
  o: { low: string; high: string; arm: string; pulse: string; us: string; ms: string }
) =>
  [
    `def ${name}(trig, echo):`,
    '    # distance in cm, 2-400; no echo (nothing in front) is 400, never 0',
    '    found = []',
    '    for _ in range(3):',
    `        ${o.low}`,
    `        ${o.us}(2)`,
    `        ${o.high}`,
    `        ${o.us}(10)`,
    `        ${o.low}`,
    ...(o.arm ? [`        ${o.arm}`] : []),
    `        t = ${o.pulse}(echo, 1, 30000)`,
    '        found.append(400 if t < 0 else max(2, min(400, round(t / 58))))',
    `        ${o.ms}(60)`,
    '    found.sort()',
    '    return found[1]'
  ].join('\n');
gen.forBlock['x_sonar_distance'] = (b: B) => {
  const trig = resolvePin(f(b, 'A0'), ['digital-out']);
  const echo = resolvePin(f(b, 'A1'), ['digital-in']);
  /* one pin for both jobs needs a pin that switches direction: only the micro:bit target does that */
  if (trig?.gpio === undefined || echo?.gpio === undefined || trig.gpio === echo.gpio) return standIn(b);
  machine.add('time_pulse_us');
  modules.add('time');
  helpers.set(
    'sonar_cm',
    sonarHelper('sonar_cm', {
      low: 'trig.value(0)',
      high: 'trig.value(1)',
      arm: '',
      pulse: 'time_pulse_us',
      us: 'time.sleep_us',
      ms: 'time.sleep_ms'
    })
  );
  return [`sonar_cm(${outPin(trig.gpio)}, ${inPin(echo.gpio)})`, Order.FUNCTION_CALL];
};

/* ---------- web, MQTT and Bluetooth (the simulator's messages and limits, src/runtime/engine.ts) ---------- */
/** what the board prints when a step is missing or fails: the next step, in the student's language */
const say = {
  get wifi() {
    return JSON.stringify(t('Connect to WiFi first'));
  },
  get web() {
    return JSON.stringify(t('The website did not answer. Check the address and the WiFi.'));
  },
  get noMqtt() {
    return JSON.stringify(t('This board has no MQTT yet. Install MicroPython again from EduBlock.'));
  },
  get mqttOk() {
    return JSON.stringify(t('MQTT is connected'));
  },
  get mqttFail() {
    return JSON.stringify(t('MQTT did not connect. Check the broker address with your teacher.'));
  },
  get mqtt() {
    return JSON.stringify(t('Connect to MQTT first'));
  },
  get mqttLost() {
    return JSON.stringify(t('The MQTT message did not go out. Check the WiFi.'));
  },
  get ble() {
    return JSON.stringify(t('Start Bluetooth first'));
  }
};
const L = (...l: string[]) => l.join('\n');
gen.forBlock['ht_get'] = wifi((b, g) => [`web('GET', ${v(b, g, 'U', "''")}, None)`, Order.FUNCTION_CALL]);
gen.forBlock['ht_post'] = wifi((b, g) => `web('POST', ${v(b, g, 'U', "''")}, ${v(b, g, 'D', "''")})\n`);
const webHelper = () => {
  const w = wlan();
  modules.add('socket');
  modules.add('ssl');
  helpers.set(
    'web',
    L(
      'def web(method, url, data):',
      '    # a small web client (http:// and https://): the reply as text, at most 2000 letters; "" when it fails',
      `    if not ${w}.isconnected():`,
      `        print(${say.wifi})`,
      "        return ''",
      '    try:',
      "        scheme, _, rest = str(url).partition('://')",
      "        host, _, path = rest.partition('/')",
      "        port = 443 if scheme == 'https' else 80",
      "        if ':' in host:",
      "            host, port = host.split(':', 1)[0], int(host.split(':', 1)[1])",
      '        s = socket.socket()',
      '        s.settimeout(5)',
      '        s.connect(socket.getaddrinfo(host, port)[0][-1])',
      "        if scheme == 'https':",
      '            s = ssl.wrap_socket(s, server_hostname=host)',
      "        body = str(data).encode() if data is not None else b''",
      "        head = '%s /%s HTTP/1.0\\r\\nHost: %s\\r\\nUser-Agent: EduBlock\\r\\n' % (method, path, host)",
      '        if data is not None:',
      "            head += 'Content-Type: text/plain\\r\\nContent-Length: %d\\r\\n' % len(body)",
      "        s.write(head.encode() + b'\\r\\n' + body)",
      "        reply = b''",
      '        while len(reply) < 6000:',
      '            part = s.read(512)',
      '            if not part:',
      '                break',
      '            reply += part',
      '        s.close()',
      "        text = reply.split(b'\\r\\n\\r\\n', 1)[-1]",
      '        try:',
      '            return text.decode()[:2000]',
      '        except UnicodeError:',
      "            return ''",
      '    except Exception:',
      `        print(${say.web})`,
      "        return ''"
    )
  );
};
for (const type of ['ht_get', 'ht_post']) {
  const inner = gen.forBlock[type];
  gen.forBlock[type] = (b: B, g: Gen) => {
    if (target.caps.includes('wifi')) webHelper();
    return inner?.call(gen, b, g) ?? standIn(b);
  };
}
/* MQTT: umqtt.simple from the board's MicroPython; one check for new messages per round of the loop */
const mqttReady = () => {
  const w = wlan();
  modules.add('machine');
  modules.add('ubinascii');
  use('_mq', "_mq = None\n_mq_msg = ''\n_mq_topic = ''\n_mq_new = False\n_mq_got = False");
  helpers.set(
    '_mq_connect',
    L(
      'def _mq_seen(topic, msg):',
      '    global _mq_msg, _mq_topic, _mq_new',
      '    _mq_topic, _mq_msg, _mq_new = topic.decode(), msg.decode(), True',
      '',
      'def _mq_connect(host, port):',
      '    global _mq',
      `    if not ${w}.isconnected():`,
      `        print(${say.wifi})`,
      '        return',
      '    try:',
      '        from umqtt.simple import MQTTClient',
      '    except ImportError:',
      `        print(${say.noMqtt})`,
      '        return',
      '    try:',
      "        _mq = MQTTClient(b'edublock-' + ubinascii.hexlify(machine.unique_id()), str(host), port=int(port), keepalive=60)",
      '        _mq.set_callback(_mq_seen)',
      '        _mq.connect()',
      `        print(${say.mqttOk})`,
      '    except Exception:',
      '        _mq = None',
      `        print(${say.mqttFail})`,
      '',
      'def _mq_send(msg, topic):',
      '    if _mq is None:',
      `        print(${say.mqtt})`,
      '        return',
      '    try:',
      '        _mq.publish(str(topic)[:80], str(msg)[:200])',
      '    except Exception:',
      `        print(${say.mqttLost})`,
      '',
      'def _mq_listen(topic):',
      '    if _mq is None:',
      `        print(${say.mqtt})`,
      '        return',
      '    try:',
      '        _mq.subscribe(str(topic)[:80])',
      '    except Exception:',
      `        print(${say.mqttLost})`,
      '',
      'def _mq_poll():',
      '    # one look for a new message; True when one came',
      '    global _mq_new',
      '    if _mq is not None:',
      '        try:',
      '            _mq.check_msg()',
      '        except Exception:',
      '            pass',
      '    got, _mq_new = _mq_new, False',
      '    return got'
    )
  );
};
const mqtt = (fn: (b: B, g: Gen) => string | [string, number]) => wifi((b, g) => (mqttReady(), fn(b, g)));
gen.forBlock['mq_connect'] = mqtt((b, g) => `_mq_connect(${v(b, g, 'H', "''")}, ${v(b, g, 'P', '1883')})\n`);
gen.forBlock['mq_pub'] = mqtt((b, g) => `_mq_send(${v(b, g, 'M', "''")}, ${v(b, g, 'T', "''")})\n`);
gen.forBlock['mq_sub'] = mqtt((b, g) => `_mq_listen(${v(b, g, 'T', "''")})\n`);
gen.forBlock['mq_msg'] = mqtt(() => ['_mq_msg', Order.ATOMIC]);
gen.forBlock['mq_topic'] = mqtt(() => ['_mq_topic', Order.ATOMIC]);
/* Bluetooth Low Energy: the usual "UART" service (Nordic UART UUIDs), so a phone's Bluetooth terminal app can
   talk to the board; the name is advertised, a lost connection advertises again */
const NUS = '6E40000%s-B5A3-F393-E0A9-E50E24DCCA9E';
const bleReady = () => {
  modules.add('bluetooth');
  use('_bt', "_bt = None\n_bt_conn = None\n_bt_name = 'EduBlock'\n_bt_msg = ''\n_bt_new = False\n_bt_got = False");
  helpers.set(
    '_bt_start',
    L(
      'def _bt_irq(event, data):',
      '    global _bt_conn, _bt_msg, _bt_new',
      '    if event == 1:  # a phone connected',
      '        _bt_conn = data[0]',
      '    elif event == 2:  # it went away: be findable again',
      '        _bt_conn = None',
      '        _bt_advertise()',
      '    elif event == 3 and data[1] == _bt_rx:  # it wrote text',
      '        try:',
      '            _bt_msg = _bt.gatts_read(_bt_rx).decode().strip()',
      '            _bt_new = True',
      '        except UnicodeError:',
      '            pass',
      '',
      'def _bt_advertise():',
      '    name = _bt_name.encode()',
      '    _bt.gap_advertise(100000, bytes([2, 1, 6, len(name) + 1, 9]) + name)',
      '',
      'def _bt_start(name):',
      '    global _bt, _bt_tx, _bt_rx, _bt_name',
      "    _bt_name = str(name)[:20] or 'EduBlock'",
      '    if _bt is None:',
      '        _bt = bluetooth.BLE()',
      '        _bt.active(True)',
      '        _bt.irq(_bt_irq)',
      `        uart = bluetooth.UUID('${NUS.replace('%s', '1')}')`,
      `        tx = (bluetooth.UUID('${NUS.replace('%s', '3')}'), bluetooth.FLAG_READ + bluetooth.FLAG_NOTIFY)`,
      `        rx = (bluetooth.UUID('${NUS.replace('%s', '2')}'), bluetooth.FLAG_WRITE + bluetooth.FLAG_WRITE_NO_RESPONSE)`,
      '        handles = _bt.gatts_register_services(((uart, (tx, rx)),))',
      '        _bt_tx = handles[0][0]',
      '        _bt_rx = handles[0][1]',
      '        _bt.gatts_set_buffer(_bt_rx, 100)',
      '    _bt_advertise()',
      '',
      'def _bt_send(text):',
      '    if _bt is None:',
      `        print(${say.ble})`,
      '    elif _bt_conn is not None:',
      '        try:',
      '            _bt.gatts_notify(_bt_conn, _bt_tx, str(text).encode()[:100])',
      '        except OSError:',
      '            pass'
    )
  );
};
const ble = (fn: (b: B, g: Gen) => string | [string, number]) => (b: B, g: Gen) =>
  target.caps.includes('ble') ? (bleReady(), fn(b, g)) : standIn(b);
gen.forBlock['bt_start'] = ble((b, g) => `_bt_start(${v(b, g, 'N', "'EduBlock'")})\n`);
gen.forBlock['bt_send'] = ble((b, g) => `_bt_send(${v(b, g, 'T', "''")})\n`);
gen.forBlock['bt_ok'] = ble(() => ['_bt_conn is not None', Order.RELATIONAL]);
gen.forBlock['bt_msg'] = ble(() => ['_bt_msg', Order.ATOMIC]);

/* ---------- the other built-in extensions (micropython-drivers.ts) ---------- */
/** the board's I2C bus on its own SDA/SCL pins (pin metadata, R4.4) */
const i2cBus = (): string | null => {
  const pinOf = (role: PinChoiceRole) =>
    pinsWithRole(target, role)
      .map((name) => pinProfileOf(target, name)?.gpio)
      .find((g) => g !== undefined);
  const sda = pinOf('i2c-sda');
  const scl = pinOf('i2c-scl');
  if (sda === undefined || scl === undefined) return null;
  machine.add('Pin');
  if (isRp2()) {
    machine.add('I2C');
    return use('_i2c', `_i2c = I2C(0, scl=Pin(${scl}), sda=Pin(${sda}))`);
  }
  machine.add('SoftI2C');
  return use('_i2c', `_i2c = SoftI2C(scl=Pin(${scl}), sda=Pin(${sda}))`);
};
const espBus: Bus = {
  write: (addr, data) => `_i2c.writeto(${addr}, ${data})`,
  sleepMs: (ms) => `time.sleep_ms(${ms})`,
  say: (text) => `print(${text})`
};
const addHelpers = (list: [string, string][]) => {
  for (const [name, text] of list) if (!helpers.has(name)) helpers.set(name, text);
};
const colorTuple = (hex: string): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1] ?? '0', 16) : 0;
  return `(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const neopixelReady = () => {
  modules.add('neopixel');
  use(...NEOPIXEL_SETUP);
  addHelpers(NEOPIXEL);
};
gen.forBlock['x_neopixel_init'] = (b: B, g: Gen) => {
  const p = resolvePin(f(b, 'A0'), ['digital-out']);
  if (p?.gpio === undefined) return standIn(b);
  machine.add('Pin');
  neopixelReady();
  return `_np_start(Pin(${p.gpio}), ${v(b, g, 'A1', '8')})\n`;
};
gen.forBlock['x_neopixel_pixel'] = (b: B, g: Gen) => (
  neopixelReady(),
  `_np_pixel(${v(b, g, 'A0', '0')}, ${colorTuple(f(b, 'A1'))})\n`
);
gen.forBlock['x_neopixel_fill'] = (b: B) => (neopixelReady(), `_np_fill(${colorTuple(f(b, 'A0'))})\n`);
gen.forBlock['x_neopixel_clear'] = () => (neopixelReady(), '_np_fill((0, 0, 0))\n');
gen.forBlock['x_servo_angle'] = (b: B, g: Gen) => {
  const p = resolvePin(f(b, 'A0'), ['pwm']);
  return p?.gpio === undefined ? standIn(b) : `servo_angle(${servo(p.gpio)}, ${v(b, g, 'A1', '90')})\n`;
};
gen.forBlock['x_servo_stop'] = (b: B) => {
  const p = resolvePin(f(b, 'A0'), ['pwm']);
  if (p?.gpio === undefined) return standIn(b);
  /* no pulses: the servo goes limp */
  return `${servo(p.gpio)}.${isRp2() ? 'duty_u16' : 'duty'}(0)\n`;
};
const dhtRead = (what: string) => (b: B) => {
  const p = resolvePin(f(b, 'A0'), ['digital-in']);
  if (p?.gpio === undefined) return standIn(b);
  machine.add('Pin');
  modules.add('dht');
  modules.add('time');
  use('_dht', '_dht = {}');
  addHelpers([DHT]);
  return [`_dht_read(${p.gpio}, '${what}')`, Order.FUNCTION_CALL] as [string, number];
};
gen.forBlock['x_dht_temp'] = dhtRead('t');
gen.forBlock['x_dht_hum'] = dhtRead('h');
const lcdReady = (b: B, code: () => string) => {
  if (!i2cBus()) return standIn(b);
  modules.add('time');
  use(...LCD_SETUP);
  addHelpers(lcd(espBus));
  return code();
};
gen.forBlock['x_lcd_show'] = (b: B, g: Gen) =>
  lcdReady(b, () => `_lcd_show(${v(b, g, 'A0', "''")}, ${v(b, g, 'A1', '1')})\n`);
gen.forBlock['x_lcd_clear'] = (b: B) => lcdReady(b, () => '_lcd_clear()\n');
const oledReady = (b: B, code: () => string) => {
  if (!i2cBus()) return standIn(b);
  modules.add('framebuf');
  use(...OLED_SETUP);
  addHelpers(oled(espBus));
  return code();
};
gen.forBlock['x_oled_text'] = (b: B, g: Gen) =>
  oledReady(b, () => `_oled_text(${v(b, g, 'A0', "''")}, ${v(b, g, 'A1', '0')}, ${v(b, g, 'A2', '0')})\n`);
gen.forBlock['x_oled_clear'] = (b: B) => oledReady(b, () => '_oled_clear()\n');

/* robot motors on a two-pin driver */
const motorReady = () => {
  use(...MOTOR_SETUP);
  addHelpers(motors((p, d) => (isRp2() ? `${p}.duty_u16((${d}) * 64)` : `${p}.duty(${d})`), espBus.say));
};
gen.forBlock['x_motor_pins'] = (b: B) => {
  const pins = [0, 1, 2, 3].map((i) => resolvePin(f(b, `A${i}`), ['pwm'])?.gpio);
  if (pins.some((g) => g === undefined) || new Set(pins).size < 4) return standIn(b);
  machine.add('Pin');
  machine.add('PWM');
  motorReady();
  return `_motor_start(${pins.map((g) => `PWM(Pin(${g}), freq=1000)`).join(', ')})\n`;
};
const SIDES: Record<string, number[]> = { left: [0], right: [1], both: [0, 1] };
gen.forBlock['x_motor_run'] = (b: B, g: Gen) => {
  motorReady();
  const s = v(b, g, 'A1', '50');
  return (SIDES[f(b, 'A0')] ?? [0, 1]).map((i) => `_motor(${i}, ${s})\n`).join('');
};
gen.forBlock['x_motor_stop'] = () => (motorReady(), '_motor(0, 0)\n_motor(1, 0)\n');

const espHandlers = { ...gen.forBlock };
const espReserved = (gen as unknown as { RESERVED_WORDS_: string }).RESERVED_WORDS_;
const ESP_HATS: ReadonlySet<string> = new Set(['start', 'forever', 'every', 'touch', 'mqtt', 'ble']);

export interface MicroPython {
  /** the program, ready to send to the board */
  code: string;
  /** block types that can't run on the real board yet */
  unsupported: string[];
  /** the pieces the program was put together from (the code view reads code back with them) */
  parts: ProgramParts;
}
/** the sections of a generated program, before they are put together */
export interface ProgramParts {
  /** objects set up once at the top, by name (a name can hold more than one line) */
  setup: [string, string][];
  /** helper functions, by name */
  helpers: [string, string][];
  /** the "on start" code of each on start block */
  start: string[];
  /** one entry of the main loop per forever/event block (indented one level) */
  loop: string[];
  /** state kept between rounds of the main loop, by name */
  loopState: [string, string][];
  /** lines at the top of every round, before the loop entries (indented one level) */
  round: string[];
}
type Handler = (b: B, g: Gen) => string | [string, number] | null;

/** the dropdown lists of a board while code is made for it. The general pin list also carries every other
    board's pin names: loading widens the dropdowns to the union (withLegacyPinOptions), so a pin from another
    board's project (GPIO2 on a micro:bit, P0 on an ESP32) survives loading and is then reported as
    unsupported, instead of being silently rewritten to this board's first pin. */
export function boardOptions(target: BoardProfile): typeof dynamicOptions {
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
  return {
    pins: () => [...pinsOf(target), ...otherPins],
    analogPins: () => [...analogPinsOf(target)],
    touchPins: () => [...touchPinsOf(target)],
    outPins: () => [...outPinsOf(target)],
    buttonPins: () => [...buttonPinsOf(target)],
    inputPins: () => [...digitalInPinsOf(target)],
    pullPins: () => [...pullPinsOf(target)],
    pwmPins: () => [...pwmPinsOf(target)],
    pinRole: (role: string) => [...pinsWithRole(target, role as PinChoiceRole)]
  };
}
/** every name the generated program uses itself, on any board (never a student's variable) */
export const PROGRAM_NAMES: ReadonlySet<string> = new Set(
  [espReserved, MICROBIT_RESERVED].join(',').split(',').filter(Boolean)
);

/** Turn a project's blocks (the saved workspace JSON) into a MicroPython program for the board. */
export function toMicroPython(
  blocks: object | null,
  boardId: string,
  /** extra handlers for this run only (the code view's probe blocks, src/codetext/pytemplates.ts) */
  extra: Readonly<Record<string, Handler>> = {}
): MicroPython {
  target = boardById(boardId);
  const isMicrobit = target.family === 'microbit';
  for (const s of [machine, modules, notes]) s.clear();
  for (const m of [setup, helpers, loopState]) m.clear();
  /** lines at the top of every round, before the loop entries (new MQTT and Bluetooth messages) */
  const round: string[] = [];
  /* the pin lists of the board, so the project's pin names load as they were saved. The general list also
     carries every other board's pin names: loading widens the dropdowns to the union (withLegacyPinOptions),
     so a pin from another board's project (GPIO2 on a micro:bit, P0 on an ESP32) survives loading and is then
     reported as unsupported, instead of being silently rewritten to this board's first pin. */
  const saved = { ...dynamicOptions };
  Object.assign(dynamicOptions, boardOptions(target));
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
          { gen, v, f, clamp, int, standIn, unsupported, use, helpers, modules, loopState, sonarHelper },
          hw.getTopBlocks(true)
        )
      : null;
    Object.assign(gen.forBlock, extra);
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
    let hasMqttHat = false;
    let hasBleHat = false;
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
        const profile = target.caps.includes('touch') ? resolvePin(String(b.getFieldValue('P')), ['touch']) : undefined;
        if (!profile || profile.gpio === undefined) {
          unsupported(b);
          continue;
        }
        const pad = touch(profile.gpio);
        const was = `${pad}_was`;
        loopState.set(was, `${was} = False`);
        loop.push(
          `${gen.INDENT}now = ${pad}.read() < 200\n` +
            `${gen.INDENT}if now and not ${was}:\n` +
            gen.prefixLines(code || gen.INDENT + 'pass\n', gen.INDENT) +
            `${gen.INDENT}${was} = now\n`
        );
      } else if (kind === 'mqtt' && target.caps.includes('wifi')) {
        mqttReady();
        hasMqttHat = true;
        loop.push(`${gen.INDENT}if _mq_got:\n` + gen.prefixLines(code || gen.INDENT + 'pass\n', gen.INDENT));
      } else if (kind === 'ble' && target.caps.includes('ble')) {
        bleReady();
        hasBleHat = true;
        loop.push(`${gen.INDENT}if _bt_got:\n` + gen.prefixLines(code || gen.INDENT + 'pass\n', gen.INDENT));
      } else unsupported(b);
    }
    /* new MQTT and Bluetooth messages are taken once at the start of every round, for every event block */
    if (hasMqttHat) round.push(`${gen.INDENT}_mq_got = _mq_poll()\n`);
    if (hasBleHat) round.push(`${gen.INDENT}_bt_got, _bt_new = _bt_new, False\n`);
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
    loop.unshift(...round);
    sec([
      ...loopState.values(),
      `# ${t('forever')}`,
      'while True:',
      ...loop.map((s) => s.trimEnd()),
      /* one round every 20 ms, as in the simulator; sleep() takes milliseconds on the micro:bit */
      isMicrobit ? `${gen.INDENT}sleep(20)` : `${gen.INDENT}time.sleep(0.02)`
    ]);
  }
  return {
    code: fixImports(out).join('\n') + '\n',
    unsupported: [...notes],
    parts: {
      setup: [...setup.entries()],
      helpers: [...helpers.entries()],
      start: start.slice(),
      loop: loop.filter((l) => !round.includes(l)),
      round: round.slice(),
      loopState: [...loopState.entries()]
    }
  };
}

/** the words of blocks, as the student sees them (e.g. "web get …") */
/** the words on a block that is not in the table (event blocks, My Blocks): its labels, "…" for each choice or
 *  input, so a note never shows an internal name such as mq_onmsg */
function blockText(type: string): string {
  if (!Blockly.Blocks[type]) return type;
  const ws = new Blockly.Workspace();
  try {
    const b = ws.newBlock(type);
    const words: string[] = [];
    for (const input of b.inputList) {
      if (input.type === Blockly.inputs.inputTypes.STATEMENT) break;
      for (const f of input.fieldRow) words.push(f instanceof Blockly.FieldLabel ? f.getText() : '…');
      if (input.type === Blockly.inputs.inputTypes.VALUE) words.push('…');
    }
    return (
      words
        .map((w) => w.trim())
        .filter(Boolean)
        .join(' ') || type
    );
  } catch {
    return type;
  } finally {
    ws.dispose();
  }
}

export const blockNames = (types: readonly string[]): string =>
  types
    .map((type) => {
      const row = ROWS.find((r) => r[0] === type);
      return row ? t(row[1]).replace(/%\d+/g, '…') : blockText(type);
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
