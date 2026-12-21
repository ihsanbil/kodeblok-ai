import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { toMicroPython } from '../../src/codegen/micropython';
import { HAT_KINDS, ROW_BY_TYPE, catsFor, dynamicOptions } from '../../src/blocks/catalog';
import { ARROWS, ICONS } from '../../src/hardware/microbit-data';
import {
  analogPinsOf,
  boardById,
  buttonPinsOf,
  digitalInPinsOf,
  outPinsOf,
  pinsWithRole,
  pullPinsOf,
  pwmPinsOf,
  type PinChoiceRole
} from '../../src/hardware/boards';

/* the app sets the pin lists of the chosen board (ui/board.ts applyBoard); here the union of the micro:bit and
   ESP32 lists, so a test program can hold either board's pins. toMicroPython itself narrows them per target. */
const boards = [boardById('microbit'), boardById('esp32')];
const union = (pick: (b: (typeof boards)[number]) => readonly string[]) => [
  ...new Set(boards.flatMap((b) => [...pick(b)]))
];
Object.assign(dynamicOptions, {
  pins: () => union((b) => b.pins),
  analogPins: () => union(analogPinsOf),
  touchPins: () => union((b) => b.touchPins),
  outPins: () => union(outPinsOf),
  buttonPins: () => union(buttonPinsOf),
  inputPins: () => union(digitalInPinsOf),
  pullPins: () => union(pullPinsOf),
  pwmPins: () => union(pwmPinsOf),
  pinRole: (role: string) => union((b) => pinsWithRole(b, role as PinChoiceRole))
});

/* extension blocks (x_*) as the registry defines them: a statement and a reporter with no Python handler */
Blockly.common.defineBlocksWithJsonArray([
  {
    type: 'x_test_thing',
    message0: 'thing %1',
    args0: [{ type: 'input_value', name: 'A0' }],
    previousStatement: null,
    nextStatement: null
  },
  { type: 'x_test_value', message0: 'value', output: null }
]);

