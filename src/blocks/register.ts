/* Registers every EduBlock block with Blockly (once, when this module loads), in the current language.
   Shapes and words follow the micro:bit block editor students know (docs/adr/0008-makecode-style-blocks.md):
   "on start", "forever" and events are blocks with a mouth that stand alone; loops and "if" say "do", "then", "else". */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';
import * as Id from 'blockly/msg/id';
import { GESTURES, ROWS, TOUCH_PINS, touchOpts, type Arg, type DropdownOptions } from './catalog';
import { ICONS } from '../hardware/microbit-data';
import { lang, t } from '../i18n';
import './myblocks';

Blockly.setLocale((lang === 'id' ? Id : En) as unknown as Record<string, string>);
if (lang === 'id') {
  /* Blockly's Indonesian says "peubah", which is too technical for children: use "variabel" */
  Object.assign(Blockly.Msg, {
    NEW_VARIABLE: 'Buat variabel...',
    NEW_VARIABLE_TITLE: 'Nama variabel baru:',
    RENAME_VARIABLE: 'Ganti nama variabel...',
    RENAME_VARIABLE_TITLE: "Ganti nama variabel '%1' menjadi:",
    DELETE_VARIABLE: "Hapus variabel '%1'",
    DELETE_VARIABLE_CONFIRMATION: "Hapus %1 blok yang memakai variabel '%2'?",
    VARIABLE_ALREADY_EXISTS: "Nama '%1' sudah dipakai.",
    VARIABLE_ALREADY_EXISTS_FOR_ANOTHER_TYPE: "Nama '%1' sudah dipakai (oleh %2).",
    VARIABLE_ALREADY_EXISTS_FOR_A_PARAMETER: "Nama '%1' sudah dipakai di fungsi '%2'.",
    CANNOT_DELETE_VARIABLE_PROCEDURE: "Variabel '%1' tidak bisa dihapus karena dipakai fungsi '%2'.",
    VARIABLES_GET_TOOLTIP: 'Nilai variabel ini.',
    VARIABLES_SET_TOOLTIP: 'Isi variabel ini dengan nilai.',
    MATH_CHANGE_TOOLTIP: "Tambahkan angka ke variabel '%1'."
  });
}
/* the words of Blockly's own blocks, as in the micro:bit block editor */
Object.assign(Blockly.Msg, {
  VARIABLES_SET: t('set %1 to %2'),
  MATH_CHANGE_TITLE: t('change %1 by %2'),
  LOGIC_BOOLEAN_TRUE: t('true'),
  LOGIC_BOOLEAN_FALSE: t('false'),
  LOGIC_OPERATION_AND: t('and'),
  LOGIC_OPERATION_OR: t('or'),
  LOGIC_NEGATE_TITLE: t('not %1'),
  CONTROLS_FLOW_STATEMENTS_OPERATOR_BREAK: t('break'),
  CONTROLS_FLOW_STATEMENTS_OPERATOR_CONTINUE: t('continue'),
  CONTROLS_IF_MSG_IF: t('if'),
  CONTROLS_IF_MSG_THEN: '',
  CONTROLS_IF_MSG_ELSE: ''
});

/* ---------- loops and "if": the word sits on its own row above the mouth ---------- */
/** "repeat 4 times / do": same type and input names as Blockly's block, so its generator still works */
Blockly.Blocks['controls_repeat_ext'] = {
  init(this: Blockly.Block) {
    this.jsonInit({
      message0: t('repeat %1 times'),
      args0: [{ type: 'input_value', name: 'TIMES', check: 'Number' }],
      message1: t('do'),
      message2: '%1',
      args2: [{ type: 'input_statement', name: 'DO' }],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      style: 'loops_blocks'
    });
  }
};
type IfBlock = Blockly.Block & { updateShape_?: () => void };
/** "if <> then" with the mouth below, and an "else" row above the else mouth */
const fixIf = (b: Blockly.Block) => {
  if (!b.getInput('THEN')) {
    b.appendDummyInput('THEN').appendField(t('then'));
    if (b.getInput('DO0')) b.moveInputBefore('THEN', 'DO0');
  }
  const hasElse = !!b.getInput('ELSE');
  if (hasElse && !b.getInput('ELSE_LABEL')) {
    b.appendDummyInput('ELSE_LABEL').appendField(t('else'));
    b.moveInputBefore('ELSE_LABEL', 'ELSE');
  } else if (!hasElse && b.getInput('ELSE_LABEL')) b.removeInput('ELSE_LABEL');
};
const ifInit = Blockly.Blocks['controls_if'].init as (this: IfBlock) => void;
Blockly.Blocks['controls_if'].init = function (this: IfBlock) {
  ifInit.call(this);
  this.setStyle('logic_blocks');
  this.setInputsInline(true);
  /* "if" and "if else" are separate palette blocks, so there is no gear for else-if parts */
  if (this instanceof Blockly.BlockSvg) this.setMutator(null);
  const update = this.updateShape_;
  if (update)
    this.updateShape_ = function (this: IfBlock) {
      update.call(this);
      fixIf(this);
    };
  fixIf(this);
};
/* A text slot is a plain bubble: Blockly's "text" block draws quote marks around it */
Blockly.Blocks['text'] = {
  init(this: Blockly.Block) {
    this.jsonInit({
      message0: '%1',
      args0: [{ type: 'field_input', name: 'TEXT', text: '' }],
      output: 'String',
      style: 'text_blocks'
    });
  }
};

