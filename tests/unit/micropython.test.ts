import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { gpio, toMicroPython } from '../../src/codegen/micropython';
import { dynamicOptions } from '../../src/blocks/catalog';
import {
  boardById,
  buttonPinsOf,
  digitalInPinsOf,
  outPinsOf,
  pinsWithRole,
  pullPinsOf,
  pwmPinsOf,
  type PinChoiceRole
} from '../../src/hardware/boards';

/* the app sets the pin lists of the chosen board (ui/board.ts applyBoard) */
const esp = boardById('esp32');
Object.assign(dynamicOptions, {
  pins: () => [...esp.pins],
  analogPins: () => [...esp.analogPins],
  touchPins: () => [...esp.touchPins],
  outPins: () => [...outPinsOf(esp)],
  buttonPins: () => [...buttonPinsOf(esp)],
  inputPins: () => [...digitalInPinsOf(esp)],
  pullPins: () => [...pullPinsOf(esp)],
  pwmPins: () => [...pwmPinsOf(esp)],
  pinRole: (role: string) => [...pinsWithRole(esp, role as PinChoiceRole)]
});

/* The MicroPython the board gets from the blocks (docs/adr/0010-esp32-micropython.md). */
const num = (v: number | string) => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
const txt = (v: string) => `<shadow type="text"><field name="TEXT">${v}</field></shadow>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const fld = (n: string, v: string) => `<field name="${n}">${v}</field>`;
const blk = (t: string, inner = '') => `<block type="${t}">${inner}</block>`;
const chain = (...a: string[]) =>
  a.reduceRight((acc, b) => (acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b), '');
const top = (t: string, body: string, f = '') =>
  `<block type="${t}">${f}<statement name="DO">${body}</statement></block>`;
const xml = (...tops: string[]) =>
  `<xml><variables><variable id="lv" type="List">list</variable><variable id="v1">n</variable></variables>${tops.join('')}</xml>`;
function program(x: string): object {
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
}
const py = (x: string, board = 'esp32') => toMicroPython(program(x), board);
const level = (l: '0' | '1') => `<shadow type="bd_level">${fld('L', l)}</shadow>`;
const dwrite = (pin: string, l: '0' | '1') => blk('pn_dwrite', fld('P', pin) + val('V', level(l)));

describe('MicroPython for the ESP32', () => {
  it('reads GPIO numbers', () => {
    expect(gpio('GPIO23')).toBe(23);
    expect(Number.isNaN(gpio('P0'))).toBe(true);
  });

  it('blink: digital output with machine.Pin, a delay with time.sleep, "forever" is while True', () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_forever',
          chain(
            dwrite('GPIO2', '1'),
            blk('bd_pause', val('MS', num(500))),
            dwrite('GPIO2', '0'),
            blk('bd_pause', val('MS', num(500)))
          )
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('from machine import Pin');
    expect(code).toContain('import time');
    expect(code).toContain('pin2 = Pin(2, Pin.OUT)');
    expect(code).toMatch(
      /while True:\n {4}pin2\.value\(1\)\n {4}time\.sleep\(0\.5\)\n {4}pin2\.value\(0\)\n {4}time\.sleep\(0\.5\)\n {4}time\.sleep\(0\.02\)/
    );
    /* the pin is set up once, before the loop */
    expect(code.indexOf('pin2 = Pin(2, Pin.OUT)')).toBeLessThan(code.indexOf('while True:'));
  });

  it('a button uses the pull-up resistor: pressed is value() == 0', () => {
    const { code } = py(
      xml(
        top(
          'mb_forever',
          `<block type="controls_if"><value name="IF0">${blk('bd_button', fld('P', 'GPIO13'))}</value><statement name="DO0">${blk('sr_line', val('T', txt('pressed')))}</statement></block>`
        )
      )
    );
    expect(code).toContain('button13 = Pin(13, Pin.IN, Pin.PULL_UP)');
    expect(code).toContain('if button13.value() == 0:');
    expect(code).toContain("print('pressed')");
  });

  it('analog read: ADC1 pin with 11 dB attenuation (0–4095)', () => {
    const { code } = py(xml(top('mb_onstart', blk('sr_num', val('N', blk('pn_aread', fld('P', 'GPIO34')))))));
    expect(code).toContain('from machine import ADC, Pin');
    expect(code).toContain('adc34 = ADC(Pin(34))\nadc34.atten(ADC.ATTN_11DB)');
    expect(code).toContain("print(adc34.read(), end='')");
    expect(code).not.toContain('while True');
  });

  it('servo angle at 50 Hz, LED brightness with PWM duty', () => {
    const { code } = py(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('pw_servo', fld('P', 'GPIO18') + val('V', num(90))),
            blk('pw_write', fld('P', 'GPIO4') + val('V', num(2000)))
          )
        )
      )
    );
    expect(code).toContain('servo18 = PWM(Pin(18), freq=50)');
    expect(code).toContain('def servo_angle(servo, angle):');
    expect(code).toContain('servo_angle(servo18, 90)');
    expect(code).toContain('pwm4 = PWM(Pin(4), freq=1000)');
    /* a duty above the range is kept at 1023 */
    expect(code).toContain('pwm4.duty(1023)');
  });

  it('"on start" comes before the loop; variables start at 0, arrays empty', () => {
    const { code } = py(
      xml(
        top(
          'mb_forever',
          blk('sr_line', val('T', `<block type="variables_get"><field name="VAR" id="v1">n</field></block>`))
        ),
        top(
          'mb_onstart',
          `<block type="variables_set"><field name="VAR" id="v1">n</field>${val('VALUE', num(10))}</block>`
        )
      )
    );
    expect(code).toContain('n = 0');
    expect(code).toContain('list2 = []'); // 'list' is a Python name, so Blockly renames it
    expect(code.indexOf('n = 10')).toBeLessThan(code.indexOf('while True:'));
    expect(code).toContain('    print(n)');
  });

  it('blocks the board cannot run yet become a note and "pass", so the code still runs', () => {
    const { code, unsupported } = py(xml(top('mb_onstart', blk('mq_connect', val('H', txt('x')) + val('P', num(1))))));
    expect(unsupported).toEqual(['mq_connect']);
    expect(code).toContain('pass  # mq_connect');
    expect(code).toMatch(/^# .*MQTT connect to …/m);
  });

  it('a disabled script is left out; an empty program is only the header', () => {
    const off = `<block type="mb_onstart" disabled="true"><statement name="DO">${dwrite('GPIO2', '1')}</statement></block>`;
    const { code } = py(xml(off));
    expect(code).not.toContain('pin2');
    expect(
      code
        .trim()
        .split('\n')
        .every((l) => l.startsWith('#') || l.includes('= 0') || l.includes('= []') || l === '')
    ).toBe(true);
  });

  it('every block of the ESP32 palette has MicroPython (only network services wait)', async () => {
    const { catsFor, HAT_KINDS, ROW_BY_TYPE } = await import('../../src/blocks/catalog');
    const b = boardById('esp32');
    const types = catsFor('other', b.caps)
      .flatMap((c) => c.items)
      .flatMap((x) => (x.startsWith('<') ? [...x.matchAll(/<block type="([^"]+)"/g)].map((m) => m[1] ?? '') : [x]));
    const waits = /^(ht_|mq_|bt_)/;
    /* hats stand alone, statements chain inside "forever", reporters print: a loose block runs nowhere and
       is reported, so the palette is checked the way a student would place the blocks */
    const statements = new Set([
      'controls_repeat_ext',
      'lp_while',
      'lp_for',
      'lp_foreach',
      'controls_flow_statements',
      'controls_if'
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
    for (const t of new Set(types.filter((x) => !waits.test(x)))) {
      if (t === 'controls_flow_statements') continue; /* no next connection: it goes last, below */
      if (HAT_KINDS[t]) hats.push(top(t, ''));
      else if (statements.has(t) || ROW_BY_TYPE[t]?.[5] === 's') body.push(blk(t));
      else if (reporters.has(t) || ROW_BY_TYPE[t]) body.push(blk('sr_line', val('T', blk(t))));
      else throw new Error(`unclassified palette block ${t}`);
    }
    const { unsupported } = py(xml(...hats, top('mb_forever', chain(...body, blk('controls_flow_statements')))));
    expect(unsupported).toEqual([]);
  });
});
