import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Blockly from 'blockly/core';
import { compile, resetStats, run, setHost, start, stopAll, type RuntimeHost } from '../../src/runtime/engine';
import { CATS, dynamicOptions, messageOpts, NEW_MSG, newMessages, ROWS } from '../../src/blocks/catalog';
import { blockXml } from '../../src/editor/toolbox';
import { argsOf, cleanParts, partsFromState, proccodeOf } from '../../src/blocks/myblocks';

/* The program's blocks, run through the real generator + engine (browser runtime). */
const num = (v: number | string) => `<block type="math_number"><field name="NUM">${v}</field></block>`;
const txt = (v: string) => `<block type="text"><field name="TEXT">${v}</field></block>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const fld = (n: string, v: string) => `<field name="${n}">${v}</field>`;
const blk = (t: string, inner = '') => `<block type="${t}">${inner}</block>`;
const chain = (...a: string[]) =>
  a.reduceRight((acc, b) => (acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b), '');
const hat = (t: string, body: string, f = '') => `<block type="${t}">${f}<next>${body}</next></block>`;
const xml = (...tops: string[]) =>
  `<xml><variables><variable id="lv" type="List">daftar</variable><variable id="v1">n</variable></variables>${tops.join('')}</xml>`;
const L = `<field name="L" id="lv" variabletype="List">daftar</field>`;
const say = (inner: string) => blk('sr_print', val('T', inner));
const getN = `<block type="variables_get"><field name="VAR" id="v1">n</field></block>`;

let lines: string[] = [];
const host: RuntimeHost = {
  highlight: () => {},
  print: (t) => lines.push(t),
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
const runAll = async (x: string, ms = 300) => {
  const c = compile(program(x));
  start(c.scripts);
  await new Promise((r) => setTimeout(r, ms));
  return c;
};
const last = () => lines.at(-1);
const js = () => run.lastJs;

describe('blocks & runtime', () => {
  beforeEach(() => {
    stopAll();
    lines = [];
    vi.mocked(host.error).mockClear();
  });

  it('print writes a line to the console and counts it', async () => {
    await runAll(xml(hat('ev_start', chain(say(txt('hello')), say(num(42))))));
    expect(lines).toEqual(['hello', '42']);
    expect(run.stats.printed).toBe(2);
  });

  it('lists: add, insert, replace, delete, item, length, contains', async () => {
    await runAll(
      xml(
        hat(
          'ev_start',
          chain(
            blk('ls_add', val('T', txt('apel')) + L),
            blk('ls_add', val('T', txt('jeruk')) + L),
            blk('ls_insert', val('T', txt('mangga')) + val('N', num(1)) + L),
            blk('ls_replace', val('N', num(3)) + L + val('T', txt('salak'))),
            blk('ls_del', val('N', num(2)) + L),
            say(
              `<block type="text_join"><mutation items="3"></mutation>${val('ADD0', blk('ls_item', val('N', num(1)) + L))}${val('ADD1', blk('ls_len', L))}${val('ADD2', blk('ls_has', L + val('T', txt('SALAK'))))}</block>`
            )
          )
        )
      )
    );
    expect(run.lists.daftar).toEqual(['mangga', 'salak']);
    expect(last(), js()).toBe('mangga2true');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('an out-of-range item gives empty text, not an error', async () => {
    await runAll(xml(hat('ev_start', say(blk('ls_item', val('N', num(9)) + L)))));
    expect(last()).toBe('');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('My Blocks with parameters', async () => {
    const def = `<block type="procedures_defnoreturn" x="300" y="0"><mutation><arg name="kata"></arg></mutation><field name="NAME">sapa</field><statement name="STACK">${say(`<block type="variables_get"><field name="VAR">kata</field></block>`)}</statement></block>`;
    const call = `<block type="procedures_callnoreturn"><mutation name="sapa"><arg name="kata"></arg></mutation>${val('ARG0', txt('halo'))}</block>`;
    const c = await runAll(`<xml><variables><variable>kata</variable></variables>${hat('ev_start', call)}${def}</xml>`);
    expect(c.loose).toBe(0);
    expect(last()).toBe('halo');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('Make a Block: define with inputs and labels, used with values (number/text and yes/no)', async () => {
    const m = `<mutation proccode="greet %s twice %b" argids='["a1","a2"]' argnames='["word","loud"]'></mutation>`;
    const arg = (t: string, n: string) => `<block type="${t}"><field name="A">${n}</field></block>`;
    const def = `<block type="my_define" x="300" y="0">${m}${val('a1', arg('my_arg', 'word'))}${val('a2', arg('my_argb', 'loud'))}<next>${blk(
      'controls_if',
      val('IF0', arg('my_argb', 'loud')) + `<statement name="DO0">${say(arg('my_arg', 'word'))}</statement>`
    )}</next></block>`;
    const call = `<block type="my_call">${m}${val('a1', txt('hi'))}${val('a2', '<block type="logic_boolean"><field name="BOOL">TRUE</field></block>')}</block>`;
    await runAll(`<xml>${hat('ev_start', call)}${def}</xml>`);
    expect(last(), js()).toBe('hi');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('Make a Block: "Run without screen refresh" never freezes the app', async () => {
    const m = (warp: string) => `<mutation proccode="spin" argids="[]" argnames="[]"${warp}></mutation>`;
    const def = `<block type="my_define" x="300" y="0">${m(' warp="true"')}<next>${blk('ct_forever')}</next></block>`;
    await runAll(
      xml(hat('ev_start', `<block type="my_call">${m('')}</block>`), hat('ev_start', say(txt('still running'))), def),
      900
    );
    expect(js()).toContain('api.warpIn()');
    expect(last()).toBe('still running');
  });

  it('Make a Block: a block whose define was deleted does nothing (no error)', async () => {
    const call = `<block type="my_call"><mutation proccode="gone %s" argids='["a1"]' argnames='["x"]'></mutation></block>`;
    await runAll(`<xml>${hat('ev_start', chain(call, say(txt('after'))))}</xml>`);
    expect(last()).toBe('after');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('Make a Block: block shapes from a project file are cleaned (untrusted data)', () => {
    const parts = partsFromState({
      proccode: 'go %s %s %b' + ' x'.repeat(40) + ' %z',
      argids: ['ok-1', 'ok-1', '<script>'],
      argnames: ['a', 'a', 'x'.repeat(99)]
    });
    const args = argsOf(parts);
    expect(args.map((a) => a.kind)).toEqual(['s', 's', 'b']);
    expect(new Set(args.map((a) => a.name)).size).toBe(3);
    expect(args.every((a) => a.name.length <= 30 && /^[\w-]+$/.test(a.id))).toBe(true);
    expect(new Set(args.map((a) => a.id)).size).toBe(3);
    expect(parts.length).toBeLessThanOrEqual(20);
    expect(
      proccodeOf(
        cleanParts([
          { kind: 'l', text: ' 50% off ' },
          { kind: 'l', text: '  ' }
        ])
      )
    ).toBe('50 off');
    expect(partsFromState({ proccode: 42, argids: 'x', argnames: null })).toEqual([{ kind: 'l', text: '42' }]);
  });

  it('slim C blocks: forever and if/else keep their mouths on their own rows, if has no gear', () => {
    const ws = new Blockly.Workspace();
    try {
      const fe = Blockly.serialization.blocks.append({ type: 'ct_forever' }, ws);
      expect(fe.inputList.map((i) => i.name)).toEqual(['', 'DO']);
      const ie = Blockly.Xml.domToBlock(
        Blockly.utils.xml.textToDom('<block type="controls_if"><mutation else="1"></mutation></block>'),
        ws
      );
      expect(ie.inputList.map((i) => i.name)).toEqual(['IF0', 'DO0', 'ELSE_LABEL', 'ELSE']);
      expect(ie.getInput('ELSE_LABEL')?.fieldRow[0]?.getText()).toBe('else');
      expect(ie.getInput('DO0')?.fieldRow.length).toBe(0);
      const rep = Blockly.serialization.blocks.append({ type: 'controls_repeat_ext' }, ws);
      expect(rep.getInput('DO')?.fieldRow.length).toBe(0);
    } finally {
      ws.dispose();
    }
  });

  it('if / else runs', async () => {
    const ifElse = (cond: string) =>
      `<block type="controls_if"><mutation else="1"></mutation>${val('IF0', cond)}<statement name="DO0">${say(txt('yes'))}</statement><statement name="ELSE">${say(txt('no'))}</statement></block>`;
    await runAll(xml(hat('ev_start', ifElse(blk('logic_boolean', fld('BOOL', 'TRUE'))))));
    expect(last()).toBe('yes');
    stopAll();
    await runAll(xml(hat('ev_start', ifElse(blk('logic_boolean', fld('BOOL', 'FALSE'))))));
    expect(last()).toBe('no');
  });

  it('join joins text and numbers; the palette offers it instead of "create text with"', async () => {
    await runAll(xml(hat('ev_start', say(blk('op_join', val('A', txt('score: ')) + val('B', num(7)))))));
    expect(last()).toBe('score: 7');
    const op = CATS.find((c) => c.id === 'op');
    expect(op?.items).toContain('op_join');
    expect(op?.items.join(' ')).not.toContain('text_join');
  });

  it('operators: + - * /, > < = compare numbers as numbers, and/or/not, map and limit', async () => {
    const op = (type: string, a: string, b?: string) => blk(type, val('A', a) + (b === undefined ? '' : val('B', b)));
    const join = (...parts: string[]) => parts.reduce((acc, p) => blk('op_join', val('A', acc) + val('B', p)), txt(''));
    const map = blk(
      'op_map',
      val('V', num(512)) + val('A', num(0)) + val('B', num(1024)) + val('C', num(0)) + val('D', num(100))
    );
    const limit = blk('op_constrain', val('V', num(150)) + val('A', num(0)) + val('B', num(100)));
    await runAll(
      xml(
        hat(
          'ev_start',
          say(
            join(
              op('op_add', txt('2'), txt('3')),
              op('op_sub', txt(''), num(4)),
              op('op_mul', txt('6'), txt('7')),
              op('op_div', num(9), num(2)),
              op('op_gt', txt('10'), txt('9')),
              op('op_lt', txt('apple'), txt('Banana')),
              op('op_eq', txt('HELLO'), txt('hello')),
              op('op_and', op('op_gt', num(2), num(1)), op('op_lt', num(2), num(1))),
              op('op_or', op('op_gt', num(2), num(1)), op('op_lt', num(2), num(1))),
              blk('op_not', val('A', op('op_eq', num(1), num(2)))),
              map,
              limit
            )
          )
        )
      )
    );
    expect(last()).toBe('5-4424.5truetruetruefalsetruetrue50100');
  });

  it('broadcast and wait: continues after the receivers finish', async () => {
    const send = hat('ev_start', chain(blk('ct_sendwait', val('T', txt('go'))), say(getN)));
    const recv = hat(
      'ev_recv',
      chain(
        blk('ct_wait', val('S', num(0.05))),
        `<block type="variables_set"><field name="VAR" id="v1">n</field>${val('VALUE', num(5))}</block>`
      ),
      fld('M', 'go')
    );
    await runAll(xml(send, recv));
    expect(last()).toBe('5');
  });

  it('messages: broadcast with the message menu reaches "when I receive"', async () => {
    const menu = (m: string) => `<shadow type="ev_msgmenu"><field name="M">${m}</field></shadow>`;
    await runAll(
      xml(hat('ev_start', blk('ct_send', val('T', menu('jump')))), hat('ev_recv', say(txt('got it')), fld('M', 'jump')))
    );
    expect(last()).toBe('got it');
    expect(run.stats.msgs).toBe(1);
  });

  it('messages: the palette broadcast uses the message menu; the list ends with "New message…"', () => {
    expect(blockXml('ct_send')).toContain('<shadow type="ev_msgmenu">');
    expect(blockXml('ct_sendwait')).toContain('<shadow type="ev_msgmenu">');
    dynamicOptions.messages = () => ['zebra', 'apple'];
    expect(messageOpts().map((o) => o[1])).toEqual(['apple', 'zebra', NEW_MSG]);
    dynamicOptions.messages = () => [];
    expect(messageOpts()[0]?.[1]).toBe('message1');
  });

  it('messages: a name the list does not know is kept, never swapped for another one (regression)', () => {
    dynamicOptions.messages = () => [];
    const ws = new Blockly.Workspace();
    Blockly.Xml.domToWorkspace(
      Blockly.utils.xml.textToDom(xml(hat('ev_recv', say(txt('x')), fld('M', 'secret plan')))),
      ws
    );
    expect(ws.getTopBlocks(false)[0]?.getFieldValue('M')).toBe('secret plan');
    ws.dispose();
  });

  it('messages: choosing "New message…" asks for a name and selects it', () => {
    dynamicOptions.messages = () => ['hello'];
    const prompt = vi.spyOn(Blockly.dialog, 'prompt').mockImplementation((_m, _d, cb) => cb('  launch  '));
    const ws = new Blockly.Workspace();
    const b = ws.newBlock('ev_recv');
    b.setFieldValue(NEW_MSG, 'M');
    expect(prompt).toHaveBeenCalled();
    expect(b.getFieldValue('M')).toBe('launch');
    expect(newMessages.has('launch')).toBe(true);
    prompt.mockRestore();
    ws.dispose();
  });

  it('arithmetic accepts numbers as text (e.g. from a variable)', async () => {
    const setN = `<block type="variables_set"><field name="VAR" id="v1">n</field>${val('VALUE', txt('2'))}</block>`;
    const sum = `<block type="math_arithmetic">${fld('OP', 'ADD')}${val('A', getN)}${val('B', num(3))}</block>`;
    await runAll(xml(hat('ev_start', chain(setN, say(sum)))));
    expect(last(), js()).toBe('5');
  });

  it('generated code includes helper functions (random block)', async () => {
    await runAll(
      xml(hat('ev_start', say(`<block type="math_random_int">${val('FROM', num(7))}${val('TO', num(7))}</block>`)))
    );
    expect(last()).toBe('7');
    expect(host.error).not.toHaveBeenCalled();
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

  it('stop this script only stops that script; stop other scripts stops the rest', async () => {
    await runAll(
      xml(
        hat('ev_start', chain(say(txt('ya')), blk('ct_stop', fld('S', 'this')))),
        hat('ev_start', chain(blk('ct_wait', val('S', num(0.05))), say(txt('later'))))
      )
    );
    expect(lines).toEqual(['ya', 'later']);
    stopAll();
    lines = [];
    await runAll(
      xml(
        hat('ev_start', chain(blk('ct_waitms', val('MS', num(20))), blk('ct_stopother'), say(txt('only me')))),
        hat('ev_start', chain(blk('ct_wait', val('S', num(0.1))), say(txt('stopped'))))
      )
    );
    expect(lines).toEqual(['only me']);
  });

  it('Stop stops "forever"', async () => {
    await runAll(
      xml(hat('ev_start', `<block type="ct_forever"><statement name="DO">${say(txt('x'))}</statement></block>`)),
      100
    );
    stopAll();
    const n = lines.length;
    await new Promise((r) => setTimeout(r, 100));
    expect(n).toBeGreaterThan(0);
    expect(lines.length).toBe(n);
  });

  it('time: timer and milliseconds count up, reset timer starts again', async () => {
    await runAll(
      xml(
        hat(
          'ev_start',
          chain(
            blk('ct_waitms', val('MS', num(120))),
            say(blk('op_gt', val('A', blk('tm_ms')) + val('B', num(100)))),
            blk('tm_reset'),
            say(blk('tm_timer')),
            say(blk('op_gt', val('A', blk('tm_now', fld('P', 'year'))) + val('B', num(2000))))
          )
        )
      )
    );
    expect(lines).toEqual(['true', '0', 'true']);
  });

  it('resetting stats while scripts run does not break counting (regression)', async () => {
    start(compile(program(xml(hat('ev_start', chain(blk('ct_wait', val('S', num(0.05))), say(txt('hai'))))))).scripts);
    resetStats();
    await new Promise((r) => setTimeout(r, 200));
    expect(run.stats.printed).toBe(1);
  });

  it('blocks not attached to a hat block are counted as loose; an empty program has no scripts', () => {
    expect(compile(program(`<xml>${say(txt('x'))}</xml>`))).toMatchObject({ scripts: [], loose: 1 });
    expect(compile(null)).toMatchObject({ scripts: [], loose: 0 });
  });
});
