/* The panel under the simulator: tabs for the board's parts and inputs, the Console (Serial Monitor) and the
   MicroPython code. One pane shows at a time, so the board panel never grows into a long scroll on a tablet. */
export type Pane = 'parts' | 'console' | 'py';
const IDS: Record<Pane, [tab: string, pane: string]> = {
  parts: ['partsTab', 'partsPane'],
  console: ['consTab', 'consPane'],
  py: ['pyTab', 'pyPane']
};
const el = (id: string) => document.getElementById(id);
let current: Pane = 'console';
/** the student picked a tab since the board was chosen: keep it */
let picked = false;
const listeners: ((p: Pane) => void)[] = [];

export const openPane = (): Pane => current;
/** told when a pane opens (the code pane fills itself then) */
export function onPane(fn: (p: Pane) => void): void {
  listeners.push(fn);
}
const available = (p: Pane) => !(el(IDS[p][0])?.hidden ?? true);

export function showPane(p: Pane, byStudent = false): void {
  if (!available(p)) p = 'console';
  if (byStudent) picked = true;
  current = p;
  for (const [k, [tab, pane]] of Object.entries(IDS) as [Pane, [string, string]][]) {
    const on = k === p;
    el(tab)?.classList.toggle('on', on);
    el(tab)?.setAttribute('aria-selected', String(on));
    el(tab)?.setAttribute('tabindex', on ? '0' : '-1');
    const pn = el(pane);
    if (pn) pn.hidden = !on;
  }
  const clear = el('clearConsole'),
    copy = el('copyPy');
  if (clear) clear.hidden = p !== 'console';
  if (copy) copy.hidden = p !== 'py';
  if (p === 'console') el('consUnread')?.setAttribute('hidden', '');
  for (const f of listeners) f(p);
}

/** a tab can be used or not (Parts needs a board with inputs or an extension; MicroPython an ESP board) */
export function setPaneAvailable(p: Pane, on: boolean): void {
  const tab = el(IDS[p][0]);
  if (!tab || tab.hidden === !on) return;
  tab.hidden = !on;
  if (!on && current === p) showPane('console');
  /* a board with inputs opens on its parts, unless the student chose another tab */
  if (on && p === 'parts' && !picked) showPane('parts');
}

/** the board changed: open the parts again if there are any */
export function boardChanged(): void {
  picked = false;
  showPane(available('parts') ? 'parts' : 'console');
}

/** a new Console line while another tab is open: a dot on the Console tab */
export function consoleWrote(): void {
  if (current !== 'console') el('consUnread')?.removeAttribute('hidden');
}

export function initDock(): void {
  const order: Pane[] = ['parts', 'console', 'py'];
  for (const p of order) {
    const tab = el(IDS[p][0]);
    if (!tab) continue;
    tab.onclick = () => showPane(p, true);
    /* arrow keys move between the tabs */
    tab.onkeydown = (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const open = order.filter(available);
      const i = open.indexOf(p) + (e.key === 'ArrowRight' ? 1 : -1);
      const next = open[(i + open.length) % open.length];
      if (next) {
        showPane(next, true);
        el(IDS[next][0])?.focus();
      }
    };
  }
}
