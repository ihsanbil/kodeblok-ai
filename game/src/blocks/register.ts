/* Registers every EduBlock block with Blockly (once, when this module loads), in the current language. */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';
import * as Id from 'blockly/msg/id';
import { FieldColour, type FieldColourFromJsonConfig } from '@blockly/field-colour';
import {
  dynamicOptions,
  KEYS,
  messageOpts,
  NEW_MSG,
  newMessages,
  ROWS,
  type Arg,
  type DropdownOptions
} from './catalog';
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
    VARIABLE_ALREADY_EXISTS_FOR_A_PARAMETER: "Nama '%1' sudah dipakai di blok buatan '%2'.",
    CANNOT_DELETE_VARIABLE_PROCEDURE: "Variabel '%1' tidak bisa dihapus karena dipakai blok buatan '%2'.",
    VARIABLES_GET_TOOLTIP: 'Nilai variabel ini.',
    VARIABLES_SET_TOOLTIP: 'Isi variabel ini dengan nilai.',
    MATH_CHANGE_TOOLTIP: "Tambahkan angka ke variabel '%1'."
  });
}
/* variable blocks read like the other blocks */
Blockly.Msg['VARIABLES_SET'] = t('set %1 to %2');
Blockly.Msg['MATH_CHANGE_TITLE'] = t('change %1 by %2');
/* C blocks (repeat, if, repeat until) have no "do" word next to their mouth: the word made the left arm as wide as
   the word and pushed the inner blocks far to the right. Students know these blocks without it. */
for (const k of [
  'CONTROLS_REPEAT_INPUT_DO',
  'CONTROLS_WHILEUNTIL_INPUT_DO',
  'CONTROLS_FOR_INPUT_DO',
  'CONTROLS_FOREACH_INPUT_DO',
  'CONTROLS_IF_MSG_THEN'
])
  Blockly.Msg[k] = '';
/* "if" and "if else" are separate palette blocks, so the if block has no gear (Blockly's editor for adding else-if
   parts), and "else" sits on its own row above its mouth instead of pushing the inner blocks to the right. */
Blockly.Msg['CONTROLS_IF_MSG_ELSE'] = '';
type IfBlock = Blockly.Block & { updateShape_?: () => void };
const fixElse = (b: Blockly.Block) => {
  const hasElse = !!b.getInput('ELSE');
  if (hasElse && !b.getInput('ELSE_LABEL')) {
    b.appendDummyInput('ELSE_LABEL').appendField(t('else'));
    b.moveInputBefore('ELSE_LABEL', 'ELSE');
  } else if (!hasElse && b.getInput('ELSE_LABEL')) b.removeInput('ELSE_LABEL');
};
const ifInit = Blockly.Blocks['controls_if'].init as (this: IfBlock) => void;
Blockly.Blocks['controls_if'].init = function (this: IfBlock) {
  ifInit.call(this);
  /* Blockly gives "if" the logic (Operators) colour; it lives in Control, so it takes the Control colour */
  this.setStyle('ct_blocks');
  if (this instanceof Blockly.BlockSvg) this.setMutator(null);
  const update = this.updateShape_;
  if (update)
    this.updateShape_ = function (this: IfBlock) {
      update.call(this);
      fixElse(this);
    };
  fixElse(this);
};
/* A text slot is a plain white bubble like a number slot: Blockly's "text" block draws quote marks around it */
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
/* Since Blockly 11 the colour field lives in the @blockly/field-colour plugin. Ours draws the chosen colour as a round
   dot, like the number inputs are round (owner's request 2026-12-22: the square looked bad). */
/** the colours offered in the picker: fewer than the plugin's 70, in a 7-wide grid */
export const PICKER_COLOURS = [
  '#ffffff',
  '#cccccc',
  '#999999',
  '#666666',
  '#333333',
  '#000000',
  '#663300',
  '#ff0000',
  '#ff6600',
  '#ff9900',
  '#ffcc00',
  '#ffff00',
  '#99ff99',
  '#33cc00',
  '#009900',
  '#00cccc',
  '#33ccff',
  '#3366ff',
  '#000099',
  '#6633ff',
  '#cc33cc',
  '#ff99ff',
  '#ffcccc',
  '#ffcc99',
  '#ffff99',
  '#ccffff',
  '#ccccff',
  '#993300'
];
/** "#rrggbb" of one pixel of the stage */
export const hexOf = (d: ArrayLike<number>): string =>
  '#' + [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0].map((v) => v.toString(16).padStart(2, '0')).join('');

