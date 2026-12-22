/* The open project: load, autosave, examples, and keeping a copy of old (Scratch-style) projects. */
import * as Blockly from 'blockly/core';
import { isOldProject, readProject, toProject } from '../project/format';
import type { ProjectDef } from '../project/validate';
import { storage } from '../storage/local';
import { resetStats, stopAll } from '../runtime/engine';
import { isEmpty, loadJson, refreshPalette, saveJson, setToolbox } from '../editor/workspace';
import { setPaletteExtensions } from '../editor/toolbox';
import { $, $in, toast } from '../ui/dom';
import { t as tr } from '../i18n';
import { app, project } from './state';
import { applyBoard, renderBoard } from '../ui/board';
import { resetMissionHint } from '../ui/missions';
import { EXAMPLES } from '../content/examples';
import { deviceConnected, disconnectDeviceForProjectChange } from './safety';
import { dynamicOptions, withLegacyPinOptions } from '../blocks/catalog';
import {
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

export const KEY_STORE = 'kb3-project',
  /** the last project from the Scratch-style EduBlock (v0.2 and older), kept so it can be downloaded */
  KEY_OLD = 'kb3-project-scratch-backup',
  KEY_UNREADABLE = 'kb3-project-unreadable';

/** the project as it is now (program from the editor, name from the menu bar) */
export function currentDef(): ProjectDef {
  const p = project();
  return { ...p, name: $in('pname').value, blocks: saveJson() };
}
export const serialize = (): string => JSON.stringify(toProject(currentDef()));

let saveT: ReturnType<typeof setTimeout> | undefined,
  saveWarned = false,
  /** the old project could not be copied (storage full): don't save over it until it is downloaded */
  holdSaves = false,
  /** the saved project could not be read: never save over it until the student chooses to start new */
  holdUnreadable = false,
  /** unknown blocks were left out on load: don't autosave the smaller program until the student confirms */
  holdDropped = false;
/** the old project was downloaded: the new project may be saved over it now */
export const releaseSaves = (): void => {
  holdSaves = false;
};
/** autosave is held back to protect a project that could not be read in full */
export const savesHeld = (): boolean => holdSaves || holdUnreadable || holdDropped;
/** the kept copy of a project this version could not read, if there is one */
export const unreadableProject = (): string | null => storage.get(KEY_UNREADABLE);
/** the student chose to start a new project: saving may go ahead; the kept copy stays until deleted */
export function startNewAfterUnreadable(): void {
  holdUnreadable = false;
  scheduleSave();
}
/** the student chose to delete the kept unreadable copy themselves */
export function deleteUnreadable(): void {
  try {
    localStorage.removeItem(KEY_UNREADABLE);
  } catch {
    /* storage blocked: nothing to delete */
  }
}
/** the "Saved" note in the menu bar */
function showSaved(state: 'saving' | 'saved' | 'failed') {
  const el = document.getElementById('saveState');
  if (!el) return;
  el.dataset.state = state;
  el.textContent = state === 'saving' ? tr('Saving…') : state === 'saved' ? tr('Saved') : tr('Not saved');
}
export function scheduleSave(): void {
  clearTimeout(saveT);
  showSaved('saving');
  saveT = setTimeout(() => {
    if (!savesHeld() && storage.set(KEY_STORE, serialize())) {
      saveWarned = false;
      showSaved('saved');
      return;
    }
    showSaved('failed');
    if (savesHeld()) return;
    if (!saveWarned) {
      saveWarned = true;
      toast(tr('Project NOT saved: the browser storage is full or blocked. Use File → Save to your computer.'));
    }
  }, 700);
}

/** Save right away (e.g. before reloading the page). Returns false if the browser storage is full or blocked. */
export function saveNow(): boolean {
  clearTimeout(saveT);
  const ok = !savesHeld() && storage.set(KEY_STORE, serialize());
  showSaved(ok ? 'saved' : 'failed');
  return ok;
}

export const checkEmpty = (): void => {
  $('emptyHint').classList.toggle('on', isEmpty());
};

/** Ask before the smaller program (unknown blocks left out) may be saved over the original. */
function confirmDropped(dropped: number, undo?: () => void): void {
  holdDropped = true;
  showSaved('failed');
  const modal = document.getElementById('droppedModal');
  if (!modal) return;
  $('droppedText').textContent =
    dropped > 0
      ? tr(
          'This project has {n} blocks this EduBlock does not know, so they were left out. Your project is not saved yet. Keep this project only if that is okay.',
          { n: dropped }
        )
      : tr(
          'Some code in this project could not be read, so it was left out. Your project is not saved yet. Keep this project only if that is okay.'
        );
  const undoBtn = $<HTMLButtonElement>('droppedUndo');
  undoBtn.hidden = !undo;
  undoBtn.onclick = () => {
    modal.classList.remove('on');
    holdDropped = false;
    undo?.();
    toast(tr('Previous project restored.'));
  };
  $('droppedKeep').onclick = () => {
    modal.classList.remove('on');
    holdDropped = false;
    scheduleSave();
  };
  $('droppedLater').onclick = () => modal.classList.remove('on');
  modal.classList.add('on');
}

/** raw: an unvalidated project object. Throws ProjectError if it is invalid or from the old EduBlock.
 *  Returns how many unknown blocks were left out. */
export function loadDef(raw: unknown, undo?: () => void): number {
  const res = readProject(raw);
  stopAll();
  app.proj = res.def;
  $in('pname').value = res.def.name;
  /* the board's palette and pin names first, so the program's pins are read correctly */
  setPaletteExtensions(res.def.extensions);
  if (!applyBoard(res.def.board)) setToolbox(); /* the extensions' categories */
  const loaded = loadJson(res.def.blocks);
  const lost = !loaded.ok || res.problems.length > 0;
  if (lost) storage.set(KEY_UNREADABLE, JSON.stringify(raw)); /* keep a copy of what could not be read */
  /* a program with no blocks starts with "on start" and "forever", like a new project */
  if (isEmpty()) loadJson(exampleProject('blank')?.blocks as object | null);
  checkEmpty();
  refreshPalette(); /* the palette's message menus follow the project */
  resetStats();
  resetMissionHint();
  renderBoard();
  /* parts of the page that follow the program (the gesture chips under the board) read it again */
  dispatchEvent(new Event('kb:projectloaded'));
  if (lost) confirmDropped(loaded.dropped, undo);
  else scheduleSave();
  return loaded.dropped;
}

/** Replace the open project. The physical board is disconnected first, so a program can never be
 *  sent to the previous project's board. The old project can be brought back with Undo, which
 *  stays on screen until another project replaces it. */
export async function replaceProject(raw: unknown, msg: string): Promise<void> {
  const prev = serialize();
  const wasConnected = deviceConnected();
  if (!(await disconnectDeviceForProjectChange())) {
    toast(tr('The board could not be disconnected, so the project was not changed.'));
    return;
  }
  const undo = () => {
    void disconnectDeviceForProjectChange().then(() => loadDef(JSON.parse(prev)));
  };
  loadDef(raw, undo);
  if (!document.getElementById('droppedModal')?.classList.contains('on'))
    toast(wasConnected ? msg + ' ' + tr('The board was disconnected because the project changed.') : msg, undo, true);
}

/** Blockly XML (examples) -> Blockly JSON, through a workspace that is not shown */
function xmlToJson(xml: string, boardId?: string): object | null {
  if (!xml) return null;
  const ws = new Blockly.Workspace();
  Blockly.Events.disable();
  /* Pin dropdowns follow the example's board, not the board open right now: without this an ESP8266
     example loaded from a micro:bit project loses A0/D1 to the first micro:bit pin. */
  const saved = { ...dynamicOptions };
  if (boardId) {
    const b = boardById(boardId);
    dynamicOptions.pins = () => [...pinsOf(b)];
    dynamicOptions.analogPins = () => [...analogPinsOf(b)];
    dynamicOptions.touchPins = () => [...touchPinsOf(b)];
    dynamicOptions.outPins = () => [...outPinsOf(b)];
    dynamicOptions.buttonPins = () => [...buttonPinsOf(b)];
    dynamicOptions.inputPins = () => [...digitalInPinsOf(b)];
    dynamicOptions.pullPins = () => [...pullPinsOf(b)];
    dynamicOptions.pwmPins = () => [...pwmPinsOf(b)];
    dynamicOptions.pinRole = (role: string) => [...pinsWithRole(b, role as PinChoiceRole)];
  }
  try {
    withLegacyPinOptions(() => Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), ws));
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    Object.assign(dynamicOptions, saved);
    Blockly.Events.enable();
    ws.dispose();
  }
}
export function exampleProject(k: string): Record<string, unknown> | null {
  const ex = EXAMPLES[k]?.();
  if (!ex) return null;
  return {
    schemaVersion: ex.components?.length ? 4 : 3,
    app: 'kodeblok',
    name: ex.name,
    board: ex.board,
    extensions: ex.extensions ?? [],
    ...(ex.components?.length ? { components: structuredClone(ex.components) } : {}),
    pristine: true,
    blocks: xmlToJson(ex.xml, ex.board)
  };
}
export function loadExample(k: string): void {
  const p = exampleProject(k);
  if (p) void replaceProject(p, tr('Project loaded. Press Run!'));
}

