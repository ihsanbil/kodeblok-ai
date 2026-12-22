/* The switch above the code area: Blocks or MicroPython, as in the micro:bit block editors. The MicroPython view
   is the code made from the blocks, read only; it fills the code area so it is easy to read on a tablet.
   It replaces the MicroPython tab that used to sit in the panel under the simulator (one place for the code). */
import { resize } from '../editor/workspace';

export type CodeView = 'blocks' | 'py';
const el = (id: string) => document.getElementById(id);
let current: CodeView = 'blocks';
const listeners: ((v: CodeView) => void)[] = [];

export const codeView = (): CodeView => current;
/** told when the view changes (the MicroPython view fills itself then) */
export function onCodeView(fn: (v: CodeView) => void): void {
  listeners.push(fn);
}

export function showCodeView(v: CodeView): void {
  if (v === 'py' && el('codeSwitch')?.hidden) v = 'blocks';
  const changed = v !== current;
  current = v;
  const py = v === 'py';
  for (const [id, on] of [
    ['blocksTab', !py],
    ['pyTab', py]
  ] as const) {
    const tab = el(id);
    tab?.classList.toggle('on', on);
    tab?.setAttribute('aria-selected', String(on));
    tab?.setAttribute('tabindex', on ? '0' : '-1');
  }
  const pane = el('pyPane');
  if (pane) pane.hidden = !py;
  const blocks = el('blocklyDiv');
  if (blocks) blocks.inert = py;
  document.body.classList.toggle('pyview', py);
  if (!py && changed) setTimeout(resize, 30);
  for (const f of listeners) f(v);
}

/** the switch shows only for boards whose program is MicroPython */
export function setPyAvailable(on: boolean): void {
  const sw = el('codeSwitch');
  if (!sw) return;
  sw.hidden = !on;
  if (!on && current === 'py') showCodeView('blocks');
}

export function initCodeView(): void {
  const order: CodeView[] = ['blocks', 'py'];
  for (const v of order) {
    const tab = el(v === 'py' ? 'pyTab' : 'blocksTab');
    if (!tab) continue;
    tab.onclick = () => showCodeView(v);
    tab.onkeydown = (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next: CodeView = v === 'py' ? 'blocks' : 'py';
      showCodeView(next);
      el(next === 'py' ? 'pyTab' : 'blocksTab')?.focus();
    };
  }
}
