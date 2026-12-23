/* Cytron's micro:bit kits on a real micro:bit (MicroPython): REKA:BIT and ZOOM:BIT, the robot car built on it.
   Every register, pin and number follows the makers' own MakeCode extensions, CytronTechnologies/pxt-rekabit and
   pxt-zoombit (MIT License, Copyright (c) 2021 Cytron Technologies), so a program does on the board what it does
   in their guides:
   - REKA:BIT's driver chip sits on I2C address 0x08. Servos S1-S4 are registers 1-4 (0 = off, else the pulse
     position * 20 / 18 + 50); motor M1 is registers 5/6 and M2 7/8 (forward = A at speed, backward = B at speed,
     both 0 = brake); power state 13, low battery 14, input voltage 12 (tenths of a volt). At the start the motors
     brake and the servos switch off, so a robot never drives on with the last program's speed.
   - The two colour LEDs are a NeoPixel strip on P8 that takes red, green, blue in that order (MicroPython's
     neopixel sends green first, so the first two are swapped); brightness 0-255 starts at 25.
   - ZOOM:BIT: left motor M1, right motor M2; headlights P13 (left) and P15 (right); the Maker Line sensor gives
     one analog value on P1; the ultrasonic sensor is trig P2, echo P12.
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

export function installCytron(ctx: MicrobitContext, on: (type: string, fn: Handler) => void): void {
  const { v, f, clamp, use, helpers, modules } = ctx;
  const line = (...l: string[]) => l.join('\n');
  /* ---------- the REKA:BIT driver chip ---------- */
  const chip = () => {
    use(
      '_rk_ok',
      line(
        '# REKA:BIT driver chip (I2C 0x08): start with the motors braked and the servos off',
        'try:',
        '    for _rk_reg in (5, 6, 7, 8, 1, 2, 3, 4):',
        '        i2c.write(0x08, bytes([_rk_reg, 0]))',
        '    _rk_ok = True',
        'except OSError:',
        '    _rk_ok = False',
        `    display.scroll(${JSON.stringify(t('Turn on the robot power'))})`
      )
    );
    helpers.set(
      '_rk_write',
      line(
        'def _rk_write(reg, value):',
        '    global _rk_ok',
        '    try:',
        '        i2c.write(0x08, bytes([reg, max(0, min(255, int(value)))]))',
        '        _rk_ok = True',
        '    except OSError:',
        '        # the power switch is off: say it once, then keep trying',
        '        if _rk_ok:',
        `            display.scroll(${JSON.stringify(t('Turn on the robot power'))})`,
        '        _rk_ok = False'
      )
    );
  };
  const motor = () => {
    chip();
    helpers.set(
      '_rk_motor',
      line(
        'def _rk_motor(m, speed):',
        '    # m: 0 = M1, 1 = M2; speed -255 to 255, below 0 runs backward, 0 brakes',
        '    s = max(-255, min(255, int(speed)))',
        '    _rk_write(5 + 2 * m, s if s > 0 else 0)',
        '    _rk_write(6 + 2 * m, -s if s < 0 else 0)'
      )
    );
  };
  const reader = () => {
    chip();
    helpers.set(
      '_rk_read',
      line(
        'def _rk_read(reg):',
        '    try:',
        '        i2c.write(0x08, bytes([reg]), repeat=True)',
        '        return i2c.read(0x08, 1)[0]',
        '    except OSError:',
        '        return 0'
      )
    );
  };
  const strip = () => {
    modules.add('neopixel');
    use('_rk_np', '_rk_np = neopixel.NeoPixel(pin8, 2)\n_rk_np.clear()');
    use('_rk_colors', '_rk_colors = [(0, 0, 0), (0, 0, 0)]');
    use('_rk_bright', '_rk_bright = 25');
    helpers.set(
      '_rk_show',
      line(
        'def _rk_show():',
        '    # the LEDs take red, green, blue in that order: neopixel sends green first, so swap the first two',
        '    for i in range(2):',
        '        r, g, b = _rk_colors[i]',
        '        _rk_np[i] = (g * _rk_bright // 255, r * _rk_bright // 255, b * _rk_bright // 255)',
        '    _rk_np.show()'
      )
    );
  };
  /** a speed from a socket, kept to 0-255; backward makes it negative */
  const speed = (b: B, g: Gen, name: string, backward: boolean) => {
    const s = clamp(v(b, g, name, '128'), 0, 255);
    if (!backward) return s;
    return NUM.test(s) ? String(-Number(s)) : `-(${s})`;
  };
  const motorsOf = (which: string) => (which === 'M1' ? [0] : which === 'M2' ? [1] : [0, 1]);
  const servosOf = (which: string) => (/^S[1-4]$/.test(which) ? [Number(which.slice(1))] : [1, 2, 3, 4]);

  for (const kit of ['rekabit', 'zoombit']) {
    const x = (id: string, fn: Handler) => on(`x_${kit}_${id}`, fn);
    /* the colour LEDs: REKA:BIT and ZOOM:BIT share the strip on P8 */
    x('rgbfill', (b) => {
      strip();
      return `_rk_colors[0] = _rk_colors[1] = ${rgbTuple(f(b, 'A0'))}\n_rk_show()\n`;
    });
    x('rgbpixel', (b, g) => {
      strip();
      helpers.set(
        '_rk_pixel',
        line(
          'def _rk_pixel(i, color):',
          '    i = int(i)',
          '    if 0 <= i < 2:',
          '        _rk_colors[i] = color',
          '        _rk_show()'
        )
      );
      return `_rk_pixel(${v(b, g, 'A0', '0')}, ${rgbTuple(f(b, 'A1'))})\n`;
    });
    x('rgbbright', (b, g) => {
      strip();
      helpers.set(
        '_rk_brightness',
        line('def _rk_brightness(value):', '    global _rk_bright', '    _rk_bright = value', '    _rk_show()')
      );
      return `_rk_brightness(${clamp(v(b, g, 'A0', '25'), 0, 255)})\n`;
    });
    x('rgbclear', () => (strip(), '_rk_colors[0] = _rk_colors[1] = (0, 0, 0)\n_rk_show()\n'));
  }

  /* ---------- REKA:BIT ---------- */
  on('x_rekabit_run', (b, g) => {
    motor();
    const s = speed(b, g, 'A2', f(b, 'A1') === 'backward');
    return motorsOf(f(b, 'A0'))
      .map((m) => `_rk_motor(${m}, ${s})\n`)
      .join('');
  });
  on(
    'x_rekabit_brake',
    (b) => (
      motor(),
      motorsOf(f(b, 'A0'))
        .map((m) => `_rk_motor(${m}, 0)\n`)
        .join('')
    )
  );
  on('x_rekabit_servo', (b, g) => {
    chip();
    const pos = clamp(v(b, g, 'A1', '90'), 0, 180);
    const pulse = NUM.test(pos) ? String(Math.trunc((Number(pos) * 20) / 18 + 50)) : `${pos} * 20 / 18 + 50`;
    return servosOf(f(b, 'A0'))
      .map((s) => `_rk_write(${s}, ${pulse})\n`)
      .join('');
  });
  on(
    'x_rekabit_servooff',
    (b) => (
      chip(),
      servosOf(f(b, 'A0'))
        .map((s) => `_rk_write(${s}, 0)\n`)
        .join('')
    )
  );
  on('x_rekabit_poweron', () => (reader(), ['_rk_read(13) != 0', Order.RELATIONAL]));
  on('x_rekabit_lowbatt', () => (reader(), ['_rk_read(14) != 0', Order.RELATIONAL]));
  on('x_rekabit_vin', () => (reader(), ['_rk_read(12) / 10', Order.MULTIPLICATIVE]));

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
