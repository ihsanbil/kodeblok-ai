/* Physical pin metadata (roadmap R4.4, ADR-0011).
   This is the shared source of truth for palette pin choices, extension pin arguments, board drawings and
   future component wiring. A pin's `id` is the label students see and old projects store (D1, A0, GPIO34);
   `physicalId` identifies one pad on one board, so repeated GND/3V3 pads and alias pads stay distinct.
   Capability is not the same as a recommendation: a strapping pin may be able to drive a load, but EduBlock
   does not offer it as a child-safe output. Variant-dependent facts are marked in `note` instead of being
   presented as true for every clone. */

export type PinRole =
  'digital-in' | 'digital-out' | 'analog-in' | 'pwm' | 'i2c-sda' | 'i2c-scl' | 'uart' | 'touch' | 'power' | 'ground';

export interface PinAnchor {
  x: number;
  y: number;
  side: 'left' | 'right' | 'top' | 'bottom';
}

export interface PinProfile {
  /** label printed on the board and stored in projects, e.g. D1, A0, GPIO34, GND */
  id: string;
  /** unique pad identity within the board, e.g. D1, GND-2, SCL-1 */
  physicalId: string;
  /** native chip GPIO number, when the pad has one */
  gpio?: number;
  aliases: readonly string[];
  roles: readonly PinRole[];
  adc?: {
    channel: string;
    bits: number;
    fullScaleVolts: number;
    accurateMinVolts?: number;
    accurateMaxVolts?: number;
    wifiConflict?: boolean;
  };
  inputOnly?: boolean;
  pullUp?: boolean;
  pullDown?: boolean;
  strapping?: {
    requiredLevelAtBoot: 'low' | 'high' | 'either';
    warningKey: string;
  };
  sharedWith?: readonly string[];
  maxInputVolts: number;
  recommendedMaxCurrentMa?: number;
  anchor?: PinAnchor;
  /** part of the board's general digital pin list (`pins`) */
  listed: boolean;
  /** may be offered in pin dropdowns at all; power, system and reserved pads may not */
  exposed: boolean;
  /** offered as a child-safe digital output */
  recommendedOutput?: boolean;
  /** offered for a push button to ground using an internal pull-up */
  recommendedButton?: boolean;
  /** offered in the touch palette (micro:bit touch pads use their own blocks) */
  recommendedTouch?: boolean;
  /** variant uncertainty or another fact a teacher should not treat as universal */
  note?: string;
}

type PinOpts = Partial<Omit<PinProfile, 'id' | 'physicalId' | 'roles'>> & { physicalId?: string };

const pin = (id: string, roles: readonly PinRole[], maxInputVolts: number, o: PinOpts = {}): PinProfile => ({
  id,
  physicalId: o.physicalId ?? id,
  aliases: o.aliases ?? [],
  roles,
  maxInputVolts,
  listed: o.listed ?? true,
  exposed: o.exposed ?? true,
  ...o
});

const DIO: readonly PinRole[] = ['digital-in', 'digital-out'];
const DIOP: readonly PinRole[] = ['digital-in', 'digital-out', 'pwm'];
const power = (id: string, physicalId: string, volts: number, note?: string): PinProfile =>
  pin(id, ['power'], volts, { physicalId, listed: false, exposed: false, note });
const ground = (physicalId: string): PinProfile =>
  pin('GND', ['ground'], 0, { physicalId, listed: false, exposed: false });
const system = (id: string, physicalId: string, sharedWith: readonly string[], note?: string): PinProfile =>
  pin(id, [], 3.3, { physicalId, listed: false, exposed: false, sharedWith, note });

type AnchorRow = readonly [(string | null)[], number, number, number, PinAnchor['side']];
function withAnchors(
  pins: PinProfile[],
  rows: readonly AnchorRow[],
  singles: Record<string, PinAnchor> = {}
): PinProfile[] {
  const anchors = new Map<string, PinAnchor>();
  for (const [ids, x, y, pitch, side] of rows)
    ids.forEach((id, i) => {
      if (id) anchors.set(id, { x: +(x + i * pitch).toFixed(2), y, side });
    });
  for (const [id, anchor] of Object.entries(singles)) anchors.set(id, anchor);
  return pins.map((p) => (anchors.has(p.physicalId) ? { ...p, anchor: anchors.get(p.physicalId) } : p));
}

