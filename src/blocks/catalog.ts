/* EduBlock block catalog: the block table and palette categories.
   One table row = definition + runtime call (api.<fn>) + block kind. See AGENTS.md §3 "New blocks".
   Board blocks (pins, LEDs, sensors, Wi-Fi…) are added per board family in later phases (docs/ROADMAP.md). */

import { t } from '../i18n';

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
  options?: DropdownOptions | (() => DropdownOptions);
}
/** [type, message, arguments, category, api function, kind (s=statement, r=reporter, b=boolean), output] */
export type Row = [string, string, Arg[], string, string, 's' | 'r' | 'b', string?];

const N = (name: string, d: number | string): Arg => ({ type: 'input_value', name, check: 'Number', d });
const T = (name: string, d: string): Arg => ({ type: 'input_value', name, d });
/** a yes/no slot: an empty hexagon */
const BL = (name: string): Arg => ({ type: 'input_value', name, check: 'Boolean' });
const DD = (name: string, o: Arg['options']): Arg => ({ type: 'field_dropdown', name, options: o });
/** list variable picker */
const LV = (name = 'L'): Arg => ({
  type: 'field_variable',
  name,
  variable: 'my list',
  variableTypes: ['List'],
  defaultType: 'List'
});

/* ---------- dynamic dropdown options (follow the project; filled in by the app) ---------- */
export const dynamicOptions = {
  /** message names used in the project (broadcast / when I receive) */
  messages: (): string[] => []
};

/* ---------- messages (broadcast / when I receive) ---------- */
/** dropdown value that asks for a new message name instead of choosing one */
export const NEW_MSG = '__new__';
/** messages made in this session that no block uses yet (so the dropdown can show them) */
export const newMessages = new Set<string>();
/** the message dropdown: every message in the project, then "New message…" */
export const messageOpts = (): DropdownOptions => {
  const names = [...new Set([...dynamicOptions.messages(), ...newMessages])].sort((a, b) => a.localeCompare(b));
  if (!names.length) names.push(t('message1'));
  return [...names.map((n): [string, string] => [n, n]), [t('New message…'), NEW_MSG]];
};
const MSG = (name: string): Arg => ({ type: 'input_value', name, shadow: 'ev_msgmenu' });

export const ROWS: Row[] = [
  /* Events */
  ['ct_send', 'broadcast %1', [MSG('T')], 'ev', 'send', 's'],
  ['ct_sendwait', 'broadcast %1 and wait', [MSG('T')], 'ev', 'sendWait', 's'],
  /* Control */
  ['ct_wait', 'wait %1 seconds', [N('S', 1)], 'ct', 'wait', 's'],
  ['ct_waitms', 'wait %1 milliseconds', [N('MS', 100)], 'ct', 'waitMs', 's'],
  ['ct_stopother', 'stop other scripts', [], 'ct', 'stopOthers', 's'],
  /* Serial: on a board this is the USB serial port; in the browser it is the Console in the board panel */
  ['sr_print', 'print %1', [T('T', 'Hello!')], 'sr', 'print', 's'],
  /* Time */
  ['tm_timer', 'timer', [], 'tm', 'timer', 'r', 'Number'],
  ['tm_reset', 'reset timer', [], 'tm', 'resetTimer', 's'],
  ['tm_ms', 'milliseconds since start', [], 'tm', 'millis', 'r', 'Number'],
  [
    'tm_now',
    'current %1',
    [
      DD('P', [
        ['year', 'year'],
        ['month', 'month'],
        ['date', 'date'],
        ['day of week (Sunday=1)', 'day'],
        ['hour', 'hour'],
        ['minute', 'minute'],
        ['second', 'second']
      ])
    ],
    'tm',
    'now',
    'r',
    'Number'
  ],
  /* Operators: one block per operation with white slots (no menus), like students know them */
  ['op_add', '%1 + %2', [T('A', ''), T('B', '')], 'op', 'add', 'r', 'Number'],
  ['op_sub', '%1 - %2', [T('A', ''), T('B', '')], 'op', 'sub', 'r', 'Number'],
  ['op_mul', '%1 * %2', [T('A', ''), T('B', '')], 'op', 'mul', 'r', 'Number'],
  ['op_div', '%1 / %2', [T('A', ''), T('B', '')], 'op', 'div', 'r', 'Number'],
  ['op_gt', '%1 > %2', [T('A', ''), T('B', '50')], 'op', 'gt', 'b', 'Boolean'],
  ['op_lt', '%1 < %2', [T('A', ''), T('B', '50')], 'op', 'lt', 'b', 'Boolean'],
  ['op_eq', '%1 = %2', [T('A', ''), T('B', '50')], 'op', 'eq', 'b', 'Boolean'],
  ['op_and', '%1 and %2', [BL('A'), BL('B')], 'op', 'and', 'b', 'Boolean'],
  ['op_or', '%1 or %2', [BL('A'), BL('B')], 'op', 'or', 'b', 'Boolean'],
  ['op_not', 'not %1', [BL('A')], 'op', 'not', 'b', 'Boolean'],
  ['op_join', 'join %1 %2', [T('A', 'apple'), T('B', 'banana')], 'op', 'join', 'r', 'String'],
  ['op_letter', 'letter %1 of %2', [N('N', 1), T('T', 'apple')], 'op', 'letter', 'r', 'String'],
  ['op_len', 'length of %1', [T('T', 'apple')], 'op', 'length', 'r', 'Number'],
  ['op_contains', '%1 contains %2 ?', [T('A', 'apple'), T('B', 'a')], 'op', 'contains', 'b', 'Boolean'],
  [
    'op_map',
    'map %1 from %2 - %3 to %4 - %5',
    [N('V', 512), N('A', 0), N('B', 1023), N('C', 0), N('D', 100)],
    'op',
    'map',
    'r',
    'Number'
  ],
  [
    'op_constrain',
    'limit %1 between %2 and %3',
    [N('V', 120), N('A', 0), N('B', 100)],
    'op',
    'constrain',
    'r',
    'Number'
  ],
  [
    'op_mathop',
    '%1 of %2',
    [
      DD('F', [
        ['abs', 'abs'],
        ['floor', 'floor'],
        ['ceiling', 'ceiling'],
        ['sqrt', 'sqrt'],
        ['sin', 'sin'],
        ['cos', 'cos'],
        ['tan', 'tan'],
        ['ln', 'ln'],
        ['log', 'log'],
        ['e ^', 'exp'],
        ['10 ^', 'pow10']
      ]),
      N('N', 9)
    ],
    'op',
    'mathop',
    'r',
    'Number'
  ],
  /* Lists */
  ['ls_add', 'add %1 to %2', [T('T', 'thing'), LV()], 'ls', 'listAdd', 's'],
  ['ls_del', 'delete %1 of %2', [N('N', 1), LV()], 'ls', 'listDelete', 's'],
  ['ls_clear', 'delete all of %1', [LV()], 'ls', 'listClear', 's'],
  ['ls_insert', 'insert %1 at %2 of %3', [T('T', 'thing'), N('N', 1), LV()], 'ls', 'listInsert', 's'],
  ['ls_replace', 'replace item %1 of %2 with %3', [N('N', 1), LV(), T('T', 'thing')], 'ls', 'listReplace', 's'],
  ['ls_item', 'item %1 of %2', [N('N', 1), LV()], 'ls', 'listItem', 'r'],
  ['ls_index', 'item # of %1 in %2', [T('T', 'thing'), LV()], 'ls', 'listIndex', 'r', 'Number'],
  ['ls_len', 'length of list %1', [LV()], 'ls', 'listLength', 'r', 'Number'],
  ['ls_has', '%1 contains item %2 ?', [LV(), T('T', 'thing')], 'ls', 'listContains', 'b', 'Boolean']
];
export const ROW_BY_TYPE: Readonly<Record<string, Row>> = Object.fromEntries(ROWS.map((r) => [r[0], r]));

