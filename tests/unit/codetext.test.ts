import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import '../../src/blocks/register';
import { HAT_KINDS, catsFor, dynamicOptions } from '../../src/blocks/catalog';
import { boardOptions } from '../../src/codegen/micropython';
import { BOARDS, boardById } from '../../src/hardware/boards';
import { EXAMPLES } from '../../src/content/examples';
import { canEditAs, codeOf, missingIn, readCode, type CodeLang } from '../../src/codetext';
import { parsePython } from '../../src/codetext/pyparse';
import { parseJavaScript } from '../../src/codetext/jsparse';
import { allBlocks } from '../../src/codetext/merge';
import type { JBlock, JWorkspace } from '../../src/codetext/blockjson';

/* The code view (docs/adr/0016-code-view-both-ways.md): blocks -> Python / JavaScript -> blocks. */
const useBoard = (board: string) => Object.assign(dynamicOptions, boardOptions(boardById(board)));
const fromXml = (xml: string): JWorkspace => {
  const ws = new Blockly.Workspace();
  Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), ws);
  const json = Blockly.serialization.workspaces.save(ws) as JWorkspace;
  ws.dispose();
  return json;
};
/** blocks -> text -> blocks -> text gives the same text */
function roundTrip(lang: CodeLang, json: JWorkspace, board: string): { first: string; second: string } {
  const first = codeOf(lang, json, board);
  const back = readCode(lang, first, board, json);
  expect(back.issues).toEqual([]);
  return { first, second: codeOf(lang, back.json, board) };
}
const types = (ws: JWorkspace | null) => allBlocks(ws).map((b) => b.type);
const tops = (ws: JWorkspace | null) => (ws?.blocks?.blocks ?? []).map((b) => b.type);
const body = (ws: JWorkspace | null, top: string): JBlock[] => {
  const t = ws?.blocks?.blocks.find((b) => b.type === top);
  const out: JBlock[] = [];
  for (let b = t?.inputs?.DO?.block; b; b = b.next?.block) out.push(b);
  return out;
};
const num = (b: JBlock | undefined, input: string) =>
  b?.inputs?.[input]?.shadow?.fields?.NUM ?? b?.inputs?.[input]?.block?.fields?.NUM;

describe('every palette block reads back into the same code', () => {
  for (const bp of BOARDS) {
    it(`${bp.name}`, () => {
      useBoard(bp.id);
      let checked = 0;
      for (const item of catsFor(bp.family, bp.caps).flatMap((c) => c.items)) {
        const xmlItem = item.startsWith('<') ? item : `<block type="${item}"/>`;
        const type = /type="([^"]+)"/.exec(xmlItem)?.[1] ?? '';
        const ws = new Blockly.Workspace();
        ws.getVariableMap().createVariable('x', '', 'vx');
        ws.getVariableMap().createVariable('list', 'List', 'vl');
        const b = Blockly.Xml.domToBlock(Blockly.utils.xml.textToDom(xmlItem), ws);
        if (!(type in HAT_KINDS)) {
          const start = ws.newBlock('mb_onstart');
          let st = b;
          if (b.outputConnection) {
            st = ws.newBlock('variables_set');
            st.setFieldValue('vx', 'VAR');
            st.getInput('VALUE')?.connection?.connect(b.outputConnection);
          }
          start.getInput('DO')?.connection?.connect(st.previousConnection as Blockly.Connection);
        }
        const json = Blockly.serialization.workspaces.save(ws) as JWorkspace;
        ws.dispose();
        for (const lang of ['py', 'js'] as const) {
          if (lang === 'py' && bp.family === 'avr') continue;
          /* a block with no text form on this board keeps the view read only (checked below) */
          if (missingIn(lang, json, bp.id).length) continue;
          const { first, second } = roundTrip(lang, json, bp.id);
          expect(second, `${lang} ${type}`).toBe(first);
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(20);
    });
  }
});

