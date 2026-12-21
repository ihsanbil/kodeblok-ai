/* EduBlock block catalog: the block table and the palette categories, per board.
   One table row = definition + runtime call (api.<fn>) + block kind. See AGENTS.md §3 "New blocks".
   The categories, their order, colours and block words follow the pattern of the micro:bit block editor
   students know (owner's decision 2026-12-19, docs/adr/0008-makecode-style-blocks.md). The definitions are our own. */

import { t } from '../i18n';
import { ARROWS } from '../hardware/microbit-data';

export type DropdownOptions = [string, string][];
export interface Arg {
  type: 'input_value' | 'field_dropdown' | 'field_input' | 'field_variable';
  /** field_variable: variable type ('' = plain variable, 'List' = list) */
  variableTypes?: string[];
  defaultType?: string;
  variable?: string;
  name: string;
  check?: string;
  /** default value for the shadow block in the palette */
  d?: string | number;
  /** palette shadow block type for this input (instead of a number/text shadow) */
  shadow?: string;
  /** a fixed list is translated by register.ts; a function translates its own labels */
  options?: DropdownOptions | (() => DropdownOptions);
}
/** [type, message, arguments, category, api function, kind (s=statement, r=reporter, b=boolean), output] */
export type Row = [string, string, Arg[], string, string, 's' | 'r' | 'b', string?];

const N = (name: string, d: number | string): Arg => ({ type: 'input_value', name, check: 'Number', d });
const T = (name: string, d: string): Arg => ({ type: 'input_value', name, d });
const DD = (name: string, o: Arg['options']): Arg => ({ type: 'field_dropdown', name, options: o });
/** list (array) variable picker */
const LV = (name = 'L'): Arg => ({
  type: 'field_variable',
  name,
  variable: 'list',
  variableTypes: ['List'],
  defaultType: 'List'
});

/* ---------- dynamic dropdown options (follow the project's board; filled in by the app) ---------- */
export const dynamicOptions = {
  /** digital pins of the chosen board, e.g. P0 (micro:bit) or GPIO2 (ESP32) */
  pins: (): string[] => ['P0', 'P1', 'P2'],
  /** pins that can read an analog value */
  analogPins: (): string[] => ['P0', 'P1', 'P2'],
  /** pins that sense a finger (ESP32 touch pins) */
  touchPins: (): string[] => ['GPIO4'],
  /** pins a program may switch on and off (ESP32: only the pins that are safe to drive) */
  outPins: (): string[] => ['P0', 'P1', 'P2'],
  /** pins for a push button wired to ground */
  buttonPins: (): string[] => ['P0', 'P1', 'P2'],
  /** pins that can be read digitally */
  inputPins: (): string[] => ['P0', 'P1', 'P2'],
  /** pins with an internal pull resistor */
  pullPins: (): string[] => ['P0', 'P1', 'P2'],
  /** child-safe PWM pins */
  pwmPins: (): string[] => ['P0', 'P1', 'P2'],
  /** pin choices for an extension argument role; absent role means the general list */
  pinRole: (() => ['P0', 'P1', 'P2']) as (role: string) => string[]
};
/**
 * Load saved blocks with every pin the board ever offered, then restore the child-safe lists.
 * Blockly silently replaces a dropdown value that is not in its options, so loading an old project
 * (say digital write on ESP8266 D8) under the narrowed lists would rewrite the student's pin.
 */
