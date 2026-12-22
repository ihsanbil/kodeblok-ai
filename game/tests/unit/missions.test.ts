import { describe, expect, it } from 'vitest';
import { MISSIONS, isDone, migrateDoneList, newStats, parseMissionPack } from '../../src/content/missions';

const byId = (id: string) => {
  const m = MISSIONS.find((x) => x.id === id);
  if (!m) throw new Error('no such mission: ' + id);
  return m;
};

describe('missions from data files', () => {
  it('basics pack is valid: 7 missions with unique IDs', () => {
    expect(MISSIONS).toHaveLength(7);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(7);
  });
  it('conditions are evaluated', () => {
    const persegi = byId('persegi');
    const stats = { ...newStats(), lines: 4 };
    expect(isDone(persegi, { stats, usesBlock: () => false, spriteCount: 1 })).toBe(false);
    expect(isDone(persegi, { stats, usesBlock: (t) => t === 'controls_repeat_ext', spriteCount: 1 })).toBe(true);
    const tim = byId('kerja-tim');
    expect(isDone(tim, { stats: { ...newStats(), team: 1 }, usesBlock: () => false, spriteCount: 1 })).toBe(false);
  });
  it('old progress (index numbers) is migrated to IDs', () => {
    expect(migrateDoneList([0, 2, 4, 6, 99, 'pemain-game', 'palsu'], MISSIONS)).toEqual([
      'halo-dunia',
      'persegi',
      'musisi-cilik',
      'pemain-game'
    ]);
    expect(migrateDoneList('rusak', MISSIONS)).toEqual([]);
  });
  it('unknown conditions are refused (no code from mission files)', () => {
    expect(() =>
      parseMissionPack({ missions: [{ id: 'a', title: 'a', desc: 'a', all: [{ eval: 'alert(1)' }] }] })
    ).toThrow();
  });
});
