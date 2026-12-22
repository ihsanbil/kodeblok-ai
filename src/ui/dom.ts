/* Small DOM helpers: get elements, escape HTML, toasts, captions. */
import { t as tr } from '../i18n';

export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error('Element #' + id + ' not found');
  return e as T;
}
export const $in = (id: string): HTMLInputElement => $<HTMLInputElement>(id);
/** required for any user data that goes into innerHTML */
export const esc = (s: unknown): string =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c
  );
export const icon = (name: string): string => `<svg><use href="#i-${name}"/></svg>`;

let toastT: ReturnType<typeof setTimeout> | undefined;
/** a short message; when undo is given, an "Undo" button appears */
export function toast(m: string, undo?: () => void, persistent = false): void {
  const t = $('toast');
  t.textContent = m;
  if (undo) {
    const b = document.createElement('button');
    b.textContent = tr('Undo');
    b.onclick = () => {
      undo();
      t.classList.remove('on');
    };
    t.appendChild(b);
  }
  t.classList.add('on');
  clearTimeout(toastT);
  if (!persistent) toastT = setTimeout(() => t.classList.remove('on'), undo ? 5000 : 3200);
}

let capT = 0;
export function caption(text: string): void {
  const c = $('caption');
  const span = document.createElement('span');
  span.textContent = text;
  c.replaceChildren(span);
  c.classList.add('on');
  const my = ++capT;
  setTimeout(
    () => {
      if (my === capT) c.classList.remove('on');
    },
    Math.min(6000, 1500 + text.length * 80)
  );
}

/* the windows that are open, newest last: Escape closes the newest one */
const openModals: { m: HTMLElement; close: () => void }[] = [];
let escBound = false;
const FOCUSABLE =
  'input:not([type=hidden]):not([disabled]),select,textarea,button:not([disabled]),[href],[tabindex]:not([tabindex="-1"])';

/** a simple modal: close with the button, by clicking outside the box or with Escape. When it opens, the focus moves
 *  into it (keyboard and screen reader users land in the window, not behind it), and goes back when it closes. */
export function bindModal(modalId: string, closeId: string, onClose?: () => void): () => void {
  const m = $(modalId);
  let opener: HTMLElement | null = null;
  const close = () => {
    m.classList.remove('on');
    onClose?.();
  };
  $(closeId).onclick = close;
  m.onclick = (e) => {
    if (e.target === m) close();
  };
  new MutationObserver(() => {
    const on = m.classList.contains('on');
    const i = openModals.findIndex((x) => x.m === m);
    if (on && i < 0) {
      openModals.push({ m, close });
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      /* a window that puts the focus somewhere itself (a search box) does so a moment later; otherwise the box of
         the window takes it, which stays put while the window redraws its contents (Missions does) */
      setTimeout(() => {
        if (!m.classList.contains('on') || m.contains(document.activeElement)) return;
        const box = m.querySelector<HTMLElement>('.sheet') ?? m;
        if (!box.hasAttribute('tabindex')) box.tabIndex = -1;
        box.focus({ preventScroll: true });
      }, 80);
    } else if (!on && i >= 0) {
      openModals.splice(i, 1);
      if (opener?.isConnected && m.contains(document.activeElement)) opener.focus();
      else if (opener?.isConnected && document.activeElement === document.body) opener.focus();
      opener = null;
    }
  }).observe(m, { attributes: true, attributeFilter: ['class'] });
  if (!escBound) {
    escBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const top = openModals[openModals.length - 1];
      if (!top) return;
      e.preventDefault();
      top.close();
    });
  }
  return close;
}