export function withLegacyPinOptions<T>(load: () => T): T {
  const wide = [
    ...new Set([
      ...dynamicOptions.pins(),
      ...dynamicOptions.analogPins(),
      ...dynamicOptions.touchPins(),
      ...dynamicOptions.outPins(),
      ...dynamicOptions.buttonPins(),
      ...dynamicOptions.inputPins(),
      ...dynamicOptions.pullPins(),
      ...dynamicOptions.pwmPins()
    ])
  ];
  const saved = { ...dynamicOptions };
  const all = () => [...wide];
  Object.assign(dynamicOptions, {
    pins: all,
    analogPins: all,
    touchPins: all,
    outPins: all,
    buttonPins: all,
    inputPins: all,
    pullPins: all,
    pwmPins: all,
    pinRole: all
  });
  try {
    return load();
  } finally {
    Object.assign(dynamicOptions, saved);
  }
}
const analogOpts = (): DropdownOptions => dynamicOptions.analogPins().map((p) => [p, p]);
export const touchOpts = (): DropdownOptions => dynamicOptions.touchPins().map((p) => [p, p]);
const outOpts = (): DropdownOptions => dynamicOptions.outPins().map((p) => [p, p]);
const buttonOpts = (): DropdownOptions => dynamicOptions.buttonPins().map((p) => [p, p]);
const inputOpts = (): DropdownOptions => dynamicOptions.inputPins().map((p) => [p, p]);
const pullOpts = (): DropdownOptions => dynamicOptions.pullPins().map((p) => [p, p]);
const pwmOpts = (): DropdownOptions => dynamicOptions.pwmPins().map((p) => [p, p]);

/* ---------- music: notes and beats ---------- */
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
/** frequency in Hz of a note: octave 3 = low, 4 = middle, 5 = high */
const noteHz = (octave: number, i: number) => Math.round(440 * Math.pow(2, octave - 4 + (i - 9) / 12));
export const noteOpts = (): DropdownOptions =>
  (
    [
      [3, 'Low {n}'],
      [4, 'Middle {n}'],
      [5, 'High {n}']
    ] as const
  ).flatMap(([o, label]) => NOTE_NAMES.map((n, i): [string, string] => [t(label, { n }), String(noteHz(o, i))]));
/** beats; the value is the number of beats */
export const beatOpts = (): DropdownOptions => [
  ['1', '1'],
  ['1/2', '0.5'],
  ['1/4', '0.25'],
  ['1/8', '0.125'],
  ['1/16', '0.0625'],
  ['2', '2'],
  ['4', '4']
];

const BUTTONS: DropdownOptions = [
  ['A', 'A'],
  ['B', 'B'],
  ['A+B', 'AB']
];
export const GESTURES: DropdownOptions = [
  ['shake', 'shake'],
  ['logo up', 'logo up'],
  ['logo down', 'logo down'],
  ['screen up', 'screen up'],
  ['screen down', 'screen down'],
  ['tilt left', 'tilt left'],
  ['tilt right', 'tilt right'],
  ['free fall', 'free fall']
];
export const TOUCH_PINS: DropdownOptions = [
  ['P0', 'P0'],
  ['P1', 'P1'],
  ['P2', 'P2']
];

