/* The switch above the code area: Blocks, Python or JavaScript, as in the micro:bit block editors. The code views
   fill the code area so the code is easy to read and type on a tablet; ui/codepane.ts fills them and reads typed
   code back into blocks. One switch for the code, so there is never a second menu for it.
   Python shows for boards whose program is MicroPython; JavaScript shows for every board (it is a text form of
   the blocks, see docs/adr/0016-code-view-both-ways.md). */
import { resize } from '../editor/workspace';

export type CodeView = 'blocks' | 'py' | 'js';
const TABS: Record<CodeView, string> = { blocks: 'blocksTab', py: 'pyTab', js: 'jsTab' };
const ORDER: CodeView[] = ['blocks', 'py', 'js'];
const el = (id: string) => document.getElementById(id);
let current: CodeView = 'blocks';
const listeners: ((v: CodeView) => void)[] = [];
/** asked before the view changes: false keeps the view (code that is not blocks yet, ui/codepane.ts) */
let guard: (to: CodeView) => boolean = () => true;

export const codeView = (): CodeView => current;
/** told when the view changes (the code views fill themselves then) */
export function onCodeView(fn: (v: CodeView) => void): void {
  listeners.push(fn);
}
export function setCodeViewGuard(fn: (to: CodeView) => boolean): void {
  guard = fn;
}
const available = (v: CodeView) => v === 'blocks' || !(el(TABS[v])?.hidden ?? true);

/** show a view; force skips the guard (the student chose to leave code that is not blocks yet) */
export function showCodeView(v: CodeView, force = false): void {
  if (!available(v)) v = 'blocks';
  if (v !== current && !force && !guard(v)) return;
  const changed = v !== current;
  current = v;
  const code = v !== 'blocks';
  for (const k of ORDER) {
    const tab = el(TABS[k]);
    const on = k === v;
    tab?.classList.toggle('on', on);
    tab?.setAttribute('aria-selected', String(on));
    tab?.setAttribute('tabindex', on ? '0' : '-1');
  }
  const pane = el('pyPane');
  if (pane) {
    pane.hidden = !code;
    pane.setAttribute('aria-labelledby', TABS[v]);
  }
  const blocks = el('blocklyDiv');
  if (blocks) blocks.inert = code;
  document.body.classList.toggle('pyopen', code);
  if (!code && changed) setTimeout(resize, 30);
  for (const f of listeners) f(v);
}

/** the Python tab shows only for boards whose program is MicroPython */
export function setPyAvailable(on: boolean): void {
  const tab = el('pyTab');
  if (!tab) return;
  tab.hidden = !on;
  if (!on && current === 'py') showCodeView('js', true);
}

export function initCodeView(): void {
  for (const v of ORDER) {
    const tab = el(TABS[v]);
    if (!tab) continue;
    tab.onclick = () => showCodeView(v);
    tab.onkeydown = (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const shown = ORDER.filter(available);
      const i = shown.indexOf(v);
      const next = shown[(i + (e.key === 'ArrowRight' ? 1 : shown.length - 1)) % shown.length] ?? 'blocks';
      showCodeView(next);
      el(TABS[current])?.focus();
    };
  }
}
