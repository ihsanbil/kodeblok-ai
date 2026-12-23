/* The built-in extensions on real boards: every block becomes MicroPython on each board it is offered for, except
   the ones that cannot be honest there (named below), which stay a stand-in with a note. */
import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { extById } from '../../src/extensions/registry';
import { extBlockType, type ExtBlock } from '../../src/extensions/manifest';
import { toMicroPython } from '../../src/codegen/micropython';
import { dynamicOptions } from '../../src/blocks/catalog';
import { boardById, pinsWithRole, type PinChoiceRole } from '../../src/hardware/boards';

const BOARDS = ['microbit', 'esp32', 'esp8266', 'pico'];
Object.assign(dynamicOptions, {
  pinRole: (role: string) => [...new Set(BOARDS.flatMap((b) => pinsWithRole(boardById(b), role as PinChoiceRole)))]
});
/** a pin of the board that can do the job */
const pinFor = (board: string, role: string, i: number) => {
  const list = pinsWithRole(boardById(board), role as PinChoiceRole);
  return list[(2 + i) % list.length] ?? '';
};

/* blocks that cannot run honestly on a board */
const STAND_IN: Record<string, string[]> = {
  /* the micro:bit's MicroPython has no framebuf */
  microbit: ['x_oled_text', 'x_oled_clear']
};

/** an extension block by its position in the manifest */
function nth(ext: string, i: number): ExtBlock {
  const b = extById(ext)?.blocks[i];
  if (!b) throw new Error(`${ext} block ${i} missing`);
  return b;
}
function block(ext: string, b: ExtBlock, board: string): string {
  let inner = '';
  b.args.forEach((a, i) => {
    if (a.type === 'number')
      inner += `<value name="A${i}"><shadow type="math_number"><field name="NUM">${a.default ?? 1}</field></shadow></value>`;
    else if (a.type === 'text')
      inner += `<value name="A${i}"><shadow type="text"><field name="TEXT">Hi</field></shadow></value>`;
    else if (a.type === 'pin') inner += `<field name="A${i}">${pinFor(board, a.pinRole ?? 'digital-out', i)}</field>`;
    else if (a.type === 'color') inner += `<field name="A${i}">#00C000</field>`;
    else inner += `<field name="A${i}">${a.options?.[0]?.[1] ?? ''}</field>`;
  });
  return `<block type="${extBlockType(ext, b.id)}">${inner}</block>`;
}
function py(inner: string, board: string, statement: boolean) {
  const body = statement ? inner : `<block type="sr_line"><value name="T">${inner}</value></block>`;
  const x = `<xml><block type="mb_forever"><statement name="DO">${body}</statement></block></xml>`;
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
    return toMicroPython(Blockly.serialization.workspaces.save(ws), board);
  } finally {
    ws.dispose();
  }
}

describe('built-in extensions on real boards', () => {
  for (const board of BOARDS)
    it(`${board}: every offered block is real MicroPython, except the named stand-ins`, () => {
      for (const ext of ['neopixel', 'servo', 'sonar', 'dht', 'lcd', 'oled', 'motor']) {
        const m = extById(ext);
        if (!m?.boards.includes(board)) continue;
        for (const b of m.blocks) {
          const type = extBlockType(ext, b.id);
          const { unsupported } = py(block(ext, b, board), board, b.kind === 'statement');
          expect(unsupported, `${board} ${type}`).toEqual((STAND_IN[board] ?? []).includes(type) ? [type] : []);
        }
      }
    });

  it('NeoPixel: the start block makes the strip on the chosen pin; colours are (r, g, b)', () => {
    const start = py(block('neopixel', nth('neopixel', 0), 'esp32'), 'esp32', true).code;
    expect(start).toMatch(/_np_start\(Pin\(\d+\), 8\)/);
    expect(start).toContain('_np = neopixel.NeoPixel(pin, _np_count)');
    expect(py(block('neopixel', nth('neopixel', 2), 'microbit'), 'microbit', true).code).toContain(
      '_np_fill((0, 192, 0))'
    );
  });

  it("LCD: PCF8574 backpack at 0x27 or 0x3F on the board's own I2C pins; a missing screen says so", () => {
    const show = nth('lcd', 0);
    const esp = py(block('lcd', show, 'esp32'), 'esp32', true).code;
    expect(esp).toContain('_i2c = SoftI2C(scl=Pin(22), sda=Pin(21))');
    expect(esp).toContain('for a in (0x27, 0x3F):');
    expect(esp).toContain('print("Check the screen cable")');
    expect(py(block('lcd', show, 'pico'), 'pico', true).code).toContain('_i2c = I2C(0, scl=Pin(5), sda=Pin(4))');
    const mb = py(block('lcd', show, 'microbit'), 'microbit', true).code;
    expect(mb).toContain('i2c.write(_lcd_addr, bytes([b | 0x04]))');
    expect(mb).toContain('display.scroll("Check the screen cable")');
  });

  it('OLED (ESP/Pico): SSD1306 at 0x3C through framebuf, clearing the place before drawing text', () => {
    const code = py(block('oled', nth('oled', 0), 'esp8266'), 'esp8266', true).code;
    expect(code).toContain('import framebuf');
    expect(code).toContain('_i2c = SoftI2C(scl=Pin(5), sda=Pin(4))');
    expect(code).toContain('_oled.fill_rect(x, y, len(text) * 8, 8, 0)');
  });

  it('DHT11 (ESP/Pico): at most one reading per second', () => {
    const code = py(block('dht', nth('dht', 0), 'esp32'), 'esp32', false).code;
    expect(code).toContain('import dht');
    expect(code).toMatch(/print\(_dht_read\(\d+, 't'\)\)/);
    expect(code).toContain('time.ticks_diff(now, s[1]) >= 1000');
  });

  it('robot motors: the pins block names the driver inputs; a run before it says so once', () => {
    const pins = block('motor', nth('motor', 0), 'esp32');
    expect(pins).toMatch(/<field name="A0">([^<]+)<\/field><field name="A1">(?!\1)/);
    const esp = py(pins, 'esp32', true).code;
    expect(esp).toMatch(/_motor_start\(PWM\(Pin\(\d+\), freq=1000\)(, PWM\(Pin\(\d+\), freq=1000\)){3}\)/);
    const run = py(block('motor', nth('motor', 1), 'microbit'), 'microbit', true).code;
    expect(run).toContain('_motor(0, 50)');
    expect(run).toContain('display.scroll("Add the motor pins block first")');
    expect(run).toContain('_motor_pins[2 * side].write_analog(duty if speed > 0 else 0)');
  });
});
