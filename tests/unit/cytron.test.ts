/* Cytron's REKA:BIT and ZOOM:BIT on a real micro:bit: every block becomes MicroPython that speaks to the kit the way
   Cytron's own extensions do (pxt-rekabit, pxt-zoombit), never a stand-in that silently does nothing. */
import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { extById } from '../../src/extensions/registry';
import { extBlockType, type ExtBlock } from '../../src/extensions/manifest';
import { toMicroPython } from '../../src/codegen/micropython';

const num = (n: number | string) => `<shadow type="math_number"><field name="NUM">${n}</field></shadow>`;
/** a kit block with the given field values / numbers, or the palette defaults */
function kitBlock(kit: string, b: ExtBlock, set: Record<number, string | number> = {}): string {
  let inner = '';
  b.args.forEach((a, i) => {
    const want = set[i];
    if (a.type === 'number') inner += `<value name="A${i}">${num(want ?? a.default ?? 0)}</value>`;
    else if (a.type === 'color') inner += `<field name="A${i}">${want ?? '#FF0000'}</field>`;
    else if (a.type === 'dropdown') inner += `<field name="A${i}">${want ?? a.options?.[0]?.[1] ?? ''}</field>`;
  });
  return `<block type="${extBlockType(kit, b.id)}">${inner}</block>`;
}
function program(body: string) {
  const isValue = !/^<block type="x_\w+_(run|brake|servo|servooff|move|turn|speeds|headlight|toggle|led|rgb\w+)"/.test(
    body
  );
  const stmt = isValue ? `<block type="sr_line"><value name="T">${body}</value></block>` : body;
  const x = `<xml><block type="mb_forever"><statement name="DO">${stmt}</statement></block></xml>`;
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
    return toMicroPython(Blockly.serialization.workspaces.save(ws), 'microbit');
  } finally {
    ws.dispose();
  }
}
const gen = (kit: string, id: string, set: Record<number, string | number> = {}) => {
  const b = extById(kit)?.blocks.find((x) => x.id === id);
  if (!b) throw new Error(`${kit}.${id} missing`);
  return program(kitBlock(kit, b, set));
};

describe('REKA:BIT, ZOOM:BIT and EDU:BIT run on a real micro:bit', () => {
  for (const kit of ['rekabit', 'zoombit', 'edubit'])
    it(`every ${kit} block becomes real MicroPython, none is skipped`, () => {
      for (const b of extById(kit)?.blocks ?? []) {
        const { unsupported, code } = program(kitBlock(kit, b));
        expect(unsupported, `${kit}.${b.id}`).toEqual([]);
        expect(code, `${kit}.${b.id}`).not.toContain('pass  #');
      }
    });

  it('the driver chip: I2C 0x08, motors braked and servos off at the start, a power hint instead of a crash', () => {
    const { code } = gen('zoombit', 'move');
    expect(code).toContain('for _rk_reg in (5, 6, 7, 8, 1, 2, 3, 4):');
    expect(code).toContain('i2c.write(0x08, bytes([reg, max(0, min(255, int(value)))]))');
    expect(code).toContain('except OSError:');
    expect(code).toContain('display.scroll("Turn on the robot power")');
  });

  it('ZOOM:BIT drives with the left wheel on M1 and the right on M2, like Cytron', () => {
    expect(gen('zoombit', 'move', { 0: 'forward', 1: 200 }).code).toContain('_rk_motor(0, 200)\n    _rk_motor(1, 200)');
    expect(gen('zoombit', 'move', { 0: 'backward', 1: 300 }).code).toContain('_rk_motor(0, -255)');
    expect(gen('zoombit', 'turn', { 0: 'left', 1: 100 }).code).toContain('_rk_motor(0, -100)\n    _rk_motor(1, 100)');
    expect(gen('zoombit', 'speeds', { 0: -80, 1: 120 }).code).toContain('_rk_motor(0, -80)\n    _rk_motor(1, 120)');
    expect(gen('zoombit', 'brake').code).toContain('_rk_motor(0, 0)\n    _rk_motor(1, 0)');
  });

  it('REKA:BIT servos: position * 20 / 18 + 50 on registers 1-4; off is 0', () => {
    expect(gen('rekabit', 'servo', { 0: 'S2', 1: 90 }).code).toContain('_rk_write(2, 150)');
    expect(gen('rekabit', 'servooff', { 0: 'all' }).code).toMatch(/_rk_write\(1, 0\)[\s\S]*_rk_write\(4, 0\)/);
  });

  it('headlights P13/P15, colour LEDs on P8 with red and green swapped for neopixel', () => {
    const lights = gen('zoombit', 'headlight', { 0: 'left', 1: 'on' }).code;
    expect(lights).toContain('_zb_lights[0] = 1');
    expect(lights).toContain('pin13.write_digital(_zb_lights[0])');
    expect(lights).toContain('pin15.write_digital(_zb_lights[1])');
    const rgb = gen('zoombit', 'rgbfill', { 0: '#FF8000' }).code;
    expect(rgb).toContain('_rk_np = neopixel.NeoPixel(pin8, 2)');
    expect(rgb).toContain('_rk_fill((255, 128, 0))');
    expect(rgb).toContain('_rk_np[i] = (g * _rk_bright // 255, r * _rk_bright // 255, b * _rk_bright // 255)');
  });

  it("the Maker Line uses Cytron's ranges on P1", () => {
    const { code } = gen('zoombit', 'line', { 0: 'center' });
    expect(code).toContain('a = pin1.read_analog()');
    expect(code).toContain('return 430 <= a <= 593');
    expect(code).toContain('_zb_line("center")');
  });

  it('EDU:BIT has its own register map: M1 on 4/5, servos 1-3, power 12, voltage 11', () => {
    expect(gen('edubit', 'run', { 0: 'M1', 1: 'forward', 2: 200 }).code).toContain('_eb_motor(0, 200)');
    const motorDef = gen('edubit', 'run').code;
    expect(motorDef).toContain('_eb_write(4 + 2 * m, s if s > 0 else 0)');
    expect(motorDef).toContain('_eb_write(5 + 2 * m, -s if s < 0 else 0)');
    expect(motorDef).toContain('for _eb_reg in (4, 5, 6, 7, 1, 2, 3):');
    expect(gen('edubit', 'servooff', { 0: 'all' }).code).not.toContain('_eb_write(4, 0)');
    expect(gen('edubit', 'poweron').code).toContain('_eb_read(12) != 0');
    expect(gen('edubit', 'vin').code).toContain('_eb_read(11) / 10');
  });

  it('EDU:BIT traffic light P14/P15/P16, sensors P1/P2/P8, four colour LEDs on P13 with a rainbow', () => {
    const led = gen('edubit', 'led', { 0: 'yellow', 1: 'on' }).code;
    expect(led).toContain('_eb_leds[1] = 1');
    expect(led).toMatch(/pin14\.write_digital\(_eb_leds\[0\]\)[\s\S]*pin16\.write_digital\(_eb_leds\[2\]\)/);
    expect(gen('edubit', 'sound').code).toContain('print(pin1.read_analog())');
    expect(gen('edubit', 'pot').code).toContain('print(pin2.read_analog())');
    expect(gen('edubit', 'ir').code).toContain('pin8.read_digital() != 0');
    const rainbow = gen('edubit', 'rgbrainbow').code;
    expect(rainbow).toContain('_eb_np = neopixel.NeoPixel(pin13, 4)');
    expect(rainbow).toContain('_eb_colors[3] = (75, 0, 130)');
  });
});
