/* Language of the app. English is the source text; other languages are dictionaries keyed by the English text.
   The language is read once at startup: switching language reloads the page (Blockly blocks are defined once). */
import { storage } from '../storage/local';
import { ID } from './id';

export type Lang = 'en' | 'id';
export const KEY_LANG = 'kb3-lang';
export const LANGS: readonly (readonly [Lang, string])[] = [
  ['en', 'English'],
  ['id', 'Bahasa Indonesia']
];
const DICTS: Readonly<Record<Lang, Readonly<Record<string, string>> | null>> = { en: null, id: ID };

/* The language choice is shared with the landing page and the hardware editor (same key). */
/** The language to start in: the one the student chose, else Indonesian on a device set to Indonesian or in an
    Indonesian time zone (a school tablet often keeps English as its system language), else English. */
export function pickLang(stored: string | null, langs: readonly string[], timeZone: string): Lang {
  if (stored === 'id' || stored === 'en') return stored;
  if (langs.some((l) => /^(id|in)(-|$)/i.test(l))) return 'id';
  if (/^Asia\/(Jakarta|Pontianak|Makassar|Jayapura)$/.test(timeZone)) return 'id';
  return 'en';
}
const zone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
};
export let lang: Lang = pickLang(
  storage.get(KEY_LANG),
  typeof navigator === 'undefined'
    ? []
    : navigator.languages?.length
      ? navigator.languages
      : [navigator.language ?? ''],
  zone()
);

/** Change the language for this page only (tests). Users switch with saveLang() + reload. */
export function useLang(l: Lang): void {
  lang = l;
}
/** Remember the chosen language. Returns false if the browser storage is blocked. */
export const saveLang = (l: Lang): boolean => storage.set(KEY_LANG, l);

/** Translate English text into the current language; {name} placeholders are filled from vars. */
export function t(en: string, vars?: Readonly<Record<string, string | number>>): string {
  const s = DICTS[lang]?.[en] ?? en;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : m)) : s;
}
