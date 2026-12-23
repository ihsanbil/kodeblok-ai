/* EduBlock block catalog: the block table, palette categories and extensions.
   One table row = definition + runtime call (api.<fn>) + block kind. See AGENTS.md §3 "New blocks". */

import { t } from '../i18n';

export type DropdownOptions = [string, string][];
export interface Arg {
  type: 'input_value' | 'field_colour' | 'field_dropdown' | 'field_input' | 'field_variable';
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
  colour?: string;
  options?: DropdownOptions | (() => DropdownOptions);
}
/** [type, message, arguments, category, api function, kind (s=statement, r=reporter, b=boolean), output] */
export type Row = [string, string, Arg[], string, string, 's' | 'r' | 'b', string?];

const N = (name: string, d: number | string): Arg => ({ type: 'input_value', name, check: 'Number', d });
const T = (name: string, d: string): Arg => ({ type: 'input_value', name, d });
/** a yes/no slot: an empty hexagon */
const BL = (name: string): Arg => ({ type: 'input_value', name, check: 'Boolean' });
const COL = (name: string, c: string): Arg => ({ type: 'field_colour', name, colour: c });
const DD = (name: string, o: Arg['options']): Arg => ({ type: 'field_dropdown', name, options: o });
/** list variable picker */
const LV = (name = 'L'): Arg => ({
  type: 'field_variable',
  name,
  variable: 'my list',
  variableTypes: ['List'],
  defaultType: 'List'
});
/** plain variable picker */
const VV = (name = 'VAR'): Arg => ({ type: 'field_variable', name, variable: 'my variable' });

