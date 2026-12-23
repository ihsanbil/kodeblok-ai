/* The micro:bit target of the MicroPython generator (docs/ROADMAP.md R1.4): blocks -> MicroPython for a real
   micro:bit V1/V2, using the board's own `microbit` module (`from microbit import *`), plus `music` and `radio`
   when the program uses them. micropython.ts owns the shared program assembly (variables, "on start", the one
   `while True` loop) and the ESP handlers; this file installs the micro:bit handlers over them for one run, so
   generating for one board never leaks into the other.
   Semantics follow the browser simulator (src/runtime/engine.ts): an icon or arrow stays for 600 ms, "show leds"
   for 400 ms, tempo is clamped to 4-400 bpm, the radio group starts at 1. Blocks the micro:bit cannot do (WiFi,
   web, MQTT, Bluetooth, ESP touch pads, board temperature, built-in LED, display brightness, PWM frequency) and
   extension blocks (x_*) become an honest stand-in plus a note, never an error.
   Radio receive: MicroPython radio carries plain strings, so EduBlock programs prefix what they send with an
   internal "N:" (number) or "S:" (string). The receive loop polls radio.receive() once per round and hands the
   message to the matching "on radio received" blocks; both boards must run an EduBlock program, and plain
   messages from other programs are ignored. The generated code says so in a comment. */
import type * as Blockly from 'blockly/core';
import { Order, type pythonGenerator } from 'blockly/python';
import { HAT_KINDS, type HatKind } from '../blocks/catalog';
import { CYTRON_NAMES, installCytron } from './micropython-cytron';
import {
  DRIVER_NAMES,
  LCD_SETUP,
  MOTOR_SETUP,
  NEOPIXEL,
  NEOPIXEL_SETUP,
  lcd,
  motors,
  type Bus
} from './micropython-drivers';

type Gen = typeof pythonGenerator;
type B = Blockly.Block;
type Handler = (b: B, g: Gen) => string | [string, number] | null;

/** what micropython.ts lends this target for one run: the shared collections and small code helpers */
export interface MicrobitContext {
  gen: Gen;
  /** the code of a value input, or the default when the socket is empty */
  v: (b: B, g: Gen, name: string, dflt: string, order?: number) => string;
  /** a field value as a string */
  f: (b: B, name: string) => string;
  /** a whole number kept inside a range (a literal is folded) */
  clamp: (code: string, lo: number, hi: number) => string;
  /** a whole number (a literal is folded) */
  int: (code: string) => string;
  /** a safe stand-in for a block that cannot run here, with a note */
  standIn: (b: B) => string | [string, number];
  /** report a block type as not running on this board */
  unsupported: (b: B) => void;
  /** an object/line set up once at the top of the program, by name */
  use: (name: string, line: string) => string;
  helpers: Map<string, string>;
  modules: Set<string>;
  loopState: Map<string, string>;
  /** the ultrasonic distance helper, written with the target's own pin calls */
  sonarHelper: (
    name: string,
    o: { low: string; high: string; arm: string; pulse: string; us: string; ms: string }
  ) => string;
}

/** the event blocks that run on the micro:bit (the others are reported as unsupported) */
export const MICROBIT_HATS: ReadonlySet<HatKind> = new Set([
  'start',
  'forever',
  'every',
  'button',
  'gesture',
  'pin',
  'logo',
  'radionum',
  'radiostr'
]);

/* Names a student's variable may never take on this target: the microbit module's own objects, the music/radio
   modules, and every name the generated program uses itself. micropython.ts applies these only for a micro:bit
   run, so ESP variable names do not change. */
