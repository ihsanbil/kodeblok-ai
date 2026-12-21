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
  holdSaves = false;
/** the old project was downloaded: the new project may be saved over it now */
export const releaseSaves = (): void => {
  holdSaves = false;
};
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
    if (!holdSaves && storage.set(KEY_STORE, serialize())) {
      saveWarned = false;
      showSaved('saved');
      return;
    }
    showSaved('failed');
    if (holdSaves) return;
    if (!saveWarned) {
      saveWarned = true;
      toast(tr('Project NOT saved: the browser storage is full or blocked. Use File → Save to your computer.'));
    }
  }, 700);
}

/** Save right away (e.g. before reloading the page). Returns false if the browser storage is full or blocked. */
export function saveNow(): boolean {
  clearTimeout(saveT);
  const ok = !holdSaves && storage.set(KEY_STORE, serialize());
  showSaved(ok ? 'saved' : 'failed');
  return ok;
}

export const checkEmpty = (): void => {
  $('emptyHint').classList.toggle('on', isEmpty());
};

/** raw: an unvalidated project object. Throws ProjectError if it is invalid or from the old EduBlock. */
export function loadDef(raw: unknown): void {
  const res = readProject(raw);
  stopAll();
  app.proj = res.def;
  $in('pname').value = res.def.name;
  /* the board's palette and pin names first, so the program's pins are read correctly */
  setPaletteExtensions(res.def.extensions);
  if (!applyBoard(res.def.board)) setToolbox(); /* the extensions' categories */
  const ok = loadJson(res.def.blocks);
  if (!ok) storage.set(KEY_UNREADABLE, JSON.stringify(raw)); /* keep a copy of what could not be read */
  if (res.problems.length && ok) setTimeout(() => toast(tr('Some code could not be read and was skipped.')), 50);
  /* a program with no blocks starts with "on start" and "forever", like a new project */
  if (isEmpty()) loadJson(exampleProject('blank')?.blocks as object | null);
  checkEmpty();
  refreshPalette(); /* the palette's message menus follow the project */
  resetStats();
  resetMissionHint();
  renderBoard();
  scheduleSave();
}

/** replace the open project; the old project can be brought back with the Undo button */
export function replaceProject(raw: unknown, msg: string): void {
  const prev = serialize();
  loadDef(raw);
  toast(msg, () => {
    loadDef(JSON.parse(prev));
    toast(tr('Previous project restored.'));
  });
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
  if (p) replaceProject(p, tr('Project loaded. Press Run!'));
}

export interface Loaded {
  /** a saved project was opened */
  saved: boolean;
  /** a project from the old EduBlock was found and kept as a copy */
  old: boolean;
}
/** When the app opens: load the saved project, or the starter example. */
export function loadSaved(): Loaded {
  const s = storage.get(KEY_STORE);
  let old = false;
  if (s) {
    try {
      const raw: unknown = JSON.parse(s);
      if (isOldProject(raw)) {
        /* the Scratch-style project is not converted (owner's decision K2): keep a copy, then start fresh */
        if (!storage.get(KEY_OLD) && !storage.set(KEY_OLD, s)) holdSaves = true;
        old = true;
      } else {
        loadDef(raw);
        return { saved: true, old: false };
      }
    } catch (e) {
      /* don't overwrite a project we can't read (e.g. from a newer version): keep a copy first */
      storage.set(KEY_UNREADABLE, s);
      console.warn('Saved project could not be opened; loading an example.', e);
    }
  }
  const p = exampleProject('hello');
  if (p) loadDef(p);
  return { saved: false, old };
}

/** the kept copy of the old project, if there is one (or the original, if it could not be copied) */
export const oldProject = (): string | null => storage.get(KEY_OLD) ?? (holdSaves ? storage.get(KEY_STORE) : null);
