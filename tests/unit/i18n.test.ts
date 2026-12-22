import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { t, useLang } from '../../src/i18n';
import { ID } from '../../src/i18n/id';
import { ALL_CATS, ROWS } from '../../src/blocks/catalog';
import { STEPS } from '../../src/content/tour';
import { COMPONENT_CATALOG } from '../../src/components/catalog';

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
    expect(t('Button {name}', { name: 'A' })).toBe('Button A');
    useLang('id');
    expect(t('Button {name}', { name: 'A' })).toBe('Tombol A');
    expect(t('a text nobody translated')).toBe('a text nobody translated');
  });

  it('every t("...") text in the code has an Indonesian translation', () => {
    const keys: string[] = [];
    for (const f of files('src')) {
      if (f.includes('i18n')) continue;
      for (const m of readFileSync(f, 'utf8').matchAll(/\b(?:t|tr|tb)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g))
        keys.push((m[2] ?? '').replace(/\\(.)/g, '$1'));
    }
    expect(keys.length).toBeGreaterThan(50);
    expect(missing(keys.filter(Boolean))).toEqual([]);
  });

  it('blocks, categories, missions and tour are translated', () => {
    const keys: string[] = [];
    for (const [, msg, args] of ROWS) {
      keys.push(msg);
      for (const a of args) {
        if (Array.isArray(a.options)) keys.push(...a.options.map(([l]) => l));
        if (a.variable) keys.push(a.variable);
        if (typeof a.d === 'string' && a.check !== 'Number') keys.push(a.d);
      }
    }
    keys.push(...ALL_CATS.map((c) => c.name), 'Advanced');
    for (const s of STEPS) keys.push(s.t, s.p);
    const ignore = new Set([
      'sin',
      'cos',
      'tan',
      'min',
      'max',
      'A+B',
      'P0',
      'P1',
      'P2',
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
    const doc = new DOMParser().parseFromString(readFileSync('hardware/index.html', 'utf8'), 'text/html');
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
    const ignore = new Set(['EduBlock', 'x', 'y', 'EN', '0/8', '0/43', '1', '–', '▾', '−', '+']);
    expect(missing(keys.filter((k) => !ignore.has(k)))).toEqual([]);
  });

  it('component catalog texts are translated', () => {
    const keys: string[] = [];
    for (const d of COMPONENT_CATALOG) {
      keys.push(d.name, d.description, d.categoryLabel, d.supply.note, d.variantNote);
      for (const t of d.terminals) keys.push(t.label, ...(t.preferred ? [t.preferred] : []));
      for (const w of d.warnings) keys.push(w.text);
      for (const s of d.settings) keys.push(s.label);
      if (d.suggestedBlock) keys.push(d.suggestedBlock.label);
    }
    expect(missing(keys)).toEqual([]);
  });

  it('translations keep the same placeholders', () => {
    const ph = (s: string) => [...s.matchAll(/\{\w+\}|%\d/g)].map((m) => m[0]).sort();
    const bad = Object.entries(ID).filter(([en, id]) => ph(en).join() !== ph(id).join());
    expect(bad).toEqual([]);
  });
});

describe('pickLang', () => {
  it('keeps the language the student chose', async () => {
    const { pickLang } = await import('../../src/i18n');
    expect(pickLang('en', ['id-ID'], 'Asia/Jakarta')).toBe('en');
    expect(pickLang('id', ['en-US'], 'UTC')).toBe('id');
  });
  it('starts in Indonesian on an Indonesian device or in an Indonesian time zone, else English', async () => {
    const { pickLang } = await import('../../src/i18n');
    expect(pickLang(null, ['id-ID', 'en'], 'UTC')).toBe('id');
    expect(pickLang(null, ['in'], 'UTC')).toBe('id');
    expect(pickLang(null, ['en-US'], 'Asia/Jakarta')).toBe('id');
    expect(pickLang(null, ['en-GB'], 'Asia/Makassar')).toBe('id');
    expect(pickLang(null, ['en-US'], 'Europe/London')).toBe('en');
    expect(pickLang(null, ['ind'], 'UTC')).toBe('en');
  });
});
