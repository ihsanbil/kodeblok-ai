/* Small MicroPython drivers for the built-in extensions (src/extensions/builtin.ts), shared by the ESP/Pico target
   (micropython.ts) and the micro:bit target (micropython-microbit.ts). Written for EduBlock from the chips'
   datasheets; each target passes its own way of writing to the I2C bus and of waiting.
   - NeoPixel (WS2812): the "NeoPixel at pin" block starts the strip; colour blocks before it do nothing.
   - 16×2 LCD with an I2C backpack (PCF8574 at 0x27, or 0x3F): HD44780 in 4-bit mode, backlight on. Bits of the
     backpack: P0 RS, P2 EN, P3 backlight, P4-P7 data.
   - 128×64 OLED (SSD1306 at 0x3C): drawn in a framebuf, then sent whole (ESP and Pico; the micro:bit's MicroPython
     has no framebuf).
   A screen that does not answer says so once ("Check the screen cable") instead of stopping the program. */
import { t } from '../i18n';

const lines = (...l: string[]) => l.join('\n');

/** NeoPixel strip helpers; the start block passes the target's pin object */
export const NEOPIXEL: [string, string][] = [
  [
    '_np_start',
    lines(
      'def _np_start(pin, count):',
      '    global _np, _np_count',
      '    _np_count = max(1, int(count))',
      '    _np = neopixel.NeoPixel(pin, _np_count)',
      '    _np_fill((0, 0, 0))'
    )
  ],
  [
    '_np_pixel',
    lines(
      'def _np_pixel(i, color):',
      '    i = int(i)',
      '    if _np is not None and 0 <= i < _np_count:',
      '        _np[i] = color',
      '        _np.show()'
    )
  ],
  [
    '_np_fill',
    lines(
      'def _np_fill(color):',
      '    if _np is not None:',
      '        for i in range(_np_count):',
      '            _np[i] = color',
      '        _np.show()'
    )
  ]
];
export const NEOPIXEL_SETUP: [string, string] = ['_np', '_np = None\n_np_count = 0'];

/** how a target talks to the bus: write one byte to the LCD, a buffer to the OLED, wait some ms, tell the user */
export interface Bus {
  /** an expression that writes `bytes(...)` (the argument code) to I2C address `addr` */
  write: (addr: string, data: string) => string;
  sleepMs: (ms: string) => string;
  /** a statement that tells the user something once (screen on the micro:bit, Console elsewhere) */
  say: (text: string) => string;
}

/** 16×2 LCD helpers */
export function lcd(bus: Bus): [string, string][] {
  const hint = JSON.stringify(t('Check the screen cable'));
  return [
    [
      '_lcd_out',
      lines(
        'def _lcd_out(value, mode):',
        '    # one byte as two halves, each latched by a pulse on EN; mode 1 = a letter, 0 = a command',
        '    for half in (value & 0xF0, (value << 4) & 0xF0):',
        '        b = half | mode | 0x08',
        `        ${bus.write('_lcd_addr', 'bytes([b | 0x04])')}`,
        `        ${bus.write('_lcd_addr', 'bytes([b])')}`
      )
    ],
    [
      '_lcd_ready',
      lines(
        'def _lcd_ready():',
        '    global _lcd_addr',
        '    if _lcd_addr > 0:',
        '        return True',
        '    if _lcd_addr < 0:',
        '        return False',
        '    for a in (0x27, 0x3F):',
        '        try:',
        `            ${bus.write('a', 'bytes([0x08])')}`,
        '            _lcd_addr = a',
        '            break',
        '        except OSError:',
        '            pass',
        '    if _lcd_addr == 0:',
        '        _lcd_addr = -1',
        `        ${bus.say(hint)}`,
        '        return False',
        `    ${bus.sleepMs('50')}`,
        '    # wake up in 8-bit mode three times, then switch to 4-bit mode',
        '    for half in (0x30, 0x30, 0x30, 0x20):',
        `        ${bus.write('_lcd_addr', 'bytes([half | 0x0C])')}`,
        `        ${bus.write('_lcd_addr', 'bytes([half | 0x08])')}`,
        `        ${bus.sleepMs('5')}`,
        '    # two lines, display on without cursor, write left to right, clear',
        '    for c in (0x28, 0x0C, 0x06, 0x01):',
        '        _lcd_out(c, 0)',
        `    ${bus.sleepMs('2')}`,
        '    return True'
      )
    ],
    [
      '_lcd_show',
      lines(
        'def _lcd_show(text, row):',
        '    if not _lcd_ready():',
        '        return',
        '    _lcd_out(0xC0 if int(row) == 2 else 0x80, 0)',
        "    for ch in (str(text) + ' ' * 16)[:16]:",
        '        _lcd_out(ord(ch) if 32 <= ord(ch) < 127 else 63, 1)'
      )
    ],
    [
      '_lcd_clear',
      lines('def _lcd_clear():', '    if _lcd_ready():', '        _lcd_out(0x01, 0)', `        ${bus.sleepMs('2')}`)
    ]
  ];
}
export const LCD_SETUP: [string, string] = ['_lcd_addr', '_lcd_addr = 0'];

