/* Round + buttons (sprites, stage, costumes): their choices open as round buttons stacked above the button,
   always whole on the screen. They used to grow out of the short pane and were cut off by the stage. */
import { $ } from './dom';

export interface Fab {
  /** the wrapper (gets the class "on" while open), the menu of choices, the + button */
  fab: string;
  menu: string;
  btn: string;
}
const FABS: Fab[] = [];
const isOpen = (f: Fab) => document.getElementById(f.fab)?.classList.contains('on') ?? false;

export function setFab(f: Fab, open: boolean): void {
  if (open) for (const o of FABS) if (o !== f && isOpen(o)) setFab(o, false);
  const wrap = document.getElementById(f.fab),
    menu = document.getElementById(f.menu),
    btn = document.getElementById(f.btn);
  if (!wrap || !menu || !btn) return;
  wrap.classList.toggle('on', open);
  btn.setAttribute('aria-expanded', String(open));
  if (!open) return;
  const r = btn.getBoundingClientRect(),
    m = menu.getBoundingClientRect(),
    gap = 8;
  const left = Math.max(gap, Math.min(r.left + (r.width - m.width) / 2, innerWidth - m.width - gap));
  /* above the button if it fits, else below it, else as high as the screen allows */
  let top = r.top - m.height - gap;
  if (top < gap) top = r.bottom + gap + m.height <= innerHeight - gap ? r.bottom + gap : gap;
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}
export const closeFabs = (): void => FABS.forEach((f) => isOpen(f) && setFab(f, false));

/** wire a + button (its elements may be rebuilt later: they are looked up by id each time);
 *  onPick gets the data-f value of the chosen round button */
export function registerFab(f: Fab, onPick: (choice: string) => void): void {
  if (!FABS.some((o) => o.fab === f.fab)) FABS.push(f);
  $(f.btn).onclick = (e) => {
    e.stopPropagation();
    setFab(f, !isOpen(f));
  };
  $(f.menu).onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b?.dataset.f) return;
    closeFabs();
    onPick(b.dataset.f);
  };
}

let wired = false;
export function initFabs(): void {
  if (wired) return;
  wired = true;
  addEventListener('resize', closeFabs);
  document.addEventListener('keydown', (e) => {
    const f = e.key === 'Escape' ? FABS.find(isOpen) : undefined;
    if (!f) return;
    setFab(f, false);
    document.getElementById(f.btn)?.focus();
  });
  document.addEventListener('click', (e) => {
    const t = e.target as Element | null;
    for (const f of FABS) if (isOpen(f) && !t?.closest('#' + f.fab)) setFab(f, false);
  });
}
