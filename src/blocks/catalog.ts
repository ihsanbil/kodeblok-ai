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
  analogPins: (): string[] => ['P0', 'P1', 'P2']
};
const pinOpts = (): DropdownOptions => dynamicOptions.pins().map((p) => [p, p]);
const analogOpts = (): DropdownOptions => dynamicOptions.analogPins().map((p) => [p, p]);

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
  ['pn_dwrite', 'digital write pin %1 to %2', [DD('P', pinOpts), N('V', 0)], 'pins', 'digitalWrite', 's'],
  ['pn_dread', 'digital read pin %1', [DD('P', pinOpts)], 'pins', 'digitalRead', 'r', 'Number'],
  ['pn_awrite', 'analog write pin %1 to %2', [DD('P', pinOpts), N('V', 1023)], 'pins', 'analogWrite', 's'],
  ['pn_aread', 'analog read pin %1', [DD('P', analogOpts)], 'pins', 'analogRead', 'r', 'Number'],
  ['pn_servo', 'servo write pin %1 to %2', [DD('P', pinOpts), N('V', 180)], 'pins', 'servoWrite', 's'],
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
  /* Serial: the board's USB serial port; in the browser it is the Console in the board panel */
  ['sr_line', 'serial write line %1', [T('T', '')], 'serial', 'writeLine', 's'],
  ['sr_num', 'serial write number %1', [N('N', 0)], 'serial', 'writeNumber', 's'],
  ['sr_value', 'serial write value %1 = %2', [T('K', 'x'), N('V', 0)], 'serial', 'writeValue', 's'],
  ['sr_str', 'serial write string %1', [T('T', '')], 'serial', 'writeString', 's']
];
export const ROW_BY_TYPE: Readonly<Record<string, Row>> = Object.fromEntries(ROWS.map((r) => [r[0], r]));

/** Top-level blocks with a mouth (like "on start" and "forever"): what starts them. */
export type HatKind = 'start' | 'forever' | 'button' | 'gesture' | 'pin' | 'logo' | 'radionum' | 'radiostr' | 'every';
export const HAT_KINDS: Readonly<Record<string, HatKind>> = {
  mb_onstart: 'start',
  mb_forever: 'forever',
  mb_onbutton: 'button',
  mb_ongesture: 'gesture',
  mb_onpin: 'pin',
  mb_onlogo: 'logo',
  rd_onnum: 'radionum',
  rd_onstr: 'radiostr',
  lp_every: 'every'
};
/** the field that says which event a top-level block listens to */
export const HAT_ARG: Readonly<Record<string, string>> = {
  mb_onbutton: 'B',
  mb_ongesture: 'G',
  mb_onpin: 'P',
  mb_onlogo: 'E'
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
/** other boards (ESP32, ESP8266, Pico, Arduino): the same pattern without the micro:bit's screen, buttons and radio */
const GENERIC: Category[] = [
  { id: 'basic', name: 'Basic', c: col('basic'), items: ['mb_forever', 'mb_pause', 'mb_onstart'] },
  { id: 'input', name: 'Input', c: col('input'), items: ['mb_runtime'] },
  LOOPS,
  LOGIC,
  VARIABLES,
  MATH,
  FUNCTIONS,
  ARRAYS,
  TEXT,
  pins(true),
  SERIAL
];
/** the palette categories for a board family */
export const catsFor = (family: string): Category[] => (family === 'microbit' ? MICROBIT : GENERIC);
/** every category of every board, by id (for tests and checks) */
export const ALL_CATS: Category[] = [
  ...MICROBIT,
  ...GENERIC.filter((c) => !MICROBIT.some((m) => m.id === c.id && m.items.join() === c.items.join()))
];