/** 128×64 OLED helpers (framebuf: ESP and Pico only) */
export function oled(bus: Bus): [string, string][] {
  const hint = JSON.stringify(t('Check the screen cable'));
  const cmd = (c: string) => bus.write('0x3C', `bytes([0x80, ${c}])`);
  return [
    [
      '_oled_ready',
      lines(
        'def _oled_ready():',
        '    global _oled, _oled_buf',
        '    if _oled is not None:',
        '        return _oled is not False',
        '    try:',
        `        ${cmd('0xAE')}`,
        '    except OSError:',
        '        _oled = False',
        `        ${bus.say(hint)}`,
        '        return False',
        '    # SSD1306 128x64: clock, 64 rows, no offset, charge pump on, rows left to right and top to bottom, display on',
        '    for c in (0xD5, 0x80, 0xA8, 0x3F, 0xD3, 0x00, 0x40, 0x8D, 0x14, 0x20, 0x00, 0xA1, 0xC8,',
        '              0xDA, 0x12, 0x81, 0xCF, 0xD9, 0xF1, 0xDB, 0x40, 0xA4, 0xA6, 0xAF):',
        `        ${cmd('c')}`,
        '    _oled_buf = bytearray(1024)',
        '    _oled = framebuf.FrameBuffer(_oled_buf, 128, 64, framebuf.MONO_VLSB)',
        '    return True'
      )
    ],
    [
      '_oled_send',
      lines(
        'def _oled_send():',
        '    for c in (0x21, 0, 127, 0x22, 0, 7):',
        `        ${cmd('c')}`,
        `    ${bus.write('0x3C', "b'\\x40' + _oled_buf")}`
      )
    ],
    [
      '_oled_text',
      lines(
        'def _oled_text(text, x, y):',
        '    if not _oled_ready():',
        '        return',
        '    text, x, y = str(text), int(x), int(y)',
        '    # clear the place first, so a changing number never draws over the old one',
        '    _oled.fill_rect(x, y, len(text) * 8, 8, 0)',
        '    _oled.text(text, x, y, 1)',
        '    _oled_send()'
      )
    ],
    [
      '_oled_clear',
      lines('def _oled_clear():', '    if _oled_ready():', '        _oled.fill(0)', '        _oled_send()')
    ]
  ];
}
export const OLED_SETUP: [string, string] = ['_oled', '_oled = None\n_oled_buf = None'];

/** DHT11 helpers (ESP and Pico): one reading per second at most, the last one in between */
export const DHT: [string, string] = [
  '_dht_read',
  lines(
    'def _dht_read(gpio, what):',
    '    # a DHT11 on this pin gives a new reading at most once a second; in between the last one is given again',
    '    s = _dht.get(gpio)',
    '    if s is None:',
    '        s = _dht[gpio] = [dht.DHT11(Pin(gpio)), None, 0, 0]',
    '    now = time.ticks_ms()',
    '    if s[1] is None or time.ticks_diff(now, s[1]) >= 1000:',
    '        try:',
    '            s[0].measure()',
    '            s[2], s[3] = s[0].temperature(), s[0].humidity()',
    '        except OSError:',
    '            pass',
    '        s[1] = now',
    "    return s[2] if what == 't' else s[3]"
  )
];

/** two DC motors on a two-pin driver: per motor one pin pulls forward, the other backward (PWM 0-1023) */
export function motors(
  write: (pin: string, duty: string) => string,
  say: (text: string) => string
): [string, string][] {
  const hint = JSON.stringify(t('Add the motor pins block first'));
  return [
    [
      '_motor_start',
      lines(
        'def _motor_start(*pins):',
        '    global _motor_pins',
        '    _motor_pins = pins',
        '    for p in pins:',
        `        ${write('p', '0')}`
      )
    ],
    [
      '_motor',
      lines(
        'def _motor(side, speed):',
        '    # side 0 = left, 1 = right; speed -100 to 100 (%), below 0 runs backward, 0 stops',
        '    global _motor_warned',
        '    if _motor_pins is None:',
        '        if not _motor_warned:',
        `            ${say(hint)}`,
        '            _motor_warned = True',
        '        return',
        '    speed = max(-100, min(100, int(speed)))',
        '    duty = abs(speed) * 1023 // 100',
        `    ${write('_motor_pins[2 * side]', 'duty if speed > 0 else 0')}`,
        `    ${write('_motor_pins[2 * side + 1]', 'duty if speed < 0 else 0')}`
      )
    ]
  ];
}
export const MOTOR_SETUP: [string, string] = ['_motor_pins', '_motor_pins = None\n_motor_warned = False'];

/** generated names a student's variable may never take */
export const DRIVER_NAMES = [
  '_np,_np_count,_np_start,_np_pixel,_np_fill,neopixel',
  '_lcd_addr,_lcd_out,_lcd_ready,_lcd_show,_lcd_clear',
  '_oled,_oled_buf,_oled_ready,_oled_send,_oled_text,_oled_clear,framebuf',
  '_dht,_dht_read,dht,_i2c',
  '_motor_pins,_motor_warned,_motor_start,_motor'
].join(',');