export const ROWS: Row[] = [
  /* Basic */
  ['mb_shownum', 'show number %1', [N('N', 0)], 'basic', 'showNumber', 's'],
  ['mb_showstr', 'show string %1', [T('T', 'Hello!')], 'basic', 'showString', 's'],
  ['mb_clear', 'clear screen', [], 'basic', 'clearScreen', 's'],
  ['mb_pause', 'pause (ms) %1', [N('MS', 100)], 'basic', 'pause', 's'],
  [
    'mb_showarrow',
    'show arrow %1',
    [DD('A', () => ARROWS.map(([n, label]): [string, string] => [t(label), n]))],
    'basic',
    'showArrow',
    's'
  ],
  /* Input */
  ['mb_btnis', 'button %1 is pressed', [DD('B', BUTTONS)], 'input', 'buttonIs', 'b', 'Boolean'],
  [
    'mb_accel',
    'acceleration (mg) %1',
    [
      DD('D', [
        ['x', 'x'],
        ['y', 'y'],
        ['z', 'z'],
        ['strength', 'strength']
      ])
    ],
    'input',
    'acceleration',
    'r',
    'Number'
  ],
  ['mb_logois', 'logo is pressed', [], 'input', 'logoIs', 'b', 'Boolean'],
  ['mb_pinis', 'pin %1 is pressed', [DD('P', TOUCH_PINS)], 'input', 'pinIs', 'b', 'Boolean'],
  ['mb_light', 'light level', [], 'input', 'lightLevel', 'r', 'Number'],
  ['mb_compass', 'compass heading (°)', [], 'input', 'compass', 'r', 'Number'],
  ['mb_temp', 'temperature (°C)', [], 'input', 'temperature', 'r', 'Number'],
  ['mb_runtime', 'running time (ms)', [], 'input', 'runningTime', 'r', 'Number'],
  /* Music */
  ['mu_tone', 'play tone %1 for %2 beat', [DD('F', noteOpts), DD('B', beatOpts)], 'music', 'playTone', 's'],
  ['mu_ring', 'ring tone (Hz) %1', [DD('F', noteOpts)], 'music', 'ringTone', 's'],
  ['mu_rest', 'rest for %1 beat', [DD('B', beatOpts)], 'music', 'rest', 's'],
  ['mu_settempo', 'set tempo to (bpm) %1', [N('BPM', 120)], 'music', 'setTempo', 's'],
  ['mu_changetempo', 'change tempo by (bpm) %1', [N('BPM', 20)], 'music', 'changeTempo', 's'],
  ['mu_tempo', 'tempo (bpm)', [], 'music', 'tempo', 'r', 'Number'],
  ['mu_stop', 'stop all sounds', [], 'music', 'stopSounds', 's'],
  /* LED */
  ['ld_plot', 'plot x %1 y %2', [N('X', 0), N('Y', 0)], 'led', 'plot', 's'],
  ['ld_unplot', 'unplot x %1 y %2', [N('X', 0), N('Y', 0)], 'led', 'unplot', 's'],
  ['ld_toggle', 'toggle x %1 y %2', [N('X', 0), N('Y', 0)], 'led', 'toggle', 's'],
  ['ld_point', 'point x %1 y %2', [N('X', 0), N('Y', 0)], 'led', 'point', 'b', 'Boolean'],
  ['ld_bar', 'plot bar graph of %1 up to %2', [N('V', 0), N('H', 0)], 'led', 'barGraph', 's'],
  ['ld_setbright', 'set brightness %1', [N('V', 255)], 'led', 'setBrightness', 's'],
  ['ld_bright', 'brightness', [], 'led', 'brightness', 'r', 'Number'],
  /* Radio: needs a second micro:bit; in the browser the messages go nowhere */
  ['rd_sendnum', 'radio send number %1', [N('N', 0)], 'radio', 'radioSendNumber', 's'],
  ['rd_sendstr', 'radio send string %1', [T('T', '')], 'radio', 'radioSendString', 's'],
  ['rd_group', 'radio set group %1', [N('G', 1)], 'radio', 'radioGroup', 's'],
  ['rd_num', 'received number', [], 'radio', 'receivedNumber', 'r', 'Number'],
  ['rd_str', 'received string', [], 'radio', 'receivedString', 'r', 'String'],
  /* Math */
  ['mt_rem', 'remainder of %1 ÷ %2', [N('A', 0), N('B', 1)], 'math', 'remainder', 'r', 'Number'],
  [
    'mt_minmax',
    '%1 of %2 and %3',
    [
      DD('F', [
        ['min', 'min'],
        ['max', 'max']
      ]),
      N('A', 0),
      N('B', 0)
    ],
    'math',
    'minmax',
    'r',
    'Number'
  ],
  ['mt_abs', 'absolute of %1', [N('N', 0)], 'math', 'abs', 'r', 'Number'],
  [
    'mt_op',
    '%1 %2',
    [
      DD('F', [
        ['square root', 'sqrt'],
        ['sin', 'sin'],
        ['cos', 'cos'],
        ['tan', 'tan']
      ]),
      N('N', 0)
    ],
    'math',
    'mathop',
    'r',
    'Number'
  ],
  [
    'mt_round',
    '%1 %2',
    [
      DD('F', [
        ['round', 'round'],
        ['ceiling', 'ceiling'],
        ['floor', 'floor'],
        ['truncate', 'truncate']
      ]),
      N('N', 0)
    ],
    'math',
    'mathop',
    'r',
    'Number'
  ],
  ['mt_random', 'pick random %1 to %2', [N('A', 0), N('B', 10)], 'math', 'random', 'r', 'Number'],
  ['mt_randbool', 'pick random true or false', [], 'math', 'randomBool', 'b', 'Boolean'],
  [
    'mt_map',
    'map %1 from low %2 high %3 to low %4 high %5',
    [N('V', 0), N('A', 0), N('B', 1023), N('C', 0), N('D', 4)],
    'math',
    'map',
    'r',
    'Number'
  ],
  [
    'mt_constrain',
    'constrain %1 between %2 and %3',
    [N('V', 0), N('A', 0), N('B', 0)],
    'math',
    'constrain',
    'r',
    'Number'
  ],
  /* Text */
  ['tx_join', 'join %1 %2', [T('A', 'Hello'), T('B', 'World')], 'text', 'join', 'r', 'String'],
  ['tx_len', 'length of %1', [T('T', 'Hello')], 'text', 'length', 'r', 'Number'],
  ['tx_compare', 'compare %1 to %2', [T('A', ''), T('B', '')], 'text', 'compareText', 'r', 'Number'],
  [
    'tx_sub',
    'substring of %1 from %2 of length %3',
    [T('T', 'this'), N('S', 0), N('L', 10)],
    'text',
    'substr',
    'r',
    'String'
  ],
  ['tx_char', 'char from %1 at %2', [T('T', 'this'), N('I', 0)], 'text', 'charAt', 'r', 'String'],
  ['tx_parse', 'parse to number %1', [T('T', '123')], 'text', 'parseNumber', 'r', 'Number'],
  ['tx_str', 'convert %1 to text', [N('N', 0)], 'text', 'str', 'r', 'String'],
  /* Arrays (lists; positions start at 0 like on the boards) */
  ['ls_add', 'add value %1 to end of %2', [T('T', ''), LV()], 'arrays', 'listAdd', 's'],
  ['ls_del', 'remove value at %1 from %2', [N('N', 0), LV()], 'arrays', 'listDelete', 's'],
  ['ls_clear', 'empty %1', [LV()], 'arrays', 'listClear', 's'],
  ['ls_insert', 'insert %1 at %2 in %3', [T('T', ''), N('N', 0), LV()], 'arrays', 'listInsert', 's'],
  ['ls_replace', 'set value at %1 of %2 to %3', [N('N', 0), LV(), T('T', '')], 'arrays', 'listReplace', 's'],
  ['ls_item', 'get value at %1 of %2', [N('N', 0), LV()], 'arrays', 'listItem', 'r'],
  ['ls_index', 'find index of %1 in %2', [T('T', ''), LV()], 'arrays', 'listIndex', 'r', 'Number'],
  ['ls_len', 'length of array %1', [LV()], 'arrays', 'listLength', 'r', 'Number'],
  ['ls_has', '%1 contains %2', [LV(), T('T', '')], 'arrays', 'listContains', 'b', 'Boolean'],
  /* Pins (every board; the pin list follows the board) */
  ['pn_dwrite', 'digital write pin %1 to %2', [DD('P', outOpts), N('V', 0)], 'pins', 'digitalWrite', 's'],
  ['pn_dread', 'digital read pin %1', [DD('P', inputOpts)], 'pins', 'digitalRead', 'r', 'Number'],
  ['pn_awrite', 'analog write pin %1 to %2', [DD('P', pwmOpts), N('V', 1023)], 'pins', 'analogWrite', 's'],
  ['pn_aread', 'analog read pin %1', [DD('P', analogOpts)], 'pins', 'analogRead', 'r', 'Number'],
  ['pn_servo', 'servo write pin %1 to %2', [DD('P', pwmOpts), N('V', 180)], 'pins', 'servoWrite', 's'],
  [
    'pn_led',
    'set built-in LED %1',
    [
      DD('S', [
        ['on', '1'],
        ['off', '0']
      ])
    ],
    'pins',
    'builtinLed',
    's'
  ],
  /* ---------- blocks of the other boards (ESP32, ESP8266, Pico, Arduino): what each board can do ---------- */
  ['bd_toggle', 'toggle pin %1', [DD('P', outOpts)], 'pins', 'digitalToggle', 's'],
  [
    'bd_pull',
    'set pull %1 on pin %2',
    [
      DD('U', [
        ['up', 'up'],
        ['down', 'down'],
        ['none', 'none']
      ]),
      DD('P', pullOpts)
    ],
    'pins',
    'pinPull',
    's'
  ],
  ['ad_volts', 'voltage (V) of pin %1', [DD('P', analogOpts)], 'pins', 'analogVolts', 'r', 'Number'],
  ['pw_write', 'PWM write pin %1 duty %2', [DD('P', pwmOpts), N('V', 512)], 'pwm', 'pwmWrite', 's'],
  ['pw_freq', 'PWM frequency of pin %1 to %2 Hz', [DD('P', pwmOpts), N('F', 1000)], 'pwm', 'pwmFreq', 's'],
  [
    'pw_tone',
    'play tone on pin %1 at %2 Hz for %3 ms',
    [DD('P', pwmOpts), N('F', 440), N('MS', 500)],
    'pwm',
    'pinTone',
    's'
  ],
  ['pw_servo', 'servo write pin %1 to %2', [DD('P', pwmOpts), N('V', 90)], 'pwm', 'servoWrite', 's'],
  [
    'bd_level',
    '%1',
    [
      DD('L', [
        ['HIGH', '1'],
        ['LOW', '0']
      ])
    ],
    'pins',
    'level',
    'r',
    'Number'
  ],
  ['bd_button', 'button on pin %1 is pressed', [DD('P', buttonOpts)], 'input', 'pinButton', 'b', 'Boolean'],
  ['bd_pause', 'wait %1 ms', [N('MS', 100)], 'time', 'pause', 's'],
  ['bd_ms', 'milliseconds since start', [], 'time', 'runningTime', 'r', 'Number'],
  ['tc_read', 'touch value of pin %1', [DD('P', touchOpts)], 'touch', 'touchRead', 'r', 'Number'],
  ['tc_is', 'pin %1 is touched', [DD('P', touchOpts)], 'touch', 'touchIs', 'b', 'Boolean'],
  ['bd_sec', 'seconds since start', [], 'time', 'seconds', 'r', 'Number'],
  ['dv_temp', 'board temperature (°C)', [], 'input', 'boardTemp', 'r', 'Number'],
  ['wf_connect', 'connect to WiFi %1 password %2', [T('S', 'my-wifi'), T('K', '')], 'wifi', 'wifiConnect', 's'],
  ['wf_ok', 'WiFi is connected', [], 'wifi', 'wifiConnected', 'b', 'Boolean'],
  ['wf_ip', 'IP address', [], 'wifi', 'wifiIp', 'r', 'String'],
  ['wf_ap', 'start hotspot %1 password %2', [T('S', 'EduBlock'), T('K', '12345678')], 'wifi', 'wifiHotspot', 's'],
  ['wf_off', 'disconnect WiFi', [], 'wifi', 'wifiDisconnect', 's'],
  ['ht_get', 'web get %1', [T('U', 'http://example.com/data')], 'web', 'httpGet', 'r', 'String'],
  ['ht_post', 'web send %1 to %2', [T('D', 'hello'), T('U', 'http://example.com/data')], 'web', 'httpPost', 's'],
  [
    'mq_connect',
    'MQTT connect to %1 port %2',
    [T('H', 'broker.school.example'), N('P', 1883)],
    'mqtt',
    'mqttConnect',
    's'
  ],
  ['mq_pub', 'MQTT publish %1 to topic %2', [T('M', '25'), T('T', 'class/temp')], 'mqtt', 'mqttPublish', 's'],
  ['mq_sub', 'MQTT subscribe to topic %1', [T('T', 'class/lamp')], 'mqtt', 'mqttSubscribe', 's'],
  ['mq_msg', 'MQTT message', [], 'mqtt', 'mqttMessage', 'r', 'String'],
  ['mq_topic', 'MQTT topic', [], 'mqtt', 'mqttTopic', 'r', 'String'],
  ['bt_start', 'Bluetooth start with name %1', [T('N', 'EduBlock')], 'ble', 'bleStart', 's'],
  ['bt_send', 'Bluetooth send %1', [T('T', 'hi')], 'ble', 'bleSend', 's'],
  ['bt_ok', 'Bluetooth is connected', [], 'ble', 'bleConnected', 'b', 'Boolean'],
  ['bt_msg', 'Bluetooth received text', [], 'ble', 'bleMessage', 'r', 'String'],
  /* Serial: the board's USB serial port; in the browser it is the Console in the board panel */
  ['sr_line', 'serial write line %1', [T('T', '')], 'serial', 'writeLine', 's'],
  ['sr_num', 'serial write number %1', [N('N', 0)], 'serial', 'writeNumber', 's'],
  ['sr_value', 'serial write value %1 = %2', [T('K', 'x'), N('V', 0)], 'serial', 'writeValue', 's'],
  ['sr_str', 'serial write string %1', [T('T', '')], 'serial', 'writeString', 's']
];
export const ROW_BY_TYPE: Readonly<Record<string, Row>> = Object.fromEntries(ROWS.map((r) => [r[0], r]));

