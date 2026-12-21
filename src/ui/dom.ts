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

/** a simple modal: close with the button or by clicking outside the box */
export function bindModal(modalId: string, closeId: string, onClose?: () => void): () => void {
  const m = $(modalId);
  const close = () => {
    m.classList.remove('on');
    onClose?.();
  };
  $(closeId).onclick = close;
  m.onclick = (e) => {
    if (e.target === m) close();
  };
  return close;
}
