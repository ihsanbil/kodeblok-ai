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
    const tune = byId('musik');
    const stats = { ...newStats(), tones: 3 };
    expect(isDone(tune, { stats, usesBlock: () => false })).toBe(false);
    expect(isDone(tune, { stats, usesBlock: (t) => t === 'mu_tone' })).toBe(true);
    expect(isDone(tune, { stats: newStats(), usesBlock: () => true })).toBe(false);
    const btn = byId('tombol');
    expect(isDone(btn, { stats: { ...newStats(), events: 1 }, usesBlock: (t) => t === 'mb_onbutton' })).toBe(true);
  });
  it('saved progress keeps only missions that exist', () => {
    expect(migrateDoneList([0, 99, 'musik', 'palsu'], MISSIONS)).toEqual(['tulis-nama', 'musik']);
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
