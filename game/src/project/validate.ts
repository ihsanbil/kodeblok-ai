/* Validation of projects from imports, files or localStorage.
   Anyone can write project text, so all of its contents are treated as untrusted input. */

import { t } from '../i18n';
export interface Catalog {
  isSprite(id: string): boolean;
  isBackdrop(id: string): boolean;
  isSound(id: string): boolean;
  extensions: readonly string[];
}

export interface CustomImage {
  name: string;
  uri: string;
}
/** a sound the student recorded, uploaded or edited: a WAV file as a data URI */
export type CustomSound = CustomImage;

export interface Home {
  x: number;
  y: number;
  dir: number;
  size: number;
  show: boolean;
  costume: string;
}

export interface SpriteDef {
  name: string;
  xml: string;
  costumes: string[];
  sounds: string[];
  home: Home;
}

/** The project shape in the editor's memory (block code is still XML; v2 files use Blockly JSON). */
export interface ProjectDef {
  name: string;
  backdrop: string;
  custom: Record<string, CustomImage>;
  /** the project's own sounds (optional in old projects) */
  customSnd: Record<string, CustomSound>;
  pristine: boolean;
  ext: string[];
  /** variables and lists shown on the stage (the palette's checkboxes) */
  monitors: { kind: 'var' | 'list'; name: string }[];
  stage: { xml: string; bds: string[]; sounds: string[] };
  sprites: SpriteDef[];
  cur: number;
}

export const PNG_URI = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
export const WAV_URI = /^data:audio\/wav;base64,[A-Za-z0-9+/]+={0,2}$/;
/** a little more than MAX_SEC seconds of 16-bit sound at 22050 Hz, written as base64 */
export const MAX_WAV_URI = 800_000;
export const CUSTOM_ID = /^u[a-z0-9]{1,16}$/;
export const MAX_SPRITES = 12;
export const MAX_CODE = 2_000_000;
/** the built-in sound a sprite starts with (assets/sounds.ts FIRST_SOUND) */
const FIRST_SOUND = 'pop';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, n: number, dflt: string): string => (typeof v === 'string' ? v : dflt).slice(0, n);
const fin = (v: unknown, dflt: number): number => (typeof v === 'number' && isFinite(v) ? v : dflt);
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const uniq = <T>(a: T[]): T[] => Array.from(new Set(a));
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Extensions whose blocks a project uses (extension block types start with the extension id and "_"),
 *  so their blocks stay in the palette even when the project's list of extensions is missing or old. */
