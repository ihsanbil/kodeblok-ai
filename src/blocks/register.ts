/* Mendaftarkan semua blok KodeBlok ke Blockly (sekali, saat modul dimuat). */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as Id from 'blockly/msg/id';
import { registerFieldColour } from '@blockly/field-colour';
import { KEYS, ROWS } from './catalog';

Blockly.setLocale(Id as unknown as Record<string, string>);
/* Sejak Blockly 11 field warna ada di plugin @blockly/field-colour */
registerFieldColour();

type JsonBlock = Record<string, unknown>;
const blocks: JsonBlock[] = ROWS.map(([type, msg, args, cat, , kind, out]) => {
  const b: JsonBlock = {
    type,
    message0: msg,
    args0: args.map((a) => Object.fromEntries(Object.entries(a).filter(([k]) => k !== 'd'))),
    inputsInline: true,
    style: cat + '_blocks'
  };
  if (kind === 's') {
    b.previousStatement = null;
    b.nextStatement = null;
  } else b.output = out;
  return b;
});
/* blok topi (awal skrip), ulangi terus, tunggu sampai, berhenti */
blocks.push(
  { type: 'ev_start', message0: 'saat ▶ Jalankan diklik', nextStatement: null, style: 'ev_blocks' },
  {
    type: 'ev_key',
    message0: 'saat tombol %1 ditekan',
    args0: [{ type: 'field_dropdown', name: 'K', options: KEYS }],
    nextStatement: null,
    style: 'ev_blocks'
  },
  { type: 'ev_click', message0: 'saat sprite ini diklik', nextStatement: null, style: 'ev_blocks' },
  { type: 'ev_stage', message0: 'saat panggung diklik', nextStatement: null, style: 'ev_blocks' },
  {
    type: 'ev_recv',
    message0: 'saat menerima pesan %1',
    args0: [{ type: 'field_input', name: 'M', text: 'sapa' }],
    nextStatement: null,
    style: 'ev_blocks'
  },
  {
    type: 'ct_forever',
    message0: 'ulangi terus %1',
    args0: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
    style: 'ct_blocks'
  },
  {
    type: 'ct_waituntil',
    message0: 'tunggu sampai %1',
    args0: [{ type: 'input_value', name: 'C', check: 'Boolean' }],
    previousStatement: null,
    nextStatement: null,
    style: 'ct_blocks'
  },
  { type: 'ct_stop', message0: 'berhenti semua', previousStatement: null, style: 'ct_blocks' }
);
Blockly.common.defineBlocksWithJsonArray(blocks);