/** Top-level blocks with a mouth (like "on start" and "forever"): what starts them. */
export type HatKind =
  | 'start'
  | 'forever'
  | 'button'
  | 'gesture'
  | 'pin'
  | 'logo'
  | 'radionum'
  | 'radiostr'
  | 'every'
  | 'touch'
  | 'mqtt'
  | 'ble';
export const HAT_KINDS: Readonly<Record<string, HatKind>> = {
  mb_onstart: 'start',
  mb_forever: 'forever',
  mb_onbutton: 'button',
  mb_ongesture: 'gesture',
  mb_onpin: 'pin',
  mb_onlogo: 'logo',
  rd_onnum: 'radionum',
  rd_onstr: 'radiostr',
  lp_every: 'every',
  bd_ontouch: 'touch',
  mq_onmsg: 'mqtt',
  bt_onrecv: 'ble'
};
/** the field that says which event a top-level block listens to */
export const HAT_ARG: Readonly<Record<string, string>> = {
  mb_onbutton: 'B',
  mb_ongesture: 'G',
  mb_onpin: 'P',
  mb_onlogo: 'E',
  bd_ontouch: 'P'
};

/** Category colours of the micro:bit block editor students know (values from pxt-microbit, MIT License,
 *  docs/adr/0008-makecode-style-blocks.md). Block text is white and bold, as there. */
