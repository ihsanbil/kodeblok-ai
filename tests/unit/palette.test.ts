import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { ALL_CATS, COLORS, ROWS, catsFor } from '../../src/blocks/catalog';
import '../../src/blocks/register';
import { themeLight } from '../../src/editor/theme';
import { buildToolbox } from '../../src/editor/toolbox';

describe('palette order (pattern of the micro:bit block editor, owner decision 2026-12-19)', () => {
  it('micro:bit: Basic, Input, Music, LED, Radio, Loops, Logic, Variables, Math, then Advanced', () => {
    const cats = catsFor('microbit');
    expect(cats.filter((c) => !c.advanced).map((c) => c.name)).toEqual([
      'Basic',
      'Input',
      'Music',
      'LED',
      'Radio',
      'Loops',
      'Logic',
      'Variables',
      'Math'
    ]);
    expect(cats.filter((c) => c.advanced).map((c) => c.name)).toEqual([
      'Functions',
      'Arrays',
      'Text',
      'Pins',
      'Serial'
    ]);
    const x = buildToolbox(true, 'microbit');
    expect(x.indexOf('name="Math"')).toBeLessThan(x.indexOf('name="Advanced"'));
    expect(x.indexOf('name="Advanced"')).toBeLessThan(x.indexOf('name="Functions"'));
  });
  it('Basic starts with show number, show leds, show icon and has "on start" and "forever"', () => {
    const basic = catsFor('microbit')[0]?.items ?? [];
    expect(basic.slice(0, 3)).toEqual(['mb_shownum', 'mb_showleds', 'mb_showicon']);
    expect(basic).toEqual(expect.arrayContaining(['mb_onstart', 'mb_forever', 'mb_pause']));
  });
  it('other boards get the same pattern without the micro:bit screen, buttons and radio', () => {
    const names = catsFor('generic').map((c) => c.name);
    expect(names).not.toContain('LED');
    expect(names).not.toContain('Radio');
    expect(names).toEqual(expect.arrayContaining(['Basic', 'Loops', 'Logic', 'Variables', 'Math', 'Pins', 'Serial']));
    expect(
      catsFor('generic')
        .flatMap((c) => c.items)
        .some((t) => /^(mb_show|ld_|rd_|mu_)/.test(t))
    ).toBe(false);
  });
  it('no Scratch stage blocks are left (owner decision, 2026-12-19)', () => {
    const types = ROWS.map((r) => r[0]);
    expect(types.filter((t) => /^(mo|lk|sd|sp|ai|rb|sh|sc|gm|ev|ct|op|tm)_/.test(t))).toEqual([]);
  });
});

describe('block colours', () => {
  it('the category colours are the ones students know from the micro:bit block editor', () => {
    expect(COLORS).toMatchObject({
      basic: '#1E90FF',
      input: '#D400D4',
      music: '#E63022',
      led: '#5C2D91',
      radio: '#E3008C',
      loops: '#00AA00',
      logic: '#00A4A6',
      variables: '#DC143C',
      math: '#9400D3'
    });
  });
  it('every category has its own colour', () => {
    const byId = new Map(ALL_CATS.map((c) => [c.id, c.c]));
    expect(new Set(byId.values()).size).toBe(byId.size);
  });
  it('every block has exactly the colour of its category (no mixed colours)', () => {
    const ws = new Blockly.Workspace(new Blockly.Options({ theme: themeLight }));
    try {
      const typeOf = (item: string) => /type="([^"]+)"/.exec(item)?.[1] ?? item;
      const extra: Record<string, string[]> = {
        variables: ['variables_get', 'variables_set', 'math_change'],
        arrays: ROWS.filter((r) => r[3] === 'arrays').map((r) => r[0]),
        functions: ['my_define', 'my_call']
      };
      const wrong: string[] = [];
      for (const cat of ALL_CATS) {
        for (const type of [...cat.items.map(typeOf), ...(extra[cat.id] ?? [])]) {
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