/** Let the student tap a colour on the stage (for "touching colour?" and the pen). Tapping anywhere else, or Esc,
    cancels. Only reads the stage picture; nothing is drawn. */
function pickFromStage(done: (hex: string) => void): void {
  const c = document.getElementById('stage');
  if (!(c instanceof HTMLCanvasElement)) return;
  const hint = document.createElement('div');
  hint.className = 'kbPickHint';
  hint.setAttribute('role', 'status');
  hint.textContent = t('Tap a colour on the stage');
  document.body.append(hint);
  document.body.classList.add('kbPicking');
  const end = () => {
    document.body.classList.remove('kbPicking');
    hint.remove();
    removeEventListener('pointerdown', down, true);
    removeEventListener('keydown', key, true);
  };
  const down = (ev: PointerEvent) => {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (ev.target === c) {
      const r = c.getBoundingClientRect();
      const x = Math.min(c.width - 1, Math.max(0, Math.floor(((ev.clientX - r.left) * c.width) / r.width)));
      const y = Math.min(c.height - 1, Math.max(0, Math.floor(((ev.clientY - r.top) * c.height) / r.height)));
      try {
        /* copy the one pixel to a scratch canvas, so the stage itself is never read back */
        const one = document.createElement('canvas');
        one.width = one.height = 1;
        const g = one.getContext('2d', { willReadFrequently: true });
        g?.drawImage(c, x, y, 1, 1, 0, 0, 1, 1);
        const px = g?.getImageData(0, 0, 1, 1).data;
        if (px) done(hexOf(px));
      } catch {
        /* the stage picture can't be read: keep the colour as it was */
      }
    }
    end();
  };
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    end();
  };
  /* the click that opened this has already ended (click comes after pointerdown), so listen straight away */
  addEventListener('pointerdown', down, true);
  addEventListener('keydown', key, true);
}

export class FieldRoundColour extends FieldColour {
  static override fromJson(options: FieldColourFromJsonConfig): FieldRoundColour {
    return new this(options.colour, undefined, { colourOptions: PICKER_COLOURS, ...options });
  }
  protected override showEditor_(e?: MouseEvent): void {
    super.showEditor_(e);
    const box = Blockly.DropDownDiv.getContentDiv();
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'kbPickStage';
    b.textContent = t('Pick from the stage');
    b.addEventListener('click', () => {
      Blockly.DropDownDiv.hideIfOwner(this);
      pickFromStage((hex) => this.setValue(hex));
    });
    box.append(b);
    Blockly.DropDownDiv.repositionForWindowResize();
  }
  protected override updateSize_(margin?: number): void {
    super.updateSize_(margin);
    if (this.isFullBlockField()) return;
    this.size_.width = this.size_.height;
    this.positionBorderRect_();
  }
  protected override positionBorderRect_(): void {
    super.positionBorderRect_();
    const r = this.borderRect_;
    if (!r) return;
    const d = this.size_.height;
    r.setAttribute('rx', String(d / 2));
    r.setAttribute('ry', String(d / 2));
    r.classList.add('kbRoundColour');
  }
}
Blockly.fieldRegistry.register('field_colour', FieldRoundColour);

/** Message dropdown: accepts any message name (a project may use names the list doesn't know yet, and changing them
 *  silently would break the student's program) and always lists its own value. */
class FieldMessage extends Blockly.FieldDropdown {
  protected override doClassValidation_(value?: string): string | null {
    return typeof value === 'string' && value !== '' ? value : null;
  }
  override getOptions(useCache?: boolean): Blockly.MenuOption[] {
    const opts = super.getOptions(useCache);
    const cur = this.getValue();
    return cur && cur !== NEW_MSG && !opts.some((o) => o[1] === cur) ? [[cur, cur], ...opts] : opts;
  }
}
Blockly.fieldRegistry.register('field_message', FieldMessage);