export const COLORS: Readonly<Record<string, string>> = {
  basic: '#1E90FF',
  input: '#D400D4',
  music: '#E63022',
  led: '#5C2D91',
  radio: '#E3008C',
  loops: '#00AA00',
  logic: '#00A4A6',
  variables: '#DC143C',
  math: '#9400D3',
  functions: '#3455DB',
  arrays: '#E65722',
  text: '#B8860B',
  pins: '#B22222',
  serial: '#002050',
  time: '#4A6FA5',
  pwm: '#A93226',
  touch: '#8E44AD',
  wifi: '#0E7C86',
  web: '#2E86C1',
  mqtt: '#6C3483',
  ble: '#1F3A93',
  advanced: '#00272B'
};
/** white text on every block */
export const BLOCK_INK = '#FFFFFF';
const col = (k: string): string => COLORS[k] ?? '#888888';

/* ---------- palette categories ---------- */
export const nb = (v: number | string): string => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
export const tb = (v: number | string): string => `<shadow type="text"><field name="TEXT">${v}</field></shadow>`;
export interface Category {
  id: string;
  name: string;
  c: string;
  custom?: string;
  /** a block type, or full block XML when it starts with '<' */
  items: string[];
  /** under the collapsible "Advanced" category */
  advanced?: boolean;
}

