import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { BLOCK_INK, CATS, COLORS, ROWS } from '../../src/blocks/catalog';
import '../../src/blocks/register';
import { themeLight } from '../../src/editor/theme';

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
  it('categories come in the order students know, with Serial and Time for boards', () => {
    expect(CATS.map((c) => c.name)).toEqual([
      'Events',
      'Control',
      'Serial',
      'Time',
      'Operators',
      'Variables',
      'My Blocks'
    ]);
  });
  it('no Scratch stage blocks are left (owner decision, 2026-12-19)', () => {
    const types = ROWS.map((r) => r[0]);
    expect(types.filter((t) => /^(mo|lk|sd|pn|mu|sp|ai|rb|sh|sc|gm)_/.test(t))).toEqual([]);
  });
});

describe('block colours', () => {
  it('every category colour has readable dark block text (WCAG AA, 4.5:1)', () => {
    for (const [id, c] of Object.entries(COLORS))
      expect(contrast(c, BLOCK_INK), `${id} ${c}`).toBeGreaterThanOrEqual(4.5);
  });
  it('every category has its own colour', () => {
    const all = CATS.map((c) => c.c);
    expect(new Set(all).size).toBe(all.length);
  });
  it('every block has exactly the colour of its category ball (no mixed colours)', () => {
    const ws = new Blockly.Workspace(new Blockly.Options({ theme: themeLight }));
    try {
      const typeOf = (item: string) => /type="([^"]+)"/.exec(item)?.[1] ?? item;
      const items: Record<string, string[]> = {
        var: ['variables_get', 'variables_set', ...ROWS.filter((r) => r[3] === 'vr' || r[3] === 'ls').map((r) => r[0])],
        my: ['my_define', 'my_call']
      };
      const wrong: string[] = [];
      for (const cat of CATS) {
        for (const type of [...cat.items.map(typeOf), ...(items[cat.id] ?? [])]) {
          const b = ws.newBlock(type);
          /* a headless workspace doesn't paint blocks: look the colour up through the block's style in our theme */
          const c = String(themeLight.blockStyles[b.getStyleName()]?.colourPrimary ?? b.getColour());
          if (c.toLowerCase() !== cat.c.toLowerCase()) wrong.push(`${cat.name}: ${type} ${c}`);
        }
      }
      expect(wrong).toEqual([]);
    } finally {
      ws.dispose();
    }
  });
});