export function usedExtensions(xmls: readonly string[], extensions: readonly string[]): string[] {
  const used = new Set<string>();
  for (const x of xmls)
    for (const m of x.matchAll(/<(?:block|shadow) type="([a-z]+)_/g))
      if (m[1] && extensions.includes(m[1])) used.add(m[1]);
  return extensions.filter((e) => used.has(e));
}

const MAX_MONITORS = 20;
function monitorsOf(v: unknown): ProjectDef['monitors'] {
  if (!Array.isArray(v)) return [];
  const out: ProjectDef['monitors'] = [];
  for (const m of v.slice(0, MAX_MONITORS)) {
    if (!isObj(m) || (m.kind !== 'var' && m.kind !== 'list') || typeof m.name !== 'string' || !m.name.trim()) continue;
    const it = { kind: m.kind, name: m.name.slice(0, 40) } as const;
    if (!out.some((o) => o.kind === it.kind && o.name === it.name)) out.push(it);
  }
  return out;
}

export function cleanDef(d: unknown, cat: Catalog): ProjectDef {
  if (!isObj(d) || !Array.isArray(d.sprites) || !d.sprites.length) throw new Error(t('The project is not valid'));
  const custom: Record<string, CustomImage> = {};
  if (isObj(d.custom)) {
    for (const [k, c] of Object.entries(d.custom)) {
      if (CUSTOM_ID.test(k) && isObj(c) && typeof c.uri === 'string' && PNG_URI.test(c.uri)) {
        custom[k] = { name: str(c.name, 14, '').trim() || 'Gambar', uri: c.uri };
      }
    }
  }
  const customSnd: Record<string, CustomSound> = {};
  if (isObj(d.customSnd)) {
    for (const [k, c] of Object.entries(d.customSnd)) {
      if (
        CUSTOM_ID.test(k) &&
        isObj(c) &&
        typeof c.uri === 'string' &&
        c.uri.length <= MAX_WAV_URI &&
        WAV_URI.test(c.uri)
      ) {
        customSnd[k] = { name: str(c.name, 20, '').trim() || 'Suara', uri: c.uri };
      }
    }
  }
  const okSnd = (x: string) => cat.isSound(x) || Object.hasOwn(customSnd, x);
  const okCos = (c: unknown): c is string => typeof c === 'string' && (cat.isSprite(c) || Object.hasOwn(custom, c));
  const okBd = (b: unknown): b is string => typeof b === 'string' && (cat.isBackdrop(b) || Object.hasOwn(custom, b));
  const names = new Set<string>();
  const sprites = d.sprites.slice(0, MAX_SPRITES).map((raw): SpriteDef => {
    const s = isObj(raw) ? raw : {};
    const h = isObj(s.home) ? s.home : {};
    const cos = strings(s.costumes).filter(okCos);
    const c0 = [h.costume, s.c].find(okCos) ?? cos[0] ?? 'blip';
    if (!cos.includes(c0)) cos.unshift(c0);
    const base = str(s.name, 14, '').trim() || 'Sprite';
    let name = base;
    let n = 1;
    while (names.has(name)) name = base.slice(0, 12) + ++n;
    names.add(name);
    return {
      name,
      xml: str(s.xml, MAX_CODE, ''),
      costumes: uniq(cos),
      sounds: uniq(strings(s.sounds).filter(okSnd)),
      home: {
        x: clamp(fin(h.x, fin(s.x, 0)), -240, 240),
        y: clamp(fin(h.y, fin(s.y, 0)), -180, 180),
        dir: fin(h.dir, 90),
        size: clamp(fin(h.size, fin(s.size, 100)), 5, 500),
        show: h.show !== false,
        costume: c0
      }
    };
  });
  const st = isObj(d.stage) ? d.stage : {};
  const stageXml = str(st.xml, MAX_CODE, '');
  const bds = strings(st.bds).filter(okBd);
  const bd0 = okBd(d.backdrop) ? d.backdrop : (bds[0] ?? 'putih');
  if (!bds.includes(bd0)) bds.unshift(bd0);
  const stageSounds = uniq(strings(st.sounds).filter(okSnd));
  /* a project saved before the Sounds tab (no "monitors" yet) and without any sound: like Scratch, every sprite and
     the stage get a first sound, so the sound blocks and the Sounds tab aren't empty */
  if (
    !Array.isArray(d.monitors) &&
    cat.isSound(FIRST_SOUND) &&
    !stageSounds.length &&
    sprites.every((s) => !s.sounds.length)
  ) {
    stageSounds.push(FIRST_SOUND);
    for (const s of sprites) s.sounds.push(FIRST_SOUND);
  }
  return {
    name: str(d.name, 40, '').trim() || t('Untitled project'),
    backdrop: bd0,
    custom,
    customSnd,
    monitors: monitorsOf(d.monitors),
    pristine: d.pristine === true,
    ext: uniq([
      ...(Array.isArray(d.ext) ? strings(d.ext).filter((e) => cat.extensions.includes(e)) : []),
      ...usedExtensions([stageXml, ...sprites.map((s) => s.xml)], cat.extensions)
    ]),
    stage: {
      xml: stageXml,
      bds: uniq(bds),
      sounds: stageSounds
    },
    sprites,
    cur: Number.isInteger(d.cur) ? (d.cur as number) : 0
  };
}
