import { describe, expect, it } from 'vitest';
import { BLOCK_INK, CATS, COLORS, DARK_TEXT } from '../../src/blocks/catalog';

/* WCAG 2 contrast ratio between two #RRGGBB colours */
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('palette order', () => {
  it('core categories come in the order students know; Pen is an extension', () => {
    expect(CATS.filter((c) => c.core).map((c) => c.name)).toEqual([
      'Motion',
      'Looks',
      'Sound',
      'Events',
      'Control',
      'Sensing',
      'Operators',
      'Variables',
      'Lists',
      'My Blocks'
    ]);
    expect(CATS.find((c) => c.id === 'pn')?.ext).toBe(1);
  });
});

describe('block colours', () => {
  it('every category colour has readable block text (WCAG AA, 4.5:1)', () => {
    for (const [id, c] of Object.entries(COLORS)) {
      const ink = DARK_TEXT.has(id) ? BLOCK_INK : '#FFFFFF';
      expect(contrast(c, ink), `${id} ${c}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('every palette category has its own colour', () => {
    const cols = CATS.map((c) => c.c);
    expect(new Set(cols).size).toBe(cols.length);
  });
});
