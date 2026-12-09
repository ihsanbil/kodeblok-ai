import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compile, run, setHost, start, stopAll, type RuntimeHost } from '../../src/runtime/engine';
import { mkSprite, mkStage, type Project } from '../../src/runtime/model';
import { rt } from '../../src/runtime/state';
import { dynamicOptions, ROWS } from '../../src/blocks/catalog';
import * as Blockly from 'blockly/core';

/* Blok inti setara Scratch (ROADMAP 0B.1): dijalankan lewat generator + mesin sungguhan. */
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
    sprites: []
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

describe('blok inti (0B.1)', () => {
  beforeEach(() => {
    stopAll();
    vi.mocked(host.error).mockClear();
  });

  it('daftar: tambah, sisip, ganti, hapus, item, panjang, berisi', async () => {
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

  it('item di luar jangkauan memberi teks kosong, bukan error', async () => {
    const p = project(xml(hat('ev_start', say(blk('ls_item', val('N', num(9)) + L)))));
    await runAll(p);
    expect(said(p)).toBe('');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('klon: membuat klon yang menjalankan "saat mulai sebagai klon", lalu hilang saat Berhenti', async () => {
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

  it('klon menghapus dirinya sendiri', async () => {
    const p = project(xml(hat('ev_start', blk('ct_clone', fld('T', '_self_'))), hat('ev_clone', blk('ct_delclone'))));
    await runAll(p);
    expect(rt.clones).toHaveLength(0);
    expect(run.scripts.every((s) => !s.sp.cloneOf)).toBe(true);
  });

  it('Blok Buatanku dengan parameter', async () => {
    const def = `<block type="procedures_defnoreturn" x="300" y="0"><mutation><arg name="kata"></arg></mutation><field name="NAME">sapa</field><statement name="STACK">${say(`<block type="variables_get"><field name="VAR">kata</field></block>`)}</statement></block>`;
    const call = `<block type="procedures_callnoreturn"><mutation name="sapa"><arg name="kata"></arg></mutation>${val('ARG0', txt('halo'))}</block>`;
    const p = project(`<xml><variables><variable>kata</variable></variables>${hat('ev_start', call)}${def}</xml>`);
    const c = await runAll(p);
    expect(c.loose).toBe(0);
    expect(said(p)).toBe('halo');
    expect(host.error).not.toHaveBeenCalled();
  });

  it('kirim pesan dan tunggu: lanjut setelah penerima selesai', async () => {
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

  it('aritmetika menerima angka dalam bentuk teks (mis. dari variabel)', async () => {
    const setN = `<block type="variables_set"><field name="VAR" id="v1">n</field>${val('VALUE', txt('2'))}</block>`;
    const sum = `<block type="math_arithmetic">${fld('OP', 'ADD')}${val('A', getN)}${val('B', num(3))}</block>`;
    const p = project(xml(hat('ev_start', chain(setN, say(sum)))));
    await runAll(p);
    expect(said(p), js()).toBe('5');
  });

  it('setiap blok pelapor & pertanyaan bisa dipasang ke lubang (regresi: item daftar tanpa keluaran)', () => {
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

  it('hentikan skrip ini hanya menghentikan skrip itu', async () => {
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

  it('efek, lapisan, gaya putar, operator, dan sensor', async () => {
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

  it('saat latar berganti', async () => {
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