const range = (prefix: string, nums: number[]) => nums.map((n) => prefix + n);
const nums = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/* ---------- micro:bit (V1 / V2 share one profile; shared functions differ by version) ---------- */
function microbitPins(): PinProfile[] {
  const analog = new Set([0, 1, 2, 3, 4, 10]);
  const display = new Set([3, 4, 6, 7, 9, 10]);
  const safeOut = new Set([0, 1, 2, 8, 12, 13, 14, 15, 16]);
  const pins = [...nums(0, 16), 19, 20].map((n) => {
    const roles: PinRole[] = [...DIOP];
    if (analog.has(n)) roles.push('analog-in');
    if (n <= 2) roles.push('touch');
    if (n === 19) roles.push('i2c-scl');
    if (n === 20) roles.push('i2c-sda');
    return pin(`P${n}`, roles, 3.3, {
      gpio: n,
      aliases: n <= 2 ? [`pin ${n}`] : [],
      adc: analog.has(n) ? { channel: `AIN${n}`, bits: 10, fullScaleVolts: 3.3 } : undefined,
      pullUp: true,
      pullDown: true,
      sharedWith: [
        ...(display.has(n) ? ['display'] : []),
        ...(n === 5 ? ['button A'] : []),
        ...(n === 11 ? ['button B'] : []),
        ...(n >= 13 && n <= 15 ? ['SPI'] : []),
        ...(n >= 19 ? ['I2C'] : [])
      ],
      recommendedMaxCurrentMa: 5,
      recommendedOutput: safeOut.has(n),
      recommendedButton: safeOut.has(n),
      note: 'V1 and V2 share this profile; shared functions and current budget differ by version.'
    });
  });
  pins.push(power('3V', '3V-1', 3.3), ground('GND-1'));
  return withAnchors(pins, [[['P0', 'P1', 'P2', '3V-1', 'GND-1'], 44, 250, 78, 'bottom']]);
}

/* ---------- ESP32 DevKit ---------- */
function esp32Pins(): PinProfile[] {
  const listed = [2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33];
  const safeOut = new Set([2, 4, 5, 18, 19, 21, 22, 23]);
  const touch = new Set([2, 4, 12, 13, 14, 15, 27, 32, 33]);
  const adc2 = new Set([0, 2, 4, 12, 13, 14, 15, 25, 26, 27]);
  const strapping: Record<number, 'low' | 'high'> = { 0: 'high', 2: 'low', 5: 'high', 12: 'low', 15: 'high' };
  const mk = (n: number, o: PinOpts = {}): PinProfile => {
    const inputOnly = n >= 34;
    const roles: PinRole[] = inputOnly ? ['digital-in'] : [...DIOP];
    if (n >= 32 && n <= 39) roles.push('analog-in');
    else if (adc2.has(n)) roles.push('analog-in');
    if (touch.has(n)) roles.push('touch');
    if (n === 21) roles.push('i2c-sda');
    if (n === 22) roles.push('i2c-scl');
    return pin(`GPIO${n}`, roles, 3.3, {
      gpio: n,
      adc:
        n >= 32 && n <= 39
          ? { channel: 'ADC1', bits: 12, fullScaleVolts: 3.3, accurateMinVolts: 0.15, accurateMaxVolts: 2.45 }
          : adc2.has(n)
            ? { channel: 'ADC2', bits: 12, fullScaleVolts: 3.3, wifiConflict: true }
            : undefined,
      inputOnly: inputOnly || undefined,
      pullUp: !inputOnly,
      pullDown: !inputOnly,
      strapping: strapping[n]
        ? { requiredLevelAtBoot: strapping[n], warningKey: 'pin-strapping-boot-level' }
        : undefined,
      sharedWith: [
        ...(n === 2 ? ['built-in LED'] : []),
        ...(n === 21 || n === 22 ? ['I2C'] : []),
        ...(adc2.has(n) ? ['ADC2/WiFi'] : [])
      ],
      recommendedMaxCurrentMa: inputOnly ? undefined : 12,
      recommendedOutput: safeOut.has(n),
      recommendedButton: [0, 13, 14, 27].includes(n),
      recommendedTouch: touch.has(n),
      ...o
    });
  };
  const pins: PinProfile[] = [
    ...listed.map((n) => mk(n)),
    mk(34, { listed: false }),
    mk(35, { listed: false }),
    mk(36, {
      listed: false,
      exposed: false,
      physicalId: 'VP',
      aliases: ['VP'],
      note: 'Drawn as VP; confirm on clone DevKits.'
    }),
    mk(39, {
      listed: false,
      exposed: false,
      physicalId: 'VN',
      aliases: ['VN'],
      note: 'Drawn as VN; confirm on clone DevKits.'
    }),
    // GPIO0 is the BOOT button, not a header pad on the drawing; it still needs an anchor.
    mk(0, {
      listed: false,
      sharedWith: ['BOOT button'],
      note: 'BOOT button pad; holding it low at reset enters download mode.'
    }),
    pin('TX', ['digital-out', 'uart'], 3.3, {
      gpio: 1,
      aliases: ['GPIO1', 'TX0'],
      listed: false,
      exposed: false,
      sharedWith: ['USB serial'],
      strapping: { requiredLevelAtBoot: 'high', warningKey: 'pin-uart-boot' }
    }),
    pin('RX', ['digital-in', 'uart'], 3.3, {
      gpio: 3,
      aliases: ['GPIO3', 'RX0'],
      listed: false,
      exposed: false,
      sharedWith: ['USB serial']
    }),
    ...nums(6, 11).map((n) =>
      pin(`GPIO${n}`, [], 3.3, {
        gpio: n,
        listed: false,
        exposed: false,
        sharedWith: ['flash'],
        note: 'Connected to flash; never offer for wiring.'
      })
    ),
    system('EN', 'EN-1', ['reset']),
    ground('GND-1'),
    ground('GND-2'),
    power('3V3', '3V3-1', 3.3),
    power('VIN', 'VIN-1', 5, 'Input voltage varies by DevKit variant.')
  ];
  // VP/VN are the printed labels; keep the student-facing id as the GPIO name with VP/VN as aliases.
  return withAnchors(
    pins,
    [
      [
        [
          'GPIO23',
          'GPIO22',
          'TX',
          'RX',
          'GPIO21',
          'GPIO19',
          'GPIO18',
          'GPIO5',
          'GPIO17',
          'GPIO16',
          'GPIO4',
          'GPIO2',
          'GPIO15',
          'GND-1',
          '3V3-1'
        ],
        24,
        20,
        24,
        'top'
      ],
      [
        [
          'EN-1',
          'VP',
          'VN',
          'GPIO34',
          'GPIO35',
          'GPIO32',
          'GPIO33',
          'GPIO25',
          'GPIO26',
          'GPIO27',
          'GPIO14',
          'GPIO12',
          'GPIO13',
          'GND-2',
          'VIN-1'
        ],
        24,
        160,
        24,
        'bottom'
      ]
    ],
    { GPIO0: { x: 340, y: 128, side: 'right' } }
  );
}

