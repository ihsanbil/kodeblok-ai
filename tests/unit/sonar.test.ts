/* Ultrasonic extension on a real board (class feedback 2026-12): "if distance < 20 then LED on, else off" kept the
   LED on with nothing in front. The distance block had no MicroPython, so it was sent to the board as 0. */
import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import '../../src/extensions/registry';
import { toMicroPython } from '../../src/codegen/micropython';
import { dynamicOptions } from '../../src/blocks/catalog';
import { boardById, pinsWithRole, type PinChoiceRole } from '../../src/hardware/boards';

const boards = ['microbit', 'esp32', 'esp8266', 'pico'].map(boardById);
Object.assign(dynamicOptions, {
  pinRole: (role: string) => [...new Set(boards.flatMap((b) => pinsWithRole(b, role as PinChoiceRole)))]
});

const sonar = (trig: string, echo: string) =>
  `<block type="x_sonar_distance"><field name="A0">${trig}</field><field name="A1">${echo}</field></block>`;
function py(trig: string, echo: string, board: string) {
  const x = `<xml><block type="mb_forever"><statement name="DO"><block type="sr_line"><value name="T">${sonar(trig, echo)}</value></block></statement></block></xml>`;
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
    return toMicroPython(Blockly.serialization.workspaces.save(ws), board);
  } finally {
    ws.dispose();
  }
}

describe('ultrasonic distance on a real board', () => {
  it('micro:bit: a real reading, never the 0 stand-in; no echo reads as 400 cm', () => {
    const { code, unsupported } = py('P1', 'P2', 'microbit');
    expect(unsupported).toEqual([]);
    expect(code).toContain('_sonar_cm(pin1, pin2)');
    expect(code).toContain('import machine');
    expect(code).toContain('t = machine.time_pulse_us(echo, 1, 30000)');
    expect(code).toContain('found.append(400 if t < 0 else max(2, min(400, round(t / 58))))');
    expect(code).toContain('echo.read_digital()');
  });

  it('micro:bit: a 3-pin module uses one pin for trig and echo', () => {
    const { code, unsupported } = py('P0', 'P0', 'microbit');
    expect(unsupported).toEqual([]);
    expect(code).toContain('_sonar_cm(pin0, pin0)');
  });

  it('ESP32: Pin objects and machine.time_pulse_us, no echo reads as 400 cm', () => {
    const { code, unsupported } = py('GPIO5', 'GPIO18', 'esp32');
    expect(unsupported).toEqual([]);
    expect(code).toMatch(/from machine import .*time_pulse_us/);
    expect(code).toContain('pin5 = Pin(5, Pin.OUT)');
    expect(code).toContain('pin_in18 = Pin(18, Pin.IN)');
    expect(code).toContain('sonar_cm(pin5, pin_in18)');
    expect(code).toContain('400 if t < 0');
  });

  it('a pin the board does not have stays a stand-in with a note, never wrong code', () => {
    expect(py('GPIO5', 'GPIO18', 'microbit').unsupported).toEqual(['x_sonar_distance']);
    expect(py('P1', 'P2', 'esp32').unsupported).toEqual(['x_sonar_distance']);
  });
});

describe('ZOOM:BIT ultrasonic on a real micro:bit', () => {
  function zoombit(board = 'microbit') {
    const x = `<xml><block type="mb_forever"><statement name="DO"><block type="sr_line"><value name="T"><block type="x_zoombit_distance"></block></value></block></statement></block></xml>`;
    const ws = new Blockly.Workspace();
    try {
      Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
      return toMicroPython(Blockly.serialization.workspaces.save(ws), board);
    } finally {
      ws.dispose();
    }
  }
  it("reads trig P2 / echo P12 like Cytron's extension: 255 with no echo, never 0", () => {
    const { code, unsupported } = zoombit();
    expect(unsupported).toEqual([]);
    expect(code).toContain('_zoombit_cm()');
    expect(code).toContain('pin2.write_digital(1)');
    expect(code).toContain('t = machine.time_pulse_us(pin12, 1, 255 * 58 + 20000)');
    expect(code).toContain('_zb_cm = 255 if t <= 0 else max(1, min(255, t // 58))');
  });
  it('a student variable named like a helper does not clash with it', () => {
    const x = `<xml><variables><variable id="v">_zoombit_cm</variable></variables><block type="mb_forever"><statement name="DO"><block type="variables_set"><field name="VAR" id="v">_zoombit_cm</field><value name="VALUE"><block type="x_zoombit_distance"></block></value></block></statement></block></xml>`;
    const ws = new Blockly.Workspace();
    try {
      Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
      const { code } = toMicroPython(Blockly.serialization.workspaces.save(ws), 'microbit');
      expect(code).toMatch(/_zoombit_cm2 = _zoombit_cm\(\)/);
    } finally {
      ws.dispose();
    }
  });
});
