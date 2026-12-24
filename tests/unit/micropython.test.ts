import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { gpio, toMicroPython } from '../../src/codegen/micropython';
import { dynamicOptions } from '../../src/blocks/catalog';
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

/* the app sets the pin lists of the chosen board (ui/board.ts applyBoard); here every list holds every
   Web Serial board's pin names, so a test program can hold any board's pins (D1, A0, GP26, even D0 in a
   PWM block) without Blockly rewriting them. toMicroPython itself narrows them per target. */
const boards = ['esp32', 'esp8266', 'd1mini', 'pico', 'picow'].map(boardById);
const allPins = [
  ...new Set(
    boards.flatMap((b) => [
      ...b.pins,
      ...analogPinsOf(b),
      ...b.touchPins,
      ...outPinsOf(b),
      ...buttonPinsOf(b),
      ...digitalInPinsOf(b),
      ...pullPinsOf(b),
      ...pwmPinsOf(b)
    ])
  )
];
Object.assign(dynamicOptions, {
  pins: () => [...allPins],
  analogPins: () => [...allPins],
  touchPins: () => [...allPins],
  outPins: () => [...allPins],
  buttonPins: () => [...allPins],
  inputPins: () => [...allPins],
  pullPins: () => [...allPins],
  pwmPins: () => [...allPins],
  pinRole: (role: string) => [...new Set(boards.flatMap((b) => [...pinsWithRole(b, role as PinChoiceRole)]))]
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
    /* the Pico without W has no WiFi, so MQTT cannot run on it */
    const { code, unsupported } = py(
      xml(top('mb_onstart', blk('mq_connect', val('H', txt('x')) + val('P', num(1))))),
      'pico'
    );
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

  it.each(['esp32', 'esp8266', 'd1mini', 'pico', 'picow'])(
    'every block of the %s palette has MicroPython (only network services wait)',
    async (boardId) => {
      const { catsFor, HAT_KINDS, ROW_BY_TYPE } = await import('../../src/blocks/catalog');
      const b = boardById(boardId);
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
      /* the blocks take this board's pin lists, as in the app, so their default pins are the board's own */
      const saved = { ...dynamicOptions };
      Object.assign(dynamicOptions, {
        pins: () => [...b.pins],
        analogPins: () => [...b.analogPins],
        touchPins: () => [...b.touchPins],
        outPins: () => [...outPinsOf(b)],
        buttonPins: () => [...buttonPinsOf(b)],
        inputPins: () => [...digitalInPinsOf(b)],
        pullPins: () => [...pullPinsOf(b)],
        pwmPins: () => [...pwmPinsOf(b)],
        pinRole: (role: string) => [...pinsWithRole(b, role as PinChoiceRole)]
      });
      try {
        const { unsupported } = py(
          xml(...hats, top('mb_forever', chain(...body, blk('controls_flow_statements')))),
          boardId
        );
        expect(unsupported).toEqual([]);
      } finally {
        Object.assign(dynamicOptions, saved);
      }
    }
  );
});

/* ESP8266 NodeMCU, Wemos D1 mini, Pico and Pico W over Web Serial (docs/adr/0013): the same raw REPL
   as the ESP32, but the pin names and the MicroPython pin APIs differ per chip. */
