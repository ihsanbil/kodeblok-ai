/* Registers every EduBlock block with Blockly (once, when this module loads), in the current language. */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';
import * as Id from 'blockly/msg/id';
import { registerFieldColour } from '@blockly/field-colour';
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
/* Since Blockly 11 the colour field lives in the @blockly/field-colour plugin */
registerFieldColour();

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
/* hat blocks (start of a script), forever, wait until, stop */
/* inline so the start block still shows its flag without a network or file access */
const GREEN_FLAG =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
      '<path d="M5 3v18" stroke="#2E8B3D" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
      '<path d="M6.5 4c3.2 1.6 6.2-1.6 9.4 0 .9.45 1.6 1.1 2.6 1.7v8c-3.2-1.6-6.2 1.6-9.4 0-.9-.45-1.6-1.1-2.6-1.7z" fill="#3FA95C"/>' +
      '</svg>'
  );
blocks.push(
  {
    type: 'ev_start',
    message0: t('when %1 clicked'),
    args0: [{ type: 'field_image', src: GREEN_FLAG, width: 20, height: 20, alt: t('green flag') }],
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
  {
    type: 'ct_forever',
    /* the mouth goes under the word, like the other C blocks */
    message0: t('forever'),
    message1: '%1',
    args1: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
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
    type: 'ct_stop',
    message0: t('stop %1'),
    args0: [
      {
        type: 'field_dropdown',
        name: 'S',
        options: trOpts([
          ['all', 'all'],
          ['this script', 'this']
        ])
      }
    ],
    previousStatement: null,
    style: 'ct_blocks'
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
  { type: 'ct_delclone', message0: t('delete this clone'), previousStatement: null, style: 'ct_blocks' }
);
Blockly.common.defineBlocksWithJsonArray(blocks);
