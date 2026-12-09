/* Katalog blok KodeBlok: tabel blok, kategori palet, dan ekstensi.
   Satu baris tabel = definisi + pemanggilan runtime (api.<fn>) + jenis blok. Lihat AGENTS.md §3 "Blok baru". */

export type DropdownOptions = [string, string][];
export interface Arg {
  type: 'input_value' | 'field_colour' | 'field_dropdown' | 'field_input' | 'field_variable';
  /** field_variable: jenis variabel ('' = variabel biasa, 'List' = daftar) */
  variableTypes?: string[];
  defaultType?: string;
  variable?: string;
  name: string;
  check?: string;
  /** nilai bawaan untuk bayangan (shadow) di palet */
  d?: string | number;
  colour?: string;
  options?: DropdownOptions | (() => DropdownOptions);
}
/** [tipe, pesan, argumen, kategori, fungsi api, jenis (s=perintah, r=nilai, b=benar/salah), output] */
export type Row = [string, string, Arg[], string, string, 's' | 'r' | 'b', string?];

const N = (name: string, d: number | string): Arg => ({ type: 'input_value', name, check: 'Number', d });
const T = (name: string, d: string): Arg => ({ type: 'input_value', name, d });
const COL = (name: string, c: string): Arg => ({ type: 'field_colour', name, colour: c });
const DD = (name: string, o: Arg['options']): Arg => ({ type: 'field_dropdown', name, options: o });
/** pilihan variabel daftar (list) */
const LV = (name = 'L'): Arg => ({
  type: 'field_variable',
  name,
  variable: 'daftarku',
  variableTypes: ['List'],
  defaultType: 'List'
});
/** pilihan variabel biasa */
const VV = (name = 'VAR'): Arg => ({ type: 'field_variable', name, variable: 'variabelku' });

/* ---------- opsi dropdown dinamis (mengikuti proyek; diisi oleh aplikasi) ---------- */
export const dynamicOptions = {
  costumes: (): DropdownOptions => [],
  backdrops: (): DropdownOptions => [],
  sounds: (): DropdownOptions => [],
  sprites: (): DropdownOptions => []
};
const opt = (fn: () => DropdownOptions) => (): DropdownOptions => {
  const l = fn();
  return l.length ? l : [['(kosong)', '']];
};
const costumeOpts = opt(() => dynamicOptions.costumes());
const backdropOpts = opt(() => dynamicOptions.backdrops());
const soundOpts = opt(() => dynamicOptions.sounds());
const spriteOpts = opt(() => dynamicOptions.sprites());
/* sasaran gerak/sensor: mouse, posisi acak, atau sprite lain */
const MOUSE: [string, string] = ['penunjuk mouse', '_mouse_'];
const towardsOpts = (): DropdownOptions => [MOUSE, ...dynamicOptions.sprites()];
const gotoOpts = (): DropdownOptions => [['posisi acak', '_random_'], MOUSE, ...dynamicOptions.sprites()];
const cloneOpts = (): DropdownOptions => [['diriku', '_self_'], ...dynamicOptions.sprites()];
export const KEYS: DropdownOptions = [
  ['spasi', ' '],
  ['panah atas', 'ArrowUp'],
  ['panah bawah', 'ArrowDown'],
  ['panah kiri', 'ArrowLeft'],
  ['panah kanan', 'ArrowRight'],
  ['a', 'a'],
  ['d', 'd'],
  ['w', 'w'],
  ['s', 's']
];

const FX: DropdownOptions = [
  ['warna', 'color'],
  ['kecerahan', 'brightness'],
  ['transparan', 'ghost']
];