/* Choosing "New message…" asks for a name and selects it; the dropdown itself never stores NEW_MSG. */
Blockly.Extensions.register('kb_message_field', function (this: Blockly.Block) {
  const field = this.getField('M') as FieldMessage | null;
  field?.setValidator((value: string) => {
    if (value !== NEW_MSG) return value;
    Blockly.dialog.prompt(t('New message name:'), '', (name) => {
      const n = name?.trim().slice(0, 40);
      if (!n) return;
      newMessages.add(n);
      field.setValue(n);
    });
    return null;
  });
});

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

/* "stop": "other scripts in sprite" lets blocks go under it, "all" and "this script" end the script */
Blockly.Extensions.register('kb_stop_shape', function (this: Blockly.Block) {
  const shape = (v: string) => {
    if (v === 'other') this.setNextStatement(true);
    else {
      this.nextConnection?.targetBlock()?.unplug(true);
      this.setNextStatement(false);
    }
  };
  this.getField('S')?.setValidator((v: string) => {
    shape(v);
    return v;
  });
});

/* "[property] of [Stage / sprite]": the properties depend on the chosen target */
const STAGE = '_stage_';
const SPRITE_PROPS: DropdownOptions = [
  ['x position', 'x'],
  ['y position', 'y'],
  ['direction', 'dir'],
  ['costume #', 'costume'],
  ['costume name', 'costumename'],
  ['size', 'size'],
  ['volume', 'volume']
];
const STAGE_PROPS: DropdownOptions = [
  ['backdrop #', 'backdrop'],
  ['backdrop name', 'backdropname'],
  ['volume', 'volume']
];
const propsFor = (target: unknown): DropdownOptions => trOpts(target === STAGE ? STAGE_PROPS : SPRITE_PROPS);
function ofProps(this: Blockly.FieldDropdown): Blockly.MenuOption[] {
  return propsFor(this.getSourceBlock()?.getFieldValue('T') ?? STAGE);
}
const ofTargets = (): DropdownOptions => [[t('Stage'), STAGE], ...dynamicOptions.sprites()];
/** the property menu keeps any saved value: the target field is read after it when a project loads */
class FieldOf extends Blockly.FieldDropdown {
  protected override doClassValidation_(value?: string): string | null {
    return typeof value === 'string' && value !== '' ? value : null;
  }
  override getOptions(useCache?: boolean): Blockly.MenuOption[] {
    const opts = super.getOptions(useCache);
    const cur = this.getValue();
    return cur && !opts.some((o) => o[1] === cur) ? [[cur, cur], ...opts] : opts;
  }
  override getText(): string {
    const cur = this.getValue();
    const o = this.getOptions(false).find((x) => x[1] === cur);
    return typeof o?.[0] === 'string' ? o[0] : String(cur ?? '');
  }
}
Blockly.fieldRegistry.register('field_of', FieldOf);
Blockly.Extensions.register('kb_of', function (this: Blockly.Block) {
  const p = this.getField('P');
  this.getField('T')?.setValidator((v: string) => {
    /* only when a student picks a target: while a project loads, the saved property must stay */
    if (this instanceof Blockly.BlockSvg && this.rendered && p) {
      const ok = propsFor(v).some((o) => o[1] === p.getValue());
      if (!ok) p.setValue(propsFor(v)[0]?.[1] ?? '');
    }
    return v;
  });
});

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
/** the green flag of the run button (our own drawing), shown in "when [flag] clicked" */
export const GREEN_FLAG =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5.5 3v18" stroke="#1E7A31" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M6.5 4.6c2.6-1.4 4.9 1.3 7.5 0 2.1-1 3.6-.9 4.8-.4v8.6c-1.2-.5-2.7-.6-4.8.4-2.6 1.3-4.9-1.4-7.5 0z" fill="#3DBE4F" stroke="#1E7A31" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  );
/* hat blocks (start of a script), the C blocks, stop, and "of" */
const mouthUnder = (label: string, name = 'DO') => ({
  message0: label,
  message1: '%1',
  args1: [{ type: 'input_statement', name }]
});
blocks.push(
  {
    type: 'ev_start',
    message0: t('when %1 clicked'),
    args0: [{ type: 'field_image', src: GREEN_FLAG, width: 24, height: 24, alt: t('green flag') }],
    nextStatement: null,
    style: 'ev_blocks'
  },
  {
    type: 'ev_key',
    message0: t('when %1 key pressed'),
    args0: [{ type: 'field_dropdown', name: 'K', options: trOpts(KEYS) }],
    nextStatement: null,
    style: 'ev_blocks'
  },
  { type: 'ev_click', message0: t('when this sprite clicked'), nextStatement: null, style: 'ev_blocks' },
  { type: 'ev_stage', message0: t('when stage clicked'), nextStatement: null, style: 'ev_blocks' },
  {
    type: 'ev_gt',
    message0: t('when %1 > %2'),
    args0: [
      {
        type: 'field_dropdown',
        name: 'W',
        options: trOpts([
          ['loudness', 'loudness'],
          ['timer', 'timer']
        ])
      },
      { type: 'input_value', name: 'V', check: 'Number' }
    ],
    inputsInline: true,
    nextStatement: null,
    style: 'ev_blocks'
  },
  {
    type: 'ev_recv',
    message0: t('when I receive %1'),
    args0: [{ type: 'field_message', name: 'M', options: messageOpts }],
    nextStatement: null,
    style: 'ev_blocks',
    extensions: ['kb_message_field']
  },
  /* the message menu inside "broadcast": a shadow block, so a reporter (e.g. join) can still be dropped in */
  {
    type: 'ev_msgmenu',
    message0: '%1',
    args0: [{ type: 'field_message', name: 'M', options: messageOpts }],
    output: 'String',
    style: 'ev_blocks',
    extensions: ['kb_message_field']
  },
  /* C blocks: the mouth goes under the words */
  {
    type: 'ct_repeat',
    ...mouthUnder(t('repeat %1')),
    args0: [{ type: 'input_value', name: 'TIMES', check: 'Number' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    style: 'ct_blocks'
  },
  { type: 'ct_forever', ...mouthUnder(t('forever')), previousStatement: null, style: 'ct_blocks' },
  {
    type: 'ct_if',
    ...mouthUnder(t('if %1 then')),
    args0: [{ type: 'input_value', name: 'C', check: 'Boolean' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    style: 'ct_blocks'
  },
  {
    type: 'ct_ifelse',
    ...mouthUnder(t('if %1 then')),
    args0: [{ type: 'input_value', name: 'C', check: 'Boolean' }],
    message2: t('else'),
    message3: '%1',
    args3: [{ type: 'input_statement', name: 'ELSE' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    style: 'ct_blocks'
  },
  {
    type: 'ct_waituntil',
    message0: t('wait until %1'),
    args0: [{ type: 'input_value', name: 'C', check: 'Boolean' }],
    previousStatement: null,
    nextStatement: null,
    style: 'ct_blocks'
  },
  {
    type: 'ct_until',
    ...mouthUnder(t('repeat until %1')),
    args0: [{ type: 'input_value', name: 'C', check: 'Boolean' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    style: 'ct_blocks'
  },
  {
    type: 'ct_stop',
    message0: t('stop %1'),
    args0: [
      {
        type: 'field_dropdown',
        name: 'S',
        options: trOpts([
          ['all', 'all'],
          ['this script', 'this'],
          ['other scripts in sprite', 'other']
        ])
      }
    ],
    previousStatement: null,
    style: 'ct_blocks',
    extensions: ['kb_stop_shape']
  },
  {
    type: 'ev_bdswitch',
    message0: t('when backdrop switches to %1'),
    args0: [
      {
        type: 'field_dropdown',
        name: 'B',
        options: () => {
          const l = dynamicOptions.backdrops();
          return l.length ? l : [[t('(empty)'), '']];
        }
      }
    ],
    nextStatement: null,
    style: 'ev_blocks'
  },
  { type: 'ev_clone', message0: t('when I start as a clone'), nextStatement: null, style: 'ct_blocks' },
  { type: 'ct_delclone', message0: t('delete this clone'), previousStatement: null, style: 'ct_blocks' },
  {
    type: 'sn_of',
    message0: t('%1 of %2'),
    args0: [
      { type: 'field_of', name: 'P', options: ofProps },
      { type: 'field_dropdown', name: 'T', options: ofTargets }
    ],
    inputsInline: true,
    output: null,
    style: 'sn_blocks',
    extensions: ['kb_of']
  }
);
Blockly.common.defineBlocksWithJsonArray(blocks);