/* ---------- ESP32-S3 DevKit (drawing has more pads than the palette exposes) ---------- */
function esp32s3Pins(): PinProfile[] {
  const listed = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 21, 38, 47, 48];
  const drawnExtra = [0, 19, 20, 35, 36, 37, 39, 40, 41, 42, 45, 46];
  const safeOut = new Set([4, 5, 6, 7, 10, 11, 12, 13, 14, 15, 16, 17, 18, 21, 38, 47, 48]);
  const strapping = new Set([0, 3, 45, 46]);
  const mk = (n: number, isListed: boolean): PinProfile => {
    const roles: PinRole[] = [...DIOP];
    if (n >= 1 && n <= 10) roles.push('analog-in');
    if (n >= 1 && n <= 14) roles.push('touch');
    return pin(`GPIO${n}`, roles, 3.3, {
      gpio: n,
      listed: isListed,
      exposed: isListed || n === 0,
      adc: n >= 1 && n <= 10 ? { channel: 'ADC1', bits: 12, fullScaleVolts: 3.3 } : undefined,
      pullUp: true,
      pullDown: true,
      strapping: strapping.has(n)
        ? { requiredLevelAtBoot: n === 46 ? 'low' : 'high', warningKey: 'pin-strapping-boot-level' }
        : undefined,
      sharedWith: [
        ...(n === 19 || n === 20 ? ['USB'] : []),
        ...(n >= 35 && n <= 37 ? ['flash/PSRAM on some variants'] : []),
        ...(n === 48 ? ['RGB LED on some DevKits'] : [])
      ],
      recommendedMaxCurrentMa: 12,
      recommendedOutput: safeOut.has(n),
      recommendedButton: [0, 4, 5, 6, 7].includes(n),
      recommendedTouch: n >= 1 && n <= 14,
      note: isListed ? undefined : 'Drawn pad not exposed to blocks; variant functions vary.'
    });
  };
  const pins: PinProfile[] = [
    ...listed.map((n) => mk(n, true)),
    ...drawnExtra.map((n) => mk(n, false)),
    pin('TX', ['digital-out', 'uart'], 3.3, {
      gpio: 43,
      aliases: ['GPIO43'],
      listed: false,
      exposed: false,
      sharedWith: ['USB serial']
    }),
    pin('RX', ['digital-in', 'uart'], 3.3, {
      gpio: 44,
      aliases: ['GPIO44'],
      listed: false,
      exposed: false,
      sharedWith: ['USB serial']
    }),
    system('RST', 'RST-1', ['reset']),
    power('3V3', '3V3-1', 3.3),
    power('3V3', '3V3-2', 3.3),
    power('5V', '5V-1', 5),
    ground('GND-1'),
    ground('GND-2'),
    ground('GND-3'),
    ground('GND-4')
  ];
  return withAnchors(pins, [
    [
      [
        '3V3-1',
        '3V3-2',
        'RST-1',
        'GPIO4',
        'GPIO5',
        'GPIO6',
        'GPIO7',
        'GPIO15',
        'GPIO16',
        'GPIO17',
        'GPIO18',
        'GPIO8',
        'GPIO3',
        'GPIO46',
        'GPIO9',
        'GPIO10',
        'GPIO11',
        'GPIO12',
        'GPIO13',
        'GPIO14',
        '5V-1',
        'GND-1'
      ],
      20,
      20,
      16.2,
      'top'
    ],
    [
      [
        'GND-2',
        'TX',
        'RX',
        'GPIO1',
        'GPIO2',
        'GPIO42',
        'GPIO41',
        'GPIO40',
        'GPIO39',
        'GPIO38',
        'GPIO37',
        'GPIO36',
        'GPIO35',
        'GPIO0',
        'GPIO45',
        'GPIO48',
        'GPIO47',
        'GPIO21',
        'GPIO20',
        'GPIO19',
        'GND-3',
        'GND-4'
      ],
      20,
      160,
      16.2,
      'bottom'
    ]
  ]);
}

