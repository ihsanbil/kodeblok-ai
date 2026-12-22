/* The core blocks have the names, order and behaviour students know from Scratch 3 (owner's request 2026-12-22,
   ADR-0017). Run through the real generator and engine. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compile, run, setHost, start, stopAll, type RuntimeHost } from '../../src/runtime/engine';
import { mkSprite, mkStage, type Project } from '../../src/runtime/model';
import { rt } from '../../src/runtime/state';
import { CATS, dynamicOptions, ROW_BY_TYPE, SAME_AS } from '../../src/blocks/catalog';
import { t, useLang } from '../../src/i18n';
import * as Blockly from 'blockly/core';
import '../../src/blocks/register';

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
const setN = (inner: string) =>
  `<block type="variables_set"><field name="VAR" id="v1">n</field>${val('VALUE', inner)}</block>`;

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
    stage: mkStage(['putih', 'malam', 'pantai']),
    sprites: [],
    monitors: []
  };
  xmls.forEach((x, i) => p.sprites.push(mkSprite('S' + i, 'blip', i * 100, 0, { xml: x })));
  rt.proj = p;
  dynamicOptions.sprites = () => p.sprites.map((s) => [s.name, s.name]);
  dynamicOptions.backdrops = () => p.stage.bds.map((b) => [b, b]);
  return p;
}
const runAll = async (p: Project, ms = 250) => {
  const c = compile(p);
  start(c.scripts);
  await new Promise((r) => setTimeout(r, ms));
  return c;
};

describe('blocks as in Scratch 3', () => {
  beforeEach(() => {
    stopAll();
    vi.mocked(host.error).mockClear();
  });

  it('every category has the blocks in the familiar order', () => {
    const items = (id: string) => CATS.find((c) => c.id === id)?.items.map((x) => /type="(\w+)"/.exec(x)?.[1] ?? x);
    expect(items('mo')).toEqual([
      'mo_move',
      'mo_turn_r',
      'mo_turn_l',
      'mo_gotot',
      'mo_goto',
      'mo_glidet',
      'mo_glide',
      'mo_point',
      'mo_towards',
      'mo_cx',
      'mo_sx',
      'mo_cy',
      'mo_sy',
      'mo_edge',
      'mo_rotstyle',
      'mo_x',
      'mo_y',
      'mo_dir'
    ]);
    expect(items('ct')).toEqual([
      'ct_wait',
      'ct_repeat',
      'ct_forever',
      'ct_if',
      'ct_ifelse',
      'ct_waituntil',
      'ct_until',
      'ct_stop',
      'ev_clone',
      'ct_clone',
      'ct_delclone'
    ]);
    expect(items('sn')?.slice(0, 4)).toEqual(['sn_touch', 'sn_touchcol', 'sn_colcol', 'sn_dist']);
    expect(items('op')?.[4]).toBe('op_random');
    /* the older blocks are not offered any more */
    const all = CATS.flatMap((c) => [...c.items, ...(c.stageItems ?? [])]).join(' ');
    for (const old of Object.keys(SAME_AS)) expect(all).not.toMatch(new RegExp(`(^|[ "])${old}([ "]|$)`));
  });

  it('the blocks say what students know, in English and Indonesian', () => {
    expect(ROW_BY_TYPE['op_random']?.[1]).toBe('pick random %1 to %2');
    expect(ROW_BY_TYPE['sn_touchcol']?.[1]).toBe('touching color %1?');
    useLang('id');
    try {
      expect(t('pick random %1 to %2')).toBe('pilih acak dari %1 hingga %2');
      expect(t('touching color %1?')).toBe('menyentuh warna %1?');
      expect(t('Sensing')).toBe('Sensor');
      expect(t('repeat %1')).toBe('ulangi %1 kali');
    } finally {
      useLang('en');
    }
  });

  it('pick random gives whole numbers for whole numbers, mod and round work like the familiar blocks', async () => {
    const r = (a: string, b: string) => blk('op_random', val('A', num(a)) + val('B', num(b)));
    const p = project(
      xml(
        hat(
          'ev_start',
          chain(
            blk('ls_add', val('T', r('1', '6')) + L),
            blk('ls_add', val('T', r('1', '1.5')) + L),
            blk('ls_add', val('T', blk('op_mod', val('A', num(-7)) + val('B', num(3)))) + L),
            blk('ls_add', val('T', blk('op_round', val('A', num(2.5)))) + L),
            blk('ls_add', val('T', blk('op_mathop', fld('F', 'asin') + val('N', num(1)))) + L)
          )
        )
      )
    );
    await runAll(p, 120);
    const [a, b, m, rd, as] = run.lists['daftar'] ?? [];
    expect(Number.isInteger(a) && Number(a) >= 1 && Number(a) <= 6).toBe(true);
    expect(Number(b) >= 1 && Number(b) <= 1.5).toBe(true);
    expect(m).toBe(2);
    expect(rd).toBe(3);
    expect(as).toBe(90);
  });

  it('repeat, if/else, repeat until and stop other scripts run', async () => {
    const p = project(
      xml(
        hat(
          'ev_start',
          chain(
            setN(num(0)),
            `<block type="ct_repeat">${val('TIMES', num(3))}<statement name="DO"><block type="math_change"><field name="VAR" id="v1">n</field>${val('DELTA', num(1))}</block></statement></block>`,
            `<block type="ct_ifelse">${val('C', blk('op_gt', val('A', `<block type="variables_get"><field name="VAR" id="v1">n</field></block>`) + val('B', num(2))))}<statement name="DO">${blk('ls_add', val('T', txt('besar')) + L)}</statement><statement name="ELSE">${blk('ls_add', val('T', txt('kecil')) + L)}</statement></block>`,
            `<block type="ct_until">${val('C', blk('op_gt', val('A', blk('ls_len', L)) + val('B', num(3))))}<statement name="DO">${blk('ls_add', val('T', txt('x')) + L)}</statement></block>`
          )
        )
      )
    );
    await runAll(p, 300);
    expect(run.V['n']).toBe(3);
    expect(run.lists['daftar']).toEqual(['besar', 'x', 'x', 'x']);
    expect(host.error).not.toHaveBeenCalled();
  });

  it('"stop other scripts in sprite" lets blocks go under it', () => {
    const ws = new Blockly.Workspace();
    try {
      Blockly.Xml.domToWorkspace(
        Blockly.utils.xml.textToDom(xml(hat('ev_start', chain(blk('ct_stop', fld('S', 'other')), blk('mo_move'))))),
        ws
      );
      const stop = ws.getAllBlocks(false).find((b) => b.type === 'ct_stop');
      expect(stop?.nextConnection).toBeTruthy();
      expect(stop?.getNextBlock()?.type).toBe('mo_move');
      stop?.setFieldValue('all', 'S');
      expect(stop?.nextConnection).toBeFalsy();
    } finally {
      ws.dispose();
    }
  });

  it('[backdrop # / x position] of [Stage / sprite]', async () => {
    const of = (prop: string, target: string) => blk('sn_of', fld('P', prop) + fld('T', target));
    const p = project(
      xml(
        hat(
          'ev_start',
          chain(
            blk('lk_backdrop', fld('B', '_next_')),
            blk('ls_add', val('T', of('backdrop', '_stage_')) + L),
            blk('ls_add', val('T', of('backdropname', '_stage_')) + L),
            blk('ls_add', val('T', of('x', 'S1')) + L),
            blk('lk_backdrop', fld('B', '_prev_')),
            blk('ls_add', val('T', of('backdrop', '_stage_')) + L)
          )
        )
      ),
      ''
    );
    await runAll(p, 150);
    expect(run.lists['daftar']?.[0]).toBe(2);
    expect(run.lists['daftar']?.[2]).toBe(100);
    expect(run.lists['daftar']?.[3]).toBe(1);
  });

  it('a list reporter joins its items, sound and pen settings change', async () => {
    const p = project(
      xml(
        hat(
          'ev_start',
          chain(
            blk('ls_add', val('T', txt('a')) + L),
            blk('ls_add', val('T', txt('b')) + L),
            setN(blk('ls_get', L)),
            blk('sd_cvol', val('N', num(-30))),
            blk('sd_seffect', fld('E', 'pitch') + val('N', num(50))),
            blk('sd_ceffect', fld('E', 'pan') + val('N', num(-20))),
            blk('pn_sparam', fld('P', 'transparency') + val('N', num(40))),
            blk('pn_cparam', fld('P', 'color') + val('N', num(150))),
            blk('pn_csize', val('N', num(4))),
            blk('lk_ceffect', fld('E', 'whirl') + val('N', num(90))),
            blk('lk_effect', fld('E', 'mosaic') + val('N', num(30))),
            blk('sn_drag', fld('M', 'draggable'))
          )
        )
      )
    );
    await runAll(p, 150);
    const l = p.sprites[0]?.live;
    expect(run.V['n']).toBe('ab');
    expect(l?.vol).toBe(70);
    expect(l?.pitch).toBe(50);
    expect(l?.pan).toBe(-20);
    expect(l?.phsv?.[3]).toBe(40);
    expect(l?.ps).toBe(5);
    expect(l?.whirl).toBe(90);
    expect(l?.mosaic).toBe(30);
    expect(l?.drag).toBe(true);
  });

  it('when timer > (0.1) starts its script once the timer goes above', async () => {
    const p = project(
      xml(
        `<block type="ev_gt">${fld('W', 'timer')}${val('V', num(0.1))}<next>${blk('ls_add', val('T', txt('ja')) + L)}</next></block>`
      )
    );
    await runAll(p, 400);
    expect(run.lists['daftar']).toEqual(['ja']);
    stopAll();
  });
});