export interface Loaded {
  /** a saved project was opened */
  saved: boolean;
  /** a project from the old EduBlock was found and kept as a copy */
  old: boolean;
  /** the saved project could not be read; a copy is kept and autosave is held until the student chooses */
  unreadable: boolean;
}
/** When the app opens: load the saved project, or the starter example. */
export function loadSaved(): Loaded {
  const s = storage.get(KEY_STORE);
  let old = false;
  let unreadable = false;
  if (s) {
    try {
      const raw: unknown = JSON.parse(s);
      if (isOldProject(raw)) {
        /* the Scratch-style project is not converted (owner's decision K2): keep a copy, then start fresh */
        if (!storage.get(KEY_OLD) && !storage.set(KEY_OLD, s)) holdSaves = true;
        old = true;
      } else {
        loadDef(raw);
        return { saved: true, old: false, unreadable: false };
      }
    } catch (e) {
      /* never overwrite a project we can't read (e.g. from a newer version): keep a copy and hold
         autosave until the student explicitly starts a new project */
      storage.set(KEY_UNREADABLE, s);
      holdUnreadable = true;
      unreadable = true;
      console.warn('Saved project could not be opened; autosave is held.', e);
    }
  }
  const p = exampleProject('hello');
  if (p) loadDef(p);
  return { saved: false, old, unreadable };
}

/** the kept copy of the old project, if there is one (or the original, if it could not be copied) */
export const oldProject = (): string | null => storage.get(KEY_OLD) ?? (holdSaves ? storage.get(KEY_STORE) : null);