const EVENT_STATES = ['_btn_a_was', '_btn_b_was', '_btn_ab_was', '_logo_was', ...[0, 1, 2].map((n) => `_pin${n}_was`)];
export const MICROBIT_RESERVED = [
  'display,sleep,button_a,button_b,accelerometer,compass,temperature,running_time,Image',
  'music,radio,i2c,spi,uart,microphone,speaker,audio,pin_logo',
  [...Array.from({ length: 17 }, (_, n) => `pin${n}`), 'pin19', 'pin20'].join(','),
  '_tempo,_radio_num,_radio_str,_logo_ok,_pin_state,_mb_now,_mb_msg,_sonar_cm,machine,utime',
  CYTRON_NAMES,
  DRIVER_NAMES,
  '_show_number,_bar_graph,_toggle_pixel,_accel_strength,_servo_write,_radio_number',
  EVENT_STATES.flatMap((s) => [s, ...[2, 3, 4, 5, 6, 7, 8].map((n) => `${s}_${n}`)]).join(','),
  Array.from({ length: 16 }, (_, n) => `_every${n}`).join(','),
  [...Array.from({ length: 17 }, (_, n) => `_pullup${n}`), '_pullup19', '_pullup20'].join(',')
].join(',');

/* EduBlock icon name (hardware/microbit-data.ts ICONS) -> the Image constant of micro:bit MicroPython.
   Written out in full: several names do not transform mechanically (SmallHeart, QuarterNote, ...). */
const ICON_IMAGE: Readonly<Record<string, string>> = {
  Heart: 'HEART',
  SmallHeart: 'HEART_SMALL',
  Happy: 'HAPPY',
  Sad: 'SAD',
  Confused: 'CONFUSED',
  Angry: 'ANGRY',
  Asleep: 'ASLEEP',
  Surprised: 'SURPRISED',
  Silly: 'SILLY',
  Fabulous: 'FABULOUS',
  Meh: 'MEH',
  Yes: 'YES',
  No: 'NO',
  Triangle: 'TRIANGLE',
  LeftTriangle: 'TRIANGLE_LEFT',
  Chessboard: 'CHESSBOARD',
  Diamond: 'DIAMOND',
  SmallDiamond: 'DIAMOND_SMALL',
  Square: 'SQUARE',
  SmallSquare: 'SQUARE_SMALL',
  Scissors: 'SCISSORS',
  TShirt: 'TSHIRT',
  Rollerskate: 'ROLLERSKATE',
  Duck: 'DUCK',
  House: 'HOUSE',
  Tortoise: 'TORTOISE',
  Butterfly: 'BUTTERFLY',
  StickFigure: 'STICKFIGURE',
  Ghost: 'GHOST',
  Sword: 'SWORD',
  Giraffe: 'GIRAFFE',
  Skull: 'SKULL',
  Umbrella: 'UMBRELLA',
  Snake: 'SNAKE',
  Rabbit: 'RABBIT',
  Cow: 'COW',
  QuarterNote: 'MUSIC_CROTCHET',
  EighthNote: 'MUSIC_QUAVER',
  Pitchfork: 'PITCHFORK',
  Target: 'TARGET'
};
const ARROW_IMAGE: Readonly<Record<string, string>> = {
  North: 'ARROW_N',
  NorthEast: 'ARROW_NE',
  East: 'ARROW_E',
  SouthEast: 'ARROW_SE',
  South: 'ARROW_S',
  SouthWest: 'ARROW_SW',
  West: 'ARROW_W',
  NorthWest: 'ARROW_NW'
};
/* EduBlock gesture (catalog.ts GESTURES) -> the name accelerometer.was_gesture() knows. The block words follow
   the micro:bit block editor ("logo up", "screen up", "tilt left", "free fall"); MicroPython calls the same
   gestures "up", "face up", "left" and "freefall", so passing the block word through would never fire. */
const GESTURE_NAME: Readonly<Record<string, string>> = {
  shake: 'shake',
  'logo up': 'up',
  'logo down': 'down',
  'screen up': 'face up',
  'screen down': 'face down',
  'tilt left': 'left',
  'tilt right': 'right',
  'free fall': 'freefall'
};
/* blocks of the other boards that a micro:bit cannot do: exactly these, no more, no fewer */
const UNSUPPORTED = [
  'wf_connect',
  'wf_ok',
  'wf_ip',
  'wf_ap',
  'wf_off',
  'ht_get',
  'ht_post',
  'mq_connect',
  'mq_pub',
  'mq_sub',
  'mq_msg',
  'mq_topic',
  'bt_start',
  'bt_send',
  'bt_ok',
  'bt_msg',
  'tc_read',
  'tc_is',
  'dv_temp',
  'pn_led',
  'ld_setbright',
  'ld_bright',
  'pw_freq'
];
/** the pin objects a micro:bit program can name (P17/P18 are the 3V/GND pads, there is no pin17/pin18) */
const PINS = new Set([...Array.from({ length: 17 }, (_, n) => n), 19, 20]);
/** pins with an analog input */
const ANALOG_PINS = new Set([0, 1, 2, 3, 4, 10]);
const NUM = /^-?\d+(\.\d+)?$/;