const LOOPS: Category = {
  id: 'loops',
  name: 'Loops',
  c: col('loops'),
  items: [
    `<block type="controls_repeat_ext"><value name="TIMES">${nb(4)}</value></block>`,
    '<block type="lp_while"><value name="C"><shadow type="logic_boolean"><field name="BOOL">FALSE</field></shadow></value></block>',
    `<block type="lp_for"><value name="TO">${nb(4)}</value></block>`,
    'lp_foreach',
    `<block type="lp_every"><value name="MS">${nb(500)}</value></block>`,
    '<block type="controls_flow_statements"><field name="FLOW">BREAK</field></block>',
    '<block type="controls_flow_statements"><field name="FLOW">CONTINUE</field></block>'
  ]
};
const cmp = (op: string, a: string, b: string) =>
  `<block type="logic_compare"><field name="OP">${op}</field><value name="A">${a}</value><value name="B">${b}</value></block>`;
const TRUE = '<shadow type="logic_boolean"><field name="BOOL">TRUE</field></shadow>';
const LOGIC: Category = {
  id: 'logic',
  name: 'Logic',
  c: col('logic'),
  items: [
    `<block type="controls_if"><value name="IF0">${TRUE}</value></block>`,
    `<block type="controls_if"><mutation else="1"></mutation><value name="IF0">${TRUE}</value></block>`,
    cmp('EQ', nb(0), nb(0)),
    cmp('LT', nb(0), nb(0)),
    cmp('EQ', tb(''), tb('')),
    '<block type="logic_operation"><field name="OP">AND</field></block>',
    '<block type="logic_operation"><field name="OP">OR</field></block>',
    '<block type="logic_negate"></block>',
    '<block type="logic_boolean"><field name="BOOL">TRUE</field></block>',
    '<block type="logic_boolean"><field name="BOOL">FALSE</field></block>'
  ]
};
const arith = (op: string) =>
  `<block type="math_arithmetic"><field name="OP">${op}</field><value name="A">${nb(0)}</value><value name="B">${nb(0)}</value></block>`;
