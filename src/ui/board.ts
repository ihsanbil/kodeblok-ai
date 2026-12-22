/* Board panel (right side, where the stage used to be): choose a board, the simulator, and the Console that shows
   what the "print" block writes. Connecting a real board comes in phase R1 (micro:bit) and R2 (ESP32). */
import {
  BOARDS,
  analogPinsOf,
  boardById,
  buttonPinsOf,
  digitalInPinsOf,
  outPinsOf,
  pinsOf,
  pinsWithRole,
  pullPinsOf,
  pwmPinsOf,
  touchPinsOf,
  type PinChoiceRole
} from '../hardware/boards';
import { dynamicOptions } from '../blocks/catalog';
import { loadJson, saveJson, setToolbox, ws } from '../editor/workspace';
import { paletteBoard, setPaletteBoard } from '../editor/toolbox';
import { MAX_PRINT, setBoardProfile } from '../runtime/engine';
import { t } from '../i18n';
import { $, toast } from './dom';
import { app } from '../app/state';
import { scheduleSave } from '../app/project';
import { drawMicrobit } from './simulator';
import { evalMissions } from './missions';
import { drawGenericBoard, setModules } from './modules';
import { render as renderDevice } from './device';
import { boardChanged, consoleWrote } from './dock';
import { componentsFitBoard } from '../project/components';
import { boardFacts } from './boardart';
import { renderComponents } from './components';
import { disconnectDeviceForProjectChange } from '../app/safety';

let lines = 0;
/** add a line to the Console; the oldest lines go when there are too many */
/* lines waiting to be shown: a fast loop prints many lines, the page draws them together */
let pending: { text: string; kind: string }[] = [];
let flushing = 0;
function flush(): void {
  flushing = 0;
  const out = $('console');
  const rows = pending.map(({ text, kind }) => {
    const row = document.createElement('div');
    row.className = kind === 'out' ? 'cline' : `cline ${kind}`;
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
  printLine(text, 'out');
}
/** a line in the Console / Serial Monitor: the program's own ('out'), an error from the board, or a note from EduBlock */
export function printLine(text: string, kind: 'out' | 'err' | 'info'): void {
  consoleWrote();
  pending.push({ text, kind });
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
  dynamicOptions.pins = () => [...pinsOf(b)];
  dynamicOptions.analogPins = () => [...analogPinsOf(b)];
  dynamicOptions.touchPins = () => [...touchPinsOf(b)];
  dynamicOptions.outPins = () => [...outPinsOf(b)];
  dynamicOptions.buttonPins = () => [...buttonPinsOf(b)];
  dynamicOptions.inputPins = () => [...digitalInPinsOf(b)];
  dynamicOptions.pullPins = () => [...pullPinsOf(b)];
  dynamicOptions.pwmPins = () => [...pwmPinsOf(b)];
  dynamicOptions.pinRole = (role: string) => [...pinsWithRole(b, role as PinChoiceRole)];
  setBoardProfile(b);
  if (b.id === paletteBoard()) return false;
  setPaletteBoard(b.id);
  setToolbox();
  return true;
}

/** show the open project's board: its name in the picker, its simulator and what works with it yet */
export function renderBoard(): void {
  const b = boardById(app.proj?.board ?? '');
  const sel = $<HTMLSelectElement>('boardSel');
  sel.value = b.id;
  const sim = $('simHost');
  /* the simulated modules and network under the simulator follow the board and the project's extensions */
  setModules($('modHost'), b.id, app.proj?.extensions ?? []);
  $('simSense').replaceChildren();
  if (b.family === 'microbit') drawMicrobit(sim);
  else drawGenericBoard(sim);
  /* the board's name and what sets it apart, above the drawing, so no two boards look alike */
  const cap = document.createElement('div');
  cap.className = 'boardcap';
  cap.dataset.board = b.id;
  const name = document.createElement('b');
  name.textContent = b.name;
  const facts = document.createElement('span');
  facts.textContent = boardFacts(b).join(' · ');
  cap.append(name, facts);
  sim.prepend(cap);
  renderComponents();
  renderDevice();
  boardChanged();
  /* the mission count in the header follows the board's category */
  evalMissions();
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
  sel.onchange = async () => {
    if (!app.proj) return;
    const prev = app.proj.board;
    const next = boardById(sel.value);
    if (next.id === prev) return;
    /* a connected board belongs to the old board choice: let go of it before switching */
    if (!(await disconnectDeviceForProjectChange())) {
      sel.value = prev;
      toast(t('The board could not be disconnected, so the board was not changed.'));
      return;
    }
    /* Stored wiring must stay valid: never autosave a v4 project the next load would refuse. */
    if (app.proj.components.length && !componentsFitBoard(app.proj.components, next)) {
      sel.value = app.proj.board;
      toast(t('The components in this project do not fit {board}. The board was not changed.', { board: next.name }));
      return;
    }
    const json = saveJson();
    app.proj.board = boardById(sel.value).id;
    /* another board family has other blocks: reload the program so its pin names follow the new board */
    if (applyBoard(app.proj.board)) {
      loadJson(json);
      const off = ws.getAllBlocks(false).filter((b) => b.hasDisabledReason('kb-unsupported')).length;
      if (off)
        toast(
          t('{n} blocks do not work on {board}. They are switched off and come back when you choose another board.', {
            n: off,
            board: boardById(app.proj.board).name
          })
        );
    }
    renderBoard();
    scheduleSave();
  };
  $('clearConsole').onclick = clearConsole;
}