/* ---------- "show leds": a 5x5 grid of LEDs to click or tap ---------- */
/** size of one LED in block units: big enough for a finger (about 28 px at the phone zoom) */
const LED_SIZE = 30;
/** one LED of the grid: a square that turns on and off when clicked */
export class FieldLed extends Blockly.Field<boolean> {
  override SERIALIZABLE = true;
  CURSOR = 'pointer';
  private led: SVGRectElement | null = null;
  static override fromJson(o: Blockly.FieldConfig & { checked?: unknown }): FieldLed {
    return new FieldLed(o.checked === true || o.checked === 'TRUE');
  }
  constructor(on = false) {
    super(on);
    this.size_ = new Blockly.utils.Size(LED_SIZE, LED_SIZE);
  }
  protected override doClassValidation_(v?: unknown): boolean | null {
    if (v === true || v === 'TRUE' || v === 'true') return true;
    if (v === false || v === 'FALSE' || v === 'false') return false;
    return null;
  }
  protected override initView(): void {
    /* inside a group of its own: the renderer paints every rect directly in a field group white */
    const g = Blockly.utils.dom.createSvgElement(Blockly.utils.Svg.G, { class: 'kbLedCell' }, this.fieldGroup_);
    this.led = Blockly.utils.dom.createSvgElement(
      Blockly.utils.Svg.RECT,
      { x: 2, y: 2, width: LED_SIZE - 4, height: LED_SIZE - 4, rx: 4, class: 'kbLed' },
      g
    );
  }
  protected override render_(): void {
    this.size_ = new Blockly.utils.Size(LED_SIZE, LED_SIZE);
    this.led?.classList.toggle('on', !!this.value_);
  }
  protected override showEditor_(): void {
    this.setValue(!this.value_);
  }
  protected override getText_(): string {
    return this.value_ ? '#' : '.';
  }
  override saveState(): boolean {
    return !!this.getValue();
  }
  override loadState(state: unknown): void {
    this.setValue(state);
  }
}
Blockly.fieldRegistry.register('field_led', FieldLed);
/** the LED names of "show leds": L<row><column> */
export const LED_NAMES = Array.from({ length: 25 }, (_, i) => `L${Math.floor(i / 5)}${i % 5}`);

