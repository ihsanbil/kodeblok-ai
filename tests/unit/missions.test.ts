import { describe, expect, it } from 'vitest';
import {
  MISSIONS,
  PACKS,
  isDone,
  migrateDoneList,
  newStats,
  packForBoard,
  packOf,
  parseMissionPack,
  stepDone,
  type Condition,
  type MissionPack,
  type MissionStep,
  type MissionContext
} from '../../src/content/missions';
import { ROW_BY_TYPE } from '../../src/blocks/catalog';
import { BOARDS } from '../../src/hardware/boards';
import { COMPONENT_CATALOG } from '../../src/components/catalog';
import { blockChip } from '../../src/ui/missions';
import { ID } from '../../src/i18n/id';
import { extById } from '../../src/extensions/registry';

const byId = (id: string) => {
  const m = MISSIONS.find((x) => x.id === id);
  if (!m) throw new Error('no such mission: ' + id);
  return m;
};
const ctx = (over: Partial<MissionContext> = {}): MissionContext => ({
  stats: newStats(),
  usesBlock: () => false,
  hasPart: () => false,
  ...over
});
const minimal = (extra: Record<string, unknown> = {}, mission: Record<string, unknown> = {}) => ({
  id: 'x',
  title: { en: 'X', id: 'X' },
  about: { en: 'x', id: 'x' },
  board: 'microbit',
  boards: ['microbit'],
  levels: [{ id: 'starter', title: { en: 'Starter', id: 'Starter' } }],
  missions: [
    {
      id: 'a',
      level: 'starter',
      icon: ['.....', '.....', '..#..', '.....', '.....'],
      title: { en: 'a', id: 'a' },
      goal: { en: 'a', id: 'a' },
      test: { en: 'a', id: 'a' },
      steps: [{ text: { en: 'a', id: 'a' }, check: [{ usesBlock: 'mb_showstr' }] }],
      ...mission
    }
  ],
  ...extra
});

