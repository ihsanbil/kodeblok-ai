/* Language switch (header button) and translation of the static text in index.html. */
import { lang, saveLang, t, type Lang } from '../i18n';
import { saveNow } from '../app/project';
import { $, toast } from './dom';

const ATTRS = ['aria-label', 'title', 'placeholder'];

/** Translate the static page (index.html is written in English). Call once, before anything else is drawn. */
export function translatePage(root: HTMLElement = document.body): void {
  document.documentElement.lang = lang;
  document.title = t(document.title);
  if (lang === 'en') return;
  /* markup kept in the translation: only for static text written by us, never user data */
  root.querySelectorAll<HTMLElement>('[data-t-html]').forEach((el) => (el.innerHTML = t(el.innerHTML.trim())));
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) =>
      n.parentElement?.closest('script,style,svg,[data-t-html]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const s = n.nodeValue ?? '',
      key = s.trim();
    if (key) n.nodeValue = s.replace(key, t(key));
  }
  root.querySelectorAll<HTMLElement>('[aria-label],[title],[placeholder]').forEach((el) => {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v) el.setAttribute(a, t(v));
    }
  });
}

export function initLang(): void {
  const next: Lang = lang === 'en' ? 'id' : 'en';
  $('langCode').textContent = lang.toUpperCase();
  const btn = $('langBtn');
  btn.title = next === 'id' ? 'Ganti ke Bahasa Indonesia' : 'Switch to English';
  btn.onclick = () => {
    /* the page reloads in the new language: keep the student's work first */
    if (
      !saveNow() &&
      !confirm(t('Your project could not be saved, so it may be lost when the language changes. Change anyway?'))
    )
      return;
    if (!saveLang(next)) {
      toast(t('The language could not be changed: the browser storage is blocked.'));
      return;
    }
    location.reload();
  };
}