export type HatKind = 'start' | 'msg';
export const HAT_KINDS: Readonly<Record<string, HatKind>> = {
  ev_start: 'start',
  ev_recv: 'msg'
};

/** Category colours: the colour families students know from other block tools, so a block's colour tells them
 *  where to find it. Every block of a category has exactly its category colour (tests/unit/palette.test.ts); lists
 *  share the Variables colour. These colours are bright, so block text is dark (BLOCK_INK, WCAG AA ≥ 4.5:1). */
export const COLORS: Readonly<Record<string, string>> = {
  ev: '#FFC400',
  ct: '#FFAB19',
  sr: '#0FBD8C',
  tm: '#5CB1D6',
  op: '#59C059',
  vr: '#FF8C1A',
  ls: '#FF8C1A',
  my: '#FF6680'
};
/** dark text on every block */
export const BLOCK_INK = '#1F2328';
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
}
/** categories in the order students know from other block tools */
export const CATS: Category[] = [
  {
    id: 'ev',
    name: 'Events',
    c: col('ev'),
    items: ['ev_start', 'ev_recv', 'ct_send', 'ct_sendwait']
  },
  {
    id: 'ct',
    name: 'Control',
    c: col('ct'),
    items: [
      'ct_wait',
      'ct_waitms',
      `<block type="controls_repeat_ext"><value name="TIMES">${nb(10)}</value></block>`,
      'ct_forever',
      '<block type="controls_if"></block>',
      '<block type="controls_if"><mutation else="1"></mutation></block>',
      'ct_waituntil',
      '<block type="controls_whileUntil"><field name="MODE">UNTIL</field></block>',
      'ct_stop',
      'ct_stopother'
    ]
  },
  { id: 'sr', name: 'Serial', c: col('sr'), items: ['sr_print'] },
  { id: 'tm', name: 'Time', c: col('tm'), items: ['tm_timer', 'tm_reset', 'tm_ms', 'tm_now'] },
  {
    id: 'op',
    name: 'Operators',
    c: col('op'),
    items: [
      'op_add',
      'op_sub',
      'op_mul',
      'op_div',
      `<block type="math_random_int"><value name="FROM">${nb(1)}</value><value name="TO">${nb(10)}</value></block>`,
      'op_gt',
      'op_lt',
      'op_eq',
      'op_and',
      'op_or',
      'op_not',
      'op_join',
      'op_letter',
      'op_len',
      'op_contains',
      `<block type="math_modulo"><value name="DIVIDEND">${nb(10)}</value><value name="DIVISOR">${nb(3)}</value></block>`,
      `<block type="math_round"><value name="NUM">${nb('3.7')}</value></block>`,
      'op_mathop',
      'op_map',
      'op_constrain'
    ]
  },
  { id: 'var', name: 'Variables', c: col('vr'), custom: 'KB_VARS', items: [] },
  { id: 'my', name: 'My Blocks', c: col('my'), custom: 'KB_MYBLOCKS', items: [] }
];
