/* Mendaftarkan semua blok KodeBlok ke Blockly (sekali, saat modul dimuat). */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as Id from 'blockly/msg/id';
import { registerFieldColour } from '@blockly/field-colour';
import { dynamicOptions, KEYS, ROWS } from './catalog';

Blockly.setLocale(Id as unknown as Record<string, string>);
/* "peubah" terlalu teknis untuk anak: pakai "variabel" */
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
  } else b.output = out ?? null; /* null = keluaran bebas jenis */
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
  {
    type: 'ct_stop',
    message0: 'berhenti %1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'S',
        options: [
          ['semua', 'all'],
          ['skrip ini', 'this']
        ]
      }
    ],
    previousStatement: null,
    style: 'ct_blocks'
  },
  {
    type: 'ev_bdswitch',
    message0: 'saat latar berganti ke %1',
    args0: [
      {
        type: 'field_dropdown',
        name: 'B',
        options: () => {
          const l = dynamicOptions.backdrops();
          return l.length ? l : [['(kosong)', '']];
        }
      }
    ],
    nextStatement: null,
    style: 'ev_blocks'
  },
  { type: 'ev_clone', message0: 'saat aku mulai sebagai klon', nextStatement: null, style: 'ct_blocks' },
  { type: 'ct_delclone', message0: 'hapus klon ini', previousStatement: null, style: 'ct_blocks' }
);
Blockly.common.defineBlocksWithJsonArray(blocks);
