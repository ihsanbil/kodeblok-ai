import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compile, resetStats, run, setHost, start, stopAll, type RuntimeHost } from '../../src/runtime/engine';
import { mkSprite, mkStage, type Project } from '../../src/runtime/model';
import { rt } from '../../src/runtime/state';
import { EXAMPLES } from '../../src/content/examples';

const num = (v: number) => `<block type="math_number"><field name="NUM">${v}</field></block>`;
const txt = (v: string) => `<block type="text"><field name="TEXT">${v}</field></block>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const blk = (t: string, inner = '') => `<block type="${t}">${inner}</block>`;
const chain = (...a: string[]) =>
  a.reduceRight((acc, b) => (acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b), '');
const onFlag = (body: string) => `<xml><block type="ev_start" x="0" y="0"><next>${body}</next></block></xml>`;
const onMsg = (m: string, body: string) =>
  `<xml><block type="ev_recv" x="0" y="0"><field name="M">${m}</field><next>${body}</next></block></xml>`;

let answers: string[] = [];
const host: RuntimeHost = {
  highlight: () => {},
  openAsk: (onOk) => {
    const a = answers.shift();
    if (a !== undefined) setTimeout(() => onOk(a), 5);
    return () => {};
  },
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
    stage: mkStage(['putih']),
    sprites: []
  };
  xmls.forEach((xml, i) => p.sprites.push(mkSprite('S' + i, 'blip', 0, 0, { xml })));
  rt.proj = p;
  return p;
}
const runAll = async (p: Project, ms = 400) => {
  start(compile(p).scripts);
  await new Promise((r) => setTimeout(r, ms));
};

describe('runtime', () => {
  beforeEach(() => {
    stopAll();
    answers = [];
    vi.mocked(host.error).mockClear();
  });

  it('square example: 4 lines, back to the start', async () => {
    const ex = EXAMPLES.square?.() as { sprites: { xml: string }[] };
    const p = project(ex.sprites[0]?.xml ?? '');
    await runAll(p, 600);
    expect(run.stats.lines).toBe(4);
    expect(p.sprites[0]?.live.x).toBeCloseTo(0);
    expect(host.error).not.toHaveBeenCalled();
  });

  it('generated code uses helper functions (random block) and variables shared between sprites', async () => {
    const setVar = `<xml><variables><variable id="v1">poin</variable></variables><block type="ev_start"><next><block type="variables_set"><field name="VAR" id="v1">poin</field>${val('VALUE', `<block type="math_random_int">${val('FROM', num(7))}${val('TO', num(7))}</block>`)}<next>${blk('ct_send', val('T', txt('lihat')))}</next></block></next></block></xml>`;
    const readVar = onMsg(
      'lihat',
      blk('sc_set', val('N', '<block type="variables_get"><field name="VAR" id="v9">poin</field></block>'))
    );
    const p = project(setVar, readVar);
    await runAll(p);
    expect(rt.score).toBe(7);
    expect(run.stats.team).toBe(1);
    expect(host.error).not.toHaveBeenCalled();
  });

  it('questions from two sprites are queued, not cancelling each other', async () => {
    answers = ['satu', 'dua'];
    const ask = (q: string) =>
      onFlag(chain(blk('sn_ask', val('T', txt(q))), blk('lk_say', val('T', blk('sn_answer')))));
    const p = project(ask('a?'), ask('b?'));
    await runAll(p, 300);
    expect(p.sprites.map((s) => s.live.say)).toEqual(['satu', 'dua']);
  });

  it('Stop stops "forever"', async () => {
    const p = project(
      onFlag(`<block type="ct_forever"><statement name="DO">${blk('mo_cx', val('N', num(1)))}</statement></block>`)
    );
    await runAll(p, 100);
    stopAll();
    const x = p.sprites[0]?.live.x ?? 0;
    await new Promise((r) => setTimeout(r, 100));
    expect(x).toBeGreaterThan(0);
    expect(p.sprites[0]?.live.x).toBe(x);
  });

  it('resetting stats while scripts run does not break counting (regression)', async () => {
    const p = project(onFlag(chain(blk('ct_wait', val('S', num(0.05))), blk('lk_say', val('T', txt('hai'))))));
    start(compile(p).scripts);
    resetStats();
    await new Promise((r) => setTimeout(r, 200));
    expect(run.stats.said).toBe(1);
  });

  it('blocks not attached to a hat block are counted as loose', () => {
    const p = project(`<xml>${blk('lk_say', val('T', txt('x')))}</xml>`);
    expect(compile(p)).toMatchObject({ scripts: [], loose: 1 });
  });
});

describe('stage sharpness', () => {
  it('holds as many canvas pixels as the stage shows on screen, in quarter steps between 1 and 4', async () => {
    const { stageScale } = await import('../../src/runtime/stage');
    expect(stageScale(480, 1)).toBe(1);
    expect(stageScale(300, 1)).toBe(1); /* never fewer than 480x360 */
    expect(stageScale(400, 2)).toBe(1.75);
    expect(stageScale(1000, 1)).toBe(2.25);
    expect(stageScale(1360, 1.6)).toBe(4);
    expect(stageScale(0, 0)).toBe(1); /* not laid out yet */
  });
});