export const ROWS: Row[] = [
  /* Peristiwa */
  ['ct_send', 'kirim pesan %1', [T('T', 'sapa')], 'ev', 'send', 's'],
  /* Gerak */
  ['mo_move', 'geser %1 langkah', [N('N', 50)], 'mo', 'move', 's'],
  ['mo_turn_r', 'putar ↻ %1 derajat', [N('N', 15)], 'mo', 'turnR', 's'],
  ['mo_turn_l', 'putar ↺ %1 derajat', [N('N', 15)], 'mo', 'turnL', 's'],
  ['mo_goto', 'ke x: %1 y: %2', [N('X', 0), N('Y', 0)], 'mo', 'goto', 's'],
  ['mo_random', 'ke posisi acak', [], 'mo', 'randpos', 's'],
  ['mo_glide', 'meluncur %1 detik ke x: %2 y: %3', [N('S', 1), N('X', 100), N('Y', 50)], 'mo', 'glide', 's'],
  ['mo_point', 'hadap arah %1', [N('N', 90)], 'mo', 'point', 's'],
  ['mo_cx', 'ubah x sebesar %1', [N('N', 10)], 'mo', 'changeX', 's'],
  ['mo_cy', 'ubah y sebesar %1', [N('N', 10)], 'mo', 'changeY', 's'],
  ['mo_sx', 'atur x ke %1', [N('N', 0)], 'mo', 'setX', 's'],
  ['mo_sy', 'atur y ke %1', [N('N', 0)], 'mo', 'setY', 's'],
  ['mo_edge', 'pantul jika menyentuh tepi', [], 'mo', 'edge', 's'],
  ['mo_x', 'posisi x', [], 'mo', 'getX', 'r', 'Number'],
  ['mo_y', 'posisi y', [], 'mo', 'getY', 'r', 'Number'],
  ['mo_dir', 'arah', [], 'mo', 'getDir', 'r', 'Number'],
  ['mo_towards', 'hadap ke %1', [DD('T', towardsOpts)], 'mo', 'pointTowards', 's'],
  ['mo_gotot', 'ke %1', [DD('T', gotoOpts)], 'mo', 'gotoTarget', 's'],
  ['mo_glidet', 'meluncur %1 detik ke %2', [N('S', 1), DD('T', gotoOpts)], 'mo', 'glideTo', 's'],
  [
    'mo_rotstyle',
    'atur gaya putar %1',
    [
      DD('R', [
        ['semua arah', 'all'],
        ['kiri-kanan', 'lr'],
        ['tidak berputar', 'none']
      ])
    ],
    'mo',
    'rotStyle',
    's'
  ],
  /* Tampilan */
  ['lk_say', 'katakan %1', [T('T', 'Halo!')], 'lk', 'say', 's'],
  ['lk_sayfor', 'katakan %1 selama %2 detik', [T('T', 'Halo!'), N('S', 2)], 'lk', 'say', 's'],
  ['lk_think', 'pikirkan %1', [T('T', 'Hmm...')], 'lk', 'think', 's'],
  ['lk_thinkfor', 'pikirkan %1 selama %2 detik', [T('T', 'Hmm...'), N('S', 2)], 'lk', 'think', 's'],
  ['lk_costume', 'ganti kostum jadi %1', [DD('C', costumeOpts)], 'lk', 'costume', 's'],
  ['lk_nextcostume', 'kostum berikutnya', [], 'lk', 'nextCostume', 's'],
  ['lk_backdrop', 'ganti latar jadi %1', [DD('B', backdropOpts)], 'lk', 'backdrop', 's'],
  ['lk_nextbackdrop', 'latar berikutnya', [], 'lk', 'nextBackdrop', 's'],
  ['lk_size', 'atur ukuran jadi %1 %', [N('N', 100)], 'lk', 'size', 's'],
  ['lk_csize', 'ubah ukuran sebesar %1', [N('N', 10)], 'lk', 'changeSize', 's'],
  ['lk_ghost', 'atur transparan jadi %1 %', [N('N', 50)], 'lk', 'ghost', 's'],
  ['lk_show', 'tampilkan', [], 'lk', 'show', 's'],
  ['lk_hide', 'sembunyikan', [], 'lk', 'hide', 's'],
  ['lk_sizer', 'ukuran', [], 'lk', 'getSize', 'r', 'Number'],
  ['lk_effect', 'atur efek %1 ke %2', [DD('E', FX), N('N', 50)], 'lk', 'setEffect', 's'],
  ['lk_ceffect', 'ubah efek %1 sebesar %2', [DD('E', FX), N('N', 25)], 'lk', 'changeEffect', 's'],
  ['lk_cleareffects', 'hapus efek gambar', [], 'lk', 'clearEffects', 's'],
  [
    'lk_front',
    'pindah ke lapisan %1',
    [
      DD('P', [
        ['paling depan', 'front'],
        ['paling belakang', 'back']
      ])
    ],
    'lk',
    'layerTo',
    's'
  ],
  ['lk_layer', 'maju %1 lapisan', [N('N', 1)], 'lk', 'layerBy', 's'],
  [
    'lk_costinfo',
    'kostum %1',
    [
      DD('K', [
        ['nomor', 'number'],
        ['nama', 'name']
      ])
    ],
    'lk',
    'costumeInfo',
    'r'
  ],
  [
    'lk_bdinfo',
    'latar %1',
    [
      DD('K', [
        ['nomor', 'number'],
        ['nama', 'name']
      ])
    ],
    'lk',
    'backdropInfo',
    'r'
  ],
  /* Suara */
  ['sd_play', 'mainkan suara %1 sampai selesai', [DD('S', soundOpts)], 'sd', 'playWait', 's'],
  ['sd_start', 'mulai suara %1', [DD('S', soundOpts)], 'sd', 'play', 's'],
  ['sd_vol', 'atur volume ke %1 %', [N('N', 100)], 'sd', 'volume', 's'],
  ['sd_volr', 'volume', [], 'sd', 'getVolume', 'r', 'Number'],
  ['sd_stopall', 'hentikan semua suara', [], 'sd', 'stopSounds', 's'],
  /* Kontrol */
  ['ct_wait', 'tunggu %1 detik', [N('S', 1)], 'ct', 'wait', 's'],
  ['ct_sendwait', 'kirim pesan %1 dan tunggu', [T('T', 'sapa')], 'ev', 'sendWait', 's'],
  ['ct_stopother', 'hentikan skrip lain di sprite ini', [], 'ct', 'stopOthers', 's'],
  ['ct_clone', 'buat klon dari %1', [DD('T', cloneOpts)], 'ct', 'clone', 's'],
  /* Sensor */
  ['sn_ask', 'tanya %1 dan tunggu', [T('T', 'Siapa namamu?')], 'sn', 'ask', 's'],
  ['sn_answer', 'jawaban', [], 'sn', 'getAnswer', 'r', 'String'],
  ['sn_key', 'tombol %1 ditekan?', [DD('K', KEYS)], 'sn', 'key', 'r', 'Boolean'],
  ['sn_touch', 'menyentuh %1 ?', [DD('W', spriteOpts)], 'sn', 'touch', 'r', 'Boolean'],
  ['sn_edge', 'menyentuh tepi?', [], 'sn', 'touchEdge', 'r', 'Boolean'],
  ['sn_mx', 'mouse x', [], 'sn', 'mouseX', 'r', 'Number'],
  ['sn_my', 'mouse y', [], 'sn', 'mouseY', 'r', 'Number'],
  ['sn_md', 'mouse ditekan?', [], 'sn', 'mouseDown', 'r', 'Boolean'],
  ['sn_timer', 'timer', [], 'sn', 'timer', 'r', 'Number'],
  ['sn_rtimer', 'reset timer', [], 'sn', 'resetTimer', 's'],
  ['sn_dist', 'jarak ke %1', [DD('T', towardsOpts)], 'sn', 'distanceTo', 'r', 'Number'],
  [
    'sn_of',
    '%1 dari %2',
    [
      DD('P', [
        ['posisi x', 'x'],
        ['posisi y', 'y'],
        ['arah', 'dir'],
        ['ukuran', 'size'],
        ['nomor kostum', 'costume']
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
    'sekarang: %1',
    [
      DD('P', [
        ['tahun', 'year'],
        ['bulan', 'month'],
        ['tanggal', 'date'],
        ['hari ke- (Minggu=1)', 'day'],
        ['jam', 'hour'],
        ['menit', 'minute'],
        ['detik', 'second']
      ])
    ],
    'sn',
    'now',
    'r',
    'Number'
  ],
  /* Operator */
  ['op_letter', 'huruf ke %1 dari %2', [N('N', 1), T('T', 'apel')], 'op', 'letter', 'r', 'String'],
  ['op_len', 'panjang %1', [T('T', 'apel')], 'op', 'length', 'r', 'Number'],
  ['op_contains', '%1 mengandung %2 ?', [T('A', 'apel'), T('B', 'a')], 'op', 'contains', 'b', 'Boolean'],
  [
    'op_mathop',
    '%1 dari %2',
    [
      DD('F', [
        ['nilai mutlak', 'abs'],
        ['bulatkan ke bawah', 'floor'],
        ['bulatkan ke atas', 'ceiling'],
        ['akar kuadrat', 'sqrt'],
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
  /* Variabel & daftar */
  ['vr_show', 'tampilkan variabel %1', [VV()], 'vr', 'showVar', 's'],
  ['vr_hide', 'sembunyikan variabel %1', [VV()], 'vr', 'hideVar', 's'],
  ['ls_add', 'tambahkan %1 ke %2', [T('T', 'benda'), LV()], 'ls', 'listAdd', 's'],
  ['ls_del', 'hapus item ke-%1 dari %2', [N('N', 1), LV()], 'ls', 'listDelete', 's'],
  ['ls_clear', 'hapus semua isi %1', [LV()], 'ls', 'listClear', 's'],
  ['ls_insert', 'sisipkan %1 di posisi %2 dari %3', [T('T', 'benda'), N('N', 1), LV()], 'ls', 'listInsert', 's'],
  ['ls_replace', 'ganti item ke-%1 dari %2 dengan %3', [N('N', 1), LV(), T('T', 'benda')], 'ls', 'listReplace', 's'],
  ['ls_item', 'item ke-%1 dari %2', [N('N', 1), LV()], 'ls', 'listItem', 'r'],
  ['ls_index', 'posisi %1 di %2', [T('T', 'benda'), LV()], 'ls', 'listIndex', 'r', 'Number'],
  ['ls_len', 'panjang daftar %1', [LV()], 'ls', 'listLength', 'r', 'Number'],
  ['ls_has', '%1 berisi %2 ?', [LV(), T('T', 'benda')], 'ls', 'listContains', 'b', 'Boolean'],
  ['ls_show', 'tampilkan daftar %1', [LV()], 'ls', 'showList', 's'],
  ['ls_hide', 'sembunyikan daftar %1', [LV()], 'ls', 'hideList', 's'],
  /* Ekstensi: Pena */
  ['pn_down', 'pena turun', [], 'pn', 'penDown', 's'],
  ['pn_up', 'pena naik', [], 'pn', 'penUp', 's'],
  ['pn_color', 'warna pena %1', [COL('C', '#ff3355')], 'pn', 'penColor', 's'],
  ['pn_size', 'ukuran pena %1', [N('N', 3)], 'pn', 'penSize', 's'],
  ['pn_stamp', 'cap sprite', [], 'pn', 'stamp', 's'],
  ['pn_clear', 'hapus semua gambar', [], 'pn', 'clearPen', 's'],
  /* Ekstensi: Musik */
  ['mu_note', 'mainkan nada %1 selama %2 ketukan', [N('N', 60), N('B', 0.5)], 'mu', 'note', 's'],
  ['mu_rest', 'istirahat %1 ketukan', [N('B', 0.5)], 'mu', 'rest', 's'],
  [
    'mu_drum',
    'mainkan drum %1 selama %2 ketukan',
    [
      DD('D', [
        ['bass', 'drum'],
        ['snare', 'snare'],
        ['hi-hat', 'hihat'],
        ['tepuk', 'tepuk']
      ]),
      N('B', 0.25)
    ],
    'mu',
    'drum',
    's'
  ],
  [
    'mu_instr',
    'atur instrumen %1',
    [
      DD('I', [
        ['piano', 'triangle'],
        ['organ', 'square'],
        ['gitar', 'sawtooth'],
        ['suling', 'sine']
      ])
    ],
    'mu',
    'instrument',
    's'
  ],
  ['mu_tempo', 'atur tempo ke %1 bpm', [N('N', 120)], 'mu', 'tempo', 's'],
  /* Ekstensi: Bicara */
  ['sp_speak', 'ucapkan %1', [T('T', 'Halo, aku robot')], 'sp', 'speak', 's'],
  [
    'sp_lang',
    'atur bahasa suara %1',
    [
      DD('L', [
        ['Indonesia', 'id-ID'],
        ['Inggris', 'en-US']
      ])
    ],
    'sp',
    'lang',
    's'
  ],
  /* Ekstensi: AI Teks */
  ['ai_sentiment', 'AI: perasaan dari teks %1', [T('T', 'Aku senang sekali')], 'ai', 'sentiment', 'r', 'String'],
  ['ai_category', 'AI: golongan dari kata %1', [T('T', 'kucing')], 'ai', 'category', 'r', 'String'],
  [
    'ai_translate',
    'AI: terjemahkan %1 ke %2',
    [
      T('T', 'selamat pagi'),
      DD('L', [
        ['Inggris', 'en'],
        ['Indonesia', 'id']
      ])
    ],
    'ai',
    'translate',
    'r',
    'String'
  ],
  ['ai_words', 'AI: jumlah kata dari %1', [T('T', 'aku suka belajar coding')], 'ai', 'words', 'r', 'Number'],
  ['ai_reply', 'AI: balasan chatbot untuk %1', [T('T', 'halo')], 'ai', 'reply', 'r', 'String'],
  /* Ekstensi: Robot */
  [
    'rb_face',
    'robot: wajah %1',
    [
      DD('F', [
        ['senyum', 'smile'],
        ['sedih', 'sad'],
        ['kaget', 'wow'],
        ['hati', 'heart'],
        ['kedip', 'wink'],
        ['mati', 'off']
      ])
    ],
    'rb',
    'face',
    's'
  ],
  ['rb_led', 'robot: lampu warna %1', [COL('C', '#00cc66')], 'rb', 'led', 's'],
  [
    'rb_beep',
    'robot: bunyi nada %1 selama %2 detik',
    [
      DD('N', [
        ['C', '261.63'],
        ['D', '293.66'],
        ['E', '329.63'],
        ['F', '349.23'],
        ['G', '392'],
        ['A', '440'],
        ['B', '493.88'],
        ['C tinggi', '523.25']
      ]),
      N('S', 0.5)
    ],
    'rb',
    'beep',
    's'
  ],
  /* Ekstensi: Bentuk & teks */
  [
    'sh_rect',
    'gambar persegi x: %1 y: %2 lebar: %3 tinggi: %4 warna %5',
    [N('X', -50), N('Y', 50), N('W', 100), N('H', 60), COL('C', '#4c97ff')],
    'sh',
    'rect',
    's'
  ],
  [
    'sh_circle',
    'gambar lingkaran x: %1 y: %2 jari-jari: %3 warna %4',
    [N('X', 0), N('Y', 0), N('R', 40), COL('C', '#ff6b3d')],
    'sh',
    'circle',
    's'
  ],
  [
    'sh_line',
    'gambar garis dari x: %1 y: %2 ke x: %3 y: %4 warna %5',
    [N('X', -100), N('Y', -50), N('X2', 100), N('Y2', 50), COL('C', '#1b2540')],
    'sh',
    'line',
    's'
  ],
  [
    'sh_text',
    'tulis %1 di x: %2 y: %3 ukuran %4 warna %5',
    [T('T', 'Halo'), N('X', 0), N('Y', 0), N('S', 32), COL('C', '#1b2540')],
    'sh',
    'text',
    's'
  ],
  /* Ekstensi: Skor & nyawa */
  ['sc_set', 'atur skor ke %1', [N('N', 0)], 'sc', 'scoreSet', 's'],
  ['sc_add', 'ubah skor sebesar %1', [N('N', 1)], 'sc', 'scoreAdd', 's'],
  ['sc_get', 'skor', [], 'sc', 'scoreGet', 'r', 'Number'],
  ['lv_set', 'atur nyawa ke %1', [N('N', 3)], 'sc', 'livesSet', 's'],
  ['lv_add', 'ubah nyawa sebesar %1', [N('N', -1)], 'sc', 'livesAdd', 's'],
  ['lv_get', 'nyawa', [], 'sc', 'livesGet', 'r', 'Number'],
  [
    'sc_hud',
    '%1 papan skor',
    [
      DD('V', [
        ['tampilkan', '1'],
        ['sembunyikan', '0']
      ])
    ],
    'sc',
    'hud',
    's'
  ],
  /* Ekstensi: Permainan (fisika) */
  ['gm_setv', 'atur kecepatan x: %1 y: %2', [N('X', 0), N('Y', 0)], 'gm', 'setV', 's'],
  ['gm_jump', 'lompat dengan kekuatan %1', [N('N', 12)], 'gm', 'jump', 's'],
  ['gm_phys', 'terapkan gravitasi %1', [N('G', 1)], 'gm', 'physics', 's'],
  ['gm_floor', 'atur tanah di y = %1', [N('N', -120)], 'gm', 'floor', 's'],
  ['gm_ground', 'di tanah?', [], 'gm', 'onGround', 'r', 'Boolean']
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

export const COLORS: Readonly<Record<string, string>> = {
  ev: '#FFBF00',
  op: '#59C059',
  vr: '#FF8C1A',
  ls: '#FF661A',
  my: '#FF6680',
  mo: '#4C97FF',
  lk: '#9966FF',
  sd: '#CF63CF',
  ct: '#FFAB19',
  sn: '#5CB1D6',
  pn: '#0FBD8C',
  mu: '#E056A0',
  sp: '#F2994A',
  ai: '#E64980',
  rb: '#12B5CB',
  sh: '#3E8E7E',
  sc: '#F2B01E',
  gm: '#6C63FF'
};
const col = (k: string): string => COLORS[k] ?? '#888888';

/* ---------- kategori palet ---------- */
export const nb = (v: number | string): string => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
export const tb = (v: number | string): string => `<shadow type="text"><field name="TEXT">${v}</field></shadow>`;
export interface Category {
  id: string;
  name: string;
  c: string;
  core?: 1;
  ext?: 1;
  /** tidak ditampilkan untuk panggung */
  noStage?: 1;
  /** isi khusus untuk panggung (panggung tidak punya posisi/kostum) */
  stageItems?: string[];
  custom?: string;
  /** tipe blok, atau XML blok utuh bila diawali '<' */
  items: string[];
}
export const CATS: Category[] = [
  {
    id: 'ev',
    name: 'Peristiwa',
    c: col('ev'),
    core: 1,
    items: ['ev_start', 'ev_key', 'ev_click', 'ev_stage', 'ev_recv', 'ev_bdswitch', 'ct_send', 'ct_sendwait']
  },
  {
    id: 'mo',
    name: 'Gerak',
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
    name: 'Tampilan',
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
  { id: 'sd', name: 'Suara', c: col('sd'), core: 1, items: ['sd_play', 'sd_start', 'sd_stopall', 'sd_vol', 'sd_volr'] },
  {
    id: 'ct',
    name: 'Kontrol',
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
    name: 'Sensor',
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
    name: 'Operator',
    c: '#59C059',
    core: 1,
    items: [
      `<block type="math_arithmetic"><value name="A">${nb(1)}</value><value name="B">${nb(1)}</value></block>`,
      `<block type="math_random_int"><value name="FROM">${nb(1)}</value><value name="TO">${nb(10)}</value></block>`,
      `<block type="math_modulo"><value name="DIVIDEND">${nb(10)}</value><value name="DIVISOR">${nb(3)}</value></block>`,
      `<block type="math_round"><value name="NUM">${nb('3.7')}</value></block>`,
      '<block type="logic_compare"></block>',
      '<block type="logic_operation"></block>',
      '<block type="logic_negate"></block>',
      '<block type="logic_boolean"></block>',
      '<block type="math_number"></block>',
      '<block type="text"></block>',
      '<block type="text_join"></block>',
      'op_letter',
      'op_len',
      'op_contains',
      'op_mathop'
    ]
  },
  { id: 'var', name: 'Variabel', c: col('vr'), core: 1, custom: 'KB_VARS', items: [] },
  { id: 'ls', name: 'Daftar', c: col('ls'), core: 1, custom: 'KB_LISTS', items: [] },
  { id: 'my', name: 'Blok Buatanku', c: col('my'), core: 1, custom: 'PROCEDURE', items: [] },
  {
    id: 'pn',
    name: 'Pena',
    c: col('pn'),
    ext: 1,
    stageItems: ['pn_clear'],
    items: ['pn_down', 'pn_up', 'pn_color', 'pn_size', 'pn_stamp', 'pn_clear']
  },
  { id: 'mu', name: 'Musik', c: col('mu'), ext: 1, items: ['mu_note', 'mu_rest', 'mu_drum', 'mu_instr', 'mu_tempo'] },
  { id: 'sp', name: 'Bicara', c: col('sp'), ext: 1, items: ['sp_speak', 'sp_lang'] },
  {
    id: 'ai',
    name: 'AI Teks',
    c: col('ai'),
    ext: 1,
    items: ['ai_sentiment', 'ai_category', 'ai_translate', 'ai_words', 'ai_reply']
  },
  { id: 'rb', name: 'Robot', c: col('rb'), ext: 1, items: ['rb_face', 'rb_led', 'rb_beep'] },
  { id: 'sh', name: 'Bentuk', c: col('sh'), ext: 1, items: ['sh_rect', 'sh_circle', 'sh_line', 'sh_text'] },
  {
    id: 'sc',
    name: 'Skor',
    c: col('sc'),
    ext: 1,
    items: ['sc_hud', 'sc_set', 'sc_add', 'sc_get', 'lv_set', 'lv_add', 'lv_get']
  },
  {
    id: 'gm',
    name: 'Fisika',
    c: col('gm'),
    ext: 1,
    noStage: 1,
    items: ['gm_setv', 'gm_jump', 'gm_phys', 'gm_floor', 'gm_ground']
  }
];

/* ---------- ekstensi ---------- */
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
    name: 'Pena',
    c: col('pn'),
    d: 'Gambar garis dan bentuk dengan menggerakkan sprite.',
    icon: 'M5 19l4-1 10-10-3-3L6 15z'
  },
  {
    id: 'mu',
    name: 'Musik',
    c: col('mu'),
    d: 'Mainkan nada, drum, dan atur tempo serta instrumen.',
    icon: 'M9 18V6l10-2v12M9 18a3 3 0 11-3-3M19 16a3 3 0 11-3-3'
  },
  {
    id: 'sp',
    name: 'Bicara',
    c: col('sp'),
    d: 'Sprite bisa berbicara dengan suara (Indonesia atau Inggris).',
    icon: 'M4 5h16v10H9l-5 4z'
  },
  {
    id: 'ai',
    name: 'AI Teks',
    c: col('ai'),
    d: 'AI sederhana berbasis aturan dan daftar kata (bukan model AI sungguhan, jalan tanpa internet): perasaan, penerjemah kata, golongan kata, chatbot.',
    icon: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z'
  },
  {
    id: 'rb',
    name: 'Robot Virtual',
    c: col('rb'),
    d: 'Wajah LED 8×8, lampu warna, dan buzzer ala robot edukasi.',
    icon: 'M6 8h12v10H6zM12 3v5M9 13h.01M15 13h.01'
  },
  {
    id: 'sh',
    name: 'Bentuk & Teks',
    c: col('sh'),
    d: 'Gambar persegi, lingkaran, garis, dan tulisan langsung di panggung.',
    icon: 'M4 4h8v8H4zM14 14a4 4 0 108 0 4 4 0 10-8 0'
  },
  {
    id: 'sc',
    name: 'Skor & Nyawa',
    c: col('sc'),
    d: 'Papan skor dan nyawa otomatis untuk membuat game.',
    icon: 'M12 3l3 6 6 1-4.5 4.5L18 21l-6-3-6 3 1.5-6.5L3 10l6-1z'
  },
  {
    id: 'gm',
    name: 'Fisika Game',
    c: col('gm'),
    d: 'Gravitasi, lompat, dan kecepatan untuk game platformer.',
    icon: 'M12 4v10m0 0l-4-4m4 4l4-4M5 20h14'
  }
];
export const EXTS_SOON: { name: string; d: string; c: string }[] = [
  { name: 'Kamera & Wajah', d: 'Deteksi wajah dan objek lewat kamera. Butuh hosting sendiri.', c: '#9966FF' },
  {
    name: 'Robot Nyata',
    d: 'Hubungkan papan mikrokontroler (mis. Arduino atau ESP32) lewat USB/Bluetooth.',
    c: '#12B5CB'
  }
];
