import { describe, expect, it } from 'vitest';
import { MISSIONS, isDone, migrateDoneList, newStats, parseMissionPack } from '../../src/content/missions';

const byId = (id: string) => {
  const m = MISSIONS.find((x) => x.id === id);
  if (!m) throw new Error('no such mission: ' + id);
  return m;
};

describe('missions from data files', () => {
  it('basics pack is valid: 8 missions with unique IDs', () => {
    expect(MISSIONS).toHaveLength(8);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(8);
  });
  it('conditions are evaluated', () => {
    const count = byId('hitung');
    const stats = { ...newStats(), printed: 10 };
    expect(isDone(count, { stats, usesBlock: () => false })).toBe(false);
    expect(isDone(count, { stats, usesBlock: (t) => t === 'controls_repeat_ext' })).toBe(true);
    expect(isDone(count, { stats: newStats(), usesBlock: () => true })).toBe(false);
    const msg = byId('pesan');
    expect(isDone(msg, { stats: { ...newStats(), msgs: 1 }, usesBlock: (t) => t === 'ev_recv' })).toBe(true);
  });
  it('saved progress keeps only missions that exist', () => {
    expect(migrateDoneList([0, 99, 'pesan', 'palsu'], MISSIONS)).toEqual(['cetak-halo', 'pesan']);
    expect(migrateDoneList('rusak', MISSIONS)).toEqual([]);
  });
  it('unknown conditions are refused (no code from mission files)', () => {
    expect(() =>
      parseMissionPack({ missions: [{ id: 'a', title: 'a', desc: 'a', all: [{ eval: 'alert(1)' }] }] })
    ).toThrow();
    expect(() =>
      parseMissionPack({ missions: [{ id: 'a', title: 'a', desc: 'a', all: [{ spritesMin: 2 }] }] })
    ).toThrow();
  });
});
