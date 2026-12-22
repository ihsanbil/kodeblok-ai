import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compile, run, setHost, start, stopAll, type RuntimeHost } from '../../src/runtime/engine';
import { mkSprite, mkStage, type Project } from '../../src/runtime/model';
import { rt } from '../../src/runtime/state';
import { CATS, dynamicOptions, messageOpts, NEW_MSG, newMessages, ROWS } from '../../src/blocks/catalog';
import { blockXml } from '../../src/editor/toolbox';
import * as Blockly from 'blockly/core';
import { argsOf, cleanParts, partsFromState, proccodeOf } from '../../src/blocks/myblocks';

/* Core blocks on par with Scratch (ROADMAP 0B.1): run through the real generator + engine. */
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
const say = (inner: string) => blk('lk_say', val('T', inner));
const getN = `<block type="variables_get"><field name="VAR" id="v1">n</field></block>`;

const host: RuntimeHost = {
  highlight: () => {},
  openAsk: () => () => {},
  led: () => {},
  note: () => {},
  caption: () => {},
  costumeChanged: () => {},
  backdropChanged: () => {},
  changed: () => {},
  error: vi.fn()
};
setHost(host);

function project(...xmls: string[]): Project {
  const p: Project = {
    backdrop: 'putih',
    bdHome: 'putih',
    ext: [],
    pristine: false,
    stage: mkStage(['putih', 'malam']),
    sprites: [],
    monitors: []
  };
  xmls.forEach((x, i) => p.sprites.push(mkSprite('S' + i, 'blip', i * 100, 0, { xml: x })));
  rt.proj = p;
  dynamicOptions.sprites = () => p.sprites.map((s) => [s.name, s.name]);
  dynamicOptions.backdrops = () => p.stage.bds.map((b) => [b, b]);
  return p;
}
const runAll = async (p: Project, ms = 300) => {
  const c = compile(p);
  start(c.scripts);
  await new Promise((r) => setTimeout(r, ms));
  return c;
};
const said = (p: Project, i = 0) => p.sprites[i]?.live.say;
const js = () => run.lastJs;