describe.each(['esp8266', 'd1mini'])('MicroPython for the %s', (board) => {
  it('MQ2 on A0 and an LED on D1: ADC(0) without atten, D1 is GPIO5', () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_forever',
          chain(
            blk('sr_line', val('T', blk('pn_aread', fld('P', 'A0')))),
            dwrite('D1', '1'),
            blk('bd_pause', val('MS', num(500)))
          )
        )
      ),
      board
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('from machine import ADC, Pin');
    expect(code).toContain('adc0 = ADC(0)');
    expect(code).toContain('print(adc0.read())');
    expect(code).toContain('pin5 = Pin(5, Pin.OUT)');
    expect(code).toContain('pin5.value(1)');
    expect(code).not.toContain('atten');
    expect(code).not.toContain('ADC(Pin(');
    expect(code.indexOf('adc0 = ADC(0)')).toBeLessThan(code.indexOf('while True:'));
  });

  it('built-in LED on D4 is active-low; volts use the 3.2 V board divider', () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('pn_led', fld('S', '1')),
            blk('pn_led', fld('S', '0')),
            blk('sr_line', val('T', blk('ad_volts', fld('P', 'A0'))))
          )
        )
      ),
      board
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('pin2 = Pin(2, Pin.OUT)');
    expect(code).toContain('pin2.value(0)');
    expect(code).toContain('pin2.value(1)');
    expect(code).toContain('round(adc0.read() * 3.2 / 1023, 2)');
  });

  it('button, pull, PWM, servo and tone use the GPIO behind the D name; PWM stays within 1000 Hz', () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('bd_pull', fld('U', 'up') + fld('P', 'D2')),
            blk('pw_write', fld('P', 'D1') + val('V', num(512))),
            blk('pw_freq', fld('P', 'D1') + val('F', num(5000))),
            blk('pw_servo', fld('P', 'D2') + val('V', num(90))),
            blk('pw_tone', fld('P', 'D5') + val('F', num(440)) + val('MS', num(200)))
          )
        ),
        top(
          'mb_forever',
          `<block type="controls_if"><value name="IF0">${blk('bd_button', fld('P', 'D2'))}</value><statement name="DO0">${blk('sr_line', val('T', txt('pressed')))}</statement></block>`
        )
      ),
      board
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('pin_in4 = Pin(4, Pin.IN, Pin.PULL_UP)');
    expect(code).toContain('button4 = Pin(4, Pin.IN, Pin.PULL_UP)');
    expect(code).toContain('pwm5.duty(512)');
    expect(code).toContain('pwm5.freq(1000)');
    expect(code).toContain('servo4 = PWM(Pin(4), freq=50)');
    expect(code).toContain('servo.duty(int(26 + angle * 102 / 180))');
    expect(code).toContain('freq=max(1, min(1000, int(hz))), duty=512');
    expect(code).toContain('play_tone(14, 440, 200)');
  });

  it('WiFi is network.WLAN; temperature and touch are honest stand-ins', () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('wf_connect', val('S', txt('home')) + val('K', txt('secret'))),
            blk('sr_line', val('T', blk('wf_ok'))),
            blk('sr_line', val('T', blk('dv_temp'))),
            blk('sr_line', val('T', blk('tc_is', fld('P', 'D1'))))
          )
        )
      ),
      board
    );
    expect(code).toContain('wlan = network.WLAN(network.STA_IF)');
    expect(code).toContain('wifi_connect');
    expect(unsupported).toEqual(expect.arrayContaining(['dv_temp', 'tc_is']));
    expect(code).not.toContain('import esp32');
    expect(code).not.toContain('TouchPad');
  });

  it('pins the board cannot use that way are stand-ins: D0 PWM/button/pull-up, A0 output, foreign pins', () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('pw_write', fld('P', 'D0') + val('V', num(512))),
            blk('bd_pull', fld('U', 'up') + fld('P', 'D0')),
            dwrite('A0', '1'),
            dwrite('GP15', '1'),
            blk('sr_line', val('T', blk('bd_button', fld('P', 'D0'))))
          )
        )
      ),
      board
    );
    expect(unsupported).toEqual(expect.arrayContaining(['pw_write', 'bd_pull', 'pn_dwrite', 'bd_button']));
    expect(code).not.toContain('Pin(16');
    expect(code).not.toContain('Pin(15');
  });
});