export interface MicrobitTarget {
  /** a tempo block assigns _tempo somewhere: a My Block that does so needs it in its `global` line */
  tempoAssigned: boolean;
  /** one polling entry for the main loop ('' when the block was collected or dropped as unsupported) */
  loopEntry: (kind: HatKind, b: B, code: string) => string;
  /** the radio receive dispatcher, to run first in every round; [] when nothing receives */
  loopPrefix: (hasLoop: boolean) => string[];
}

/** Install the micro:bit handlers on the shared generator for one run and return the loop pieces. */
export function installMicrobit(ctx: MicrobitContext, tops: readonly B[]): MicrobitTarget {
  const { gen, v, f, clamp, int, standIn, unsupported, use, helpers, modules, loopState, sonarHelper } = ctx;
  const I = gen.INDENT;
  const on = (type: string, fn: Handler) => {
    gen.forBlock[type] = fn;
  };

  /* ---------- one look at the program before generating: what the handlers must agree on ---------- */
  const togglePins = new Set<number>();
  let radioReporter = false;
  let tempoAssigned = false;
  for (const top of tops) {
    if (!top.isEnabled()) continue;
    const kind = HAT_KINDS[top.type];
    if (top.type !== 'my_define' && !(kind && MICROBIT_HATS.has(kind))) continue;
    for (const b of top.getDescendants(false)) {
      if (!b.isEnabled()) continue;
      if (b.type === 'bd_toggle') {
        const n = pinNumber(f(b, 'P'));
        if (n !== null) togglePins.add(n);
      } else if (b.type === 'rd_num' || b.type === 'rd_str') radioReporter = true;
      else if (b.type === 'mu_settempo' || b.type === 'mu_changetempo') tempoAssigned = true;
    }
  }

  /* ---------- small shared pieces ---------- */
  /** "P0" -> 0; null when the name is not a micro:bit pin (e.g. an ESP32 project's GPIO2) */
  function pinNumber(name: string): number | null {
    const m = /^P(\d+)$/.exec(name);
    const n = m ? Number(m[1]) : NaN;
    return PINS.has(n) ? n : null;
  }
  type PinHandler = (b: B, g: Gen, n: number) => string | [string, number];
  /** a block with a pin field: a pin this board does not have (or cannot use that way) gets the stand-in */
  const withPin =
    (fn: PinHandler, ok: (n: number) => boolean = () => true) =>
    (b: B, g: Gen) => {
      const n = pinNumber(f(b, 'P'));
      return n !== null && ok(n) ? fn(b, g, n) : standIn(b);
    };
  /** a wait that never goes negative, as in the simulator; sleep() takes milliseconds on the micro:bit */
  const sleepMs = (code: string) =>
    NUM.test(code) ? `sleep(${Math.max(0, Math.round(Number(code)))})\n` : `sleep(max(0, int(${code})))\n`;
  const coord = (b: B, g: Gen, name: string) => clamp(v(b, g, name, '0'), 0, 4);
  const buttonExpr = (which: string): string | null =>
    which === 'A'
      ? 'button_a.is_pressed()'
      : which === 'B'
        ? 'button_b.is_pressed()'
        : which === 'AB'
          ? '(button_a.is_pressed() and button_b.is_pressed())'
          : null;
  /* the logo touch pad exists on V2 only: on V1 there is no pin_logo at all, so probe it once at the top and
     keep the answer in _logo_ok. Every logo read short-circuits on _logo_ok, so a V1 board never crashes; the
     logo blocks simply stay False there. */
  const ensureLogo = () =>
    use(
      '_logo_ok',
      [
        '# the logo touch pad is micro:bit V2 only; on V1 the logo blocks stay False',
        'try:',
        '    pin_logo.is_touched()',
        '    _logo_ok = True',
        'except Exception:',
        '    _logo_ok = False'
      ].join('\n')
    );
  const logoExpr = () => (ensureLogo(), '(_logo_ok and pin_logo.is_touched())');
  const ensureTempo = () => (modules.add('music'), use('_tempo', '_tempo = 120'));
  const ensureRadio = () => {
    modules.add('radio');
    use(
      '_radio',
      [
        '# Radio messages carry an internal N:/S: prefix so the number and string',
        '# receive blocks can tell them apart. Both boards must run an EduBlock',
        '# program; plain messages from other programs are ignored.',
        'radio.on()',
        'radio.config(group=1)  # the default group, as in the simulator'
      ].join('\n')
    );
  };
  let radioNumUsed = false;
  let radioStrUsed = false;
  const ensureRadioNum = () => {
    ensureRadio();
    radioNumUsed = true;
    helpers.set(
      '_radio_number',
      [
        'def _radio_number(text):',
        '    try:',
        '        return int(text)',
        '    except ValueError:',
        '        try:',
        '            return float(text)',
        '        except ValueError:',
        '            return 0'
      ].join('\n')
    );
    return use('_radio_num', '_radio_num = 0');
  };
  const ensureRadioStr = () => {
    ensureRadio();
    radioStrUsed = true;
    return use('_radio_str', "_radio_str = ''");
  };

  /* ---------- Basic: the screen ---------- */
  on('mb_shownum', (b, g) => {
    helpers.set(
      '_show_number',
      [
        'def _show_number(n):',
        '    # two decimals at most, and no trailing .0 (as in the simulator)',
        '    try:',
        '        n = round(float(n) * 100) / 100',
        '    except (TypeError, ValueError):',
        '        n = 0',
        '    display.scroll(str(int(n)) if n == int(n) else str(n))'
      ].join('\n')
    );
    return `_show_number(${v(b, g, 'N', '0')})\n`;
  });
  on('mb_showstr', (b, g) => `display.scroll(str(${v(b, g, 'T', "''")}))\n`);
  on('mb_clear', () => 'display.clear()\n');
  const pause = (b: B, g: Gen) => sleepMs(v(b, g, 'MS', '0', Order.MULTIPLICATIVE));
  on('mb_pause', pause);
  on('bd_pause', pause);
  on('mb_showleds', (b) => {
    const rows = Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => {
        const onLed = b.getFieldValue(`L${r}${c}`);
        return onLed === true || onLed === 'TRUE' || onLed === 'true' ? '9' : '0';
      }).join('')
    );
    return `display.show(Image("${rows.join(':')}"))\nsleep(400)\n`;
  });
  const showImage =
    (table: Readonly<Record<string, string>>, field: string) =>
    (b: B): string | [string, number] => {
      const image = table[f(b, field)];
      return image ? `display.show(Image.${image})\nsleep(600)\n` : standIn(b);
    };
  on('mb_showicon', showImage(ICON_IMAGE, 'I'));
  on('mb_showarrow', showImage(ARROW_IMAGE, 'A'));

  /* ---------- LED ---------- */
  on('ld_plot', (b, g) => `display.set_pixel(${coord(b, g, 'X')}, ${coord(b, g, 'Y')}, 9)\n`);
  on('ld_unplot', (b, g) => `display.set_pixel(${coord(b, g, 'X')}, ${coord(b, g, 'Y')}, 0)\n`);
  on('ld_toggle', (b, g) => {
    helpers.set(
      '_toggle_pixel',
      [
        'def _toggle_pixel(x, y):',
        '    x = max(0, min(4, int(x)))',
        '    y = max(0, min(4, int(y)))',
        '    display.set_pixel(x, y, 0 if display.get_pixel(x, y) else 9)'
      ].join('\n')
    );
    return `_toggle_pixel(${v(b, g, 'X', '0')}, ${v(b, g, 'Y', '0')})\n`;
  });
  on('ld_point', (b, g) => [`display.get_pixel(${coord(b, g, 'X')}, ${coord(b, g, 'Y')}) > 0`, Order.RELATIONAL]);
  on('ld_bar', (b, g) => {
    helpers.set(
      '_bar_graph',
      [
        'def _bar_graph(value, high):',
        '    # rows light up from the bottom: value 0 is dark, value = high lights all 25',
        '    if high <= 0:',
        '        high = max(1, abs(value))',
        '    lit = round(max(0, min(value, high)) / high * 25)',
        '    for i in range(25):',
        '        display.set_pixel(4 - i % 5, 4 - i // 5, 9 if i < lit else 0)'
      ].join('\n')
    );
    return `_bar_graph(${v(b, g, 'V', '0')}, ${v(b, g, 'H', '0')})\n`;
  });

  /* ---------- Input ---------- */
  on('mb_btnis', (b) => {
    const expr = buttonExpr(f(b, 'B'));
    return expr ? [expr, f(b, 'B') === 'AB' ? Order.LOGICAL_AND : Order.FUNCTION_CALL] : standIn(b);
  });
  on('mb_accel', (b) => {
    const d = f(b, 'D');
    if (d === 'x' || d === 'y' || d === 'z') return [`accelerometer.get_${d}()`, Order.FUNCTION_CALL];
    if (d !== 'strength') return standIn(b);
    helpers.set(
      '_accel_strength',
      [
        'def _accel_strength():',
        '    x, y, z = accelerometer.get_values()',
        '    return round((x * x + y * y + z * z) ** 0.5)'
      ].join('\n')
    );
    return ['_accel_strength()', Order.FUNCTION_CALL];
  });
  on('mb_logois', () => [logoExpr(), Order.LOGICAL_AND]);
  on(
    'mb_pinis',
    withPin(
      (_b, _g, n) => [`pin${n}.is_touched()`, Order.FUNCTION_CALL],
      (n) => n <= 2
    )
  );
  on('mb_light', () => ['display.read_light_level()', Order.FUNCTION_CALL]);
  on('mb_compass', () => ['compass.heading()', Order.FUNCTION_CALL]);
  on('mb_temp', () => ['temperature()', Order.FUNCTION_CALL]);
  const running = () => ['running_time()', Order.FUNCTION_CALL] as [string, number];
  on('mb_runtime', running);
  on('bd_ms', running);
  on('bd_sec', () => ['running_time() // 1000', Order.MULTIPLICATIVE]);

  /* ---------- Music: pitch/rest follow the tempo variable, clamped as in the simulator ---------- */
  const noteField = (b: B, name: string, dflt: number) => {
    const n = Number(f(b, name));
    return Number.isFinite(n) && n > 0 ? n : dflt;
  };
  const beatMs = (b: B) => `int(${noteField(b, 'B', 1)} * 60000 / _tempo)`;
  on('mu_tone', (b) => (ensureTempo(), `music.pitch(${Math.round(noteField(b, 'F', 440))}, ${beatMs(b)})\n`));
  on('mu_ring', (b) => (modules.add('music'), `music.pitch(${Math.round(noteField(b, 'F', 440))})\n`));
  on('mu_rest', (b) => (ensureTempo(), `music.stop()\nsleep(${beatMs(b)})\n`));
  on('mu_settempo', (b, g) => (ensureTempo(), `_tempo = ${clamp(v(b, g, 'BPM', '120'), 4, 400)}\n`));
  on('mu_changetempo', (b, g) => (ensureTempo(), `_tempo = max(4, min(400, _tempo + ${v(b, g, 'BPM', '20')}))\n`));
  on('mu_tempo', () => (ensureTempo(), ['_tempo', Order.ATOMIC]));
  on('mu_stop', () => (modules.add('music'), 'music.stop()\n'));

  /* ---------- Radio ---------- */
  on('rd_sendnum', (b, g) => (ensureRadio(), `radio.send('N:' + str(${v(b, g, 'N', '0')}))\n`));
  on('rd_sendstr', (b, g) => (ensureRadio(), `radio.send('S:' + str(${v(b, g, 'T', "''")}))\n`));
  on('rd_group', (b, g) => (ensureRadio(), `radio.config(group=${clamp(v(b, g, 'G', '1'), 0, 255)})\n`));
  on('rd_num', () => [ensureRadioNum(), Order.ATOMIC]);
  on('rd_str', () => [ensureRadioStr(), Order.ATOMIC]);

  /* ---------- Pins: P<n> is pin<n> ---------- */
  on(
    'pn_dwrite',
    withPin((b, g, n) => {
      const value = clamp(v(b, g, 'V', '0'), 0, 1);
      /* a pin the program also toggles keeps its state in _pin_state, so a write here stays in step */
      return togglePins.has(n)
        ? (use('_pin_state', '_pin_state = {}'),
          `_pin_state[${n}] = ${value}\npin${n}.write_digital(_pin_state[${n}])\n`)
        : `pin${n}.write_digital(${value})\n`;
    })
  );
  /* extension blocks: an ESP handler never runs for the micro:bit (its code needs Pin(), framebuf, SoftI2C...).
     Every x_* block is a stand-in here unless this target gives it MicroPython of its own below. */
  for (const type of Object.keys(gen.forBlock)) if (type.startsWith('x_')) gen.forBlock[type] = standIn;
  /* extension: ultrasonic distance (HC-SR04). The same pin may be trig and echo (3-pin modules): read_digital()
     after the trigger turns it into an input. No echo is the sensor's far end, 400 cm, never 0. */
  on('x_sonar_distance', (b) => {
    const trig = pinNumber(f(b, 'A0'));
    const echo = pinNumber(f(b, 'A1'));
    if (trig === null || echo === null) return standIn(b);
    modules.add('machine');
    modules.add('utime');
    helpers.set(
      '_sonar_cm',
      sonarHelper('_sonar_cm', {
        low: 'trig.write_digital(0)',
        high: 'trig.write_digital(1)',
        arm: 'echo.read_digital()',
        pulse: 'machine.time_pulse_us',
        us: 'utime.sleep_us',
        ms: 'sleep'
      })
    );
    return [`_sonar_cm(pin${trig}, pin${echo})`, Order.FUNCTION_CALL];
  });
  /* Cytron's REKA:BIT and ZOOM:BIT kits (micropython-cytron.ts) */
  installCytron(ctx, on);
  /* the built-in extensions (micropython-drivers.ts). The OLED needs framebuf, which the micro:bit's MicroPython
     does not have: its blocks stay a stand-in with a note. */
  const addHelpers = (list: [string, string][]) => {
    for (const [name, text] of list) if (!helpers.has(name)) helpers.set(name, text);
  };
  const colorTuple = (hex: string): string => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    const n = m ? parseInt(m[1] ?? '0', 16) : 0;
    return `(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
  };
  const neopixelReady = () => {
    modules.add('neopixel');
    use(...NEOPIXEL_SETUP);
    addHelpers(NEOPIXEL);
  };
  on('x_neopixel_init', (b, g) => {
    const n = pinNumber(f(b, 'A0'));
    if (n === null) return standIn(b);
    neopixelReady();
    return `_np_start(pin${n}, ${v(b, g, 'A1', '8')})\n`;
  });
  on('x_neopixel_pixel', (b, g) => (neopixelReady(), `_np_pixel(${v(b, g, 'A0', '0')}, ${colorTuple(f(b, 'A1'))})\n`));
  on('x_neopixel_fill', (b) => (neopixelReady(), `_np_fill(${colorTuple(f(b, 'A0'))})\n`));
  on('x_neopixel_clear', () => (neopixelReady(), '_np_fill((0, 0, 0))\n'));
  const servoHelper = () =>
    helpers.set(
      '_servo_write',
      [
        'def _servo_write(pin, angle):',
        '    # 0 degrees = 0.5 ms, 180 degrees = 2.5 ms of every 20 ms',
        '    pin.set_analog_period(20)',
        '    pin.write_analog(int(26 + max(0, min(180, angle)) * 102 / 180))'
      ].join('\n')
    );
  on('x_servo_angle', (b, g) => {
    const n = pinNumber(f(b, 'A0'));
    if (n === null) return standIn(b);
    servoHelper();
    return `_servo_write(pin${n}, ${v(b, g, 'A1', '90')})\n`;
  });
  /* no pulses: the servo goes limp */
  on('x_servo_stop', (b) => {
    const n = pinNumber(f(b, 'A0'));
    return n === null ? standIn(b) : `pin${n}.write_digital(0)\n`;
  });
  const microbitBus: Bus = {
    write: (addr, data) => `i2c.write(${addr}, ${data})`,
    sleepMs: (ms) => `sleep(${ms})`,
    say: (text) => `display.scroll(${text})`
  };
  const lcdReady = () => {
    use(...LCD_SETUP);
    addHelpers(lcd(microbitBus));
  };
  on('x_lcd_show', (b, g) => (lcdReady(), `_lcd_show(${v(b, g, 'A0', "''")}, ${v(b, g, 'A1', '1')})\n`));
  on('x_lcd_clear', () => (lcdReady(), '_lcd_clear()\n'));
  const motorReady = () => {
    use(...MOTOR_SETUP);
    addHelpers(motors((p, d) => `${p}.write_analog(${d})`, microbitBus.say));
  };
  on('x_motor_pins', (b) => {
    const pins = [0, 1, 2, 3].map((i) => pinNumber(f(b, `A${i}`)));
    if (pins.some((n) => n === null) || new Set(pins).size < 4) return standIn(b);
    motorReady();
    return `_motor_start(${pins.map((n) => `pin${n}`).join(', ')})\n`;
  });
  const sides = (which: string) => (which === 'left' ? [0] : which === 'right' ? [1] : [0, 1]);
  on('x_motor_run', (b, g) => {
    motorReady();
    const s = v(b, g, 'A1', '50');
    return sides(f(b, 'A0'))
      .map((i) => `_motor(${i}, ${s})\n`)
      .join('');
  });
  on('x_motor_stop', () => (motorReady(), '_motor(0, 0)\n_motor(1, 0)\n'));
  on(
    'pn_dread',
    withPin((_b, _g, n) => [`pin${n}.read_digital()`, Order.FUNCTION_CALL])
  );
  on(
    'pn_aread',
    withPin(
      (_b, _g, n) => [`pin${n}.read_analog()`, Order.FUNCTION_CALL],
      (n) => ANALOG_PINS.has(n)
    )
  );
  const analogWrite = withPin((b, g, n) => `pin${n}.write_analog(${clamp(v(b, g, 'V', '0'), 0, 1023)})\n`);
  on('pn_awrite', analogWrite);
  on('pw_write', analogWrite);
  const servoWrite = withPin((b, g, n) => {
    helpers.set(
      '_servo_write',
      [
        'def _servo_write(pin, angle):',
        '    # 0 degrees = 0.5 ms, 180 degrees = 2.5 ms of every 20 ms',
        '    pin.set_analog_period(20)',
        '    pin.write_analog(int(26 + max(0, min(180, angle)) * 102 / 180))'
      ].join('\n')
    );
    return `_servo_write(pin${n}, ${v(b, g, 'V', '90')})\n`;
  });
  on('pn_servo', servoWrite);
  on('pw_servo', servoWrite);
  on(
    'bd_toggle',
    withPin((_b, _g, n) => {
      use('_pin_state', '_pin_state = {}');
      return `_pin_state[${n}] = 1 - _pin_state.get(${n}, 0)\npin${n}.write_digital(_pin_state[${n}])\n`;
    })
  );
  on(
    'bd_pull',
    withPin((b, _g, n) => {
      const pull = { up: 'PULL_UP', down: 'PULL_DOWN', none: 'NO_PULL' }[f(b, 'U')] ?? 'NO_PULL';
      return `pin${n}.set_pull(pin${n}.${pull})\n`;
    })
  );
  on(
    'bd_button',
    withPin((_b, _g, n) => {
      /* a push button wired to ground, read with the pin's own pull-up resistor, set once at the top */
      use(`_pullup${n}`, `pin${n}.set_pull(pin${n}.PULL_UP)`);
      return [`pin${n}.read_digital() == 0`, Order.RELATIONAL];
    })
  );
  on(
    'ad_volts',
    withPin(
      (_b, _g, n) => [`round(pin${n}.read_analog() * 3.3 / 1023, 2)`, Order.FUNCTION_CALL],
      (n) => ANALOG_PINS.has(n)
    )
  );
  on(
    'pw_tone',
    withPin((b, g, n) => {
      modules.add('music');
      const ms = v(b, g, 'MS', '500');
      const dur = NUM.test(ms) ? String(Math.max(0, Math.round(Number(ms)))) : `max(0, int(${ms}))`;
      return `music.pitch(${int(v(b, g, 'F', '440'))}, ${dur}, pin=pin${n})\n`;
    })
  );

  /* ---------- what this board cannot do ---------- */
  for (const type of UNSUPPORTED) on(type, standIn);

  /* ---------- events: polled once per round of the main loop ---------- */
  const stateName = (base: string) => {
    let name = base;
    for (let n = 2; loopState.has(name); n++) name = `${base}_${n}`;
    loopState.set(name, `${name} = False`);
    return name;
  };
  /* edge polling with is_pressed()/is_touched(), not was_pressed(): several event blocks (and an
     "is pressed" reporter) can watch the same button without eating each other's press */
  const edge = (expr: string, base: string, code: string, rising = true) => {
    const state = stateName(base);
    const test = rising ? `_mb_now and not ${state}` : `not _mb_now and ${state}`;
    return (
      `${I}_mb_now = ${expr}\n${I}if ${test}:\n` + gen.prefixLines(code || I + 'pass\n', I) + `${I}${state} = _mb_now\n`
    );
  };
  const radioNumBodies: string[] = [];
  const radioStrBodies: string[] = [];
  let everyCount = 0;
  const loopEntry = (kind: HatKind, b: B, code: string): string => {
    switch (kind) {
      case 'button': {
        const expr = buttonExpr(f(b, 'B'));
        return expr ? edge(expr, `_btn_${f(b, 'B').toLowerCase()}_was`, code) : (unsupported(b), '');
      }
      case 'gesture': {
        const name = GESTURE_NAME[f(b, 'G')];
        return name
          ? `${I}if accelerometer.was_gesture('${name}'):\n` + gen.prefixLines(code || I + 'pass\n', I)
          : (unsupported(b), '');
      }
      case 'pin': {
        const n = pinNumber(f(b, 'P'));
        return n !== null && n <= 2 ? edge(`pin${n}.is_touched()`, `_pin${n}_was`, code) : (unsupported(b), '');
      }
      case 'logo':
        return edge(logoExpr(), '_logo_was', code, f(b, 'E') !== 'released');
      case 'every': {
        const state = `_every${everyCount++}`;
        loopState.set(state, `${state} = running_time()`);
        const ms = v(b, gen, 'MS', '500');
        return (
          `${I}if running_time() - ${state} >= ${ms}:\n${I}${I}${state} = running_time()\n` +
          gen.prefixLines(code || I + 'pass\n', I)
        );
      }
      case 'radionum':
        ensureRadioNum();
        radioNumBodies.push(code);
        return '';
      case 'radiostr':
        ensureRadioStr();
        radioStrBodies.push(code);
        return '';
      default:
        return (unsupported(b), '');
    }
  };
  /* one message per round, checked before the forever/event entries so they see the fresh value */
  const loopPrefix = (hasLoop: boolean): string[] => {
    const hasHats = radioNumBodies.length > 0 || radioStrBodies.length > 0;
    if (!hasHats && !(radioReporter && hasLoop)) return [];
    ensureRadio();
    const branch = (prefix: string, assign: string, bodies: string[], first: boolean) =>
      `${I}${I}${first ? 'if' : 'elif'} _mb_msg.startswith('${prefix}'):\n${I}${I}${I}${assign}\n` +
      bodies.map((code) => (code ? gen.prefixLines(code, I + I) : '')).join('');
    let out = `${I}_mb_msg = radio.receive()\n${I}if _mb_msg is not None:\n`;
    if (radioNumUsed) out += branch('N:', '_radio_num = _radio_number(_mb_msg[2:])', radioNumBodies, true);
    if (radioStrUsed) out += branch('S:', '_radio_str = _mb_msg[2:]', radioStrBodies, !radioNumUsed);
    return [out];
  };

  return { tempoAssigned, loopEntry, loopPrefix };
}
