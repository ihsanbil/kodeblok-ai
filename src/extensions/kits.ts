/* Extensions for robot and learning kits used in schools (owner's request 2026-12-19: "Zoombit, edubit rekabit
   dan masih banyak lainnya harus wajib ada").
   The block words, channels and default pins follow the kit makers' own open-source MakeCode extensions, so a
   program reads the same as in their guides: Cytron Technologies' pxt-rekabit, pxt-zoombit and pxt-edubit
   (MIT License, Copyright (c) 2020-2021 Cytron Technologies). Nothing is copied but block wording and pin facts;
   the blocks themselves are EduBlock manifests (src/extensions/manifest.ts). ZOOM:BIT, EDU:BIT and REKA:BIT are
   the makers' product names, used only to say which kit the blocks are for. Credits: Help -> About. */

const L = (en: string, id: string) => ({ en, id });
const dd = (...o: [string, string, string][]) => ({
  type: 'dropdown',
  options: o.map(([en, id, v]) => [L(en, id), v])
});
const ALL: [string, string, string] = ['all', 'semua', 'all'];
const MOTORS = dd(['M1', 'M1', 'M1'], ['M2', 'M2', 'M2'], ALL);
const DIR = dd(['forward', 'maju', 'forward'], ['backward', 'mundur', 'backward']);
const ONOFF = dd(['on', 'nyala', 'on'], ['off', 'mati', 'off']);
const COLOR = { type: 'color' };
const NUM = (d: number) => ({ type: 'number', default: d });

/** motors and servos on the kits' own driver chip */
const motorBlocks = (servos: string[]) => [
  {
    id: 'run',
    kind: 'statement',
    text: L('run motor %1 %2 at speed %3', 'jalankan motor %1 %2 kecepatan %3'),
    args: [MOTORS, DIR, NUM(128)],
    sim: { action: 'motor', args: [0, 2, 1] }
  },
  {
    id: 'brake',
    kind: 'statement',
    text: L('brake motor %1', 'rem motor %1'),
    args: [MOTORS],
    sim: { action: 'motor', args: [0], value: 0 }
  },
  {
    id: 'servo',
    kind: 'statement',
    text: L('set servo %1 position to %2 degrees', 'atur servo %1 ke posisi %2 derajat'),
    args: [dd(...servos.map((s): [string, string, string] => [s, s, s]), ALL), NUM(90)],
    sim: { action: 'servo', args: [0, 1] }
  },
  {
    id: 'servooff',
    kind: 'statement',
    text: L('disable servo %1', 'matikan servo %1'),
    args: [dd(...servos.map((s): [string, string, string] => [s, s, s]), ALL)],
    sim: { action: 'servo', args: [0] }
  }
];
/** the colour LEDs on the board (a fixed NeoPixel strip of n LEDs) */
const rgbBlocks = (n: number, rainbow: boolean) => [
  {
    id: 'rgbfill',
    kind: 'statement',
    text: L('set all RGB pixels to %1', 'atur semua LED RGB menjadi %1'),
    args: [COLOR],
    sim: { action: 'stripFill', value: n }
  },
  {
    id: 'rgbpixel',
    kind: 'statement',
    text: L('set RGB pixel %1 to %2', 'atur LED RGB %1 menjadi %2'),
    args: [NUM(0), COLOR],
    sim: { action: 'stripPixel', value: n }
  },
  ...(rainbow
    ? [
        {
          id: 'rgbrainbow',
          kind: 'statement',
          text: L('show rainbow on RGB pixels', 'tampilkan pelangi di LED RGB'),
          args: [],
          sim: { action: 'stripRainbow', value: n }
        }
      ]
    : []),
  {
    id: 'rgbbright',
    kind: 'statement',
    text: L('set RGB pixels brightness to %1', 'atur kecerahan LED RGB ke %1'),
    args: [NUM(25)],
    sim: { action: 'stripBrightness', value: n }
  },
  {
    id: 'rgbclear',
    kind: 'statement',
    text: L('clear all RGB pixels', 'matikan semua LED RGB'),
    args: [],
    sim: { action: 'stripClear', value: n }
  }
];
const powerBlocks = [
  {
    id: 'poweron',
    kind: 'boolean',
    text: L('power on', 'daya menyala'),
    args: [],
    sim: { action: 'sensor', sensor: 'power', value: 1 }
  },
  {
    id: 'lowbatt',
    kind: 'boolean',
    text: L('low battery', 'baterai lemah'),
    args: [],
    sim: { action: 'sensor', sensor: 'low-battery', value: 0 }
  },
  {
    id: 'vin',
    kind: 'reporter',
    text: L('power input voltage', 'tegangan daya masuk'),
    args: [],
    sim: { action: 'sensor', sensor: 'voltage', value: 4.5 }
  }
];