describe('the example projects round trip', () => {
  for (const [key, make] of Object.entries(EXAMPLES)) {
    it(key, () => {
      const ex = make();
      useBoard(ex.board);
      const json = fromXml(ex.xml);
      for (const lang of ['py', 'js'] as const) {
        expect(canEditAs(lang, json, ex.board), lang).toBe(true);
        const { first, second } = roundTrip(lang, json, ex.board);
        expect(second).toBe(first);
      }
    });
  }
});

describe('Python typed by a student', () => {
  it('micro:bit: text without str(), a picture, a pause, a forever loop', () => {
    useBoard('microbit');
    const r = readCode(
      'py',
      [
        'from microbit import *',
        '',
        'display.scroll("Hi")',
        'while True:',
        '    display.show(Image.HEART)',
        '    sleep(500)'
      ].join('\n'),
      'microbit',
      null
    );
    expect(r.issues).toEqual([]);
    expect(tops(r.json)).toEqual(['mb_onstart', 'mb_forever']);
    expect(body(r.json, 'mb_onstart').map((b) => b.type)).toEqual(['mb_showstr']);
    const loop = body(r.json, 'mb_forever');
    expect(loop.map((b) => b.type)).toEqual(['mb_showicon', 'mb_pause']);
    expect(loop[0]?.fields?.I).toBe('Heart');
    expect(num(loop[1], 'MS')).toBe(500);
  });

  it('micro:bit: a button event and a variable', () => {
    useBoard('microbit');
    const code = codeOf('py', null, 'microbit');
    expect(code).toContain('from microbit import *');
    const r = readCode(
      'py',
      [
        'count = 0',
        'while True:',
        '    _mb_now = button_a.is_pressed()',
        '    if _mb_now and not _btn_a_was:',
        '        count += 1',
        '        display.scroll(count)',
        '    _btn_a_was = _mb_now'
      ].join('\n'),
      'microbit',
      null
    );
    expect(r.issues).toEqual([]);
    expect(tops(r.json)).toEqual(['mb_onbutton']);
    expect(r.json?.blocks?.blocks[0]?.fields?.B).toBe('A');
    expect(types(r.json)).toContain('math_change');
    expect(r.json?.variables?.map((v) => v.name)).toEqual(['count']);
  });

  it('ESP32: a student name for a pin object, time.sleep in seconds', () => {
    useBoard('esp32');
    const r = readCode(
      'py',
      [
        'from machine import Pin',
        'import time',
        'led = Pin(4, Pin.OUT)',
        'while True:',
        '    led.value(1)',
        '    time.sleep(0.5)',
        '    led.value(0)',
        '    time.sleep(0.5)'
      ].join('\n'),
      'esp32',
      null
    );
    expect(r.issues).toEqual([]);
    const loop = body(r.json, 'mb_forever');
    expect(loop.map((b) => b.type)).toEqual(['pn_dwrite', 'mb_pause', 'pn_dwrite', 'mb_pause']);
    expect(loop[0]?.fields?.P).toBe('GPIO4');
    expect(num(loop[1], 'MS')).toBe(500);
  });

  it('a mistake names its line and leaves no blocks', () => {
    useBoard('microbit');
    const r = readCode('py', ['display.scroll("a")', 'display.scrol("b")', 'sleep(100)'].join('\n'), 'microbit', null);
    expect(r.json).toBeNull();
    expect(r.issues.map((i) => i.line)).toEqual([2]);
    expect(r.issues[0]?.message).toContain('display.scrol');
  });

  it('a syntax mistake names its line', () => {
    expect(() => parsePython('x = 1\nif x > 3\n    x = 2\n')).toThrow(/":"/);
    const r = readCode('py', 'x = 1\nif x > 3\n    x = 2\n', 'microbit', null);
    expect(r.issues[0]?.line).toBe(2);
    const r2 = readCode('py', 'x = 1\nif x > 3:\nx = 2\n', 'microbit', null);
    expect(r2.issues[0]?.line).toBe(3);
  });

  it('a name with no value yet is a clear message', () => {
    const r = readCode('py', 'display.scroll(str(speed))\n', 'microbit', null);
    expect(r.issues[0]?.message).toContain('speed');
  });
});

