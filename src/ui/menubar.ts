/* Menu bar: Settings, File and Edit menus that open on click, close on a click outside or Escape,
   and can be moved through with the arrow keys. */
import { $ } from './dom';

const menus = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.mbar .menu')];
const btnOf = (m: HTMLElement) => m.querySelector<HTMLButtonElement>('.mbtn');
const items = (m: HTMLElement) => [...m.querySelectorAll<HTMLButtonElement>('.dd button:not(:disabled)')];
let beforeOpen: (menu: string) => void = () => {};

export function closeMenus(except?: HTMLElement): void {
  for (const m of menus()) {
    if (m === except) continue;
    m.querySelector('.dd')?.classList.remove('on');
    btnOf(m)?.setAttribute('aria-expanded', 'false');
  }
}
const isOpen = (m: HTMLElement) => !!m.querySelector('.dd.on');
function open(m: HTMLElement, focusFirst = false) {
  closeMenus(m);
  beforeOpen(m.id);
  m.querySelector('.dd')?.classList.add('on');
  btnOf(m)?.setAttribute('aria-expanded', 'true');
  if (focusFirst) items(m)[0]?.focus();
}

/** onPick gets the menu id and the chosen item; the menu is closed before it runs.
 *  onOpen runs just before a menu opens, to update which items can be used. */
export function initMenubar(
  onPick: (menu: string, item: HTMLButtonElement) => void,
  onOpen?: (menu: string) => void
): void {
  if (onOpen) beforeOpen = onOpen;
  /* a menu just opened by pointing at it must not be closed by the click that follows */
  let hoverOpened: HTMLElement | null = null;
  for (const m of menus()) {
    const b = btnOf(m);
    if (!b) continue;
    b.onclick = (e) => {
      e.stopPropagation();
      if (hoverOpened === m) hoverOpened = null;
      else if (isOpen(m)) closeMenus();
      else open(m);
    };
    /* like a desktop menu bar: while one menu is open, pointing at another opens it */
    b.onpointerenter = (e) => {
      if (e.pointerType === 'mouse' && menus().some((o) => o !== m && isOpen(o))) {
        open(m);
        hoverOpened = m;
      }
    };
    b.onpointerleave = () => {
      if (hoverOpened === m) hoverOpened = null;
    };
    b.onkeydown = (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        open(m, true);
      }
    };
    m.querySelector<HTMLElement>('.dd')?.addEventListener('click', (e) => {
      const it = (e.target as Element).closest<HTMLButtonElement>('button');
      if (!it) return;
      closeMenus();
      onPick(m.id, it);
    });
    m.addEventListener('keydown', (e) => {
      const list = items(m),
        i = list.indexOf(document.activeElement as HTMLButtonElement);
      if (i >= 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length]?.focus();
      }
    });
  }
  /* Escape closes the open menu and puts the focus back on its button */
  document.addEventListener('keydown', (e) => {
    const m = e.key === 'Escape' ? menus().find(isOpen) : undefined;
    if (!m) return;
    closeMenus();
    btnOf(m)?.focus();
  });
  document.addEventListener('click', (e) => {
    if (!(e.target as Element | null)?.closest('.mbar .menu')) closeMenus();
  });
}

/** mark the chosen option of a radio group in a menu (e.g. the current language) */
export function markChoice(menu: string, attr: string, value: string): void {
  $(menu)
    .querySelectorAll<HTMLElement>(`[data-${attr}]`)
    .forEach((b) => b.setAttribute('aria-checked', String(b.dataset[attr] === value)));
}
