/* Landing page: choose EduBlock Game or EduBlock Hardware. No editor code is loaded here. */
import '../src/assets/fonts/fonts.css';
import './landing.css';
import { KEY_LANG, pickLang, tr, type Lang } from './i18n';
import { gameProject, hardwareProject } from './saved';

const get = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const zone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
};

let lang: Lang = pickLang(
  get(KEY_LANG),
  navigator.languages?.length ? navigator.languages : [navigator.language],
  zone()
);

function apply(): void {
  document.documentElement.lang = lang;
  document.title = tr('EduBlock – Block coding for games and boards', lang);
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) {
    el.dataset.en ??= el.dataset.t ?? '';
    el.textContent = tr(el.dataset.en, lang);
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-label]'))
    el.setAttribute('aria-label', tr(el.dataset.tLabel ?? '', lang));
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-lang]'))
    b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
}

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-lang]'))
  b.addEventListener('click', () => {
    lang = b.dataset.lang === 'en' ? 'en' : 'id';
    try {
      localStorage.setItem(KEY_LANG, lang);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
    apply();
  });

function resume(id: string, name: string | null): void {
  const box = document.querySelector<HTMLElement>(`#${id} .resume`);
  const b = box?.querySelector('b');
  if (!box || !b || !name) return;
  b.textContent = name;
  box.hidden = false;
}
resume('goGame', gameProject(get));
resume('goHardware', hardwareProject(get));

apply();
/* the blocks snap together once the fonts are ready, so nothing jumps */
const ready = (): void => document.body.classList.add('ready');
void document.fonts.ready.then(ready);
setTimeout(ready, 1200);