/* ---------- dynamic dropdown options (follow the project; filled in by the app) ---------- */
export const dynamicOptions = {
  costumes: (): DropdownOptions => [],
  backdrops: (): DropdownOptions => [],
  sounds: (): DropdownOptions => [],
  sprites: (): DropdownOptions => [],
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
const opt = (fn: () => DropdownOptions) => (): DropdownOptions => {
  const l = fn();
  return l.length ? l : [[t('(empty)'), '']];
};
const costumeOpts = opt(() => dynamicOptions.costumes());
const backdropOpts = opt(() => dynamicOptions.backdrops());
const soundOpts = opt(() => dynamicOptions.sounds());
const spriteOpts = opt(() => dynamicOptions.sprites());
/* motion/sensing targets: the mouse, a random position, or another sprite */
/* dynamic lists are translated here: only the fixed choices, never the user's sprite names */
const MOUSE = (): [string, string] => [t('mouse pointer'), '_mouse_'];
const towardsOpts = (): DropdownOptions => [MOUSE(), ...dynamicOptions.sprites()];
const gotoOpts = (): DropdownOptions => [[t('random position'), '_random_'], MOUSE(), ...dynamicOptions.sprites()];
const cloneOpts = (): DropdownOptions => [[t('myself'), '_self_'], ...dynamicOptions.sprites()];
export const KEYS: DropdownOptions = [
  ['space', ' '],
  ['up arrow', 'ArrowUp'],
  ['down arrow', 'ArrowDown'],
  ['left arrow', 'ArrowLeft'],
  ['right arrow', 'ArrowRight'],
  ['a', 'a'],
  ['d', 'd'],
  ['w', 'w'],
  ['s', 's']
];

const FX: DropdownOptions = [
  ['color', 'color'],
  ['brightness', 'brightness'],
  ['ghost', 'ghost']
];

export const ROWS: Row[] = [
  /* Events */
  ['ct_send', 'broadcast %1', [MSG('T')], 'ev', 'send', 's'],
  /* Motion */
  ['mo_move', 'move %1 steps', [N('N', 50)], 'mo', 'move', 's'],
  ['mo_turn_r', 'turn ↻ %1 degrees', [N('N', 15)], 'mo', 'turnR', 's'],
  ['mo_turn_l', 'turn ↺ %1 degrees', [N('N', 15)], 'mo', 'turnL', 's'],
  ['mo_goto', 'go to x: %1 y: %2', [N('X', 0), N('Y', 0)], 'mo', 'goto', 's'],
  ['mo_random', 'go to random position', [], 'mo', 'randpos', 's'],
  ['mo_glide', 'glide %1 secs to x: %2 y: %3', [N('S', 1), N('X', 100), N('Y', 50)], 'mo', 'glide', 's'],
  ['mo_point', 'point in direction %1', [N('N', 90)], 'mo', 'point', 's'],
  ['mo_cx', 'change x by %1', [N('N', 10)], 'mo', 'changeX', 's'],
  ['mo_cy', 'change y by %1', [N('N', 10)], 'mo', 'changeY', 's'],
  ['mo_sx', 'set x to %1', [N('N', 0)], 'mo', 'setX', 's'],
  ['mo_sy', 'set y to %1', [N('N', 0)], 'mo', 'setY', 's'],
  ['mo_edge', 'if on edge, bounce', [], 'mo', 'edge', 's'],
  ['mo_x', 'x position', [], 'mo', 'getX', 'r', 'Number'],
  ['mo_y', 'y position', [], 'mo', 'getY', 'r', 'Number'],
  ['mo_dir', 'direction', [], 'mo', 'getDir', 'r', 'Number'],
  ['mo_towards', 'point towards %1', [DD('T', towardsOpts)], 'mo', 'pointTowards', 's'],
  ['mo_gotot', 'go to %1', [DD('T', gotoOpts)], 'mo', 'gotoTarget', 's'],
  ['mo_glidet', 'glide %1 secs to %2', [N('S', 1), DD('T', gotoOpts)], 'mo', 'glideTo', 's'],
  [
    'mo_rotstyle',
    'set rotation style %1',
    [
      DD('R', [
        ['all around', 'all'],
        ['left-right', 'lr'],
        ["don't rotate", 'none']
      ])
    ],
    'mo',
    'rotStyle',
    's'
  ],
  /* Looks */
  ['lk_say', 'say %1', [T('T', 'Hello!')], 'lk', 'say', 's'],
  ['lk_sayfor', 'say %1 for %2 seconds', [T('T', 'Hello!'), N('S', 2)], 'lk', 'say', 's'],
  ['lk_think', 'think %1', [T('T', 'Hmm...')], 'lk', 'think', 's'],
  ['lk_thinkfor', 'think %1 for %2 seconds', [T('T', 'Hmm...'), N('S', 2)], 'lk', 'think', 's'],
  ['lk_costume', 'switch costume to %1', [DD('C', costumeOpts)], 'lk', 'costume', 's'],
  ['lk_nextcostume', 'next costume', [], 'lk', 'nextCostume', 's'],
  ['lk_backdrop', 'switch backdrop to %1', [DD('B', backdropOpts)], 'lk', 'backdrop', 's'],
  ['lk_nextbackdrop', 'next backdrop', [], 'lk', 'nextBackdrop', 's'],
  ['lk_size', 'set size to %1 %', [N('N', 100)], 'lk', 'size', 's'],
  ['lk_csize', 'change size by %1', [N('N', 10)], 'lk', 'changeSize', 's'],
  ['lk_ghost', 'set ghost to %1 %', [N('N', 50)], 'lk', 'ghost', 's'],
  ['lk_show', 'show', [], 'lk', 'show', 's'],
  ['lk_hide', 'hide', [], 'lk', 'hide', 's'],
  ['lk_sizer', 'size', [], 'lk', 'getSize', 'r', 'Number'],
  ['lk_effect', 'set %1 effect to %2', [DD('E', FX), N('N', 50)], 'lk', 'setEffect', 's'],
  ['lk_ceffect', 'change %1 effect by %2', [DD('E', FX), N('N', 25)], 'lk', 'changeEffect', 's'],
  ['lk_cleareffects', 'clear graphic effects', [], 'lk', 'clearEffects', 's'],
  [
    'lk_front',
    'go to %1 layer',
    [
      DD('P', [
        ['front', 'front'],
        ['back', 'back']
      ])
    ],
    'lk',
    'layerTo',
    's'
  ],
  ['lk_layer', 'go forward %1 layers', [N('N', 1)], 'lk', 'layerBy', 's'],
  [
    'lk_costinfo',
    'costume %1',
    [
      DD('K', [
        ['number', 'number'],
        ['name', 'name']
      ])
    ],
    'lk',
    'costumeInfo',
    'r'
  ],
  [
    'lk_bdinfo',
    'backdrop %1',
    [
      DD('K', [
        ['number', 'number'],
        ['name', 'name']
      ])
    ],
    'lk',
    'backdropInfo',
    'r'
  ],
  /* Sound */
  ['sd_play', 'play sound %1 until done', [DD('S', soundOpts)], 'sd', 'playWait', 's'],
  ['sd_start', 'start sound %1', [DD('S', soundOpts)], 'sd', 'play', 's'],
  ['sd_vol', 'set volume to %1 %', [N('N', 100)], 'sd', 'volume', 's'],
  ['sd_volr', 'volume', [], 'sd', 'getVolume', 'r', 'Number'],
  ['sd_stopall', 'stop all sounds', [], 'sd', 'stopSounds', 's'],
  /* Control */
  ['ct_wait', 'wait %1 seconds', [N('S', 1)], 'ct', 'wait', 's'],
  ['ct_sendwait', 'broadcast %1 and wait', [MSG('T')], 'ev', 'sendWait', 's'],
  ['ct_stopother', 'stop other scripts in sprite', [], 'ct', 'stopOthers', 's'],
  ['ct_clone', 'create clone of %1', [DD('T', cloneOpts)], 'ct', 'clone', 's'],
  /* Sensing */
  ['sn_ask', 'ask %1 and wait', [T('T', "What's your name?")], 'sn', 'ask', 's'],
  ['sn_answer', 'answer', [], 'sn', 'getAnswer', 'r', 'String'],
  ['sn_key', 'key %1 pressed?', [DD('K', KEYS)], 'sn', 'key', 'r', 'Boolean'],
  ['sn_touch', 'touching %1 ?', [DD('W', spriteOpts)], 'sn', 'touch', 'r', 'Boolean'],
  ['sn_edge', 'touching edge?', [], 'sn', 'touchEdge', 'r', 'Boolean'],
  ['sn_mx', 'mouse x', [], 'sn', 'mouseX', 'r', 'Number'],
  ['sn_my', 'mouse y', [], 'sn', 'mouseY', 'r', 'Number'],
  ['sn_md', 'mouse down?', [], 'sn', 'mouseDown', 'r', 'Boolean'],
  ['sn_timer', 'timer', [], 'sn', 'timer', 'r', 'Number'],
  ['sn_rtimer', 'reset timer', [], 'sn', 'resetTimer', 's'],
  ['sn_dist', 'distance to %1', [DD('T', towardsOpts)], 'sn', 'distanceTo', 'r', 'Number'],
  [
    'sn_of',
    '%1 of %2',
    [
      DD('P', [
        ['x position', 'x'],
        ['y position', 'y'],
        ['direction', 'dir'],
        ['size', 'size'],
        ['costume #', 'costume']
      ]),
      DD('T', spriteOpts)
    ],
    'sn',
    'propOf',
    'r',
    'Number'
  ],
  [
    'sn_now',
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
    'sn',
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
  /* Variables & lists */
  ['vr_show', 'show variable %1', [VV()], 'vr', 'showVar', 's'],
  ['vr_hide', 'hide variable %1', [VV()], 'vr', 'hideVar', 's'],
  ['ls_add', 'add %1 to %2', [T('T', 'thing'), LV()], 'ls', 'listAdd', 's'],
  ['ls_del', 'delete %1 of %2', [N('N', 1), LV()], 'ls', 'listDelete', 's'],
  ['ls_clear', 'delete all of %1', [LV()], 'ls', 'listClear', 's'],
  ['ls_insert', 'insert %1 at %2 of %3', [T('T', 'thing'), N('N', 1), LV()], 'ls', 'listInsert', 's'],
  ['ls_replace', 'replace item %1 of %2 with %3', [N('N', 1), LV(), T('T', 'thing')], 'ls', 'listReplace', 's'],
  ['ls_item', 'item %1 of %2', [N('N', 1), LV()], 'ls', 'listItem', 'r'],
  ['ls_index', 'item # of %1 in %2', [T('T', 'thing'), LV()], 'ls', 'listIndex', 'r', 'Number'],
  ['ls_len', 'length of list %1', [LV()], 'ls', 'listLength', 'r', 'Number'],
  ['ls_has', '%1 contains item %2 ?', [LV(), T('T', 'thing')], 'ls', 'listContains', 'b', 'Boolean'],
  ['ls_show', 'show list %1', [LV()], 'ls', 'showList', 's'],
  ['ls_hide', 'hide list %1', [LV()], 'ls', 'hideList', 's'],
  /* Extension: Pen */
  ['pn_down', 'pen down', [], 'pn', 'penDown', 's'],
  ['pn_up', 'pen up', [], 'pn', 'penUp', 's'],
  ['pn_color', 'pen color %1', [COL('C', '#ff3355')], 'pn', 'penColor', 's'],
  ['pn_size', 'pen size %1', [N('N', 3)], 'pn', 'penSize', 's'],
  ['pn_stamp', 'stamp', [], 'pn', 'stamp', 's'],
  ['pn_clear', 'erase all', [], 'pn', 'clearPen', 's'],
  /* Extension: Music */
  ['mu_note', 'play note %1 for %2 beats', [N('N', 60), N('B', 0.5)], 'mu', 'note', 's'],
  ['mu_rest', 'rest for %1 beats', [N('B', 0.5)], 'mu', 'rest', 's'],
  [
    'mu_drum',
    'play drum %1 for %2 beats',
    [
      DD('D', [
        ['bass', 'drum'],
        ['snare', 'snare'],
        ['hi-hat', 'hihat'],
        ['clap', 'clap']
      ]),
      N('B', 0.25)
    ],
    'mu',
    'drum',
    's'
  ],
  [
    'mu_instr',
    'set instrument to %1',
    [
      DD('I', [
        ['piano', 'triangle'],
        ['organ', 'square'],
        ['guitar', 'sawtooth'],
        ['flute', 'sine']
      ])
    ],
    'mu',
    'instrument',
    's'
  ],
  ['mu_tempo', 'set tempo to %1 bpm', [N('N', 120)], 'mu', 'tempo', 's'],
  /* Extension: Speech */
  ['sp_speak', 'speak %1', [T('T', 'Hello, I am a robot')], 'sp', 'speak', 's'],
  [
    'sp_lang',
    'set voice language to %1',
    [
      DD('L', [
        ['Indonesian', 'id-ID'],
        ['English', 'en-US']
      ])
    ],
    'sp',
    'lang',
    's'
  ],
  /* Extension: Text AI */
  ['ai_sentiment', 'AI: feeling of text %1', [T('T', 'I am very happy')], 'ai', 'sentiment', 'r', 'String'],
  ['ai_category', 'AI: group of word %1', [T('T', 'cat')], 'ai', 'category', 'r', 'String'],
  [
    'ai_translate',
    'AI: translate %1 to %2',
    [
      T('T', 'good morning'),
      DD('L', [
        ['English', 'en'],
        ['Indonesian', 'id']
      ])
    ],
    'ai',
    'translate',
    'r',
    'String'
  ],
  ['ai_words', 'AI: number of words in %1', [T('T', 'i like learning to code')], 'ai', 'words', 'r', 'Number'],
  ['ai_reply', 'AI: chatbot reply to %1', [T('T', 'hi')], 'ai', 'reply', 'r', 'String'],
  /* Extension: Robot */
  [
    'rb_face',
    'robot: face %1',
    [
      DD('F', [
        ['smile', 'smile'],
        ['sad', 'sad'],
        ['surprised', 'wow'],
        ['heart', 'heart'],
        ['wink', 'wink'],
        ['off', 'off']
      ])
    ],
    'rb',
    'face',
    's'
  ],
  ['rb_led', 'robot: light color %1', [COL('C', '#00cc66')], 'rb', 'led', 's'],
  ['rb_ledoff', 'robot: light off', [], 'rb', 'ledOff', 's'],
  /* like an ultrasonic sensor: how far the nearest sprite or the stage edge is in front of the sprite */
  ['rb_dist', 'robot: distance to obstacle', [], 'rb', 'sensorDist', 'r', 'Number'],
  [
    'rb_beep',
    'robot: beep note %1 for %2 seconds',
    [
      DD('N', [
        ['C', '261.63'],
        ['D', '293.66'],
        ['E', '329.63'],
        ['F', '349.23'],
        ['G', '392'],
        ['A', '440'],
        ['B', '493.88'],
        ['high C', '523.25']
      ]),
      N('S', 0.5)
    ],
    'rb',
    'beep',
    's'
  ],
  /* Extension: Shapes & text */
  [
    'sh_rect',
    'draw rectangle x: %1 y: %2 width: %3 height: %4 color %5',
    [N('X', -50), N('Y', 50), N('W', 100), N('H', 60), COL('C', '#4c97ff')],
    'sh',
    'rect',
    's'
  ],
  [
    'sh_circle',
    'draw circle x: %1 y: %2 radius: %3 color %4',
    [N('X', 0), N('Y', 0), N('R', 40), COL('C', '#ff6b3d')],
    'sh',
    'circle',
    's'
  ],
  [
    'sh_line',
    'draw line from x: %1 y: %2 to x: %3 y: %4 color %5',
    [N('X', -100), N('Y', -50), N('X2', 100), N('Y2', 50), COL('C', '#1b2540')],
    'sh',
    'line',
    's'
  ],
  [
    'sh_text',
    'write %1 at x: %2 y: %3 size %4 color %5',
    [T('T', 'Hello'), N('X', 0), N('Y', 0), N('S', 32), COL('C', '#1b2540')],
    'sh',
    'text',
    's'
  ],
  /* Extension: Score & lives */
  ['sc_set', 'set score to %1', [N('N', 0)], 'sc', 'scoreSet', 's'],
  ['sc_add', 'change score by %1', [N('N', 1)], 'sc', 'scoreAdd', 's'],
  ['sc_get', 'score', [], 'sc', 'scoreGet', 'r', 'Number'],
  ['lv_set', 'set lives to %1', [N('N', 3)], 'sc', 'livesSet', 's'],
  ['lv_add', 'change lives by %1', [N('N', -1)], 'sc', 'livesAdd', 's'],
  ['lv_get', 'lives', [], 'sc', 'livesGet', 'r', 'Number'],
  [
    'sc_hud',
    '%1 scoreboard',
    [
      DD('V', [
        ['show', '1'],
        ['hide', '0']
      ])
    ],
    'sc',
    'hud',
    's'
  ],
  /* Extension: Game (physics) */
  ['gm_setv', 'set speed x: %1 y: %2', [N('X', 0), N('Y', 0)], 'gm', 'setV', 's'],
  ['gm_jump', 'jump with power %1', [N('N', 12)], 'gm', 'jump', 's'],
  ['gm_phys', 'apply gravity %1', [N('G', 1)], 'gm', 'physics', 's'],
  ['gm_floor', 'set ground at y = %1', [N('N', -120)], 'gm', 'floor', 's'],
  ['gm_ground', 'on ground?', [], 'gm', 'onGround', 'r', 'Boolean']
];
export const ROW_BY_TYPE: Readonly<Record<string, Row>> = Object.fromEntries(ROWS.map((r) => [r[0], r]));

export type HatKind = 'flag' | 'key' | 'click' | 'stageclick' | 'msg' | 'bd' | 'clone';
export const HAT_KINDS: Readonly<Record<string, HatKind>> = {
  ev_start: 'flag',
  ev_key: 'key',
  ev_click: 'click',
  ev_stage: 'stageclick',
  ev_recv: 'msg',
  ev_bdswitch: 'bd',
  ev_clone: 'clone'
};

/** Category colours in the colour families students already know from Scratch, so a block's colour tells them where
 *  to find it (motion blue, looks purple, events yellow, control orange…). Every block of a category has exactly its
 *  category colour (tests/unit/palette.test.ts), lists share the Variables colour and all extensions share one teal.
 *  These colours are bright, so block text is dark (BLOCK_INK, WCAG AA ≥ 4.5:1; Looks is a touch lighter for that). */
const EXT = '#0FBD8C';
export const COLORS: Readonly<Record<string, string>> = {
  mo: '#4C97FF',
  lk: '#A374FF',
  sd: '#CF63CF',
  ev: '#FFBF00',
  ct: '#FFAB19',
  sn: '#5CB1D6',
  op: '#59C059',
  vr: '#FF8C1A',
  ls: '#FF8C1A',
  my: '#FF6680',
  pn: EXT,
  mu: EXT,
  sp: EXT,
  ai: EXT,
  rb: EXT,
  sh: EXT,
  sc: EXT,
  gm: EXT
};
/** dark text on every block */
export const BLOCK_INK = '#1B2540';
const col = (k: string): string => COLORS[k] ?? '#888888';

/* ---------- palette categories ---------- */
export const nb = (v: number | string): string => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
export const tb = (v: number | string): string => `<shadow type="text"><field name="TEXT">${v}</field></shadow>`;
export interface Category {
  id: string;
  name: string;
  c: string;
  core?: 1;
  ext?: 1;
  /** not shown for the stage */
  noStage?: 1;
  /** stage-only contents (the stage has no position/costume) */
  stageItems?: string[];
  custom?: string;
  /** a block type, or full block XML when it starts with '<' */
  items: string[];
}
/** core categories in the order students know from other block tools; extensions come after them */
export const CATS: Category[] = [
  {
    id: 'mo',
    name: 'Motion',
    c: col('mo'),
    core: 1,
    noStage: 1,
    items: [
      'mo_move',
      'mo_turn_r',
      'mo_turn_l',
      'mo_goto',
      'mo_random',
      'mo_glide',
      'mo_point',
      'mo_cx',
      'mo_cy',
      'mo_sx',
      'mo_sy',
      'mo_edge',
      'mo_x',
      'mo_y',
      'mo_dir',
      'mo_towards',
      'mo_gotot',
      'mo_glidet',
      'mo_rotstyle'
    ]
  },
  {
    id: 'lk',
    name: 'Looks',
    c: col('lk'),
    core: 1,
    stageItems: ['lk_backdrop', 'lk_nextbackdrop'],
    items: [
      'lk_say',
      'lk_sayfor',
      'lk_think',
      'lk_thinkfor',
      'lk_costume',
      'lk_nextcostume',
      'lk_backdrop',
      'lk_nextbackdrop',
      'lk_size',
      'lk_csize',
      'lk_ghost',
      'lk_show',
      'lk_hide',
      'lk_sizer',
      'lk_effect',
      'lk_ceffect',
      'lk_cleareffects',
      'lk_front',
      'lk_layer',
      'lk_costinfo',
      'lk_bdinfo'
    ]
  },
  { id: 'sd', name: 'Sound', c: col('sd'), core: 1, items: ['sd_play', 'sd_start', 'sd_stopall', 'sd_vol', 'sd_volr'] },
  {
    id: 'ev',
    name: 'Events',
    c: col('ev'),
    core: 1,
    items: ['ev_start', 'ev_key', 'ev_click', 'ev_stage', 'ev_recv', 'ev_bdswitch', 'ct_send', 'ct_sendwait']
  },
  {
    id: 'ct',
    name: 'Control',
    c: col('ct'),
    core: 1,
    items: [
      'ct_wait',
      `<block type="controls_repeat_ext"><value name="TIMES">${nb(10)}</value></block>`,
      'ct_forever',
      '<block type="controls_if"></block>',
      '<block type="controls_if"><mutation else="1"></mutation></block>',
      'ct_waituntil',
      '<block type="controls_whileUntil"><field name="MODE">UNTIL</field></block>',
      'ct_stop',
      'ct_stopother',
      'ev_clone',
      'ct_clone',
      'ct_delclone'
    ],
    stageItems: [
      'ct_wait',
      `<block type="controls_repeat_ext"><value name="TIMES">${nb(10)}</value></block>`,
      'ct_forever',
      '<block type="controls_if"></block>',
      '<block type="controls_if"><mutation else="1"></mutation></block>',
      'ct_waituntil',
      '<block type="controls_whileUntil"><field name="MODE">UNTIL</field></block>',
      'ct_stop',
      'ct_stopother',
      'ct_clone'
    ]
  },
  {
    id: 'sn',
    name: 'Sensing',
    c: col('sn'),
    core: 1,
    stageItems: [
      'sn_ask',
      'sn_answer',
      'sn_key',
      'sn_mx',
      'sn_my',
      'sn_md',
      'sn_timer',
      'sn_rtimer',
      'sn_of',
      'sn_now'
    ],
    items: [
      'sn_ask',
      'sn_answer',
      'sn_key',
      'sn_touch',
      'sn_edge',
      'sn_dist',
      'sn_mx',
      'sn_my',
      'sn_md',
      'sn_timer',
      'sn_rtimer',
      'sn_of',
      'sn_now'
    ]
  },
  {
    id: 'op',
    name: 'Operators',
    c: col('op'),
    core: 1,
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
      'op_mathop'
    ]
  },
  { id: 'var', name: 'Variables', c: col('vr'), core: 1, custom: 'KB_VARS', items: [] },
  { id: 'my', name: 'My Blocks', c: col('my'), core: 1, custom: 'KB_MYBLOCKS', items: [] },
  {
    id: 'pn',
    name: 'Pen',
    c: col('pn'),
    ext: 1,
    stageItems: ['pn_clear'],
    items: ['pn_down', 'pn_up', 'pn_color', 'pn_size', 'pn_stamp', 'pn_clear']
  },
  { id: 'mu', name: 'Music', c: col('mu'), ext: 1, items: ['mu_note', 'mu_rest', 'mu_drum', 'mu_instr', 'mu_tempo'] },
  { id: 'sp', name: 'Speech', c: col('sp'), ext: 1, items: ['sp_speak', 'sp_lang'] },
  {
    id: 'ai',
    name: 'AI Text',
    c: col('ai'),
    ext: 1,
    items: ['ai_sentiment', 'ai_category', 'ai_translate', 'ai_words', 'ai_reply']
  },
  { id: 'rb', name: 'Robot', c: col('rb'), ext: 1, items: ['rb_face', 'rb_led', 'rb_ledoff', 'rb_dist', 'rb_beep'] },
  { id: 'sh', name: 'Shapes', c: col('sh'), ext: 1, items: ['sh_rect', 'sh_circle', 'sh_line', 'sh_text'] },
  {
    id: 'sc',
    name: 'Score',
    c: col('sc'),
    ext: 1,
    items: ['sc_hud', 'sc_set', 'sc_add', 'sc_get', 'lv_set', 'lv_add', 'lv_get']
  },
  {
    id: 'gm',
    name: 'Physics',
    c: col('gm'),
    ext: 1,
    noStage: 1,
    items: ['gm_setv', 'gm_jump', 'gm_phys', 'gm_floor', 'gm_ground']
  }
];

/* ---------- extensions ---------- */
export interface Extension {
  id: string;
  name: string;
  c: string;
  d: string;
  icon: string;
}
export const EXTS: Extension[] = [
  {
    id: 'pn',
    name: 'Pen',
    c: col('pn'),
    d: 'Draw lines and shapes by moving sprites.',
    icon: 'M5 19l4-1 10-10-3-3L6 15z'
  },
  {
    id: 'mu',
    name: 'Music',
    c: col('mu'),
    d: 'Play notes and drums, and set the tempo and instrument.',
    icon: 'M9 18V6l10-2v12M9 18a3 3 0 11-3-3M19 16a3 3 0 11-3-3'
  },
  {
    id: 'sp',
    name: 'Speech',
    c: col('sp'),
    d: 'Sprites can talk out loud (English or Indonesian).',
    icon: 'M4 5h16v10H9l-5 4z'
  },
  {
    id: 'ai',
    name: 'AI Text',
    c: col('ai'),
    d: 'Simple AI made of rules and word lists (not a real AI model; works offline): feelings, word translator, word groups, chatbot.',
    icon: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z'
  },
  {
    id: 'rb',
    name: 'Virtual Robot',
    c: col('rb'),
    d: '8×8 LED face, color light, distance sensor and buzzer, like an educational robot.',
    icon: 'M6 8h12v10H6zM12 3v5M9 13h.01M15 13h.01'
  },
  {
    id: 'sh',
    name: 'Shapes & Text',
    c: col('sh'),
    d: 'Draw rectangles, circles, lines and text right on the stage.',
    icon: 'M4 4h8v8H4zM14 14a4 4 0 108 0 4 4 0 10-8 0'
  },
  {
    id: 'sc',
    name: 'Score & Lives',
    c: col('sc'),
    d: 'A ready-made scoreboard and lives for making games.',
    icon: 'M12 3l3 6 6 1-4.5 4.5L18 21l-6-3-6 3 1.5-6.5L3 10l6-1z'
  },
  {
    id: 'gm',
    name: 'Game Physics',
    c: col('gm'),
    d: 'Gravity, jumping and speed for platform games.',
    icon: 'M12 4v10m0 0l-4-4m4 4l4-4M5 20h14'
  }
];
export const EXTS_SOON: { name: string; d: string; c: string }[] = [
  { name: 'Camera & Face', d: 'Detect faces and objects with the camera. Needs self-hosting.', c: '#9966FF' },
  {
    name: 'Real Robot',
    d: 'Connect a microcontroller board (e.g. Arduino or ESP32) over USB/Bluetooth.',
    c: '#12B5CB'
  }
];
