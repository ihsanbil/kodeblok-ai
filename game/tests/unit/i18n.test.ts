import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { t, useLang } from '../../src/i18n';
import { ID } from '../../src/i18n/id';
import { CATS, EXTS, EXTS_SOON, KEYS, ROWS } from '../../src/blocks/catalog';
import { SPRITES, GENRES_SPRITE } from '../../src/assets/sprites';
import { BACKDROPS, GENRES_BD } from '../../src/assets/backdrops';
import { SOUNDS, GENRES_SND } from '../../src/assets/sounds';
import { MISSIONS } from '../../src/content/missions';
import { STEPS } from '../../src/content/tour';

/* Every English text shown to the user must have an Indonesian translation. */
const missing = (keys: Iterable<string>) => [...new Set(keys)].filter((k) => !Object.hasOwn(ID, k));
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });

describe('translations', () => {
  afterEach(() => useLang('en'));

  it('t() fills placeholders and falls back to English', () => {
    expect(t('{name} added.', { name: 'Mimi' })).toBe('Mimi added.');
    useLang('id');
    expect(t('{name} added.', { name: 'Mimi' })).toBe('Mimi ditambahkan.');
    expect(t('a text nobody translated')).toBe('a text nobody translated');
  });

  it('every t("...") text in the code has an Indonesian translation', () => {
    const keys: string[] = [];
    for (const f of files('game/src')) {
      if (f.includes('i18n')) continue;
      for (const m of readFileSync(f, 'utf8').matchAll(/\b(?:t|tr|tb)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g))
        keys.push((m[2] ?? '').replace(/\\(.)/g, '$1'));
    }
    expect(keys.length).toBeGreaterThan(50);
    expect(missing(keys)).toEqual([]);
  });

  it('blocks, categories, extensions, sprites, backdrops, sounds, missions and tour are translated', () => {
    const keys: string[] = [];
    for (const [, msg, args] of ROWS) {
      keys.push(msg);
      for (const a of args) {
        if (Array.isArray(a.options)) keys.push(...a.options.map(([l]) => l));
        if (a.variable) keys.push(a.variable);
        if (typeof a.d === 'string' && a.check !== 'Number') keys.push(a.d);
      }
    }
    keys.push(...KEYS.map(([l]) => l), ...CATS.map((c) => c.name));
    for (const e of [...EXTS, ...EXTS_SOON]) keys.push(e.name, e.d);
    keys.push(
      ...SPRITES.map((s) => s.name).filter((n) => !['Mimi', 'Doggo', 'Kero', 'Panda', 'Blip', 'Ninja'].includes(n))
    );
    keys.push(...BACKDROPS.map((b) => b.name), ...SOUNDS.map((s) => s.name));
    keys.push(...GENRES_SPRITE, ...GENRES_BD, ...GENRES_SND);
    for (const m of MISSIONS) keys.push(m.title, m.desc);
    for (const s of STEPS) keys.push(s.t, s.p);
    const ignore = new Set([
      ...'abcdefghijklmnopqrstuvwxyz0123456789',
      'asin',
      'acos',
      'atan',
      'sin',
      'cos',
      'tan',
      'ln',
      'log',
      'e ^',
      '10 ^',
      'a',
      'd',
      'w',
      's',
      'C',
      'D',
      'E',
      'F',
      'G',
      'A',
      'B'
    ]);
    expect(missing(keys.filter((k) => !ignore.has(k) && /[a-z]{2}/i.test(k)))).toEqual([]);
  });

  it('every text in index.html has a translation', () => {
    const doc = new DOMParser().parseFromString(readFileSync('game/index.html', 'utf8'), 'text/html');
    const keys: string[] = [doc.title];
    doc.querySelectorAll('[data-t-html]').forEach((e) => keys.push(e.innerHTML.trim()));
    const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const k = (n.nodeValue ?? '').trim();
      if (k && !n.parentElement?.closest('script,svg,[data-t-html],[translate=no]')) keys.push(k);
    }
    doc.querySelectorAll('[aria-label],[title],[placeholder]').forEach((e) =>
      ['aria-label', 'title', 'placeholder'].forEach((a) => {
        const v = e.getAttribute(a);
        if (v) keys.push(v);
      })
    );
    const ignore = new Set(['EduBlock', 'AI', 'x', 'y', 'Sprite', 'Blip', 'EN', '0/7', '1', '–', '▾', '−', '+']);
    expect(missing(keys.filter((k) => !ignore.has(k)))).toEqual([]);
  });

  it('translations keep the same placeholders', () => {
    const ph = (s: string) => [...s.matchAll(/\{\w+\}|%\d/g)].map((m) => m[0]).sort();
    const bad = Object.entries(ID).filter(([en, id]) => ph(en).join() !== ph(id).join());
    expect(bad).toEqual([]);
  });
});