/* ---------- ESP32-C3 SuperMini ---------- */
function esp32c3Pins(): PinProfile[] {
  const listed = [...nums(0, 10), 20, 21];
  const safeOut = new Set([0, 1, 3, 4, 5, 6, 7, 10]);
  const strapping = new Set([2, 8, 9]);
  const pins: PinProfile[] = listed.map((n) => {
    const roles: PinRole[] = [...DIOP];
    if (n <= 4) roles.push('analog-in');
    if (n >= 20) roles.push('uart');
    return pin(`GPIO${n}`, roles, 3.3, {
      gpio: n,
      adc: n <= 4 ? { channel: 'ADC1', bits: 12, fullScaleVolts: 3.3 } : undefined,
      pullUp: true,
      pullDown: true,
      strapping: strapping.has(n) ? { requiredLevelAtBoot: 'high', warningKey: 'pin-strapping-boot-level' } : undefined,
      sharedWith: [
        ...(n === 8 ? ['built-in LED on many SuperMini boards'] : []),
        ...(n === 9 ? ['BOOT button'] : []),
        ...(n >= 20 ? ['UART'] : [])
      ],
      recommendedMaxCurrentMa: 12,
      recommendedOutput: safeOut.has(n),
      recommendedButton: [9, 0, 1, 2, 3, 10].includes(n),
      note: 'SuperMini clones vary; confirm LED and strapping details on the class board.'
    });
  });
  pins.push(power('5V', '5V-1', 5), ground('GND-1'), power('3V3', '3V3-1', 3.3));
  return withAnchors(pins, [
    [['5V-1', 'GND-1', '3V3-1', 'GPIO4', 'GPIO3', 'GPIO2', 'GPIO1', 'GPIO0'], 82, 34, 34, 'top'],
    [['GPIO5', 'GPIO6', 'GPIO7', 'GPIO8', 'GPIO9', 'GPIO10', 'GPIO20', 'GPIO21'], 82, 166, 34, 'bottom']
  ]);
}