/** a 5x5 picture as a small SVG, for the "show icon" menu */
const iconSrc = (bits: string) => {
  let r = '';
  for (let i = 0; i < 25; i++)
    r += `<rect x="${(i % 5) * 8 + 1}" y="${Math.floor(i / 5) * 8 + 1}" width="6" height="6" rx="1.5" fill="${bits[i] === '1' ? '#FF3B30' : '#3A1E6B'}"/>`;
  return (
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${r}</svg>`)
  );
};
const iconOptions = (): Blockly.MenuOption[] =>
  ICONS.map(([name, label, bits]) => [{ src: iconSrc(bits), width: 24, height: 24, alt: t(label) }, name]);

/** translate dropdown labels; the stored values stay the same in every language */
const trOpts = (o: DropdownOptions): DropdownOptions => o.map(([label, value]) => [t(label), value]);
function trArg(a: Arg): Record<string, unknown> {
  const out: Record<string, unknown> = Object.fromEntries(
    Object.entries(a).filter(([k]) => k !== 'd' && k !== 'shadow')
  );
  const o = a.options;
  /* dynamic lists (functions) translate their own fixed choices in catalog.ts */
  if (o && typeof o !== 'function') out.options = trOpts(o);
  if (a.variable) out.variable = t(a.variable);
  return out;
}

type JsonBlock = Record<string, unknown>;
const blocks: JsonBlock[] = ROWS.map(([type, msg, args, cat, , kind, out]) => {
  const b: JsonBlock = {
    type,
    message0: t(msg),
    args0: args.map(trArg),
    inputsInline: true,
    style: cat + '_blocks'
  };
  if (kind === 's') {
    b.previousStatement = null;
    b.nextStatement = null;
  } else b.output = out ?? null; /* null = output of any type */
  return b;
});

/** a block with a mouth that stands alone (no connection above or below): "on start", "forever", events */
const mouth = (type: string, msg: string, args: unknown[], cat: string): JsonBlock => ({
  type,
  message0: msg,
  args0: args,
  message1: '%1',
  args1: [{ type: 'input_statement', name: 'DO' }],
  inputsInline: true,
  style: cat + '_blocks'
});
const dd = (name: string, o: DropdownOptions) => ({ type: 'field_dropdown', name, options: trOpts(o) });
const ledRows = Array.from({ length: 5 }, (_, r) => ({
  [`message${r + 1}`]: '%1 %2 %3 %4 %5',
  [`args${r + 1}`]: Array.from({ length: 5 }, (_, c) => ({ type: 'field_led', name: `L${r}${c}`, checked: false }))
}));
blocks.push(
  mouth('mb_onstart', t('on start'), [], 'basic'),
  mouth('mb_forever', t('forever'), [], 'basic'),
  Object.assign(
    {
      type: 'mb_showleds',
      message0: t('show leds'),
      previousStatement: null,
      nextStatement: null,
      style: 'basic_blocks'
    },
    ...ledRows
  ),
  {
    type: 'mb_showicon',
    message0: t('show icon %1'),
    args0: [{ type: 'field_dropdown', name: 'I', options: iconOptions }],
    previousStatement: null,
    nextStatement: null,
    style: 'basic_blocks'
  },
  mouth(
    'mb_onbutton',
    t('on button %1 pressed'),
    [
      dd('B', [
        ['A', 'A'],
        ['B', 'B'],
        ['A+B', 'AB']
      ])
    ],
    'input'
  ),
  mouth('mb_ongesture', t('on %1'), [dd('G', GESTURES)], 'input'),
  mouth('mb_onpin', t('on pin %1 pressed'), [dd('P', TOUCH_PINS)], 'input'),
  mouth(
    'mb_onlogo',
    t('on logo %1'),
    [
      dd('E', [
        ['pressed', 'pressed'],
        ['released', 'released']
      ])
    ],
    'input'
  ),
  mouth('rd_onnum', t('on radio received number'), [], 'radio'),
  mouth('rd_onstr', t('on radio received string'), [], 'radio'),
  mouth('bd_ontouch', t('on touch pin %1'), [{ type: 'field_dropdown', name: 'P', options: touchOpts }], 'touch'),
  mouth('mq_onmsg', t('on MQTT message received'), [], 'mqtt'),
  mouth('bt_onrecv', t('on Bluetooth received'), [], 'ble'),
  mouth('lp_every', t('every %1 ms'), [{ type: 'input_value', name: 'MS', check: 'Number' }], 'loops'),
  {
    type: 'lp_while',
    message0: t('while %1'),
    args0: [{ type: 'input_value', name: 'C', check: 'Boolean' }],
    message1: t('do'),
    message2: '%1',
    args2: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
    style: 'loops_blocks'
  },
  {
    type: 'lp_for',
    message0: t('for %1 from 0 to %2'),
    args0: [
      { type: 'field_variable', name: 'VAR', variable: t('index') },
      { type: 'input_value', name: 'TO', check: 'Number' }
    ],
    message1: t('do'),
    message2: '%1',
    args2: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
    style: 'loops_blocks'
  },
  {
    type: 'lp_foreach',
    message0: t('for element %1 of %2'),
    args0: [
      { type: 'field_variable', name: 'VAR', variable: t('value') },
      { type: 'field_variable', name: 'L', variable: t('list'), variableTypes: ['List'], defaultType: 'List' }
    ],
    message1: t('do'),
    message2: '%1',
    args2: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
    style: 'loops_blocks'
  }
);
Blockly.common.defineBlocksWithJsonArray(blocks);

/* Blockly's built-in blocks take the colour of their category */
for (const [type, style] of [
  ['controls_flow_statements', 'loops_blocks'],
  ['logic_compare', 'logic_blocks'],
  ['logic_operation', 'logic_blocks'],
  ['logic_negate', 'logic_blocks'],
  ['logic_boolean', 'logic_blocks'],
  ['math_number', 'math_blocks'],
  ['math_arithmetic', 'math_blocks']
] as const) {
  const init = Blockly.Blocks[type].init as (this: Blockly.Block) => void;
  Blockly.Blocks[type].init = function (this: Blockly.Block) {
    init.call(this);
    this.setStyle(style);
  };
}