const MATH: Category = {
  id: 'math',
  name: 'Math',
  c: col('math'),
  items: [
    arith('ADD'),
    arith('MINUS'),
    arith('MULTIPLY'),
    arith('DIVIDE'),
    '<block type="math_number"><field name="NUM">0</field></block>',
    'mt_rem',
    'mt_minmax',
    'mt_abs',
    'mt_op',
    'mt_round',
    'mt_random',
    'mt_randbool',
    'mt_map',
    'mt_constrain'
  ]
};
const VARIABLES: Category = { id: 'variables', name: 'Variables', c: col('variables'), custom: 'KB_VARS', items: [] };
const FUNCTIONS: Category = {
  id: 'functions',
  name: 'Functions',
  c: col('functions'),
  custom: 'KB_MYBLOCKS',
  items: [],
  advanced: true
};
const ARRAYS: Category = {
  id: 'arrays',
  name: 'Arrays',
  c: col('arrays'),
  custom: 'KB_LISTS',
  items: [],
  advanced: true
};
const TEXT: Category = {
  id: 'text',
  name: 'Text',
  c: col('text'),
  items: [
    '<block type="text"><field name="TEXT"></field></block>',
    'tx_join',
    'tx_len',
    'tx_compare',
    'tx_sub',
    'tx_char',
    'tx_parse',
    'tx_str'
  ],
  advanced: true
};
const SERIAL: Category = {
  id: 'serial',
  name: 'Serial',
  c: col('serial'),
  items: ['sr_line', 'sr_num', 'sr_value', 'sr_str'],
  advanced: true
};
const pins = (withLed: boolean): Category => ({
  id: 'pins',
  name: 'Pins',
  c: col('pins'),
  items: ['pn_dwrite', 'pn_dread', 'pn_awrite', 'pn_aread', 'pn_servo', ...(withLed ? ['pn_led'] : [])],
  advanced: true
});