export const KITS: readonly unknown[] = [
  {
    id: 'rekabit',
    name: L('REKA:BIT', 'REKA:BIT'),
    description: L(
      'Cytron REKA:BIT board for micro:bit: two motors, four servos and two colour LEDs.',
      'Papan Cytron REKA:BIT untuk micro:bit: dua motor, empat servo, dan dua LED warna.'
    ),
    color: '#E65100',
    boards: ['microbit'],
    kit: 'rekabit',
    blocks: [...motorBlocks(['S1', 'S2', 'S3', 'S4']), ...rgbBlocks(2, false), ...powerBlocks]
  },
  {
    id: 'zoombit',
    name: L('ZOOM:BIT', 'ZOOM:BIT'),
    description: L(
      'Cytron ZOOM:BIT robot car (on REKA:BIT): drive, headlights, ultrasonic and line sensors.',
      'Mobil robot Cytron ZOOM:BIT (di atas REKA:BIT): jalan, lampu depan, sensor ultrasonik dan garis.'
    ),
    color: '#FF6D00',
    boards: ['microbit'],
    kit: 'zoombit',
    blocks: [
      {
        id: 'move',
        kind: 'statement',
        text: L('move %1 at speed %2', 'bergerak %1 kecepatan %2'),
        args: [DIR, NUM(128)],
        sim: { action: 'drive' }
      },
      {
        id: 'turn',
        kind: 'statement',
        text: L('turn %1 at speed %2', 'belok %1 kecepatan %2'),
        args: [dd(['left', 'kiri', 'left'], ['right', 'kanan', 'right']), NUM(128)],
        sim: { action: 'drive' }
      },
      {
        id: 'speeds',
        kind: 'statement',
        text: L('set motors speed: left %1 right %2', 'atur kecepatan motor: kiri %1 kanan %2'),
        args: [NUM(128), NUM(128)],
        sim: { action: 'drive' }
      },
      {
        id: 'brake',
        kind: 'statement',
        text: L('brake', 'rem'),
        args: [],
        sim: { action: 'drive' }
      },
      {
        id: 'headlight',
        kind: 'statement',
        text: L('set %1 headlight to %2', 'atur lampu depan %1 menjadi %2'),
        args: [dd(['left', 'kiri', 'left'], ['right', 'kanan', 'right'], ALL), ONOFF],
        sim: { action: 'light' }
      },
      {
        id: 'toggle',
        kind: 'statement',
        text: L('toggle %1 headlight', 'balik lampu depan %1'),
        args: [dd(['left', 'kiri', 'left'], ['right', 'kanan', 'right'], ALL)],
        sim: { action: 'light' }
      },
      {
        id: 'distance',
        kind: 'reporter',
        text: L('ultrasonic distance (cm)', 'jarak ultrasonik (cm)'),
        args: [],
        sim: { action: 'sensor', sensor: 'distance', value: 50 }
      },
      {
        id: 'line',
        kind: 'boolean',
        text: L('line detected on %1', 'garis terdeteksi di %1'),
        args: [
          dd(
            ['far left', 'paling kiri', 'far-left'],
            ['left', 'kiri', 'left'],
            ['center', 'tengah', 'center'],
            ['right', 'kanan', 'right'],
            ['far right', 'paling kanan', 'far-right'],
            ALL,
            ['none', 'tidak ada', 'none']
          )
        ],
        sim: { action: 'sensor', sensor: 'line', value: 0, args: [0] }
      },
      {
        id: 'linepos',
        kind: 'reporter',
        text: L('line position', 'posisi garis'),
        args: [],
        sim: { action: 'sensor', sensor: 'line-position', value: 0 }
      },
      ...rgbBlocks(2, false)
    ]
  },
  {
    id: 'edubit',
    name: L('EDU:BIT', 'EDU:BIT'),
    description: L(
      'Cytron EDU:BIT training kit for micro:bit: traffic light, sound, potentiometer, IR, colour LEDs, motors and servos.',
      'Kit belajar Cytron EDU:BIT untuk micro:bit: lampu lalu lintas, suara, potensiometer, IR, LED warna, motor, dan servo.'
    ),
    color: '#D84315',
    boards: ['microbit'],
    kit: 'edubit',
    blocks: [
      {
        id: 'led',
        kind: 'statement',
        text: L('set LED %1 to %2', 'atur LED %1 menjadi %2'),
        args: [dd(['red', 'merah', 'red'], ['yellow', 'kuning', 'yellow'], ['green', 'hijau', 'green'], ALL), ONOFF],
        sim: { action: 'light' }
      },
      {
        id: 'toggle',
        kind: 'statement',
        text: L('toggle LED %1', 'balik LED %1'),
        args: [dd(['red', 'merah', 'red'], ['yellow', 'kuning', 'yellow'], ['green', 'hijau', 'green'], ALL)],
        sim: { action: 'light' }
      },
      {
        id: 'sound',
        kind: 'reporter',
        text: L('sound level', 'tingkat suara'),
        args: [],
        sim: { action: 'sensor', sensor: 'sound', value: 120 }
      },
      {
        id: 'pot',
        kind: 'reporter',
        text: L('potentiometer value', 'nilai potensiometer'),
        args: [],
        sim: { action: 'sensor', sensor: 'potentiometer', value: 512 }
      },
      {
        id: 'ir',
        kind: 'boolean',
        text: L('IR sensor triggered', 'sensor IR terpicu'),
        args: [],
        sim: { action: 'sensor', sensor: 'ir', value: 0 }
      },
      ...rgbBlocks(4, true),
      ...motorBlocks(['S1', 'S2', 'S3']),
      ...powerBlocks
    ]
  }
];