describe('mission categories from data files', () => {
  it('six categories, never mixed: micro:bit, ESP32, Arduino Uno, IoT, ZOOM:BIT, EDU:BIT', () => {
    expect(PACKS.map((p) => p.id)).toEqual(['microbit', 'esp32', 'uno', 'iot', 'zoombit', 'edubit']);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(MISSIONS.length);
  });
  it('micro:bit follows the curriculum levels Starter → Expert', () => {
    const mb = PACKS[0] as MissionPack;
    expect(mb.levels.map((l) => l.id)).toEqual(['starter', 'beginner', 'intermediate', 'advance', 'expert']);
    expect(mb.missions.length).toBeGreaterThanOrEqual(40);
    for (const l of mb.levels) expect(mb.missions.filter((m) => m.level === l.id).length).toBeGreaterThan(0);
    /* missions come in level order, so "next" is always the easiest one left */
    const order = mb.missions.map((m) => mb.levels.findIndex((l) => l.id === m.level));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
  it('every mission is for real boards and the blocks it names exist', () => {
    const boardIds = BOARDS.map((b) => b.id);
    const parts = COMPONENT_CATALOG.map((c) => c.type as string);
    const named = (c: Condition) => ('usesBlock' in c ? [c.usesBlock] : 'anyBlock' in c ? c.anyBlock : []);
    for (const p of PACKS) {
      expect(p.boards.every((b) => boardIds.includes(b))).toBe(true);
      for (const m of p.missions) {
        for (const c of m.all) {
          for (const b of named(c)) expect(blockChip(b), `${m.id}: ${b}`).not.toBeNull();
          if ('part' in c) expect(parts, m.id).toContain(c.part);
        }
        /* every [block] in a step's text becomes a chip */
        for (const s of m.steps)
          for (const tx of [s.text.en, s.text.id])
            for (const [, b] of tx.matchAll(/\[([a-z_0-9]+)(?::[^\]]*)?\]/g))
              expect(blockChip(b ?? ''), `${m.id}: [${b}]`).not.toBeNull();
        /* the last step is about running it, so a mission is never done from blocks alone */
        expect(
          m.all.some((c) => 'stat' in c),
          m.id
        ).toBe(true);
      }
    }
  });
  it('block chips have Indonesian text', () => {
    const types = new Set(
      MISSIONS.flatMap((m) =>
        m.steps.flatMap((s) => [...s.text.en.matchAll(/\[([a-z_0-9]+)(?::[^\]]*)?\]/g)].map((x) => x[1] ?? ''))
      )
    );
    const own = ['on shake', 'compare', 'math', 'your block', 'if', 'on start', 'forever', 'show leds'];
    for (const k of own) expect(Object.hasOwn(ID, k), k).toBe(true);
    for (const b of types) {
      const row = ROW_BY_TYPE[b];
      if (row) expect(Object.hasOwn(ID, row[1]), b).toBe(true);
    }
  });
  it('kit categories add their kit blocks, and every kit block a mission names is in the blocks it adds', () => {
    const zb = PACKS.find((p) => p.id === 'zoombit') as MissionPack;
    const eb = PACKS.find((p) => p.id === 'edubit') as MissionPack;
    expect(zb.exts).toEqual(['zoombit']);
    expect(eb.exts).toEqual(['edubit']);
    expect(zb.levels.map((l) => l.id)).toEqual(['starter', 'beginner', 'intermediate', 'advance']);
    expect(zb.missions.length).toBeGreaterThanOrEqual(40);
    expect(eb.missions.length).toBeGreaterThanOrEqual(25);
    for (const p of [zb, eb]) {
      expect(p.boards).toEqual(['microbit']);
      const order = p.missions.map((m) => p.levels.findIndex((l) => l.id === m.level));
      expect(order).toEqual([...order].sort((a, b) => a - b));
    }
    for (const m of MISSIONS) {
      const texts = m.steps.flatMap((s) => [s.text.en, s.text.id]).join(' ');
      const named = new Set([
        ...m.all.flatMap((c) => ('usesBlock' in c ? [c.usesBlock] : 'anyBlock' in c ? c.anyBlock : [])),
        ...[...texts.matchAll(/\[([a-z_0-9]+)/g)].map((x) => x[1] ?? '')
      ]);
      for (const b of named) {
        const kit = /^x_([a-z0-9]+)_/.exec(b)?.[1];
        if (kit) expect(m.exts, `${m.id}: ${b}`).toContain(kit);
      }
      expect(
        m.exts.every((e) => extById(e)?.boards.includes(packOf(m).board)),
        m.id
      ).toBe(true);
    }
    /* a kit mission may bring a second kit: the gate on the REKA:BIT servo */
    expect(byId('zb-auto-door').exts).toEqual(['zoombit', 'rekabit']);
    expect(byId('mb-intro').exts).toEqual([]);
  });
  it('a kit block becomes a chip in the kit colour', () => {
    expect(blockChip('x_zoombit_move', ['forward', '128'])?.text).toBe('move forward at speed 128');
    expect(blockChip('x_edubit_led', ['red', 'on'])?.text).toBe('set LED red to on');
    expect(blockChip('x_zoombit_move')?.color).toBe(extById('zoombit')?.color);
    expect(blockChip('x_nokit_move')).toBeNull();
  });
  it('a chip can fill the gaps of its block', () => {
    expect(blockChip('mb_onbutton', ['A'])?.text).toBe('on button A pressed');
    expect(blockChip('mt_random', ['1', '6'])?.text).toBe('pick random 1 to 6');
    expect(blockChip('mb_onbutton')?.text).toBe('on button … pressed');
  });
  it('conditions and steps are evaluated', () => {
    const tune = byId('mb-make-sound');
    expect(isDone(tune, ctx({ stats: { ...newStats(), tones: 4 } }))).toBe(false);
    expect(isDone(tune, ctx({ stats: { ...newStats(), tones: 4 }, usesBlock: () => true }))).toBe(true);
    expect(isDone(tune, ctx({ usesBlock: () => true }))).toBe(false);
    const led = byId('e32-led-pin');
    expect(stepDone(led.steps[0] as MissionStep, ctx())).toBe(false);
    expect(stepDone(led.steps[0] as MissionStep, ctx({ hasPart: (p) => p === 'led' }))).toBe(true);
    const timer = byId('mb-touch-timer');
    const any = timer.steps[0] as MissionStep;
    expect(stepDone(any, ctx({ usesBlock: (b) => b === 'mb_onlogo' || b === 'lp_while' }))).toBe(true);
  });
  it('each board finds its own category', () => {
    expect(packForBoard('microbit')?.id).toBe('microbit');
    expect(packForBoard('esp32')?.id).toBe('esp32');
    expect(packForBoard('nano')?.id).toBe('uno');
    expect(packForBoard('esp8266')?.id).toBe('iot');
    expect(packForBoard('pico')).toBeUndefined();
    /* a micro:bit project with a kit's blocks belongs to the kit's category */
    expect(packForBoard('microbit', ['zoombit'])?.id).toBe('zoombit');
    expect(packForBoard('microbit', ['edubit', 'servo'])?.id).toBe('edubit');
    expect(packForBoard('esp32', ['zoombit'])?.id).toBe('esp32');
  });
  it('saved progress keeps missions that exist and moves the old ones over', () => {
    expect(migrateDoneList([0, 99, 'musik', 'palsu', 'mb-dice'], MISSIONS)).toEqual([
      'mb-name-badge',
      'mb-make-sound',
      'mb-dice'
    ]);
    expect(migrateDoneList('rusak', MISSIONS)).toEqual([]);
  });
  it('broken mission files are refused (no code from mission files)', () => {
    expect(() => parseMissionPack(minimal())).not.toThrow();
    expect(() =>
      parseMissionPack(minimal({}, { steps: [{ text: { en: 'a', id: 'a' }, check: [{ eval: 'alert(1)' }] }] }))
    ).toThrow();
    expect(() => parseMissionPack(minimal({}, { title: { en: 'only English' } }))).toThrow();
    expect(() => parseMissionPack(minimal({}, { level: 'nope' }))).toThrow();
    expect(() => parseMissionPack(minimal({}, { icon: ['#####'] }))).toThrow();
    expect(() => parseMissionPack(minimal({}, { boards: ['esp32'] }))).toThrow();
    expect(() => parseMissionPack(minimal({ board: 'uno' }))).toThrow();
    expect(() => parseMissionPack(minimal({ exts: ['Bad Name'] }))).toThrow();
    expect(() => parseMissionPack(minimal({}, { exts: 'zoombit' }))).toThrow();
    expect(parseMissionPack(minimal({ exts: ['zoombit'] }, { exts: ['rekabit'] })).missions[0]?.exts).toEqual([
      'zoombit',
      'rekabit'
    ]);
  });
});
