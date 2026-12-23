/* Cytron's micro:bit kits on a real micro:bit (MicroPython): REKA:BIT, ZOOM:BIT (the robot car built on REKA:BIT)
   and EDU:BIT. Every register, pin and number follows the makers' own MakeCode extensions, CytronTechnologies/
   pxt-rekabit, pxt-zoombit and pxt-edubit (MIT License, Copyright (c) 2020-2021 Cytron Technologies), so a program
   does on the board what it does in their guides:
   - Both boards have a driver chip on I2C address 0x08 with its own register map (BOARDS below). Servos are 0 = off,
     else the pulse position * 20 / 18 + 50; a motor is two registers (forward = A at speed, backward = B at speed,
     both 0 = brake); input voltage is in tenths of a volt. At the start the motors brake and the servos switch
     off, so a robot never drives on with the last program's speed.
   - The colour LEDs are a NeoPixel strip in red, green, blue order (MicroPython's neopixel sends green first, so the
     first two are swapped); brightness 0-255 starts at 25.
   - ZOOM:BIT: left motor M1, right motor M2; headlights P13 (left) and P15 (right); the Maker Line sensor gives
     one analog value on P1; the ultrasonic sensor is trig P2, echo P12.
   - EDU:BIT: traffic light red P14, yellow P15, green P16; sound sensor P1 and potentiometer P2 (analog); IR sensor
     P8 (triggered when it reads 1).
   When the robot's power switch is off the chip does not answer: the micro:bit says so on its screen once,
   instead of stopping with an error. Called by installMicrobit for one run. */
import { Order } from 'blockly/python';
import { t } from '../i18n';
import type * as Blockly from 'blockly/core';
import type { MicrobitContext } from './micropython-microbit';

type B = Blockly.Block;
type Gen = MicrobitContext['gen'];
type Handler = (b: B, g: Gen) => string | [string, number] | null;