describe('JavaScript typed by a student', () => {
  it('calls, an arrow function event, a repeat loop', () => {
    useBoard('microbit');
    const r = readCode(
      'js',
      [
        'basic.showString("Hi")',
        'input.onButtonPressed("B", () => {',
        '    for (let i = 0; i < 3; i++) {',
        '        basic.showIcon("Heart")',
        '    }',
        '})',
        'basic.forever(function () {',
        '    basic.pause(100)',
        '})'
      ].join('\n'),
      'microbit',
      null
    );
    expect(r.issues).toEqual([]);
    expect(tops(r.json)).toEqual(['mb_onstart', 'mb_onbutton', 'mb_forever']);
    expect(types(r.json)).toContain('controls_repeat_ext');
  });

  it('show leds as a picture of # and .', () => {
    const r = readCode(
      'js',
      'basic.showLeds(`\n. # . # .\n# # # # #\n# # # # #\n. # # # .\n. . # . .\n`)\n',
      'microbit',
      null
    );
    expect(r.issues).toEqual([]);
    const leds = body(r.json, 'mb_onstart')[0];
    expect(leds?.type).toBe('mb_showleds');
    expect(leds?.fields?.L01).toBe(true);
    expect(leds?.fields?.L00).toBe(false);
  });

  it('mistakes name their lines', () => {
    const r = readCode('js', 'basic.showNumber(1)\nbasic.showNumbr(2)\nbasic.showNumber(1, 2)\n', 'microbit', null);
    expect(r.issues.map((i) => i.line)).toEqual([2, 3]);
    expect(() => parseJavaScript('if (x > 1 {\n}')).toThrow();
  });
});

describe('editing code never deletes what it does not show', () => {
  it('a loose block and its variable stay', () => {
    useBoard('microbit');
    const old = fromXml(
      '<xml><variables><variable id="vk">keep</variable></variables><block type="mb_forever" x="10" y="10"></block>' +
        '<block type="variables_set" x="400" y="300"><field name="VAR" id="vk">keep</field></block></xml>'
    );
    for (const lang of ['py', 'js'] as const) {
      const r = readCode(lang, lang === 'js' ? 'basic.showNumber(2)\n' : 'display.scroll(2)\n', 'microbit', old);
      expect(r.issues).toEqual([]);
      expect(tops(r.json)).toEqual(['mb_onstart', 'variables_set']);
      expect(r.json?.variables?.map((v) => v.name)).toContain('keep');
      const loose = r.json?.blocks?.blocks.find((b) => b.type === 'variables_set');
      expect([loose?.x, loose?.y]).toEqual([400, 300]);
    }
  });

  it('a program with a block the text has no form for stays read only', () => {
    /* the Pico without W has no WiFi: MQTT has no Python there */
    useBoard('pico');
    const json = fromXml(
      '<xml><block type="mb_forever"><statement name="DO"><block type="mq_sub"></block></statement></block></xml>'
    );
    expect(canEditAs('py', json, 'pico')).toBe(false);
    expect(canEditAs('js', json, 'pico')).toBe(true);
  });

  it('places of events stay', () => {
    useBoard('microbit');
    const old = fromXml('<xml><block type="mb_forever" x="500" y="40"></block></xml>');
    const r = readCode('js', 'basic.forever(function () {\n    basic.showNumber(1)\n})\n', 'microbit', old);
    expect([r.json?.blocks?.blocks[0]?.x, r.json?.blocks?.blocks[0]?.y]).toEqual([500, 40]);
  });
});

describe('a slip in a name gets a hint', () => {
  it('Python and JavaScript', () => {
    useBoard('microbit');
    expect(readCode('py', 'display.scrol("a")\n', 'microbit', null).issues[0]?.message).toContain('display.scroll?');
    expect(readCode('js', 'basic.showNumbr(2)\n', 'microbit', null).issues[0]?.message).toContain('basic.showNumber?');
    expect(readCode('js', 'zzz.qqq(2)\n', 'microbit', null).issues[0]?.message).not.toContain('?');
  });
});
