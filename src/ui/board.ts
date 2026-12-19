/* Board panel (right side, where the stage used to be): choose a board, the simulator, and the Console that shows
   what the "print" block writes. Connecting a real board comes in phase R1 (micro:bit) and R2 (ESP32). */
import { BOARDS, boardById } from '../hardware/boards';
import { dynamicOptions } from '../blocks/catalog';
import { loadJson, saveJson, setToolbox } from '../editor/workspace';
import { paletteFamily, setPaletteFamily } from '../editor/toolbox';
import { MAX_PRINT } from '../runtime/engine';
import { t } from '../i18n';
import { $ } from './dom';
import { app } from '../app/state';
import { scheduleSave } from '../app/project';
import { drawMicrobit } from './simulator';

let lines = 0;
/** add a line to the Console; the oldest lines go when there are too many */
/* lines waiting to be shown: a fast loop prints many lines, the page draws them together */
let pending: string[] = [];
let flushing = 0;
function flush(): void {
  flushing = 0;
  const out = $('console');
  const rows = pending.map((text) => {
    const row = document.createElement('div');
    row.className = 'cline';
    row.textContent = text;
    return row;
  });
  pending = [];
  out.append(...rows);
  lines += rows.length;
  while (lines > MAX_PRINT && out.firstElementChild) {
    out.firstElementChild.remove();
    lines--;
  }
  $('consoleEmpty').hidden = lines > 0;
  out.scrollTop = out.scrollHeight;
}
export function print(text: string): void {
  pending.push(text);
  if (pending.length > MAX_PRINT) pending.shift();
  if (!flushing) flushing = window.setTimeout(flush, 30);
}
export function clearConsole(): void {
  pending = [];
  if (flushing) clearTimeout(flushing);
  flushing = 0;
  $('console').replaceChildren();
  lines = 0;
  $('consoleEmpty').hidden = false;
}

/** Use a board's blocks and pin names in the palette. Returns true if the palette changed. */
export function applyBoard(id: string): boolean {
  const b = boardById(id);
  dynamicOptions.pins = () => [...b.pins];
  dynamicOptions.analogPins = () => [...b.analogPins];
  const fam = b.family === 'microbit' ? 'microbit' : 'generic';
  if (fam === paletteFamily()) return false;
  setPaletteFamily(fam);
  setToolbox();
  return true;
}

/** show the open project's board: its name in the picker, its simulator and what works with it yet */
export function renderBoard(): void {
  const b = boardById(app.proj?.board ?? '');
  const sel = $<HTMLSelectElement>('boardSel');
  sel.value = b.id;
  const sim = $('simHost');
  if (b.family === 'microbit') drawMicrobit(sim);
  else {
    const card = document.createElement('div');
    card.className = 'simsoon';
    const name = document.createElement('b');
    name.textContent = b.name;
    const p = document.createElement('p');
    p.textContent = t('A simulator for this board is coming in a later update.');
    card.append(name, p);
    sim.replaceChildren(card);
  }
  $('boardNote').textContent = t('Connecting a real board comes in the next update. For now, try your program here.');
}

export function initBoard(): void {
  const sel = $<HTMLSelectElement>('boardSel');
  /* board names are product names: shown as they are in every language */
  sel.replaceChildren(
    ...BOARDS.map((b) => {
      const o = document.createElement('option');
      o.value = b.id;
      o.textContent = b.name;
      return o;
    })
  );
  sel.onchange = () => {
    if (!app.proj) return;
    const json = saveJson();
    app.proj.board = boardById(sel.value).id;
    /* another board family has other blocks: reload the program so its pin names follow the new board */
    if (applyBoard(app.proj.board)) loadJson(json);
    renderBoard();
    scheduleSave();
  };
  $('clearConsole').onclick = clearConsole;
}
