import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Blockly from 'blockly/core';
import {
  board,
  compile,
  fireEvent,
  resetStats,
  run,
  setHost,
  start,
  stopAll,
  type RuntimeHost
} from '../../src/runtime/engine';
import { ROWS } from '../../src/blocks/catalog';
import { argsOf, cleanParts, partsFromState, proccodeOf } from '../../src/blocks/myblocks';
import { ICONS, glyph } from '../../src/hardware/microbit-data';

/* The program's blocks, run through the real generator + engine (browser runtime with the simulator's state). */
const num = (v: number | string) => `<block type="math_number"><field name="NUM">${v}</field></block>`;
const txt = (v: string) => `<block type="text"><field name="TEXT">${v}</field></block>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const fld = (n: string, v: string) => `<field name="${n}">${v}</field>`;
const blk = (t: string, inner = '') => `<block type="${t}">${inner}</block>`;
const chain = (...a: string[]) =>
  a.reduceRight((acc, b) => (acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b), '');
/** a block with a mouth that stands alone ("on start", "forever", events) */
const top = (t: string, body: string, f = '') =>
  `<block type="${t}">${f}<statement name="DO">${body}</statement></block>`;
const onStart = (body: string) => top('mb_onstart', body);
const xml = (...tops: string[]) =>
  `<xml><variables><variable id="lv" type="List">list</variable><variable id="v1">n</variable></variables>${tops.join('')}</xml>`;
const L = `<field name="L" id="lv" variabletype="List">list</field>`;
const line = (inner: string) => blk('sr_line', val('T', inner));
const getN = `<block type="variables_get"><field name="VAR" id="v1">n</field></block>`;
const setN = (b: string) => blk('variables_set', `<field name="VAR" id="v1">n</field>` + val('VALUE', b));
const changeN = (d: number) => blk('math_change', `<field name="VAR" id="v1">n</field>` + val('DELTA', num(d)));
const TRUE = blk('logic_boolean', fld('BOOL', 'TRUE'));

let lines: string[] = [];
let screen: number[] = [];
let tones: number[] = [];
const host: RuntimeHost = {
  highlight: () => {},
  print: (t) => lines.push(t),
  display: (l) => (screen = [...l]),
  tone: (hz) => tones.push(hz),
  modules: () => {},
  changed: () => {},
  error: vi.fn()
};
setHost(host);

/** Blockly XML -> the JSON the editor saves */
function program(x: string): object {
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(x), ws);
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const runAll = async (x: string, ms = 300) => {
  const c = compile(program(x));
  start(c.scripts);
  await wait(ms);
  return c;
};
const last = () => lines.at(-1);
const js = () => run.lastJs;
const bits = (leds: number[]) => leds.map((v) => (v ? '1' : '0')).join('');

describe('blocks & runtime', () => {
  beforeEach(() => {
    stopAll();
    lines = [];
    screen = [];
    tones = [];
    vi.mocked(host.error).mockClear();
  });

  it('serial: write line prints a line and counts it; write string and number wait for the line end', async () => {
    await runAll(
      xml(
        onStart(
          chain(
            line(txt('hello')),
            blk('sr_str', val('T', txt('a='))),
            blk('sr_num', val('N', num(4))),
            line(txt('!')),
            blk('sr_value', val('K', txt('x')) + val('V', num(7)))
          )
        )
      )
    );
    expect(lines).toEqual(['hello', 'a=4!', 'x:7']);
    expect(run.stats.printed).toBe(3);
  });

  it('"on start" runs first, then "forever" repeats', async () => {
    await runAll(
      xml(top('mb_forever', chain(changeN(1), line(getN))), onStart(chain(setN(num(10)), line(txt('start'))))),
      200
    );
    stopAll();
    expect(lines[0]).toBe('start');
    expect(lines[1]).toBe('11');
    expect(lines.length).toBeGreaterThan(2);
  });

  it('show leds, show icon, plot and clear drive the screen', async () => {
    const leds = ['L00', 'L22', 'L44'].map((n) => fld(n, 'TRUE')).join('');
    await runAll(xml(onStart(blk('mb_showleds', leds))), 100);
    expect(bits(screen)).toBe('1000000000001000000000001');
    await runAll(xml(onStart(blk('mb_showicon', fld('I', 'Heart')))), 100);
    expect(bits(screen)).toBe(ICONS.find((i) => i[0] === 'Heart')?.[2]);
    await runAll(
      xml(
        onStart(
          chain(
            blk('mb_clear'),
            blk('ld_plot', val('X', num(4)) + val('Y', num(0))),
            blk('ld_toggle', val('X', num(0)) + val('Y', num(0)))
          )
        )
      ),
      50
    );
    expect(bits(screen)).toBe('1000100000000000000000000');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('show number shows one digit as it is, and a longer text scrolls and ends blank', async () => {
    await runAll(xml(onStart(blk('mb_shownum', val('N', num(5))))), 100);
    expect(bits(screen)).toBe(glyph('5').flat().join(''));
    await runAll(xml(onStart(blk('mb_showstr', val('T', txt('Hi'))))), 2600);
    expect(bits(screen)).toBe('0'.repeat(25));
    expect(run.stats.shown).toBe(1);
  });

  it('button events run when the program listens; A+B is its own event; quick presses wait their turn', async () => {
    await runAll(
      xml(
        top('mb_onbutton', chain(line(txt('A')), blk('mb_pause', val('MS', num(100)))), fld('B', 'A')),
        top('mb_onbutton', line(txt('AB')), fld('B', 'AB'))
      ),
      20
    );
    fireEvent('button', 'A');
    fireEvent('button', 'A');
    fireEvent('button', 'AB');
    await wait(20);
    expect(lines).toEqual(['A', 'AB']);
    await wait(150);
    expect(lines).toEqual(['A', 'AB', 'A']);
    expect(run.stats.events).toBe(3);
    stopAll();
    fireEvent('button', 'A');
    await wait(20);
    expect(lines).toEqual(['A', 'AB', 'A']);
  });

  it('inputs read the simulator: buttons, logo, temperature', async () => {
    board.input.buttons.A = true;
    board.input.temperature = 30;
    await runAll(
      xml(
        onStart(
          chain(line(blk('mb_btnis', fld('B', 'A'))), line(blk('mb_btnis', fld('B', 'AB'))), line(blk('mb_temp')))
        )
      )
    );
    board.input.buttons.A = false;
    board.input.temperature = 21;
    expect(lines).toEqual(['true', 'false', '30']);
  });

  it('arrays start at 0: add, insert, set, remove, get, find, length, contains', async () => {
    await runAll(
      xml(
        onStart(
          chain(
            blk('ls_add', val('T', txt('apple')) + L),
            blk('ls_add', val('T', txt('orange')) + L),
            blk('ls_insert', val('T', txt('mango')) + val('N', num(0)) + L),
            blk('ls_replace', val('N', num(2)) + L + val('T', txt('salak'))),
            blk('ls_del', val('N', num(1)) + L),
            line(blk('ls_item', val('N', num(0)) + L)),
            line(blk('ls_index', val('T', txt('salak')) + L)),
            line(blk('ls_len', L)),
            line(blk('ls_has', L + val('T', txt('apple'))))
          )
        )
      )
    );
    expect(run.lists.list).toEqual(['mango', 'salak']);
    expect(lines, js()).toEqual(['mango', '1', '2', 'false']);
  });

  it('loops: repeat, while, for index from 0 to 4 (5 times), for element of array', async () => {
    await runAll(
      xml(
        onStart(
          chain(
            setN(num(0)),
            `<block type="controls_repeat_ext">${val('TIMES', num(3))}<statement name="DO">${changeN(1)}</statement></block>`,
            line(getN),
            `<block type="lp_while">${val('C', blk('logic_compare', fld('OP', 'LT') + val('A', getN) + val('B', num(5))))}<statement name="DO">${changeN(1)}</statement></block>`,
            line(getN),
            `<block type="lp_for"><field name="VAR">index</field>${val('TO', num(4))}<statement name="DO">${blk('ls_add', val('T', `<block type="variables_get"><field name="VAR">index</field></block>`) + L)}</statement></block>`,
            line(blk('ls_len', L)),
            `<block type="lp_foreach"><field name="VAR">value</field>${L}<statement name="DO">${changeN(1)}</statement></block>`,
            line(getN)
          )
        )
      )
    );
    expect(lines, js()).toEqual(['3', '5', '5', '10']);
  });

  it('logic: if / else, compare, and / or / not', async () => {
    const ifElse = (cond: string) =>
      `<block type="controls_if"><mutation else="1"></mutation>${val('IF0', cond)}<statement name="DO0">${line(txt('yes'))}</statement><statement name="ELSE">${line(txt('no'))}</statement></block>`;
    const cmp = (op: string, a: number, b: number) =>
      blk('logic_compare', fld('OP', op) + val('A', num(a)) + val('B', num(b)));
    await runAll(
      xml(
        onStart(
          chain(
            ifElse(cmp('EQ', 2, 2)),
            ifElse(cmp('GT', 1, 2)),
            ifElse(
              blk(
                'logic_operation',
                fld('OP', 'AND') + val('A', TRUE) + val('B', blk('logic_negate', val('BOOL', TRUE)))
              )
            )
          )
        )
      )
    );
    expect(lines).toEqual(['yes', 'no', 'no']);
  });

  it('math: + - × ÷, remainder, min/max, absolute, round, random, map and constrain', async () => {
    const ar = (op: string, a: string, b: string) => blk('math_arithmetic', fld('OP', op) + val('A', a) + val('B', b));
    await runAll(
      xml(
        onStart(
          chain(
            line(ar('ADD', num(5), num(3))),
            line(ar('DIVIDE', num(7), num(2))),
            line(blk('mt_rem', val('A', num(7)) + val('B', num(3)))),
            line(blk('mt_minmax', fld('F', 'max') + val('A', num(2)) + val('B', num(9)))),
            line(blk('mt_abs', val('N', num(-4)))),
            line(blk('mt_round', fld('F', 'floor') + val('N', num(3.7)))),
            line(blk('mt_random', val('A', num(6)) + val('B', num(6)))),
            line(
              blk(
                'mt_map',
                val('V', num(512)) + val('A', num(0)) + val('B', num(1024)) + val('C', num(0)) + val('D', num(4))
              )
            ),
            line(blk('mt_constrain', val('V', num(120)) + val('A', num(0)) + val('B', num(100))))
          )
        )
      )
    );
    expect(lines).toEqual(['8', '3.5', '1', '9', '4', '3', '6', '2', '100']);
  });

  it('text: join, length, substring, char, parse, convert', async () => {
    await runAll(
      xml(
        onStart(
          chain(
            line(blk('tx_join', val('A', txt('micro:')) + val('B', txt('bit')))),
            line(blk('tx_len', val('T', txt('hello')))),
            line(blk('tx_sub', val('T', txt('hello')) + val('S', num(1)) + val('L', num(3)))),
            line(blk('tx_char', val('T', txt('hello')) + val('I', num(4)))),
            line(blk('tx_parse', val('T', txt('12.5')))),
            line(blk('tx_str', val('N', num(3))))
          )
        )
      )
    );
    expect(lines).toEqual(['micro:bit', '5', 'ell', 'o', '12.5', '3']);
  });

  it('music: play tone sounds for its beats, then stops; tempo can change', async () => {
    await runAll(
      xml(
        onStart(
          chain(
            blk('mu_settempo', val('BPM', num(240))),
            blk('mu_tone', fld('F', '262') + fld('B', '0.0625')),
            line(blk('mu_tempo'))
          )
        )
      ),
      150
    );
    expect(tones).toEqual(expect.arrayContaining([262, 0]));
    expect(last()).toBe('240');
    expect(run.stats.tones).toBe(1);
  });

  it('pins: digital write is read back; analog write is PWM, not an analog input', async () => {
    await runAll(
      xml(
        onStart(
          chain(
            blk('pn_dwrite', fld('P', 'P1') + val('V', num(1))),
            blk('pn_awrite', fld('P', 'P2') + val('V', num(2000))),
            line(blk('pn_dread', fld('P', 'P1'))),
            line(blk('pn_aread', fld('P', 'P2')))
          )
        )
      )
    );
    expect(lines).toEqual(['1', '0']);
  });

  it('functions with inputs (Make a Function), used with values', async () => {
    const m = `<mutation proccode="greet %s twice %b" argids='["a1","a2"]' argnames='["word","loud"]'></mutation>`;
    const arg = (t: string, n: string) => `<block type="${t}"><field name="A">${n}</field></block>`;
    const def = `<block type="my_define" x="300" y="0">${m}${val('a1', arg('my_arg', 'word'))}${val('a2', arg('my_argb', 'loud'))}<next>${blk(
      'controls_if',
      val('IF0', arg('my_argb', 'loud')) + `<statement name="DO0">${line(arg('my_arg', 'word'))}</statement>`
    )}</next></block>`;
    const call = `<block type="my_call">${m}${val('a1', txt('hi'))}${val('a2', TRUE)}</block>`;
    const c = await runAll(`<xml>${onStart(call)}${def}</xml>`);
    expect(c.loose).toBe(0);
    expect(last(), js()).toBe('hi');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('a function set to "Run without pauses" never freezes the app', async () => {
    const m = (warp: string) => `<mutation proccode="spin" argids="[]" argnames="[]"${warp}></mutation>`;
    const def = `<block type="my_define" x="300" y="0">${m(' warp="true"')}<next><block type="lp_while">${val('C', TRUE)}</block></next></block>`;
    await runAll(
      xml(onStart(`<block type="my_call">${m('')}</block>`), top('mb_forever', line(txt('still running'))), def),
      300
    );
    expect(js()).toContain('api.warpIn()');
    stopAll();
  });

  it('function shapes from a project file are cleaned (untrusted data)', () => {
    const parts = partsFromState({
      proccode: 'go %s %s %b' + ' x'.repeat(40) + ' %z',
      argids: ['ok-1', 'ok-1', '<script>'],
      argnames: ['a', 'a', 'x'.repeat(99)]
    });
    const args = argsOf(parts);
    expect(args.map((a) => a.kind)).toEqual(['s', 's', 'b']);
    expect(new Set(args.map((a) => a.name)).size).toBe(3);
    expect(args.every((a) => a.name.length <= 30 && /^[\w-]+$/.test(a.id))).toBe(true);
    expect(parts.length).toBeLessThanOrEqual(20);
    expect(
      proccodeOf(
        cleanParts([
          { kind: 'l', text: ' 50% off ' },
          { kind: 'l', text: '  ' }
        ])
      )
    ).toBe('50 off');
  });

  it('block shapes: "on start" and events stand alone with a mouth; loops and "if" say do / then / else', () => {
    const ws = new Blockly.Workspace();
    try {
      for (const t of ['mb_onstart', 'mb_forever', 'mb_onbutton', 'lp_every']) {
        const b = ws.newBlock(t);
        expect(b.previousConnection, t).toBeFalsy();
        expect(b.nextConnection, t).toBeFalsy();
        expect(b.getInput('DO'), t).toBeTruthy();
      }
      const ie = Blockly.Xml.domToBlock(
        Blockly.utils.xml.textToDom('<block type="controls_if"><mutation else="1"></mutation></block>'),
        ws
      );
      expect(ie.inputList.map((i) => i.name)).toEqual(['IF0', 'THEN', 'DO0', 'ELSE_LABEL', 'ELSE']);
      expect(ie.getInput('THEN')?.fieldRow[0]?.getText()).toBe('then');
      expect(ie.getInput('ELSE_LABEL')?.fieldRow[0]?.getText()).toBe('else');
      const rep = ws.newBlock('controls_repeat_ext');
      expect(
        rep.inputList.map((i) =>
          i.fieldRow
            .map((f) => f.getText())
            .join(' ')
            .trim()
        )
      ).toEqual(['repeat', 'times', 'do', '']);
      const leds = ws.newBlock('mb_showleds');
      expect(leds.inputList.length).toBe(6);
    } finally {
      ws.dispose();
    }
  });

  it('every reporter & boolean block fits into an input', () => {
    const w = new Blockly.Workspace();
    try {
      for (const [type, , , , , kind] of ROWS) {
        if (kind === 's') continue;
        expect(w.newBlock(type).outputConnection, type).toBeTruthy();
      }
    } finally {
      w.dispose();
    }
  });

  it('Stop stops "forever" and the sound', async () => {
    await runAll(xml(top('mb_forever', line(txt('x')))), 100);
    stopAll();
    const n = lines.length;
    await wait(100);
    expect(n).toBeGreaterThan(0);
    expect(lines.length).toBe(n);
    expect(tones.at(-1)).toBe(0);
  });

  it('resetting stats while scripts run does not break counting (regression)', async () => {
    start(compile(program(xml(onStart(chain(blk('mb_pause', val('MS', num(50))), line(txt('hi'))))))).scripts);
    resetStats();
    await wait(200);
    expect(run.stats.printed).toBe(1);
  });

  it('blocks outside "on start", "forever" or an event are counted as loose; an empty program has no scripts', () => {
    expect(compile(program(`<xml>${line(txt('x'))}</xml>`))).toMatchObject({ scripts: [], loose: 1 });
    expect(compile(null)).toMatchObject({ scripts: [], loose: 0 });
  });
});