const num = (v: number | string) => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
const txt = (v: string) => `<shadow type="text"><field name="TEXT">${v}</field></shadow>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const fld = (n: string, v: string) => `<field name="${n}">${v}</field>`;
const blk = (t: string, inner = '') => `<block type="${t}">${inner}</block>`;
const chain = (...a: string[]) =>
  a.reduceRight((acc, b) => (acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b), '');
const top = (t: string, body: string, f = '') =>
  `<block type="${t}">${f}<statement name="DO">${body}</statement></block>`;
const xml = (...tops: string[]) => `<xml>${tops.join('')}</xml>`;
const withVars = (vars: string, ...tops: string[]) => `<xml><variables>${vars}</variables>${tops.join('')}</xml>`;
function program(x: string): object {
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
}
const py = (x: string, board = 'microbit') => toMicroPython(program(x), board);
const onStart = (...body: string[]) => top('mb_onstart', chain(...body));
const forever = (...body: string[]) => top('mb_forever', chain(...body));
const line = (inner: string) => blk('sr_line', val('T', inner));
const count = (code: string, needle: string) => code.split(needle).length - 1;

describe('MicroPython for the micro:bit', () => {
  it('golden program: header, on start, one forever loop with sleep(20)', () => {
    const { code, unsupported } = py(
      xml(
        onStart(blk('mb_showicon', fld('I', 'Heart'))),
        forever(
          `<block type="controls_if">${val('IF0', blk('mb_btnis', fld('B', 'A')))}<statement name="DO0">${blk(
            'mb_showstr',
            val('T', txt('Hi'))
          )}</statement></block>`
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toBe(
      [
        '# EduBlock program for micro:bit (V1 / V2) (MicroPython)',
        'from microbit import *',
        '',
        '# on start',
        'display.show(Image.HEART)',
        'sleep(600)',
        '',
        '# forever',
        'while True:',
        '    if button_a.is_pressed():',
        "        display.scroll(str('Hi'))",
        '    sleep(20)',
        ''
      ].join('\n')
    );
  });

  it('every icon and arrow maps to its Image constant, shown for 600 ms', () => {
    const images = new Set<string>();
    for (const [name] of ICONS) {
      const { code, unsupported } = py(xml(onStart(blk('mb_showicon', fld('I', name)))));
      expect(unsupported, name).toEqual([]);
      const m = /display\.show\(Image\.([A-Z_]+)\)\nsleep\(600\)/.exec(code);
      expect(m, name).not.toBeNull();
      images.add(m?.[1] ?? '');
    }
    expect(images.size).toBe(ICONS.length);
    /* the names that do not transform mechanically */
    const tricky: Record<string, string> = {
      SmallHeart: 'HEART_SMALL',
      LeftTriangle: 'TRIANGLE_LEFT',
      SmallDiamond: 'DIAMOND_SMALL',
      SmallSquare: 'SQUARE_SMALL',
      TShirt: 'TSHIRT',
      StickFigure: 'STICKFIGURE',
      QuarterNote: 'MUSIC_CROTCHET',
      EighthNote: 'MUSIC_QUAVER'
    };
    for (const [name, image] of Object.entries(tricky))
      expect(py(xml(onStart(blk('mb_showicon', fld('I', name))))).code).toContain(`display.show(Image.${image})`);
    const arrowImage: Record<string, string> = {
      North: 'ARROW_N',
      NorthEast: 'ARROW_NE',
      East: 'ARROW_E',
      SouthEast: 'ARROW_SE',
      South: 'ARROW_S',
      SouthWest: 'ARROW_SW',
      West: 'ARROW_W',
      NorthWest: 'ARROW_NW'
    };
    for (const [name] of ARROWS) {
      const { code, unsupported } = py(xml(onStart(blk('mb_showarrow', fld('A', name)))));
      expect(unsupported, name).toEqual([]);
      expect(code).toContain(`display.show(Image.${arrowImage[name]})\nsleep(600)`);
    }
  });

  it('show leds is an Image of 9s and 0s; number, string and clear use the display', () => {
    const leds =
      blk(
        'mb_showleds',
        fld('L01', 'TRUE') + fld('L03', 'TRUE') + fld('L10', 'TRUE') + fld('L11', 'TRUE') + fld('L22', 'TRUE')
      ) + '';
    const { code } = py(
      xml(
        onStart(
          leds,
          blk('mb_shownum', val('N', num('3.14159'))),
          blk('mb_showstr', val('T', txt('Hello!'))),
          blk('mb_clear')
        )
      )
    );
    expect(code).toContain('display.show(Image("09090:99000:00900:00000:00000"))\nsleep(400)');
    expect(code).toContain('def _show_number(n):');
    expect(code).toContain('n = round(float(n) * 100) / 100');
    expect(code).toContain('_show_number(3.14159)');
    expect(code).toContain("display.scroll(str('Hello!'))");
    expect(code).toContain('display.clear()');
  });

  it('plot, unplot, toggle and point clamp to the 5x5 screen; the bar graph is a helper', () => {
    const { code } = py(
      xml(
        forever(
          blk('ld_plot', val('X', num(9)) + val('Y', num(-1))),
          blk('ld_unplot', val('X', blk('mb_runtime')) + val('Y', num(2))),
          blk('ld_toggle', val('X', num(2)) + val('Y', num(2))),
          line(blk('ld_point', val('X', num(0)) + val('Y', num(4)))),
          blk('ld_bar', val('V', blk('mb_light')) + val('H', num(255)))
        )
      )
    );
    expect(code).toContain('display.set_pixel(4, 0, 9)');
    expect(code).toContain('display.set_pixel(max(0, min(4, int(running_time()))), 2, 0)');
    expect(code).toContain('def _toggle_pixel(x, y):');
    expect(code).toContain('_toggle_pixel(2, 2)');
    expect(code).toContain('print(display.get_pixel(0, 4) > 0)');
    expect(code).toContain('def _bar_graph(value, high):');
    expect(code).toContain('_bar_graph(display.read_light_level(), 255)');
  });

  it('pause sleeps in milliseconds and never negative', () => {
    const { code } = py(
      xml(onStart(blk('mb_pause', val('MS', num(100))), blk('bd_pause', val('MS', blk('mb_runtime')))))
    );
    expect(code).toContain('sleep(100)');
    expect(code).toContain('sleep(max(0, int(running_time())))');
    expect(code).not.toContain('import time');
  });

  it('buttons, logo and touch pins; the logo is guarded so a V1 board cannot crash', () => {
    const { code, unsupported } = py(
      xml(
        forever(
          line(blk('mb_btnis', fld('B', 'A'))),
          line(blk('mb_btnis', fld('B', 'B'))),
          line(blk('mb_btnis', fld('B', 'AB'))),
          line(blk('mb_logois')),
          line(blk('mb_pinis', fld('P', 'P1')))
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('print(button_a.is_pressed())');
    expect(code).toContain('print(button_b.is_pressed())');
    expect(code).toContain('print((button_a.is_pressed() and button_b.is_pressed()))');
    expect(code).toContain(
      'try:\n    pin_logo.is_touched()\n    _logo_ok = True\nexcept Exception:\n    _logo_ok = False'
    );
    expect(code).toContain('print((_logo_ok and pin_logo.is_touched()))');
    expect(code.indexOf('_logo_ok = True')).toBeLessThan(code.indexOf('while True:'));
    expect(code).toContain('print(pin1.is_touched())');
  });

  it('sensors: acceleration, light, compass, temperature, running time', () => {
    const { code } = py(
      xml(
        forever(
          line(blk('mb_accel', fld('D', 'x'))),
          line(blk('mb_accel', fld('D', 'y'))),
          line(blk('mb_accel', fld('D', 'z'))),
          line(blk('mb_accel', fld('D', 'strength'))),
          line(blk('mb_light')),
          line(blk('mb_compass')),
          line(blk('mb_temp')),
          line(blk('mb_runtime')),
          line(blk('bd_ms')),
          line(blk('bd_sec'))
        )
      )
    );
    expect(code).toContain('print(accelerometer.get_x())');
    expect(code).toContain('print(accelerometer.get_y())');
    expect(code).toContain('print(accelerometer.get_z())');
    expect(code).toContain('x, y, z = accelerometer.get_values()');
    expect(code).toContain('print(_accel_strength())');
    expect(code).toContain('print(display.read_light_level())');
    expect(code).toContain('print(compass.heading())');
    expect(code).toContain('print(temperature())');
    expect(code).toContain('print(running_time())');
    expect(code).toContain('print(running_time() // 1000)');
  });

  it('events poll by edge in the one loop: button, gesture, pin, logo, every, forever', () => {
    const { code, unsupported } = py(
      xml(
        top('mb_onbutton', line(txt('a')), fld('B', 'A')),
        top('mb_onbutton', line(txt('ab')), fld('B', 'AB')),
        top('mb_ongesture', line(txt('shake')), fld('G', 'shake')),
        top('mb_onpin', line(txt('pin')), fld('P', 'P0')),
        top('mb_onlogo', line(txt('logo')), fld('E', 'released')),
        top('lp_every', line(txt('tick')), val('MS', num(500))),
        forever(line(txt('round')))
      )
    );
    expect(unsupported).toEqual([]);
    expect(count(code, 'while True:')).toBe(1);
    expect(code).not.toContain('was_pressed');
    expect(code).toContain('_btn_a_was = False');
    expect(code).toContain(
      "    _mb_now = button_a.is_pressed()\n    if _mb_now and not _btn_a_was:\n        print('a')\n    _btn_a_was = _mb_now"
    );
    expect(code).toContain('_mb_now = (button_a.is_pressed() and button_b.is_pressed())');
    expect(code).toContain("    if accelerometer.was_gesture('shake'):");
    expect(code).toContain('_mb_now = pin0.is_touched()');
    /* released is the falling edge, behind the V1 guard */
    expect(code).toContain('_mb_now = (_logo_ok and pin_logo.is_touched())\n    if not _mb_now and _logo_was:');
    expect(code).toContain('_every0 = running_time()');
    expect(code).toContain('    if running_time() - _every0 >= 500:');
    expect(code.trimEnd().endsWith('    sleep(20)')).toBe(true);
  });

  it('every gesture maps to the name was_gesture knows', () => {
    const gestures: Record<string, string> = {
      shake: 'shake',
      'logo up': 'up',
      'logo down': 'down',
      'screen up': 'face up',
      'screen down': 'face down',
      'tilt left': 'left',
      'tilt right': 'right',
      'free fall': 'freefall'
    };
    for (const [block, name] of Object.entries(gestures)) {
      const { code, unsupported } = py(xml(top('mb_ongesture', line(txt('g')), fld('G', block))));
      expect(unsupported, block).toEqual([]);
      expect(code).toContain(`accelerometer.was_gesture('${name}')`);
    }
  });

  it('pins: P<n> is pin<n>, with clamps, servo period, pull, button, toggle state, volts and tone', () => {
    const { code, unsupported } = py(
      xml(
        onStart(
          blk('pn_dwrite', fld('P', 'P0') + val('V', num(5))),
          line(blk('pn_dread', fld('P', 'P1'))),
          line(blk('pn_aread', fld('P', 'P2'))),
          blk('pn_awrite', fld('P', 'P1') + val('V', num(2000))),
          blk('pw_write', fld('P', 'P8') + val('V', num(512))),
          blk('pn_servo', fld('P', 'P0') + val('V', num(90))),
          blk('pw_servo', fld('P', 'P1') + val('V', num(180))),
          blk('bd_pull', fld('U', 'up') + fld('P', 'P0')),
          blk('bd_pull', fld('U', 'down') + fld('P', 'P1')),
          blk('bd_pull', fld('U', 'none') + fld('P', 'P2')),
          line(blk('bd_button', fld('P', 'P8'))),
          blk('bd_toggle', fld('P', 'P12')),
          blk('pn_dwrite', fld('P', 'P12') + val('V', num(1))),
          line(blk('ad_volts', fld('P', 'P0'))),
          blk('pw_tone', fld('P', 'P0') + val('F', num(440)) + val('MS', num(500)))
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('pin0.write_digital(1)');
    expect(code).toContain('print(pin1.read_digital())');
    expect(code).toContain('print(pin2.read_analog())');
    expect(code).toContain('pin1.write_analog(1023)');
    expect(code).toContain('pin8.write_analog(512)');
    expect(code).toContain('pin.set_analog_period(20)');
    expect(code).toContain('pin.write_analog(int(26 + max(0, min(180, angle)) * 102 / 180))');
    expect(code).toContain('_servo_write(pin0, 90)');
    expect(code).toContain('pin0.set_pull(pin0.PULL_UP)');
    expect(code).toContain('pin1.set_pull(pin1.PULL_DOWN)');
    expect(code).toContain('pin2.set_pull(pin2.NO_PULL)');
    expect(code).toContain('pin8.set_pull(pin8.PULL_UP)');
    expect(code.indexOf('pin8.set_pull(pin8.PULL_UP)')).toBeLessThan(code.indexOf('# on start'));
    expect(code).toContain('print(pin8.read_digital() == 0)');
    expect(code).toContain('_pin_state = {}');
    expect(code).toContain('_pin_state[12] = 1 - _pin_state.get(12, 0)\npin12.write_digital(_pin_state[12])');
    /* a write to a toggled pin keeps the toggle state in step */
    expect(code).toContain('_pin_state[12] = 1\npin12.write_digital(_pin_state[12])');
    expect(code).toContain('print(round(pin0.read_analog() * 3.3 / 1023, 2))');
    expect(code).toContain('music.pitch(440, 500, pin=pin0)');
    expect(code).toContain('import music');
    expect(code).not.toContain('machine');
  });

  it('serial writes print, with and without a line end', () => {
    const { code } = py(
      xml(
        onStart(
          line(txt('hello')),
          blk('sr_num', val('N', num(42))),
          blk('sr_str', val('T', txt('x'))),
          blk('sr_value', val('K', txt('temp')) + val('V', blk('mb_temp')))
        )
      )
    );
    expect(code).toContain("print('hello')");
    expect(code).toContain("print(42, end='')");
    expect(code).toContain("print('x', end='')");
    expect(code).toContain("print(str('temp') + ':' + str(temperature()))");
  });

  it('music: pitch and rest follow _tempo, clamped to 4-400; ring and stop', () => {
    const { code, unsupported } = py(
      xml(
        onStart(
          blk('mu_settempo', val('BPM', num(500))),
          blk('mu_changetempo', val('BPM', num(20))),
          blk('mu_tone', fld('F', '440') + fld('B', '0.5')),
          blk('mu_ring', fld('F', '262')),
          blk('mu_rest', fld('B', '1')),
          line(blk('mu_tempo')),
          blk('mu_stop')
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('import music');
    expect(code).toContain('_tempo = 120');
    expect(code.indexOf('_tempo = 120')).toBeLessThan(code.indexOf('# on start'));
    expect(code).toContain('_tempo = 400');
    expect(code).toContain('_tempo = max(4, min(400, _tempo + 20))');
    expect(code).toContain('music.pitch(440, int(0.5 * 60000 / _tempo))');
    expect(code).toContain('music.pitch(262)');
    expect(code).toContain('music.stop()\nsleep(int(1 * 60000 / _tempo))');
    expect(code).toContain('print(_tempo)');
  });

  it('a My Block that sets the tempo assigns the program _tempo, not a local', () => {
    const m = `<mutation proccode="fast" argids="[]" argnames="[]"></mutation>`;
    const def = `<block type="my_define">${m}<next>${blk('mu_settempo', val('BPM', num(180)))}</next></block>`;
    const { code } = py(xml(onStart(blk('my_call', m)), def));
    expect(code).toContain('def my_fast(inputs):\n    global _tempo\n    _tempo = 180');
  });

  it('radio: on and default group once, N:/S: sends, one dispatcher for both receive blocks', () => {
    const { code, unsupported } = py(
      xml(
        onStart(
          blk('rd_group', val('G', num(7))),
          blk('rd_sendnum', val('N', num(42))),
          blk('rd_sendstr', val('T', txt('hi')))
        ),
        top('rd_onnum', line(blk('rd_num'))),
        top('rd_onstr', line(blk('rd_str'))),
        forever(blk('rd_sendnum', val('N', num(1))))
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('import radio');
    expect(count(code, 'radio.on()')).toBe(1);
    expect(count(code, 'radio.config(group=1)')).toBe(1);
    expect(code).toContain('internal N:/S: prefix');
    expect(code).toContain('radio.config(group=7)');
    expect(code).toContain("radio.send('N:' + str(42))");
    expect(code).toContain("radio.send('S:' + str('hi'))");
    expect(count(code, 'while True:')).toBe(1);
    expect(code).toContain(
      "    _mb_msg = radio.receive()\n    if _mb_msg is not None:\n        if _mb_msg.startswith('N:'):\n" +
        '            _radio_num = _radio_number(_mb_msg[2:])\n            print(_radio_num)\n' +
        "        elif _mb_msg.startswith('S:'):\n            _radio_str = _mb_msg[2:]\n            print(_radio_str)"
    );
    /* the dispatcher runs before the forever body, so it sees the fresh value */
    expect(code.indexOf('_mb_msg = radio.receive()')).toBeLessThan(code.indexOf("radio.send('N:' + str(1))"));
    expect(code).toContain('_radio_num = 0');
    expect(code).toContain("_radio_str = ''");
  });

  it('a received-number reporter without a receive block still gets fresh values in the loop', () => {
    const { code } = py(xml(forever(line(blk('rd_num')))));
    expect(code).toContain('_mb_msg = radio.receive()');
    expect(code).toContain('_radio_num = _radio_number(_mb_msg[2:])');
    expect(code.indexOf('_mb_msg = radio.receive()')).toBeLessThan(code.indexOf('print(_radio_num)'));
    /* sending only: no receive polling at all */
    expect(py(xml(forever(blk('rd_sendstr', val('T', txt('x')))))).code).not.toContain('radio.receive()');
  });

  it('blocks a micro:bit cannot do are a stand-in with a note, exactly the known list', () => {
    const types = [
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
    const body = types.map((t) => (ROW_BY_TYPE[t]?.[5] === 's' ? blk(t) : line(blk(t))));
    const { code, unsupported } = py(xml(onStart(...body)));
    expect([...unsupported].sort()).toEqual([...types].sort());
    expect(code).toContain('pass  # wf_connect');
    expect(code).toContain('print(False)'); /* wf_ok */
    expect(code).toContain('print(0)'); /* tc_read and friends */
    expect(code).not.toContain('machine');
    expect(code).not.toContain('network');
    expect(code).not.toContain('TouchPad');
  });

  it('extension blocks are a stand-in on every target, never an error', () => {
    const x = xml(onStart(blk('x_test_thing', val('A0', num(1))), line(blk('x_test_value'))));
    for (const board of ['microbit', 'esp32']) {
      const { code, unsupported } = py(x, board);
      expect([...unsupported].sort(), board).toEqual(['x_test_thing', 'x_test_value']);
      expect(code).toContain('pass  # x_test_thing');
      expect(code).toContain('print(0)');
    }
  });

  it('loose blocks and Blockly procedures are reported, not dropped or called', () => {
    const def = `<block type="procedures_defnoreturn">${fld('NAME', 'do thing')}<statement name="STACK">${line(
      txt('x')
    )}</statement></block>`;
    const { code, unsupported } = py(
      xml(
        blk('pn_dwrite', fld('P', 'P0') + val('V', num(1))),
        def,
        onStart(`<block type="procedures_callnoreturn">${fld('NAME', 'do thing')}</block>`, line(txt('run')))
      )
    );
    expect([...unsupported].sort()).toEqual(['pn_dwrite', 'procedures_callnoreturn', 'procedures_defnoreturn']);
    expect(code).not.toContain('write_digital');
    expect(code).toContain('pass  # procedures_callnoreturn');
    expect(code).toContain("print('run')");
  });

  it("a pin from another board's project is unsupported, not silently rewritten", () => {
    const gpio = py(xml(onStart(blk('pn_dwrite', fld('P', 'GPIO2') + val('V', num(1))))));
    expect(gpio.unsupported).toEqual(['pn_dwrite']);
    expect(gpio.code).not.toContain('write_digital');
    const p0 = py(xml(onStart(blk('pn_dwrite', fld('P', 'P0') + val('V', num(1))))), 'esp32');
    expect(p0.unsupported).toEqual(['pn_dwrite']);
    expect(p0.code).not.toContain('Pin(');
    /* an analog read on a pin without an analog input (saved JSON, as a switched-board project holds it) */
    const analog = {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'mb_onstart',
            inputs: {
              DO: {
                block: {
                  type: 'sr_line',
                  inputs: { T: { block: { type: 'pn_aread', fields: { P: 'P8' } } } }
                }
              }
            }
          }
        ]
      }
    };
    expect(toMicroPython(analog, 'microbit').unsupported).toEqual(['pn_aread']);
  });

  it('targets are isolated: esp32 -> microbit -> esp32 is identical, and names do not leak', () => {
    const espProgram = program(
      withVars(
        '<variable id="vd">display</variable>',
        onStart(`<block type="variables_set"><field name="VAR" id="vd">display</field>${val('VALUE', num(1))}</block>`),
        forever(blk('pn_dwrite', fld('P', 'GPIO2') + val('V', num(1))), blk('bd_pause', val('MS', num(500))))
      )
    );
    const first = toMicroPython(espProgram, 'esp32');
    expect(first.code).toContain('display = 0');
    expect(first.code).toContain('from machine import Pin');
    expect(first.code).not.toContain('from microbit');

    const mbProgram = program(
      withVars(
        '<variable id="vd">display</variable><variable id="vs">sleep</variable>',
        onStart(
          blk('mb_showicon', fld('I', 'Heart')),
          `<block type="variables_set"><field name="VAR" id="vd">display</field>${val('VALUE', num(1))}</block>`,
          `<block type="variables_set"><field name="VAR" id="vs">sleep</field>${val('VALUE', num(2))}</block>`
        )
      )
    );
    const mb = toMicroPython(mbProgram, 'microbit');
    /* the student's display/sleep are renamed; the board's display/sleep still work */
    expect(mb.code).toContain('display2 = 0');
    expect(mb.code).toContain('sleep2 = 0');
    expect(mb.code).toContain('display.show(Image.HEART)');
    expect(mb.code).toContain('sleep(600)');
    expect(mb.code).not.toContain('machine');
    expect(mb.code).not.toMatch(/\bPin\(/);

    const again = toMicroPython(espProgram, 'esp32');
    expect(again).toEqual(first);
  });

  it('every block of the micro:bit palette has MicroPython (only brightness waits)', () => {
    const types = catsFor('microbit')
      .flatMap((c) => c.items)
      .flatMap((x) => (x.startsWith('<') ? [...x.matchAll(/<block type="([^"]+)"/g)].map((m) => m[1] ?? '') : [x]));
    const statements = new Set([
      'controls_repeat_ext',
      'lp_while',
      'lp_for',
      'lp_foreach',
      'controls_flow_statements',
      'controls_if',
      'mb_showleds',
      'mb_showicon'
    ]);
    const reporters = new Set([
      'logic_compare',
      'logic_operation',
      'logic_negate',
      'logic_boolean',
      'math_arithmetic',
      'math_number',
      'text'
    ]);
    const hats: string[] = [];
    const body: string[] = [];
    for (const t of new Set(types)) {
      if (t === 'controls_flow_statements') continue; /* no next connection: it goes last, below */
      if (HAT_KINDS[t]) hats.push(top(t, ''));
      else if (statements.has(t) || ROW_BY_TYPE[t]?.[5] === 's') body.push(blk(t));
      else if (reporters.has(t) || ROW_BY_TYPE[t]) body.push(line(blk(t)));
      else throw new Error(`unclassified palette block ${t}`);
    }
    const { code, unsupported } = py(xml(...hats, forever(...body, blk('controls_flow_statements'))));
    expect([...unsupported].sort()).toEqual(['ld_bright', 'ld_setbright']);
    expect(code).toContain('from microbit import *');
    expect(code).not.toContain('machine');
  });
});