describe('core blocks (0B.1)', () => {
  beforeEach(() => {
    stopAll();
    vi.mocked(host.error).mockClear();
  });

  it('lists: add, insert, replace, delete, item, length, contains', async () => {
    const p = project(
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
    await runAll(p);
    expect(run.lists.daftar).toEqual(['mangga', 'salak']);
    expect(said(p), js()).toBe('mangga2true');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('an out-of-range item gives empty text, not an error', async () => {
    const p = project(xml(hat('ev_start', say(blk('ls_item', val('N', num(9)) + L)))));
    await runAll(p);
    expect(said(p)).toBe('');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('clones: creates a clone that runs "when I start as a clone", then disappears on Stop', async () => {
    const p = project(
      xml(
        hat('ev_start', chain(blk('ct_clone', fld('T', '_self_')), blk('ct_clone', fld('T', '_self_')))),
        hat('ev_clone', blk('mo_cx', val('N', num(10))))
      )
    );
    await runAll(p);
    expect(rt.clones).toHaveLength(2);
    expect(rt.clones.every((c) => c.live.x === 10 && c.cloneOf === p.sprites[0])).toBe(true);
    expect(p.sprites[0]?.live.x).toBe(0);
    stopAll();
    expect(rt.clones).toHaveLength(0);
    expect(host.error).not.toHaveBeenCalled();
  });

  it('a clone deletes itself', async () => {
    const p = project(xml(hat('ev_start', blk('ct_clone', fld('T', '_self_'))), hat('ev_clone', blk('ct_delclone'))));
    await runAll(p);
    expect(rt.clones).toHaveLength(0);
    expect(run.scripts.every((s) => !s.sp.cloneOf)).toBe(true);
  });

  it('My Blocks with parameters', async () => {
    const def = `<block type="procedures_defnoreturn" x="300" y="0"><mutation><arg name="kata"></arg></mutation><field name="NAME">sapa</field><statement name="STACK">${say(`<block type="variables_get"><field name="VAR">kata</field></block>`)}</statement></block>`;
    const call = `<block type="procedures_callnoreturn"><mutation name="sapa"><arg name="kata"></arg></mutation>${val('ARG0', txt('halo'))}</block>`;
    const p = project(`<xml><variables><variable>kata</variable></variables>${hat('ev_start', call)}${def}</xml>`);
    const c = await runAll(p);
    expect(c.loose).toBe(0);
    expect(said(p)).toBe('halo');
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
    const p = project(`<xml>${hat('ev_start', call)}${def}</xml>`);
    const c = await runAll(p);
    expect(c.loose).toBe(0);
    expect(said(p)).toBe('hi');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('Make a Block: "Run without screen refresh" is saved and never freezes the app', async () => {
    const m = (warp: string) => `<mutation proccode="spin" argids="[]" argnames="[]"${warp}></mutation>`;
    /* a block that never ends, run without screen refresh: the engine still lets other scripts run */
    const def = `<block type="my_define" x="300" y="0">${m(' warp="true"')}<next>${blk('ct_forever')}</next></block>`;
    const p = project(
      xml(hat('ev_start', `<block type="my_call">${m('')}</block>`), hat('ev_start', say(txt('still running'))), def)
    );
    await runAll(p, 900);
    expect(js()).toContain('api.warpIn()');
    expect(said(p)).toBe('still running');
    stopAll();
    /* saved in the project (XML and JSON) */
    const ws = new Blockly.Workspace();
    try {
      Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml(def)), ws);
      const d = ws.getBlocksByType('my_define', false)[0];
      if (!d) throw new Error('no define block');
      expect(Blockly.Xml.domToText(Blockly.Xml.blockToDom(d))).toContain('warp="true"');
      expect(Blockly.serialization.blocks.save(d)?.extraState).toMatchObject({ warp: true });
    } finally {
      ws.dispose();
    }
  });

  it('Turbo mode: a loop of moves does not wait for the screen after every move', async () => {
    const loop = (n: number) =>
      xml(
        hat(
          'ev_start',
          chain(
            `<block type="controls_repeat_ext">${val('TIMES', num(n))}<statement name="DO">${blk('mo_move', val('N', num(1)))}</statement></block>`,
            say(txt('done'))
          )
        )
      );
    try {
      run.turbo = false;
      const slow = project(loop(40));
      await runAll(slow, 200);
      /* normally every move waits for the next picture of the stage */
      expect(said(slow)).not.toBe('done');
      stopAll();
      run.turbo = true;
      const fast = project(loop(40));
      await runAll(fast, 200);
      expect(said(fast)).toBe('done');
      expect(fast.sprites[0]?.live.x).toBe(40);
    } finally {
      run.turbo = false;
      stopAll();
    }
  });

  it('Make a Block: a block whose define was deleted does nothing (no error)', async () => {
    const call = `<block type="my_call"><mutation proccode="gone %s" argids='["a1"]' argnames='["x"]'></mutation></block>`;
    const p = project(`<xml>${hat('ev_start', chain(call, say(txt('after'))))}</xml>`);
    await runAll(p);
    expect(said(p)).toBe('after');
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
    /* names are unique and short; ids are unique and safe */
    expect(new Set(args.map((a) => a.name)).size).toBe(3);
    expect(args.every((a) => a.name.length <= 30 && /^[\w-]+$/.test(a.id))).toBe(true);
    expect(new Set(args.map((a) => a.id)).size).toBe(3);
    expect(parts.length).toBeLessThanOrEqual(20);
    /* labels keep no "%" (it would change the block's shape) and empty ones are dropped */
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

  it('slim C blocks: forever and if/else keep their mouths on their own rows, if has no gear (Blockly mutator)', () => {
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
      expect(ie.getInput('DO0')?.fieldRow.length).toBe(0); // no "then" word beside the mouth
      const rep = Blockly.serialization.blocks.append({ type: 'controls_repeat_ext' }, ws);
      expect(rep.getInput('DO')?.fieldRow.length).toBe(0); // no "do" word beside the mouth
    } finally {
      ws.dispose();
    }
  });

  it('if / else still runs with the slim shape', async () => {
    const ifElse = (cond: string) =>
      `<block type="controls_if"><mutation else="1"></mutation>${val('IF0', cond)}<statement name="DO0">${say(txt('yes'))}</statement><statement name="ELSE">${say(txt('no'))}</statement></block>`;
    const p = project(xml(hat('ev_start', ifElse(blk('logic_boolean', fld('BOOL', 'TRUE'))))));
    await runAll(p);
    expect(said(p)).toBe('yes');
    stopAll();
    const q = project(xml(hat('ev_start', ifElse(blk('logic_boolean', fld('BOOL', 'FALSE'))))));
    await runAll(q);
    expect(said(q)).toBe('no');
  });

  it('join: a simple two-slot block (no gear) joins text and numbers', async () => {
    const p = project(xml(hat('ev_start', say(blk('op_join', val('A', txt('score: ')) + val('B', num(7)))))));
    await runAll(p);
    expect(said(p)).toBe('score: 7');
    const ws = new Blockly.Workspace();
    try {
      const b = Blockly.serialization.blocks.append({ type: 'op_join' }, ws);
      expect(b.inputList.map((i) => i.name)).toEqual(['A', 'B']);
      expect(b.getInputsInline()).toBe(true);
    } finally {
      ws.dispose();
    }
  });

  it('the palette offers "join" instead of Blockly\'s "create text with"', () => {
    const op = CATS.find((c) => c.id === 'op');
    expect(op?.items).toContain('op_join');
    expect(op?.items.join(' ')).not.toContain('text_join');
  });

  it('operators with white slots: + - * /, > < = compare numbers as numbers, and/or/not', async () => {
    const op = (type: string, a: string, b?: string) => blk(type, val('A', a) + (b === undefined ? '' : val('B', b)));
    const join = (...parts: string[]) => parts.reduce((acc, p) => blk('op_join', val('A', acc) + val('B', p)), txt(''));
    const p = project(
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
              blk('op_not', val('A', op('op_eq', num(1), num(2))))
            )
          )
        )
      )
    );
    await runAll(p);
    expect(said(p)).toBe('5-4424.5truetruetruefalsetruetrue');
  });

  it('a text slot has no quote marks: just the white bubble with its text', () => {
    const ws = new Blockly.Workspace();
    try {
      const b = Blockly.serialization.blocks.append({ type: 'text', fields: { TEXT: 'hi' } }, ws);
      expect(b.inputList.flatMap((i) => i.fieldRow).map((f) => f.name)).toEqual(['TEXT']);
    } finally {
      ws.dispose();
    }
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
    const p = project(xml(send), xml(recv));
    await runAll(p);
    expect(said(p)).toBe('5');
  });

  it('messages: broadcast with the message menu reaches "when I receive"', async () => {
    const menu = (m: string) => `<shadow type="ev_msgmenu"><field name="M">${m}</field></shadow>`;
    const send = hat('ev_start', blk('ct_send', val('T', menu('jump'))));
    const recv = hat('ev_recv', say(txt('got it')), fld('M', 'jump'));
    const p = project(xml(send), xml(recv));
    await runAll(p);
    expect(said(p, 1)).toBe('got it');
  });

  it('messages: the palette broadcast uses the message menu; the list ends with "New message…"', () => {
    expect(blockXml('ct_send')).toContain('<shadow type="ev_msgmenu">');
    expect(blockXml('ct_sendwait')).toContain('<shadow type="ev_msgmenu">');
    dynamicOptions.messages = () => ['zebra', 'apple'];
    const opts = messageOpts();
    expect(opts.map((o) => o[1])).toEqual(['apple', 'zebra', NEW_MSG]);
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
    const b = ws.getTopBlocks(false)[0];
    expect(b?.getFieldValue('M')).toBe('secret plan');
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
    const p = project(xml(hat('ev_start', chain(setN, say(sum)))));
    await runAll(p);
    expect(said(p), js()).toBe('5');
  });

  it('every reporter & boolean block fits into an input (regression: list item had no output)', () => {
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

  it('stop this script only stops that script', async () => {
    const p = project(
      xml(
        hat('ev_start', chain(say(txt('ya')), blk('ct_stop', fld('S', 'this')))),
        hat('ev_start', chain(blk('ct_wait', val('S', num(0.05))), blk('mo_cx', val('N', num(7)))))
      )
    );
    await runAll(p);
    expect(said(p)).toBe('ya');
    expect(p.sprites[0]?.live.x, js()).toBe(7);
    expect(host.error).not.toHaveBeenCalled();
  });

  it('effects, layers, rotation style, operators and sensing', async () => {
    const p = project(
      xml(
        hat(
          'ev_start',
          chain(
            blk('lk_effect', fld('E', 'ghost') + val('N', num(150))),
            blk('lk_ceffect', fld('E', 'color') + val('N', num(25))),
            blk('lk_front', fld('P', 'back')),
            blk('mo_rotstyle', fld('R', 'lr')),
            blk('mo_towards', fld('T', 'S1')),
            say(
              `<block type="text_join"><mutation items="5"></mutation>${val('ADD0', blk('op_letter', val('N', num(2)) + val('T', txt('kode'))))}${val('ADD1', blk('op_len', val('T', txt('kode'))))}${val('ADD2', blk('op_mathop', fld('F', 'sqrt') + val('N', num(16))))}${val('ADD3', blk('sn_dist', fld('T', 'S1')))}${val('ADD4', blk('sn_of', fld('P', 'x') + fld('T', 'S1')))}</block>`
            )
          )
        )
      ),
      xml()
    );
    await runAll(p);
    const l = p.sprites[0]?.live;
    expect(l?.ghost).toBe(100);
    expect(l?.color).toBe(25);
    expect(l?.rot).toBe('lr');
    expect(l?.dir).toBe(90);
    expect(l?.z).toBeLessThan(p.sprites[1]?.live.z ?? 0);
    expect(said(p)).toBe('o44100100');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('when backdrop switches', async () => {
    const p = project(
      xml(
        hat('ev_start', blk('lk_backdrop', fld('B', 'malam'))),
        hat('ev_bdswitch', say(txt('gelap')), fld('B', 'malam'))
      )
    );
    await runAll(p);
    expect(said(p)).toBe('gelap');
  });
});
