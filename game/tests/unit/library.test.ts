/* Library pictures from Kenney's CC0 packs: every entry has its file, files stay small, the license is shipped. */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { LIB_BACKDROPS, LIB_SPRITES } from '../../src/assets/library';
import { SPRITE_BY_ID, SPRITES, spriteName, spriteUri } from '../../src/assets/sprites';
import { BACKDROPS, BD_BY_ID, bdName, isBackdrop } from '../../src/assets/backdrops';
import { useLang } from '../../src/i18n';

const pngSize = (f: string) => {
  const b = readFileSync(f);
  expect(b.subarray(1, 4).toString()).toBe('PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

describe('Kenney library pictures', () => {
  it('every sprite has a square 160x160 PNG of at most 40 KB', () => {
    expect(LIB_SPRITES.length).toBeGreaterThan(80);
    for (const s of LIB_SPRITES) {
      const f = `public/game/library/sprites/${s.id}.png`;
      expect(existsSync(f), f).toBe(true);
      expect(pngSize(f)).toEqual([160, 160]);
      expect(statSync(f).size, f).toBeLessThan(40_000);
      expect(SPRITE_BY_ID[s.id]?.src).toBe('/library/sprites/' + s.id + '.png');
    }
  });
  it('every backdrop has a 960x720 PNG of at most 200 KB and is a known backdrop', () => {
    for (const b of LIB_BACKDROPS) {
      const f = `public/game/library/backdrops/${b.id}.png`;
      expect(pngSize(f), f).toEqual([960, 720]);
      expect(statSync(f).size, f).toBeLessThan(200_000);
      expect(isBackdrop(b.id)).toBe(true);
      expect(BD_BY_ID[b.id]?.src).toBe('/library/backdrops/' + b.id + '.png');
    }
  });
  it('characters come with their extra costumes, which are not offered as new sprites', () => {
    const robot = SPRITE_BY_ID.k_robot_idle;
    expect(robot?.more?.length).toBe(7);
    for (const id of robot?.more ?? []) expect(SPRITE_BY_ID[id]?.extra).toBe(true);
    expect(SPRITES.filter((s) => !s.extra).some((s) => s.id === 'k_robot_walk0')).toBe(false);
    expect(spriteUri('k_bear')).toBe('/library/sprites/k_bear.png');
  });
  it('no two sprites or backdrops in a library share a name, in English or Indonesian', () => {
    for (const lang of ['en', 'id'] as const) {
      useLang(lang);
      const names = SPRITES.filter((s) => !s.extra).map((s) => spriteName(s.id).toLowerCase());
      expect(
        names.filter((n, i) => names.indexOf(n) !== i),
        lang
      ).toEqual([]);
      const bds = BACKDROPS.map((b) => bdName(b.id).toLowerCase());
      expect(
        bds.filter((n, i) => bds.indexOf(n) !== i),
        lang
      ).toEqual([]);
    }
    useLang('en');
  });
  it('ids never look like uploaded pictures (u...)', () => {
    for (const s of [...LIB_SPRITES, ...LIB_BACKDROPS]) expect(s.id).toMatch(/^k_/);
  });
  it('the CC0 license file is shipped with the pictures', () => {
    expect(readFileSync('public/game/library/LICENSE-Kenney.txt', 'utf8')).toMatch(/CC0/);
  });
});
