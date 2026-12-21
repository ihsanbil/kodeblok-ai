import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { toArduino } from '../../src/codegen/arduino';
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
   Arduino pin name plus a few foreign ones (GPIO2, P0, D0), so a test program can hold them without Blockly
   rewriting them. toArduino itself narrows the lists per target. */
const boards = ['uno', 'nano', 'mega'].map(boardById);
const allPins = [
  ...new Set([
    ...boards.flatMap((b) => [
      ...b.pins,
      ...analogPinsOf(b),
      ...outPinsOf(b),
      ...buttonPinsOf(b),
      ...digitalInPinsOf(b),
      ...pullPinsOf(b),
      ...pwmPinsOf(b)
    ]),
    'D0',
    'D1',
    'GPIO2',
    'P0'
  ])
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
/* an extension block, as the extension registry would register it */
Blockly.Blocks['x_test'] = {
  init(this: Blockly.Block) {
    this.appendDummyInput().appendField('extension block');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
  }
};

/* The Arduino C++ the board gets from the blocks. */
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
  `<xml><variables><variable id="lv" type="List">list</variable><variable id="v1">n</variable>` +
  `<variable id="v2">s</variable><variable id="v3">class</variable></variables>${tops.join('')}</xml>`;
function program(x: string): object {
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
}
const ino = (x: string, board = 'uno') => toArduino(program(x), board);
const level = (l: '0' | '1') => `<shadow type="bd_level">${fld('L', l)}</shadow>`;
const dwrite = (pin: string, l: '0' | '1') => blk('pn_dwrite', fld('P', pin) + val('V', level(l)));
const setVar = (id: string, name: string, value: string) =>
  `<block type="variables_set"><field name="VAR" id="${id}">${name}</field>${val('VALUE', value)}</block>`;
const getVar = (id: string, name: string) =>
  `<block type="variables_get"><field name="VAR" id="${id}">${name}</field></block>`;

describe('Arduino C++ for the Uno', () => {
  it('blink: built-in LED on D13 in loop(), pinMode in setup(), no Serial or Servo without those blocks', () => {
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_forever',
          chain(
            blk('pn_led', fld('S', '1')),
            blk('bd_pause', val('MS', num(500))),
            blk('pn_led', fld('S', '0')),
            blk('bd_pause', val('MS', num(500)))
          )
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('// EduBlock program for Arduino Uno (Arduino C++)');
    expect(code).toMatch(/void setup\(\) \{\n {2}pinMode\(13, OUTPUT\);\n\}/);
    expect(code).toMatch(
      /void loop\(\) \{\n {2}digitalWrite\(13, HIGH\);\n {2}delay\(500\);\n {2}digitalWrite\(13, LOW\);\n {2}delay\(500\);\n\}/
    );
    expect(code).not.toContain('Serial.begin');
    expect(code).not.toContain('#include <Servo.h>');
  });

  it('"on start" runs at the end of setup() and loop() stays empty; an empty program still has both', () => {
    const { code } = ino(xml(top('mb_onstart', dwrite('D8', '1'))));
    expect(code).toMatch(/void setup\(\) \{\n {2}pinMode\(8, OUTPUT\);\n {2}digitalWrite\(8, HIGH\);\n\}/);
    expect(code).toContain('void loop() {\n}');
    const empty = toArduino(null, 'uno');
    expect(empty.unsupported).toEqual([]);
    expect(empty.code).toContain('void setup() {\n}');
    expect(empty.code).toContain('void loop() {\n}');
  });

  it('analog read on A0, volts scaled by 5.0/1023, Mega reads A15', () => {
    const uno = ino(
      xml(
        top(
          'mb_forever',
          chain(
            blk('sr_num', val('N', blk('pn_aread', fld('P', 'A0')))),
            blk('sr_num', val('N', blk('ad_volts', fld('P', 'A0'))))
          )
        )
      )
    );
    expect(uno.unsupported).toEqual([]);
    expect(uno.code).toContain('pinMode(A0, INPUT);');
    expect(uno.code).toContain('Serial.print(analogRead(A0));');
    expect(uno.code).toContain('Serial.print((analogRead(A0) * 5.0 / 1023));');
    const mega = ino(xml(top('mb_onstart', blk('sr_num', val('N', blk('pn_aread', fld('P', 'A15')))))), 'mega');
    expect(mega.unsupported).toEqual([]);
    expect(mega.code).toContain('analogRead(A15)');
    expect(mega.code).toContain('pinMode(A15, INPUT);');
    /* A15 does not exist on an Uno: a stand-in, not a guess */
    const foreign = ino(xml(top('mb_onstart', blk('sr_num', val('N', blk('pn_aread', fld('P', 'A15')))))));
    expect(foreign.unsupported).toEqual(['pn_aread']);
    expect(foreign.code).not.toContain('analogRead(A15)');
  });

  it('PWM duty 0-1023 is mapped to 0-255 and constrained; PWM frequency is an honest stand-in', () => {
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('pw_write', fld('P', 'D9') + val('V', num(512))),
            blk('pn_awrite', fld('P', 'D10') + val('V', num(1023))),
            blk('pw_freq', fld('P', 'D9') + val('F', num(1000)))
          )
        )
      )
    );
    expect(unsupported).toEqual(['pw_freq']);
    expect(code).toContain('analogWrite(9, constrain(map((long)(512), 0, 1023, 0, 255), 0, 255));');
    expect(code).toContain('analogWrite(10, constrain(map((long)(1023), 0, 1023, 0, 255), 0, 255));');
    expect(code).toContain('pinMode(9, OUTPUT);');
    /* D4 has no PWM on an Uno */
    const noPwm = ino(xml(top('mb_onstart', blk('pw_write', fld('P', 'D4') + val('V', num(512))))));
    expect(noPwm.unsupported).toEqual(['pw_write']);
    expect(noPwm.code).not.toContain('analogWrite(4');
  });

  it('servo: the Servo library is included only when a servo is used, attached in setup(), angle clamped', () => {
    const { code, unsupported } = ino(xml(top('mb_onstart', blk('pw_servo', fld('P', 'D9') + val('V', num(90))))));
    expect(unsupported).toEqual([]);
    expect(code).toContain('#include <Servo.h>');
    expect(code).toContain('Servo servo9;');
    expect(code.indexOf('servo9.attach(9);')).toBeLessThan(code.indexOf('servo9.write'));
    expect(code).toContain('servo9.write(constrain((int)(90), 0, 180));');
  });

  it('tone plays for the given milliseconds, then waits', () => {
    const { code, unsupported } = ino(
      xml(top('mb_onstart', blk('pw_tone', fld('P', 'D8') + val('F', num(440)) + val('MS', num(200)))))
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('tone(8, 440, 200);\n  delay(200);');
    expect(code).toContain('pinMode(8, OUTPUT);');
  });

  it('serial: begin once in setup(), line/number/string/value, text escaped for C++', () => {
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('sr_line', val('T', txt('say &quot;hi&quot; \\o/'))),
            blk('sr_num', val('N', num(42))),
            blk('sr_str', val('T', txt('!'))),
            blk('sr_value', val('K', txt('temp')) + val('V', num(25)))
          )
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code.match(/Serial\.begin\(9600\);/g)).toHaveLength(1);
    expect(code.indexOf('Serial.begin(9600);')).toBeLessThan(code.indexOf('Serial.println'));
    expect(code).toContain('Serial.println("say \\"hi\\" \\\\o/");');
    expect(code).toContain('Serial.print(42);');
    expect(code).toContain('Serial.print("!");');
    expect(code).toContain('Serial.print("temp");\n  Serial.print(":");\n  Serial.println(25);');
  });

  it('"every" is a millis() timer in loop(); a button uses the pull-up resistor, pressed is LOW', () => {
    const { code, unsupported } = ino(
      xml(
        `<block type="lp_every">${val('MS', num(1000))}<statement name="DO">${blk('sr_line', val('T', txt('tick')))}</statement></block>`,
        top(
          'mb_forever',
          `<block type="controls_if">${val('IF0', blk('bd_button', fld('P', 'D2')))}<statement name="DO0">${blk('pn_led', fld('S', '1'))}</statement></block>`
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('unsigned long every0_last = 0;');
    expect(code).toMatch(
      /if \(millis\(\) - every0_last >= 1000\) \{\n {4}every0_last = millis\(\);\n {4}Serial\.println\("tick"\);\n {2}\}/
    );
    expect(code).toContain('pinMode(2, INPUT_PULLUP);');
    expect(code).toContain('if ((digitalRead(2) == LOW)) {');
  });

  it('pull up/none set the pin mode; pull down is a stand-in (an AVR has none)', () => {
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('bd_pull', fld('U', 'up') + fld('P', 'D2')),
            blk('bd_pull', fld('U', 'none') + fld('P', 'D3')),
            blk('bd_pull', fld('U', 'down') + fld('P', 'D4'))
          )
        )
      )
    );
    expect(unsupported).toEqual(['bd_pull']);
    expect(code).toContain('pinMode(2, INPUT_PULLUP);');
    expect(code).toContain('pinMode(3, INPUT);');
    expect(code).not.toContain('pinMode(4');
  });

  it('variables are typed by use: text becomes String, numbers stay double, keywords are renamed', () => {
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(
            setVar('v2', 's', txt('hello')),
            setVar('v1', 'n', num(42)),
            setVar('v3', 'class', num(1)),
            blk('sr_line', val('T', getVar('v2', 's'))),
            blk('sr_num', val('N', getVar('v1', 'n')))
          )
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('String s = "";');
    expect(code).toContain('double n = 0;');
    expect(code).toContain('double class_ = 0;');
    expect(code).toContain('s = "hello";');
    expect(code).toContain('n = 42;');
    expect(code).toContain('class_ = 1;');
  });

  it('for counts 0..TO inclusive, repeat and while keep their shape', () => {
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(
            `<block type="lp_for"><field name="VAR" id="v1">n</field>${val('TO', num(4))}<statement name="DO">${blk('sr_num', val('N', getVar('v1', 'n')))}</statement></block>`,
            `<block type="controls_repeat_ext">${val('TIMES', num(3))}<statement name="DO">${blk('bd_pause', val('MS', num(100)))}</statement></block>`
          )
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('for (n = 0; n <= 4; n++) {');
    expect(code).toMatch(/for \(double i0 = 0, repeat_end1 = 3; i0 < repeat_end1; i0\+\+\)/);
  });

  it('lists are fixed arrays: add, length, item and clear', () => {
    const list = '<field name="L" id="lv" variabletype="List">list</field>';
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('ls_add', val('T', txt('apple')) + list),
            blk('sr_num', val('N', blk('ls_len', list))),
            blk('sr_line', val('T', blk('ls_item', val('N', num(0)) + list))),
            blk('ls_clear', list)
          )
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('String list[100];');
    expect(code).toContain('int list_len = 0;');
    expect(code).toContain('if (list_len < 100) list[list_len++] = "apple";');
    expect(code).toContain('Serial.print(list_len);');
    expect(code).toContain('Serial.println(list[constrain((int)(0), 0, 99)]);');
    expect(code).toContain('list_len = 0;');
  });

  it('My Blocks become a void function with typed parameters', () => {
    const mutation =
      '<mutation proccode="show %s times" argids="[&quot;a1&quot;]" argnames="[&quot;times&quot;]"></mutation>';
    const arg = blk('my_arg', fld('A', 'times'));
    const define =
      `<block type="my_define">${mutation}${val('a1', arg)}` + `<next>${blk('sr_num', val('N', arg))}</next></block>`;
    const call = `<block type="my_call">${mutation}${val('a1', num(3))}</block>`;
    const { code, unsupported } = ino(xml(define, top('mb_onstart', call)));
    expect(unsupported).toEqual([]);
    expect(code).toContain('void my_show_times(double times_arg) {');
    expect(code).toContain('Serial.print(times_arg);');
    expect(code).toContain('my_show_times(3);');
    expect(code.indexOf('void my_show_times')).toBeLessThan(code.indexOf('void setup()'));
  });

  it('math, text, logic, while and the list helpers compile to plain Arduino C++', () => {
    const list = '<field name="L" id="lv" variabletype="List">list</field>';
    const compare = (op: string, a: string, b: string) =>
      blk('logic_compare', fld('OP', op) + val('A', a) + val('B', b));
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(
            setVar('v1', 'n', blk('mt_random', val('A', num(1)) + val('B', num(6)))),
            blk('sr_num', val('N', blk('bd_ms'))),
            blk('sr_num', val('N', blk('bd_sec'))),
            `<block type="controls_if">${val(
              'IF0',
              blk(
                'logic_operation',
                fld('OP', 'AND') +
                  val('A', compare('GT', getVar('v1', 'n'), num(3))) +
                  val('B', blk('logic_boolean', fld('BOOL', 'TRUE')))
              )
            )}<statement name="DO0">${blk(
              'sr_line',
              val('T', blk('tx_join', val('A', txt('n=')) + val('B', blk('tx_str', val('N', getVar('v1', 'n'))))))
            )}</statement></block>`,
            `<block type="lp_while">${val('C', compare('LT', getVar('v1', 'n'), num(10)))}<statement name="DO"><block type="math_change"><field name="VAR" id="v1">n</field>${val('DELTA', num(1))}</block></statement></block>`,
            blk('ls_add', val('T', num(7)) + list),
            blk('ls_insert', val('T', num(8)) + val('N', num(0)) + list),
            blk('sr_num', val('N', blk('ls_item', val('N', num(0)) + list))),
            blk('sr_num', val('N', blk('ls_index', val('T', num(7)) + list))),
            blk('ls_replace', val('N', num(0)) + list + val('T', num(9))),
            blk('ls_del', val('N', num(1)) + list),
            `<block type="lp_foreach"><field name="VAR" id="v1">n</field>${list}<statement name="DO">${blk('sr_num', val('N', getVar('v1', 'n')))}</statement></block>`
          )
        )
      )
    );
    expect(unsupported).toEqual([]);
    expect(code).toContain('n = random((long)min(1, 6), (long)max(1, 6) + 1);');
    expect(code).toContain('Serial.print(millis());');
    expect(code).toContain('Serial.print((millis() / 1000));');
    expect(code).toContain('if (((n > 3) && true)) {');
    expect(code).toContain('Serial.println(("n=" + String(n)));');
    expect(code).toContain('while ((n < 10)) {');
    expect(code).toContain('n = n + 1;');
    expect(code).toContain('double list[100];');
    expect(code).toContain('edublock_list_insert_number(list, list_len, (int)(0), 8);');
    expect(code).toContain('edublock_list_index_number(list, list_len, 7)');
    expect(code).toContain('edublock_list_set_number(list, list_len, (int)(0), 9);');
    expect(code).toContain('edublock_list_remove_number(list, list_len, (int)(1));');
    expect(code).toMatch(/for \(int i\d+ = 0, list_end\d+ = list_len; i\d+ < list_end\d+; i\d+\+\+\) \{/);
  });

  it('My Block inputs given text become String, yes/no inputs become bool', () => {
    const mutation =
      '<mutation proccode="greet %s loudly %b" argids="[&quot;a1&quot;,&quot;a2&quot;]" ' +
      'argnames="[&quot;name&quot;,&quot;loud&quot;]"></mutation>';
    const define =
      `<block type="my_define">${mutation}${val('a1', blk('my_arg', fld('A', 'name')))}` +
      `${val('a2', blk('my_argb', fld('A', 'loud')))}` +
      `<next><block type="controls_if">${val('IF0', blk('my_argb', fld('A', 'loud')))}` +
      `<statement name="DO0">${blk('sr_line', val('T', blk('my_arg', fld('A', 'name'))))}</statement></block></next></block>`;
    const call =
      `<block type="my_call">${mutation}${val('a1', txt('Ana'))}` +
      `${val('a2', blk('logic_boolean', fld('BOOL', 'TRUE')))}</block>`;
    const { code, unsupported } = ino(xml(define, top('mb_onstart', call)));
    expect(unsupported).toEqual([]);
    expect(code).toContain('void my_greet_loudly(String name_arg, bool loud_arg) {');
    expect(code).toContain('if (loud_arg) {');
    expect(code).toContain('Serial.println(name_arg);');
    expect(code).toContain('my_greet_loudly("Ana", true);');
  });

  it('WiFi, micro:bit, touch, extension and foreign/UART pins are stand-ins with a note, never guessed', () => {
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(
            blk('wf_connect', val('S', txt('home')) + val('K', txt('secret'))),
            blk('mb_showstr', val('T', txt('hi'))),
            blk('x_test'),
            dwrite('GPIO2', '1'),
            dwrite('D0', '1'),
            dwrite('D1', '1'),
            blk('sr_line', val('T', blk('tc_is', fld('P', 'D2'))))
          )
        )
      )
    );
    expect(unsupported).toEqual(expect.arrayContaining(['wf_connect', 'mb_showstr', 'x_test', 'pn_dwrite', 'tc_is']));
    expect(code).toContain('// wf_connect: not supported on Arduino yet');
    expect(code).toMatch(/^\/\/ Some blocks do not run on the real board yet and are skipped: .*WiFi/m);
    expect(code).not.toContain('digitalWrite(2');
    expect(code).not.toContain('pinMode(0');
    expect(code).not.toContain('pinMode(1');
  });

  it('a non-Arduino board still gets code, with pin blocks as honest stand-ins', () => {
    const { code, unsupported } = ino(
      xml(top('mb_onstart', chain(blk('pn_led', fld('S', '1')), blk('sr_line', val('T', txt('hi')))))),
      'esp32'
    );
    expect(unsupported).toEqual(['pn_led']);
    expect(code).toContain('Pin blocks need an Arduino board');
    expect(code).toContain('Serial.println("hi");');
    expect(code).not.toContain('digitalWrite(13');
  });

  it('generating for one board never leaks into the next', () => {
    const blink = xml(top('mb_forever', blk('pn_led', fld('S', '1'))));
    const first = ino(blink).code;
    ino(xml(top('mb_onstart', blk('pw_servo', fld('P', 'D9') + val('V', num(90))))), 'mega');
    expect(ino(blink).code).toBe(first);
  });
});

describe('Arduino C++ for the Nano', () => {
  it('A6/A7 read analog only: no pinMode, and digital write on A7 is a stand-in', () => {
    const { code, unsupported } = ino(
      xml(
        top(
          'mb_onstart',
          chain(blk('sr_num', val('N', blk('pn_aread', fld('P', 'A7')))), dwrite('A7', '1'), dwrite('A0', '1'))
        )
      ),
      'nano'
    );
    expect(unsupported).toEqual(['pn_dwrite']);
    expect(code).toContain('analogRead(A7)');
    expect(code).not.toContain('pinMode(A7');
    expect(code).not.toContain('digitalWrite(A7');
    /* A0 is a real digital pin too */
    expect(code).toContain('digitalWrite(A0, HIGH);');
  });
});