const NUM = /^-?\d+(\.\d+)?$/;
/** "#FF8000" -> "(255, 128, 0)" */
const rgbTuple = (hex: string): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1] ?? '0', 16) : 0;
  return `(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

/** one Cytron driver board: its register map and colour LEDs (from pxt-rekabit main.ts/rgb.ts, pxt-edubit
    main.ts/rgb_bit.ts) */
interface Board {
  /** prefix of the generated names, so two boards' helpers never mix */
  p: string;
  name: string;
  servos: number[];
  /** register A of M1 (B is the next one; M2 follows) */
  m1: number;
  power: number;
  lowBattery: number;
  vin: number;
  stripPin: number;
  stripLength: number;
}
const REKABIT: Board = {
  p: '_rk',
  name: 'REKA:BIT',
  servos: [1, 2, 3, 4],
  m1: 5,
  power: 13,
  lowBattery: 14,
  vin: 12,
  stripPin: 8,
  stripLength: 2
};
const EDUBIT: Board = {
  p: '_eb',
  name: 'EDU:BIT',
  servos: [1, 2, 3],
  m1: 4,
  power: 12,
  lowBattery: 13,
  vin: 11,
  stripPin: 13,
  stripLength: 4
};
/** EDU:BIT's rainbow: red, yellow, green, indigo */
const RAINBOW = ['#FF0000', '#FFFF00', '#00FF00', '#4B0082'];

/** names a student's variable may never take (added to the micro:bit's reserved words) */
export const CYTRON_NAMES = [REKABIT, EDUBIT]
  .flatMap(({ p }) =>
    ['ok', 'reg', 'write', 'motor', 'read', 'np', 'colors', 'bright', 'show', 'pixel', 'fill', 'brightness'].map(
      (n) => `${p}_${n}`
    )
  )
  .concat(['_zb_lights', '_zb_lights_show', '_zb_line', '_zb_line_pos', '_zb_cm', '_zb_at', '_zoombit_cm'])
  .concat(['_eb_leds', '_eb_leds_show', 'neopixel'])
  .join(',');

export function installCytron(ctx: MicrobitContext, on: (type: string, fn: Handler) => void): void {
  const { v, f, clamp, use, helpers, modules } = ctx;
  const line = (...l: string[]) => l.join('\n');
  const powerHint = JSON.stringify(t('Turn on the robot power'));

  /** the driver chip and colour LEDs of one board, and the blocks every Cytron board shares */
  function board(k: Board, kits: string[]) {
    const { p } = k;
    const all = [k.m1, k.m1 + 1, k.m1 + 2, k.m1 + 3, ...k.servos];
    const chip = () => {
      use(
        `${p}_ok`,
        line(
          `# ${k.name} driver chip (I2C 0x08): start with the motors braked and the servos off`,
          'try:',
          `    for ${p}_reg in (${all.join(', ')}):`,
          `        i2c.write(0x08, bytes([${p}_reg, 0]))`,
          `    ${p}_ok = True`,
          'except OSError:',
          `    ${p}_ok = False`,
          `    display.scroll(${powerHint})`
        )
      );
      helpers.set(
        `${p}_write`,
        line(
          `def ${p}_write(reg, value):`,
          `    global ${p}_ok`,
          '    try:',
          '        i2c.write(0x08, bytes([reg, max(0, min(255, int(value)))]))',
          `        ${p}_ok = True`,
          '    except OSError:',
          '        # the power switch is off: say it once, then keep trying',
          `        if ${p}_ok:`,
          `            display.scroll(${powerHint})`,
          `        ${p}_ok = False`
        )
      );
    };
    const motor = () => {
      chip();
      helpers.set(
        `${p}_motor`,
        line(
          `def ${p}_motor(m, speed):`,
          '    # m: 0 = M1, 1 = M2; speed -255 to 255, below 0 runs backward, 0 brakes',
          '    s = max(-255, min(255, int(speed)))',
          `    ${p}_write(${k.m1} + 2 * m, s if s > 0 else 0)`,
          `    ${p}_write(${k.m1 + 1} + 2 * m, -s if s < 0 else 0)`
        )
      );
    };
    const reader = () => {
      chip();
      helpers.set(
        `${p}_read`,
        line(
          `def ${p}_read(reg):`,
          '    try:',
          '        i2c.write(0x08, bytes([reg]), repeat=True)',
          '        return i2c.read(0x08, 1)[0]',
          '    except OSError:',
          '        return 0'
        )
      );
    };
    const n = k.stripLength;
    const strip = () => {
      modules.add('neopixel');
      use(`${p}_np`, `${p}_np = neopixel.NeoPixel(pin${k.stripPin}, ${n})\n${p}_np.clear()`);
      use(`${p}_colors`, `${p}_colors = [${Array(n).fill('(0, 0, 0)').join(', ')}]`);
      use(`${p}_bright`, `${p}_bright = 25`);
      helpers.set(
        `${p}_show`,
        line(
          `def ${p}_show():`,
          '    # the LEDs take red, green, blue in that order: neopixel sends green first, so swap the first two',
          `    for i in range(${n}):`,
          `        r, g, b = ${p}_colors[i]`,
          `        ${p}_np[i] = (g * ${p}_bright // 255, r * ${p}_bright // 255, b * ${p}_bright // 255)`,
          `    ${p}_np.show()`
        )
      );
    };
    const fill = () => {
      strip();
      helpers.set(
        `${p}_fill`,
        line(`def ${p}_fill(color):`, `    for i in range(${n}):`, `        ${p}_colors[i] = color`, `    ${p}_show()`)
      );
    };
    const motorsOf = (which: string) => (which === 'M1' ? [0] : which === 'M2' ? [1] : [0, 1]);
    const servosOf = (which: string) => {
      const s = /^S(\d)$/.exec(which);
      return s && k.servos.includes(Number(s[1])) ? [Number(s[1])] : k.servos;
    };
    for (const kit of kits) {
      const x = (id: string, fn: Handler) => on(`x_${kit}_${id}`, fn);
      x('rgbfill', (b) => (fill(), `${p}_fill(${rgbTuple(f(b, 'A0'))})\n`));
      x('rgbclear', () => (fill(), `${p}_fill((0, 0, 0))\n`));
      x('rgbrainbow', () => {
        strip();
        return RAINBOW.slice(0, n)
          .map((c, i) => `${p}_colors[${i}] = ${rgbTuple(c)}\n`)
          .join('')
          .concat(`${p}_show()\n`);
      });
      x('rgbpixel', (b, g) => {
        strip();
        helpers.set(
          `${p}_pixel`,
          line(
            `def ${p}_pixel(i, color):`,
            '    i = int(i)',
            `    if 0 <= i < ${n}:`,
            `        ${p}_colors[i] = color`,
            `        ${p}_show()`
          )
        );
        return `${p}_pixel(${v(b, g, 'A0', '0')}, ${rgbTuple(f(b, 'A1'))})\n`;
      });
      x('rgbbright', (b, g) => {
        strip();
        helpers.set(
          `${p}_brightness`,
          line(`def ${p}_brightness(value):`, `    global ${p}_bright`, `    ${p}_bright = value`, `    ${p}_show()`)
        );
        return `${p}_brightness(${clamp(v(b, g, 'A0', '25'), 0, 255)})\n`;
      });
      x('run', (b, g) => {
        motor();
        const s = speed(b, g, 'A2', f(b, 'A1') === 'backward');
        return motorsOf(f(b, 'A0'))
          .map((m) => `${p}_motor(${m}, ${s})\n`)
          .join('');
      });
      x(
        'brake',
        (b) => (
          motor(),
          motorsOf(f(b, 'A0'))
            .map((m) => `${p}_motor(${m}, 0)\n`)
            .join('')
        )
      );
      x('servo', (b, g) => {
        chip();
        const pos = clamp(v(b, g, 'A1', '90'), 0, 180);
        const pulse = NUM.test(pos) ? String(Math.trunc((Number(pos) * 20) / 18 + 50)) : `${pos} * 20 / 18 + 50`;
        return servosOf(f(b, 'A0'))
          .map((s) => `${p}_write(${s}, ${pulse})\n`)
          .join('');
      });
      x(
        'servooff',
        (b) => (
          chip(),
          servosOf(f(b, 'A0'))
            .map((s) => `${p}_write(${s}, 0)\n`)
            .join('')
        )
      );
      x('poweron', () => (reader(), [`${p}_read(${k.power}) != 0`, Order.RELATIONAL]));
      x('lowbatt', () => (reader(), [`${p}_read(${k.lowBattery}) != 0`, Order.RELATIONAL]));
      x('vin', () => (reader(), [`${p}_read(${k.vin}) / 10`, Order.MULTIPLICATIVE]));
    }
    return { motor };
  }
  /** a speed from a socket, kept to 0-255; backward makes it negative */
  const speed = (b: B, g: Gen, name: string, backward: boolean) => {
    const s = clamp(v(b, g, name, '128'), 0, 255);
    if (!backward) return s;
    return NUM.test(s) ? String(-Number(s)) : `-(${s})`;
  };

  const rk = board(REKABIT, ['rekabit', 'zoombit']);
  board(EDUBIT, ['edubit']);
  const motor = rk.motor;

  /* ---------- EDU:BIT: traffic light, sound, potentiometer, IR ---------- */
  const leds = () => {
    use('_eb_leds', '_eb_leds = [0, 0, 0]');
    helpers.set(
      '_eb_leds_show',
      line(
        'def _eb_leds_show():',
        '    pin14.write_digital(_eb_leds[0])',
        '    pin15.write_digital(_eb_leds[1])',
        '    pin16.write_digital(_eb_leds[2])'
      )
    );
  };
  const colorsOf = (which: string) =>
    which === 'red' ? [0] : which === 'yellow' ? [1] : which === 'green' ? [2] : [0, 1, 2];
  on('x_edubit_led', (b) => {
    leds();
    const state = f(b, 'A1') === 'on' ? 1 : 0;
    return colorsOf(f(b, 'A0'))
      .map((i) => `_eb_leds[${i}] = ${state}\n`)
      .join('')
      .concat('_eb_leds_show()\n');
  });
  on('x_edubit_toggle', (b) => {
    leds();
    return colorsOf(f(b, 'A0'))
      .map((i) => `_eb_leds[${i}] ^= 1\n`)
      .join('')
      .concat('_eb_leds_show()\n');
  });
  on('x_edubit_sound', () => ['pin1.read_analog()', Order.FUNCTION_CALL]);
  on('x_edubit_pot', () => ['pin2.read_analog()', Order.FUNCTION_CALL]);
  on('x_edubit_ir', () => ['pin8.read_digital() != 0', Order.RELATIONAL]);

  /* ---------- ZOOM:BIT: left motor M1, right motor M2 ---------- */
  on('x_zoombit_move', (b, g) => {
    motor();
    const s = speed(b, g, 'A1', f(b, 'A0') === 'backward');
    return `_rk_motor(0, ${s})\n_rk_motor(1, ${s})\n`;
  });
  on('x_zoombit_turn', (b, g) => {
    motor();
    const fwd = speed(b, g, 'A1', false);
    const back = speed(b, g, 'A1', true);
    /* turning left: the left wheel goes back, the right wheel forward (and the other way round) */
    return f(b, 'A0') === 'left'
      ? `_rk_motor(0, ${back})\n_rk_motor(1, ${fwd})\n`
      : `_rk_motor(0, ${fwd})\n_rk_motor(1, ${back})\n`;
  });
  on('x_zoombit_speeds', (b, g) => {
    motor();
    /* a speed below 0 runs that wheel backward */
    return `_rk_motor(0, ${clamp(v(b, g, 'A0', '128'), -255, 255)})\n_rk_motor(1, ${clamp(v(b, g, 'A1', '128'), -255, 255)})\n`;
  });
  on('x_zoombit_brake', () => (motor(), '_rk_motor(0, 0)\n_rk_motor(1, 0)\n'));
  /* headlights: the state of both is kept, as Cytron's extension does, and both pins are written */
  const lights = () => {
    use('_zb_lights', '_zb_lights = [0, 0]');
    helpers.set(
      '_zb_lights_show',
      line('def _zb_lights_show():', '    pin13.write_digital(_zb_lights[0])', '    pin15.write_digital(_zb_lights[1])')
    );
  };
  const sides = (which: string) => (which === 'left' ? [0] : which === 'right' ? [1] : [0, 1]);
  on('x_zoombit_headlight', (b) => {
    lights();
    const state = f(b, 'A1') === 'on' ? 1 : 0;
    return sides(f(b, 'A0'))
      .map((i) => `_zb_lights[${i}] = ${state}\n`)
      .join('')
      .concat('_zb_lights_show()\n');
  });
  on('x_zoombit_toggle', (b) => {
    lights();
    return sides(f(b, 'A0'))
      .map((i) => `_zb_lights[${i}] ^= 1\n`)
      .join('')
      .concat('_zb_lights_show()\n');
  });
  /* the Maker Line sensor: one analog value on P1 tells where the line is (Cytron's ranges) */
  const LINE: Record<string, string> = {
    none: 'a < 81',
    'far-left': '81 <= a < 266',
    left: '266 <= a < 430',
    center: '430 <= a <= 593',
    right: '593 < a <= 757',
    'far-right': '757 < a <= 941',
    all: 'a > 941'
  };
  on('x_zoombit_line', (b) => {
    helpers.set(
      '_zb_line',
      line(
        'def _zb_line(where):',
        '    # Maker Line on P1: one analog value tells where the line is',
        '    a = pin1.read_analog()',
        ...Object.entries(LINE).map(([k, test]) => `    if where == ${JSON.stringify(k)}:\n        return ${test}`),
        '    return False'
      )
    );
    const where = f(b, 'A0');
    return [`_zb_line(${JSON.stringify(where in LINE ? where : 'center')})`, Order.FUNCTION_CALL];
  });
  on('x_zoombit_linepos', () => {
    helpers.set(
      '_zb_line_pos',
      line(
        'def _zb_line_pos():',
        '    # -100 (far left) to 100 (far right); no line or a line under every sensor counts as the middle',
        '    a = pin1.read_analog()',
        '    if a < 81 or a > 941:',
        '        return 0',
        '    return max(-100, min(100, int((a - 512) / 4)))'
      )
    );
    return ['_zb_line_pos()', Order.FUNCTION_CALL];
  });
  /* the ultrasonic sensor: trig P2, echo P12, 1-255 cm, 255 when no echo comes back, at most one reading per
     200 ms (RCWL-9610); in between the last reading is given again */
  on('x_zoombit_distance', () => {
    modules.add('machine');
    modules.add('utime');
    use('_zb_cm', '_zb_cm = 255');
    use('_zb_at', '_zb_at = None');
    helpers.set(
      '_zoombit_cm',
      line(
        'def _zoombit_cm():',
        '    # ZOOM:BIT ultrasonic: 1-255 cm; no echo (nothing in front) is 255, never 0',
        '    global _zb_cm, _zb_at',
        '    if _zb_at is not None and utime.ticks_diff(utime.ticks_ms(), _zb_at) < 200:',
        '        return _zb_cm',
        '    pin2.write_digital(0)',
        '    utime.sleep_us(2)',
        '    pin2.write_digital(1)',
        '    utime.sleep_us(10)',
        '    pin2.write_digital(0)',
        '    pin12.read_digital()',
        '    t = machine.time_pulse_us(pin12, 1, 255 * 58 + 20000)',
        '    _zb_cm = 255 if t <= 0 else max(1, min(255, t // 58))',
        '    _zb_at = utime.ticks_ms()',
        '    return _zb_cm'
      )
    );
    return ['_zoombit_cm()', Order.FUNCTION_CALL];
  });
}