/** micro:bit: the categories of the micro:bit block editor, in its order */
const MICROBIT: Category[] = [
  {
    id: 'basic',
    name: 'Basic',
    c: col('basic'),
    items: [
      'mb_shownum',
      'mb_showleds',
      'mb_showicon',
      'mb_showstr',
      'mb_clear',
      'mb_forever',
      'mb_pause',
      'mb_onstart',
      'mb_showarrow'
    ]
  },
  {
    id: 'input',
    name: 'Input',
    c: col('input'),
    items: [
      'mb_onbutton',
      'mb_ongesture',
      'mb_onpin',
      'mb_onlogo',
      'mb_btnis',
      'mb_accel',
      'mb_logois',
      'mb_pinis',
      'mb_light',
      'mb_compass',
      'mb_temp',
      'mb_runtime'
    ]
  },
  {
    id: 'music',
    name: 'Music',
    c: col('music'),
    items: ['mu_tone', 'mu_ring', 'mu_rest', 'mu_settempo', 'mu_changetempo', 'mu_tempo', 'mu_stop']
  },
  {
    id: 'led',
    name: 'LED',
    c: col('led'),
    items: ['ld_plot', 'ld_unplot', 'ld_toggle', 'ld_point', 'ld_bar', 'ld_setbright', 'ld_bright']
  },
  {
    id: 'radio',
    name: 'Radio',
    c: col('radio'),
    items: ['rd_sendnum', 'rd_sendstr', 'rd_onnum', 'rd_num', 'rd_onstr', 'rd_str', 'rd_group']
  },
  LOOPS,
  LOGIC,
  VARIABLES,
  MATH,
  FUNCTIONS,
  ARRAYS,
  TEXT,
  pins(false),
  SERIAL
];
/** What a board other than the micro:bit can do; its palette is built from this (owner 2026-12-19: "Ketika saya
 *  pilih board esp32 ya otomatis menyesuaikan code codenya", "Berlaku untuk board lainnya"). */
export type BoardCap = 'wifi' | 'ble' | 'touch' | 'temp' | 'led';
/** the palette categories of a board other than the micro:bit */
export function boardCats(caps: readonly BoardCap[]): Category[] {
  const has = (c: BoardCap) => caps.includes(c);
  const cats: Category[] = [
    { id: 'basic', name: 'Basic', c: col('basic'), items: ['mb_onstart', 'mb_forever', 'mb_pause'] },
    {
      id: 'input',
      name: 'Input',
      c: col('input'),
      items: ['bd_button', ...(has('temp') ? ['dv_temp'] : []), 'mb_runtime']
    },
    {
      id: 'pins',
      name: 'Pins',
      c: col('pins'),
      items: [
        ...(has('led') ? ['pn_led'] : []),
        '<block type="pn_dwrite"><value name="V"><shadow type="bd_level"><field name="L">1</field></shadow></value></block>',
        'pn_dread',
        'bd_toggle',
        'bd_pull',
        'pn_aread',
        'ad_volts'
      ]
    },
    { id: 'pwm', name: 'PWM', c: col('pwm'), items: ['pw_write', 'pw_freq', 'pw_servo', 'pw_tone'] }
  ];
  if (has('touch'))
    cats.push({ id: 'touch', name: 'Touch', c: col('touch'), items: ['bd_ontouch', 'tc_read', 'tc_is'] });
  if (has('wifi'))
    cats.push(
      { id: 'wifi', name: 'WiFi', c: col('wifi'), items: ['wf_connect', 'wf_ok', 'wf_ip', 'wf_ap', 'wf_off'] },
      { id: 'web', name: 'Web', c: col('web'), items: ['ht_get', 'ht_post'] },
      {
        id: 'mqtt',
        name: 'MQTT',
        c: col('mqtt'),
        items: ['mq_connect', 'mq_sub', 'mq_pub', 'mq_onmsg', 'mq_msg', 'mq_topic']
      }
    );
  if (has('ble'))
    cats.push({
      id: 'ble',
      name: 'Bluetooth',
      c: col('ble'),
      items: ['bt_start', 'bt_send', 'bt_onrecv', 'bt_msg', 'bt_ok']
    });
  cats.push(
    { id: 'time', name: 'Time', c: col('time'), items: ['bd_pause', 'bd_ms', 'bd_sec'] },
    LOOPS,
    LOGIC,
    VARIABLES,
    MATH,
    FUNCTIONS,
    ARRAYS,
    TEXT,
    SERIAL
  );
  return cats;
}
/** the palette categories for a board family ('microbit', or the capabilities of another board) */
export const catsFor = (family: string, caps: readonly BoardCap[] = ['led']): Category[] =>
  family === 'microbit' ? MICROBIT : boardCats(caps);
const ALL_BOARD = boardCats(['wifi', 'ble', 'touch', 'temp', 'led']);
/** every category of every board, by id (for tests and checks) */
export const ALL_CATS: Category[] = [
  ...MICROBIT,
  ...ALL_BOARD.filter((c) => !MICROBIT.some((m) => m.id === c.id && m.items.join() === c.items.join()))
];