describe('MicroPython for the Pico and Pico W', () => {
  it('Pico: GP pins, ADC read_u16 scaled to 0-1023, PWM duty_u16, LED on GP25', () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('pn_led', fld('S', '1')),
            dwrite('GP15', '1'),
            blk('sr_line', val('T', blk('pn_aread', fld('P', 'GP26')))),
            blk('sr_line', val('T', blk('ad_volts', fld('P', 'GP27')))),
            blk('pw_write', fld('P', 'GP15') + val('V', num(2000))),
            blk('pw_freq', fld('P', 'GP15') + val('F', num(5000))),
            blk('pw_servo', fld('P', 'GP16') + val('V', num(90))),
            blk('pw_tone', fld('P', 'GP17') + val('F', num(440)) + val('MS', num(200)))
          )
        )
      ),
      'pico'
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('pin25 = Pin(25, Pin.OUT)');
    expect(code).toContain('pin25.value(1)');
    expect(code).toContain('pin15 = Pin(15, Pin.OUT)');
    expect(code).toContain('adc26 = ADC(Pin(26))');
    expect(code).toContain('print(adc26.read_u16() // 64)');
    expect(code).toContain('round(adc27.read_u16() * 3.3 / 65535, 2)');
    expect(code).toContain('pwm15.duty_u16(65535)');
    expect(code).toContain('pwm15.freq(5000)');
    expect(code).toContain('servo.duty_u16(int(1638 + angle * 6554 / 180))');
    expect(code).toContain('duty_u16=32768');
    expect(code).not.toMatch(/\.duty\(/);
    expect(code).not.toContain('atten');
  });

  it("Pico W: the LED is Pin('LED'), never GP25; WiFi works", () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('pn_led', fld('S', '1')),
            blk('pn_led', fld('S', '0')),
            blk('wf_connect', val('S', txt('home')) + val('K', txt('secret'))),
            blk('sr_line', val('T', blk('wf_ip')))
          )
        )
      ),
      'picow'
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain("pin_led = Pin('LED', Pin.OUT)");
    expect(code).toContain('pin_led.value(1)');
    expect(code).toContain('pin_led.value(0)');
    expect(code).not.toContain('Pin(25');
    expect(code).toContain('wlan = network.WLAN(network.STA_IF)');
  });

  it('Pico without W: WiFi blocks are stand-ins; temperature is the internal ADC(4) on both', () => {
    const wifi = py(
      xml(top('mb_onstart', chain(blk('wf_connect', val('S', txt('home')) + val('K', txt('x'))), blk('wf_off')))),
      'pico'
    );
    expect(wifi.unsupported).toEqual(expect.arrayContaining(['wf_connect', 'wf_off']));
    expect(wifi.code).not.toContain('network');
    for (const board of ['pico', 'picow']) {
      const { code, unsupported } = py(xml(top('mb_onstart', blk('sr_line', val('T', blk('dv_temp'))))), board);
      expect(unsupported).toEqual([]);
      expect(code).toContain('temp_adc = ADC(4)');
      expect(code).toContain('27 - (temp_adc.read_u16() * 3.3 / 65535 - 0.706) / 0.001721');
      expect(code).not.toContain('import esp32');
    }
  });

  it('foreign and unexposed pins are stand-ins, not guessed', () => {
    const { code, unsupported } = py(
      xml(
        top(
          'mb_onstart',
          chain(dwrite('D1', '1'), dwrite('GPIO2', '1'), blk('sr_line', val('T', blk('pn_aread', fld('P', 'A0')))))
        )
      ),
      'pico'
    );
    expect(unsupported).toEqual(expect.arrayContaining(['pn_dwrite', 'pn_aread']));
    expect(code).not.toContain('Pin(5');
    expect(code).not.toContain('Pin(2');
  });

  it('generating for one board never leaks into the next', () => {
    const espProgram = xml(top('mb_forever', dwrite('GPIO2', '1')));
    const first = py(espProgram, 'esp32').code;
    py(xml(top('mb_onstart', blk('pn_led', fld('S', '1')))), 'picow');
    py(xml(top('mb_onstart', blk('sr_line', val('T', blk('pn_aread', fld('P', 'A0')))))), 'esp8266');
    expect(py(espProgram, 'esp32').code).toBe(first);
  });
});
