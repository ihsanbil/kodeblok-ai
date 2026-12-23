/* Extensions built into EduBlock: common modules for every board (WiFi, MQTT and Bluetooth are in the board's own palette) (owner's request 2026-12-19).
   Written for EduBlock as manifests (data); see src/extensions/manifest.ts. Module names say what hardware the
   blocks are for (AGENTS.md "Law & trademarks"). */

const ALL = ['microbit', 'esp32', 'esp32s3', 'esp32c3', 'esp8266', 'd1mini', 'pico', 'picow', 'uno', 'nano', 'mega'];

export const BUILTIN: readonly unknown[] = [
  {
    id: 'neopixel',
    name: { en: 'NeoPixel', id: 'NeoPixel' },
    description: {
      en: 'Strips and rings of colour LEDs (WS2812).',
      id: 'Strip dan cincin LED warna (WS2812).'
    },
    color: '#2699BF',
    boards: ['microbit', 'esp32', 'esp32s3', 'esp32c3', 'esp8266', 'd1mini', 'pico', 'picow'],
    blocks: [
      {
        id: 'init',
        kind: 'statement',
        text: { en: 'NeoPixel at pin %1 with %2 LEDs', id: 'NeoPixel di pin %1 dengan %2 LED' },
        args: [
          { type: 'pin', pinRole: 'digital-out' },
          { type: 'number', default: 8 }
        ],
        sim: { action: 'stripInit', args: [1] },
        python: 'np = neopixel.NeoPixel(%1, %2)'
      },
      {
        id: 'pixel',
        kind: 'statement',
        text: { en: 'set LED %1 to %2', id: 'atur LED %1 menjadi %2' },
        args: [{ type: 'number', default: 0 }, { type: 'color' }],
        sim: { action: 'stripPixel' },
        python: 'np[%1] = %2; np.show()'
      },
      {
        id: 'fill',
        kind: 'statement',
        text: { en: 'show colour %1', id: 'tampilkan warna %1' },
        args: [{ type: 'color' }],
        sim: { action: 'stripFill' },
        python: 'np.fill(%1); np.show()'
      },
      {
        id: 'clear',
        kind: 'statement',
        text: { en: 'clear NeoPixels', id: 'matikan NeoPixel' },
        args: [],
        sim: { action: 'stripClear' },
        python: 'np.fill((0, 0, 0)); np.show()'
      }
    ]
  },
  {
    id: 'servo',
    name: { en: 'Servo', id: 'Servo' },
    description: { en: 'Turn a servo motor to an angle (0–180°).', id: 'Putar motor servo ke sudut (0–180°).' },
    color: '#5C6BC0',
    boards: ALL,
    blocks: [
      {
        id: 'angle',
        kind: 'statement',
        text: { en: 'servo pin %1 to angle %2', id: 'servo pin %1 ke sudut %2' },
        args: [
          { type: 'pin', pinRole: 'pwm' },
          { type: 'number', default: 90 }
        ],
        sim: { action: 'servo' }
      },
      {
        id: 'stop',
        kind: 'statement',
        text: { en: 'stop servo pin %1', id: 'hentikan servo pin %1' },
        args: [{ type: 'pin', pinRole: 'pwm' }],
        sim: { action: 'none' }
      }
    ]
  },
  {
    id: 'sonar',
    name: { en: 'Ultrasonic', id: 'Ultrasonik' },
    description: {
      en: 'Measure distance with an ultrasonic sensor (HC-SR04).',
      id: 'Ukur jarak dengan sensor ultrasonik (HC-SR04).'
    },
    color: '#00897B',
    boards: ALL,
    blocks: [
      {
        id: 'distance',
        kind: 'reporter',
        text: { en: 'distance (cm) trig %1 echo %2', id: 'jarak (cm) trig %1 echo %2' },
        args: [
          { type: 'pin', pinRole: 'digital-out' },
          { type: 'pin', pinRole: 'digital-in' }
        ],
        sim: { action: 'sensor', sensor: 'distance', value: 50 }
      }
    ]
  },
  {
    id: 'dht',
    name: { en: 'Temperature & humidity', id: 'Suhu & kelembapan' },
    description: {
      en: 'Read a DHT11 or DHT22 temperature and humidity sensor.',
      id: 'Baca sensor suhu dan kelembapan DHT11 atau DHT22.'
    },
    color: '#EF6C00',
    boards: ['esp32', 'esp32s3', 'esp32c3', 'esp8266', 'd1mini', 'pico', 'picow', 'uno', 'nano', 'mega'],
    blocks: [
      {
        id: 'temp',
        kind: 'reporter',
        text: { en: 'DHT temperature (°C) pin %1', id: 'suhu DHT (°C) pin %1' },
        args: [{ type: 'pin', pinRole: 'digital' }],
        sim: { action: 'sensor', sensor: 'dht-temp', value: 27 }
      },
      {
        id: 'hum',
        kind: 'reporter',
        text: { en: 'DHT humidity (%) pin %1', id: 'kelembapan DHT (%) pin %1' },
        args: [{ type: 'pin', pinRole: 'digital' }],
        sim: { action: 'sensor', sensor: 'humidity', value: 65 }
      }
    ]
  },
  {
    id: 'lcd',
    name: { en: 'LCD screen', id: 'Layar LCD' },
    description: {
      en: 'Show text on a 16×2 LCD screen (I2C).',
      id: 'Tampilkan tulisan di layar LCD 16×2 (I2C).'
    },
    color: '#455A64',
    boards: ALL,
    blocks: [
      {
        id: 'show',
        kind: 'statement',
        text: { en: 'LCD show %1 on line %2', id: 'LCD tampilkan %1 di baris %2' },
        args: [
          { type: 'text', default: 'Hello!' },
          { type: 'number', default: 1 }
        ],
        sim: { action: 'print', format: 'LCD %2: %1' }
      },
      {
        id: 'clear',
        kind: 'statement',
        text: { en: 'LCD clear', id: 'LCD hapus' },
        args: [],
        sim: { action: 'print', format: 'LCD: clear' }
      }
    ]
  },
  {
    id: 'oled',
    name: { en: 'OLED screen', id: 'Layar OLED' },
    description: {
      en: 'Show text on a small OLED screen (SSD1306, I2C).',
      id: 'Tampilkan tulisan di layar OLED kecil (SSD1306, I2C).'
    },
    color: '#37474F',
    boards: ALL,
    blocks: [
      {
        id: 'text',
        kind: 'statement',
        text: { en: 'OLED show %1 at x %2 y %3', id: 'OLED tampilkan %1 di x %2 y %3' },
        args: [
          { type: 'text', default: 'Hello!' },
          { type: 'number', default: 0 },
          { type: 'number', default: 0 }
        ],
        sim: { action: 'print', format: 'OLED (%2, %3): %1' }
      },
      {
        id: 'clear',
        kind: 'statement',
        text: { en: 'OLED clear', id: 'OLED hapus' },
        args: [],
        sim: { action: 'print', format: 'OLED: clear' }
      }
    ]
  },
  {
    id: 'motor',
    name: { en: 'Robot motors', id: 'Motor robot' },
    description: {
      en: 'Drive two DC motors of a robot car through a two-pin motor driver (L9110S, DRV8833, L298N).',
      id: 'Gerakkan dua motor DC mobil robot lewat driver motor dua pin (L9110S, DRV8833, L298N).'
    },
    color: '#C2185B',
    boards: ALL,
    blocks: [
      {
        /* on a real board the motors need their driver's input pins: two per motor, one PWM pin pulls each way */
        id: 'pins',
        kind: 'statement',
        text: {
          en: 'motor pins: left %1 %2 right %3 %4',
          id: 'pin motor: kiri %1 %2 kanan %3 %4'
        },
        args: [
          { type: 'pin', pinRole: 'pwm' },
          { type: 'pin', pinRole: 'pwm' },
          { type: 'pin', pinRole: 'pwm' },
          { type: 'pin', pinRole: 'pwm' }
        ],
        sim: { action: 'print', format: 'Motor pins: left %1 %2, right %3 %4' }
      },
      {
        id: 'run',
        kind: 'statement',
        text: { en: 'motor %1 speed %2', id: 'motor %1 kecepatan %2' },
        args: [
          {
            type: 'dropdown',
            options: [
              [{ en: 'left', id: 'kiri' }, 'left'],
              [{ en: 'right', id: 'kanan' }, 'right'],
              [{ en: 'both', id: 'keduanya' }, 'both']
            ]
          },
          { type: 'number', default: 50 }
        ],
        sim: { action: 'print', format: 'Motor %1: %2' }
      },
      {
        id: 'stop',
        kind: 'statement',
        text: { en: 'stop motors', id: 'hentikan motor' },
        args: [],
        sim: { action: 'print', format: 'Motors: stop' }
      }
    ]
  }
];