/* ---------- ESP8266 NodeMCU and Wemos D1 mini ---------- */
const ESP8266_GPIO: Record<string, number> = {
  D0: 16,
  D1: 5,
  D2: 4,
  D3: 0,
  D4: 2,
  D5: 14,
  D6: 12,
  D7: 13,
  D8: 15
};
function esp8266SignalPins(): PinProfile[] {
  const safeOut = new Set(['D0', 'D1', 'D2', 'D5', 'D6', 'D7']);
  const safeButton = new Set(['D1', 'D2', 'D5', 'D6', 'D7']);
  const strapping: Record<string, 'low' | 'high'> = { D3: 'high', D4: 'high', D8: 'low' };
  const pins = Object.entries(ESP8266_GPIO).map(([id, gpio]) => {
    const roles: PinRole[] = id === 'D0' ? [...DIO] : [...DIOP];
    if (id === 'D1') roles.push('i2c-scl');
    if (id === 'D2') roles.push('i2c-sda');
    return pin(id, roles, 3.3, {
      gpio,
      aliases: [`GPIO${gpio}`],
      pullUp: id !== 'D0',
      pullDown: true,
      strapping: strapping[id]
        ? { requiredLevelAtBoot: strapping[id], warningKey: 'pin-strapping-boot-level' }
        : undefined,
      sharedWith: [
        ...(id === 'D1' || id === 'D2' ? ['I2C'] : []),
        ...(id === 'D4' ? ['built-in LED on many boards'] : []),
        ...(id === 'D0' ? ['deep-sleep wake'] : []),
        ...(['D5', 'D6', 'D7', 'D8'].includes(id) ? ['SPI'] : [])
      ],
      recommendedMaxCurrentMa: 12,
      recommendedOutput: safeOut.has(id),
      recommendedButton: safeButton.has(id),
      note: id === 'D0' ? 'GPIO16 has no internal pull-up and no PWM; do not offer it for buttons or PWM.' : undefined
    });
  });
  pins.push(
    pin('A0', ['analog-in'], 3.2, {
      listed: false,
      inputOnly: true,
      adc: { channel: 'ADC0', bits: 10, fullScaleVolts: 3.2, accurateMinVolts: 0, accurateMaxVolts: 3.2 },
      note: 'Board divider usually makes A0 full scale about 3.2 V; clones vary and the chip ADC itself is 0-1.0 V.'
    }),
    pin('TX', ['digital-out', 'uart'], 3.3, {
      gpio: 1,
      aliases: ['GPIO1'],
      listed: false,
      exposed: false,
      sharedWith: ['USB serial'],
      strapping: { requiredLevelAtBoot: 'high', warningKey: 'pin-uart-boot' }
    }),
    pin('RX', ['digital-in', 'uart'], 3.3, {
      gpio: 3,
      aliases: ['GPIO3'],
      listed: false,
      exposed: false,
      sharedWith: ['USB serial']
    })
  );
  return pins;
}
function esp8266Pins(): PinProfile[] {
  const pins = [
    ...esp8266SignalPins(),
    ...['SD3', 'SD2', 'SD1', 'CMD', 'SD0', 'CLK'].map((id) =>
      system(id, id, ['flash'], 'Flash pin; never offer for wiring.')
    ),
    system('RSV', 'RSV-1', ['reserved']),
    system('RSV', 'RSV-2', ['reserved']),
    system('EN', 'EN-1', ['enable']),
    system('RST', 'RST-1', ['reset']),
    power('3V3', '3V3-1', 3.3),
    power('3V3', '3V3-2', 3.3),
    power('3V3', '3V3-3', 3.3),
    ground('GND-1'),
    ground('GND-2'),
    ground('GND-3'),
    ground('GND-4'),
    power('VIN', 'VIN-1', 5, 'Input voltage varies by NodeMCU variant.')
  ];
  return withAnchors(pins, [
    [
      ['D0', 'D1', 'D2', 'D3', 'D4', '3V3-1', 'GND-1', 'D5', 'D6', 'D7', 'D8', 'RX', 'TX', 'GND-2', '3V3-2'],
      24,
      20,
      24,
      'top'
    ],
    [
      [
        'A0',
        'RSV-1',
        'RSV-2',
        'SD3',
        'SD2',
        'SD1',
        'CMD',
        'SD0',
        'CLK',
        'GND-3',
        '3V3-3',
        'EN-1',
        'RST-1',
        'GND-4',
        'VIN-1'
      ],
      24,
      160,
      24,
      'bottom'
    ]
  ]);
}
function d1miniPins(): PinProfile[] {
  const pins = [
    ...esp8266SignalPins(),
    system('RST', 'RST-1', ['reset']),
    ground('GND-1'),
    power('5V', '5V-1', 5),
    power('3V3', '3V3-1', 3.3)
  ];
  return withAnchors(pins, [
    [['TX', 'RX', 'D1', 'D2', 'D3', 'D4', 'GND-1', '5V-1'], 76, 24, 36, 'top'],
    [['RST-1', 'A0', 'D0', 'D5', 'D6', 'D7', 'D8', '3V3-1'], 76, 206, 36, 'bottom']
  ]);
}

