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

/* ---------- sticky bar gets its edge once the page scrolls ---------- */
const bar = document.querySelector('.bar');
const onScroll = () => bar?.classList.toggle('stuck', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- demos: blocks snap in one by one, Run is pressed, the stage or the board comes alive ---------- */
function demo(el: HTMLElement): { start(): void; stop(): void } {
  let timers: ReturnType<typeof setTimeout>[] = [];
  const clear = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const reset = () => el.classList.remove('on1', 'on2', 'on3', 'on4', 'run');
  const cycle = () => {
    clear();
    reset();
    const at = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
    [1, 2, 3, 4].forEach((n) => at(250 + n * 380, () => el.classList.add(`on${n}`)));
    at(2050, () => el.classList.add('run'));
    at(9800, cycle);
  };
  return {
    start: () => (still ? el.classList.add('on1', 'on2', 'on3', 'on4') : cycle()),
    stop: clear
  };
}

const demos = new Map<Element, ReturnType<typeof demo>>();
for (const el of document.querySelectorAll<HTMLElement>('[data-demo]')) demos.set(el, demo(el));

/* the board tabs swap the program and the board, then play again */
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-board]'))
  b.addEventListener('click', () => {
    const box = b.closest<HTMLElement>('[data-demo]');
    if (!box) return;
    for (const o of box.querySelectorAll<HTMLButtonElement>('[data-board]'))
      o.setAttribute('aria-pressed', String(o === b));
    for (const o of box.querySelectorAll<HTMLElement | SVGElement>('[data-for]'))
      o.toggleAttribute('hidden', o.dataset.for !== b.dataset.board);
    demos.get(box)?.start();
  });

/* each board in the tray blinks a little after the one before it */
document.querySelectorAll<HTMLElement>('.tray li').forEach((li, i) => li.style.setProperty('--i', String(i)));

/* play things only while they are on screen */
const watch = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      const d = demos.get(e.target);
      if (d) {
        if (e.isIntersecting) d.start();
        else d.stop();
      } else if (e.target.classList.contains('missions')) {
        /* the mission bars grow once */
        if (e.isIntersecting) e.target.classList.add('play');
      } else e.target.classList.toggle('play', e.isIntersecting);
    }
  },
  { threshold: 0.3 }
);
for (const el of [...demos.keys(), ...document.querySelectorAll('.boards, .missions')]) watch.observe(el);

/* the blocks snap together once the fonts are ready, so nothing jumps */
const ready = (): void => document.body.classList.add('ready');
void document.fonts.ready.then(ready);
setTimeout(ready, 1200);