/* ---------- Raspberry Pi Pico / Pico W ---------- */
function picoPins(wireless: boolean): PinProfile[] {
  const listed = [...nums(0, 22), 26, 27, 28];
  const pins: PinProfile[] = listed.map((n) => {
    const roles: PinRole[] = [...DIOP];
    if (n >= 26) roles.push('analog-in');
    if (n === 4) roles.push('i2c-sda');
    if (n === 5) roles.push('i2c-scl');
    if (n <= 1) roles.push('uart');
    return pin(`GP${n}`, roles, 3.3, {
      gpio: n,
      adc: n >= 26 ? { channel: `ADC${n - 26}`, bits: 12, fullScaleVolts: 3.3 } : undefined,
      pullUp: true,
      pullDown: true,
      sharedWith: [...(n <= 1 ? ['UART0'] : []), ...(n === 4 || n === 5 ? ['I2C0'] : [])],
      recommendedMaxCurrentMa: 12,
      recommendedOutput: true,
      recommendedButton: true
    });
  });
  pins.push(
    pin('GP23', [], 3.3, { gpio: 23, listed: false, exposed: false, sharedWith: ['internal power control'] }),
    pin('GP24', [], 3.3, { gpio: 24, listed: false, exposed: false, sharedWith: ['VBUS sense'] }),
    pin('GP25', [], 3.3, {
      gpio: 25,
      listed: false,
      exposed: false,
      sharedWith: [wireless ? 'wireless chip' : 'built-in LED'],
      note: wireless ? 'On Pico W this pin talks to the wireless chip, not the LED.' : undefined
    }),
    pin('GP29', ['analog-in'], 3.3, {
      gpio: 29,
      listed: false,
      exposed: false,
      inputOnly: true,
      adc: { channel: 'ADC3', bits: 12, fullScaleVolts: 3.3 },
      sharedWith: ['VSYS sense']
    }),
    power('VBUS', 'VBUS-1', 5),
    power('VSYS', 'VSYS-1', 5, 'System input; allowed range depends on the board.'),
    power('3V3', '3V3-1', 3.3),
    power('REF', 'REF-1', 3.3, 'ADC reference pad.'),
    pin('AG', ['ground'], 0, { physicalId: 'AG-1', listed: false, exposed: false }),
    system('EN', 'EN-1', ['power enable']),
    system('RUN', 'RUN-1', ['reset']),
    ...nums(1, 7).map((i) => ground(`GND-${i}`))
  );
  return withAnchors(pins, [
    [
      [
        'VBUS-1',
        'VSYS-1',
        'GND-1',
        'EN-1',
        '3V3-1',
        'REF-1',
        'GP28',
        'AG-1',
        'GP27',
        'GP26',
        'RUN-1',
        'GP22',
        'GND-2',
        'GP21',
        'GP20',
        'GP19',
        'GP18',
        'GND-3',
        'GP17',
        'GP16'
      ],
      26,
      12,
      18.8,
      'top'
    ],
    [
      [
        'GP0',
        'GP1',
        'GND-4',
        'GP2',
        'GP3',
        'GP4',
        'GP5',
        'GND-5',
        'GP6',
        'GP7',
        'GP8',
        'GP9',
        'GND-6',
        'GP10',
        'GP11',
        'GP12',
        'GP13',
        'GND-7',
        'GP14',
        'GP15'
      ],
      26,
      158,
      18.8,
      'bottom'
    ]
  ]);
}

/* ---------- Arduino Uno / Nano / Mega ---------- */
function avrDigital(n: number, pwm: ReadonlySet<number>, shared: string[] = []): PinProfile {
  const roles: PinRole[] = [...DIO];
  if (pwm.has(n)) roles.push('pwm');
  return pin(`D${n}`, roles, 5, {
    gpio: n,
    pullUp: true,
    pullDown: false,
    sharedWith: shared,
    recommendedMaxCurrentMa: 20,
    recommendedOutput: n >= 2,
    recommendedButton: n >= 2,
    listed: n >= 2,
    exposed: n >= 2
  });
}
/* analogBase: the Firmata/Arduino pin number of A0 (14 on Uno/Nano, 54 on Mega); i2c: A4/A5 carry
   I2C on Uno/Nano only, the Mega has I2C on D20/D21 */
function avrAnalog(n: number, analogBase = 14, i2c = true, o: PinOpts = {}): PinProfile {
  const inputOnly = !!o.inputOnly;
  const roles: PinRole[] = inputOnly ? ['analog-in'] : ['analog-in', ...DIO];
  if (i2c && n === 4) roles.push('i2c-sda');
  if (i2c && n === 5) roles.push('i2c-scl');
  return pin(`A${n}`, roles, 5, {
    gpio: analogBase + n,
    listed: false,
    adc: { channel: `ADC${n}`, bits: 10, fullScaleVolts: 5 },
    pullUp: !inputOnly,
    pullDown: false,
    sharedWith: n === 4 || n === 5 ? ['I2C'] : [],
    recommendedMaxCurrentMa: inputOnly ? undefined : 20,
    ...o
  });
}
const avrPower = (): PinProfile[] => [
  power('IOREF', 'IOREF-1', 5),
  system('RESET', 'RESET-1', ['reset']),
  power('3.3V', '3.3V-1', 3.3),
  power('5V', '5V-1', 5),
  ground('GND-2'),
  ground('GND-3'),
  power('VIN', 'VIN-1', 12, 'Barrel-jack input; allowed range depends on the board.')
];
function unoPins(): PinProfile[] {
  const pwm = new Set([3, 5, 6, 9, 10, 11]);
  const pins: PinProfile[] = [
    avrDigital(0, pwm, ['UART RX']),
    avrDigital(1, pwm, ['UART TX']),
    ...nums(2, 13).map((n) => avrDigital(n, pwm, n === 13 ? ['built-in LED', 'SPI'] : [])),
    ...nums(0, 5).map((n) => avrAnalog(n)),
    pin('SCL', ['i2c-scl'], 5, {
      physicalId: 'SCL-1',
      aliases: ['A5'],
      listed: false,
      exposed: false,
      sharedWith: ['A5']
    }),
    pin('SDA', ['i2c-sda'], 5, {
      physicalId: 'SDA-1',
      aliases: ['A4'],
      listed: false,
      exposed: false,
      sharedWith: ['A4']
    }),
    power('AREF', 'AREF-1', 5, 'ADC reference pad.'),
    ground('GND-1'),
    ...avrPower()
  ];
  return withAnchors(pins, [
    [['SCL-1', 'SDA-1', 'AREF-1', 'GND-1', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'], 120, 22, 14, 'top'],
    [['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'], 266, 22, 14, 'top'],
    [[null, 'IOREF-1', 'RESET-1', '3.3V-1', '5V-1', 'GND-2', 'GND-3', 'VIN-1'], 148, 280, 14, 'bottom'],
    [range('A', nums(0, 5)), 278, 280, 14, 'bottom']
  ]);
}
function nanoPins(): PinProfile[] {
  const pwm = new Set([3, 5, 6, 9, 10, 11]);
  const pins: PinProfile[] = [
    avrDigital(0, pwm, ['UART RX']),
    avrDigital(1, pwm, ['UART TX']),
    ...nums(2, 13).map((n) => avrDigital(n, pwm, n === 13 ? ['built-in LED', 'SPI'] : [])),
    ...nums(0, 5).map((n) => avrAnalog(n)),
    avrAnalog(6, 14, true, { inputOnly: true, note: 'Analog input only; no digital output.' }),
    avrAnalog(7, 14, true, { inputOnly: true, note: 'Analog input only; no digital output.' }),
    power('3V3', '3V3-1', 3.3),
    power('REF', 'REF-1', 5, 'ADC reference pad.'),
    power('5V', '5V-1', 5),
    system('RST', 'RST-1', ['reset']),
    system('RST', 'RST-2', ['reset']),
    ground('GND-1'),
    ground('GND-2'),
    power('VIN', 'VIN-1', 12, 'Input voltage range depends on the Nano variant or clone.')
  ];
  return withAnchors(pins, [
    [
      ['D13', '3V3-1', 'REF-1', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V-1', 'RST-1', 'GND-1', 'VIN-1'],
      48,
      20,
      23,
      'top'
    ],
    [
      ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND-2', 'RST-2', 'D0', 'D1'],
      48,
      150,
      23,
      'bottom'
    ]
  ]);
}
function megaPins(): PinProfile[] {
  const pwm = new Set([...nums(2, 13), 44, 45, 46]);
  const shared = (n: number): string[] => [
    ...(n === 13 ? ['built-in LED'] : []),
    ...(n === 20 ? ['I2C SDA'] : []),
    ...(n === 21 ? ['I2C SCL'] : []),
    ...(n >= 14 && n <= 19 ? ['UART'] : []),
    ...(n >= 50 && n <= 53 ? ['SPI'] : [])
  ];
  const pins: PinProfile[] = [
    avrDigital(0, pwm, ['UART RX']),
    avrDigital(1, pwm, ['UART TX']),
    ...nums(2, 53).map((n) => {
      const p = avrDigital(n, pwm, shared(n));
      const roles = [...p.roles];
      if (n === 20) roles.push('i2c-sda');
      if (n === 21) roles.push('i2c-scl');
      return { ...p, roles };
    }),
    ...nums(0, 15).map((n) => avrAnalog(n, 54, false, { aliases: [`D${54 + n}`], sharedWith: [] })),
    pin('SCL', ['i2c-scl'], 5, {
      physicalId: 'SCL-1',
      aliases: ['D21'],
      listed: false,
      exposed: false,
      sharedWith: ['D21']
    }),
    pin('SDA', ['i2c-sda'], 5, {
      physicalId: 'SDA-1',
      aliases: ['D20'],
      listed: false,
      exposed: false,
      sharedWith: ['D20']
    }),
    power('AREF', 'AREF-1', 5, 'ADC reference pad.'),
    ground('GND-1'),
    ...avrPower()
  ];
  const even = nums(0, 15).map((i) => `D${22 + i * 2}`);
  const odd = nums(0, 15).map((i) => `D${23 + i * 2}`);
  // Right-hand double header runs down the board, so its pitch is vertical.
  const anchored = withAnchors(pins, [
    [['SCL-1', 'SDA-1', 'AREF-1', 'GND-1', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'], 106, 22, 12, 'top'],
    [['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'], 236, 22, 12, 'top'],
    [range('D', nums(14, 21)), 342, 22, 12, 'top'],
    [[null, 'IOREF-1', 'RESET-1', '3.3V-1', '5V-1', 'GND-2', 'GND-3', 'VIN-1'], 142, 280, 12, 'bottom'],
    [range('A', nums(0, 7)), 274, 280, 12, 'bottom'],
    [range('A', nums(8, 15)), 378, 280, 12, 'bottom']
  ]);
  return anchored.map((p) => {
    const ei = even.indexOf(p.physicalId);
    if (ei >= 0) return { ...p, anchor: { x: 560, y: 62 + ei * 12, side: 'right' as const } };
    const oi = odd.indexOf(p.physicalId);
    if (oi >= 0) return { ...p, anchor: { x: 574, y: 62 + oi * 12, side: 'right' as const } };
    return p;
  });
}

export const PIN_PROFILES: Record<string, readonly PinProfile[]> = {
  microbit: microbitPins(),
  esp32: esp32Pins(),
  esp32s3: esp32s3Pins(),
  esp32c3: esp32c3Pins(),
  esp8266: esp8266Pins(),
  d1mini: d1miniPins(),
  pico: picoPins(false),
  picow: picoPins(true),
  uno: unoPins(),
  nano: nanoPins(),
  mega: megaPins()
};

export const PIN_METADATA_NOTES: Record<string, string> = {
  microbit: 'One profile covers V1 and V2; only P0, P1, P2, 3V and GND are drawn as large pads.',
  esp32: 'DevKit clones vary; VP/VN, VIN and regulator limits must be confirmed on the class board.',
  esp32s3:
    'Drawn pads beyond the palette list are modelled but not exposed; flash/PSRAM and USB functions vary by variant.',
  esp32c3: 'SuperMini clones vary; confirm LED, strapping and regulator details on the class board.',
  esp8266: 'NodeMCU clones vary, especially the A0 divider, LED and regulator.',
  d1mini: 'D1 mini clones vary, especially the A0 divider, LED and regulator.',
  pico: 'Internal pins GP23-GP25 and GP29 are modelled but not exposed.',
  picow: 'GP25 talks to the wireless chip on Pico W; internal pins are not exposed.',
  uno: 'Clone boards vary in regulator and current limits.',
  nano: 'Nano variants and clones vary in regulator and input-voltage limits.',
  mega: 'Many pins share timers, UART, SPI or I2C; shared functions are marked only where they are well known.'
};
