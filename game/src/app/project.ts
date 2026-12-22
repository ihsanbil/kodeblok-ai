/* The open project: load, autosave, select a target, add sprites. */
import { custom, isSprite, setCustom, spriteName, spriteUri } from '../assets/sprites';
import { bdName, bdThumb, isBackdrop } from '../assets/backdrops';
import { customSnd, FIRST_SOUND, isOwnSound, isSound, setCustomSnd, SND_BY_ID, sndName } from '../assets/sounds';
import { dynamicOptions, EXTS } from '../blocks/catalog';
import { readProject, toV2 } from '../project/format';
import { messagesIn } from '../project/messages';
import type { ProjectDef } from '../project/validate';
import { blocklyCodec } from '../project/blockly-codec';
import { storage } from '../storage/local';
import { MAX_SPRITES, mkSprite, mkStage, resetIds, resetLive, targets, type Target } from '../runtime/model';
import { resetRuntime, resetStats, stopAll } from '../runtime/engine';
import { clearPen, dirty, invalidateBackdrop } from '../runtime/stage';
import { rt } from '../runtime/state';
import { isEmpty, loadFrom, refreshPalette, resize, saveTo, setToolbox, ws } from '../editor/workspace';
import { $, $in, toast } from '../ui/dom';
import { t as tr } from '../i18n';
import { app, cur, project } from './state';
import { renderSprites, renderStagePane, syncProps } from '../ui/panels';
import { renderCostView, renderSoundView, setTab } from '../ui/tabs';
import { renderExts } from '../ui/extensions';
import { resetMissionHint } from '../ui/missions';
import { EXAMPLES } from '../content/examples';

/* EduBlock Game keeps its own keys: the hardware editor on the same site uses kb3-project for board programs. */
export const KEY_STORE = 'kbg-project',
  KEY_BACKUP_V1 = 'kbg-project-v1-backup',
  KEY_UNREADABLE = 'kbg-project-unreadable',
  /** where this editor saved before it moved to its own page; the hardware editor keeps that copy here */
  KEY_HW_STORE = 'kb3-project',
  KEY_HW_KEPT = 'kb3-project-scratch-backup';

/** a stage-and-sprites project (format v1 or v2), as opposed to a board program (format v3) */
function isStageProject(text: string): boolean {
  try {
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== 'object') return false;
    const o = raw as Record<string, unknown>;
    return o.schemaVersion === 2 || (o.schemaVersion === undefined && (Array.isArray(o.sprites) || !!o.stage));
  } catch {
    return false;
  }
}
/** The saved project text: this editor's own, else the student's project from before the move (the copy the
    hardware editor kept, or the old key if the hardware editor was never opened). The old copies are only read. */
export function savedText(): string | null {
  const own = storage.get(KEY_STORE);
  if (own) return own;
  for (const k of [KEY_HW_KEPT, KEY_HW_STORE]) {
    const old = storage.get(k);
    if (old && isStageProject(old)) return old;
  }
  return null;
}
export const CATALOG = {
  isSprite: (id: string) => isSprite(id),
  isBackdrop,
  isSound,
  extensions: EXTS.map((x) => x.id)
};

/* block dropdown options follow the project contents; the always-open palette builds blocks before a project is
   loaded, so no project = no options (never throw) */
dynamicOptions.costumes = () => {
  const seen = new Set<string>(),
    l: [string, string][] = [];
  if (!rt.proj) return l;
  for (const s of rt.proj.sprites)
    for (const c of s.costumes)
      if (!seen.has(c)) {
        seen.add(c);
        l.push([spriteName(c), c]);
      }
  return l;
};
dynamicOptions.backdrops = () => rt.proj?.stage.bds.map((b): [string, string] => [bdName(b), b]) ?? [];
dynamicOptions.sounds = () => {
  const seen = new Set<string>(),
    l: [string, string][] = [];
  if (!rt.proj) return l;
  for (const s of targets(rt.proj))
    for (const c of s.sounds) {
      if ((SND_BY_ID[c] || isOwnSound(c)) && !seen.has(c)) {
        seen.add(c);
        l.push([sndName(c), c]);
      }
    }
  return l;
};
dynamicOptions.messages = () => messagesIn(rt.proj ? targets(rt.proj).map((t) => t.xml) : [], liveMessages());
dynamicOptions.sprites = () => rt.proj?.sprites.map((s): [string, string] => [s.name, s.name]) ?? [];

export const saveCur = (): void => {
  if (rt.selected) saveTo(rt.selected);
};

/** in-memory project -> data shape (block code as XML) */
export function currentDef(): ProjectDef {
  saveCur();
  const p = project();
  return {
    name: $in('pname').value,
    backdrop: p.bdHome,
    ext: [...p.ext],
    custom: { ...custom },
    customSnd: { ...customSnd },
    monitors: p.monitors.map((m) => ({ ...m })),
    pristine: p.pristine,
    stage: { xml: p.stage.xml, bds: [...p.stage.bds], sounds: [...p.stage.sounds] },
    sprites: p.sprites.map((s) => ({
      name: s.name,
      xml: s.xml,
      home: { ...s.home },
      costumes: [...s.costumes],
      sounds: [...s.sounds]
    })),
    cur: rt.selected?.isStage ? -1 : p.sprites.indexOf(cur())
  };
}
/** format v2; only uploaded images that are used get saved, so the localStorage quota doesn't run out */
export const serialize = (): string => JSON.stringify(toV2(currentDef(), blocklyCodec));

let saveT: ReturnType<typeof setTimeout> | undefined,
  saveWarned = false;
/** the "Saved" note in the menu bar */
function showSaved(state: 'saving' | 'saved' | 'failed') {
  const el = document.getElementById('saveState');
  if (!el) return;
  el.dataset.state = state;
  el.textContent = state === 'saving' ? tr('Saving…') : state === 'saved' ? tr('Saved') : tr('Not saved');
}
let savePending = false;
export function scheduleSave(): void {
  clearTimeout(saveT);
  showSaved('saving');
  savePending = true;
  saveT = setTimeout(() => {
    savePending = false;
    if (storage.set(KEY_STORE, serialize())) {
      saveWarned = false;
      showSaved('saved');
      return;
    }
    showSaved('failed');
    if (!saveWarned) {
      saveWarned = true;
      toast(
        tr(
          'Project NOT saved: the browser storage is full or blocked. Use File → Save to your computer, or delete big uploaded costumes.'
        )
      );
    }
  }, 700);
}

/** Save right away (e.g. before reloading the page). Returns false if the browser storage is full or blocked. */
export function saveNow(): boolean {
  clearTimeout(saveT);
  savePending = false;
  saveCur();
  const ok = storage.set(KEY_STORE, serialize());
  showSaved(ok ? 'saved' : 'failed');
  return ok;
}

/** a change made just before the tab is closed or hidden is saved at once, not lost with the waiting save */
export function saveOnLeave(): void {
  const flush = () => {
    if (savePending) saveNow();
  };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
}

export const checkEmpty = (): void => {
  $('emptyHint').classList.toggle('on', isEmpty());
};
export const refreshToolbox = (): void => setToolbox(!!rt.selected?.isStage, new Set(project().ext));

let toolboxForStage: boolean | null = null;
export function selectTarget(t: Target): void {
  saveCur();
  rt.selected = t;
  loadFrom(t, targets(project()));
  checkEmpty();
  if (toolboxForStage !== t.isStage) {
    refreshToolbox();
    toolboxForStage = t.isStage;
  } else refreshPalette();
  renderSprites();
  renderStagePane();
  syncProps();
  $('cName').textContent = t.name;
  $<HTMLImageElement>('cImg').src = t.isStage ? bdThumb(project().backdrop) : thumbOf(t);
  $('costTabName').textContent = t.isStage ? tr('Backdrops') : tr('Costumes');
  if (app.tab === 'cost') renderCostView();
  if (app.tab === 'sound') renderSoundView();
  setTimeout(resize, 0);
  dirty();
  scheduleSave();
}
export const thumbOf = (t: Target): string => spriteUri(t.live.costume);

/** raw: an unvalidated v1/v2 project object. Throws ProjectError if it is invalid. */
export function loadDef(raw: unknown): void {
  const res = readProject(raw, blocklyCodec, CATALOG),
    def = res.def;
  if (res.problems.length) setTimeout(() => toast(tr('Some code could not be read and was skipped.')), 50);
  stopAll();
  resetIds();
  setCustom(def.custom);
  setCustomSnd(def.customSnd);
  const sprites = def.sprites.map((d) => {
    const sp = mkSprite(d.name, d.home.costume, d.home.x, d.home.y, {
      xml: d.xml,
      costumes: d.costumes,
      sounds: d.sounds
    });
    Object.assign(sp.home, d.home);
    resetLive(sp);
    return sp;
  });
  rt.proj = {
    backdrop: def.backdrop,
    bdHome: def.backdrop,
    ext: def.ext,
    pristine: def.pristine,
    stage: mkStage(def.stage.bds, def.stage.xml, def.stage.sounds),
    sprites,
    monitors: def.monitors
  };
  rt.monitors = def.monitors.map((m) => ({ ...m }));
  $in('pname').value = def.name;
  rt.selected = null;
  /* the new project may have other extensions: rebuild the palette when its first target opens */
  toolboxForStage = null;
  clearPen();
  invalidateBackdrop();
  resetRuntime();
  resetStats();
  resetMissionHint();
  const p = rt.proj;
  selectTarget(def.cur === -1 ? p.stage : (p.sprites[Math.min(Math.max(def.cur, 0), p.sprites.length - 1)] as Target));
  renderStagePane();
  renderExts();
  dirty();
  scheduleSave();
}

/** replace the open project; the old project can be brought back with the Undo button */
export function replaceProject(raw: unknown, msg: string): void {
  const prev = serialize();
  loadDef(raw);
  setTab('code');
  toast(msg, () => {
    loadDef(JSON.parse(prev));
    toast(tr('Previous project restored.'));
  });
}

export function loadExample(k: string): void {
  const ex = EXAMPLES[k];
  if (!ex) return;
  replaceProject({ ...ex(), pristine: true }, tr('Project loaded. Press Run!'));
}

const uniqName = (base: string): string => {
  let n = base,
    i = 1;
  while (project().sprites.some((s) => s.name === n)) n = base + ++i;
  return n;
};
/** add a sprite wearing `costume`; `more` are extra costumes it can switch to (a character's poses) */
export function addSprite(costume: string, name?: string, more: readonly string[] = []): void {
  const p = project();
  if (p.sprites.length >= MAX_SPRITES) {
    toast(tr('At most {n} sprites per project.', { n: MAX_SPRITES }));
    return;
  }
  const sp = mkSprite(
    uniqName(name || spriteName(costume)),
    costume,
    Math.round((Math.random() - 0.5) * 280),
    Math.round((Math.random() - 0.5) * 180),
    { sounds: [FIRST_SOUND] }
  );
  for (const c of more) if (!sp.costumes.includes(c)) sp.costumes.push(c);
  p.sprites.push(sp);
  selectTarget(sp);
  toast(tr('{name} added. Give it its own code!', { name: sp.name }));
}

/** a copy of sprite `t`: its costumes, sounds and code, placed a little to the side (Scratch's "duplicate") */
export function duplicateSprite(t: Target): void {
  const p = project();
  if (p.sprites.length >= MAX_SPRITES) {
    toast(tr('At most {n} sprites per project.', { n: MAX_SPRITES }));
    return;
  }
  saveCur();
  const base = t.name.replace(/\d+$/, '').slice(0, 12) || tr('Sprite');
  let name = base + 2,
    i = 2;
  while (p.sprites.some((s) => s.name === name)) name = base + ++i;
  const sp = mkSprite(name, t.home.costume, t.home.x, t.home.y, {
    xml: t.xml,
    costumes: [...t.costumes],
    sounds: [...t.sounds]
  });
  Object.assign(sp.home, t.home, {
    x: Math.max(-240, Math.min(240, t.home.x + 20)),
    y: Math.max(-180, Math.min(180, t.home.y - 20))
  });
  resetLive(sp);
  p.sprites.splice(p.sprites.indexOf(t) + 1, 0, sp);
  selectTarget(sp);
  toast(tr('{name} added.', { name: sp.name }));
}

/** When the app opens: load the saved project (migrating v1 if needed) or the starter example. Returns true if a saved project was loaded. */
export function loadSaved(): boolean {
  const s = savedText();
  if (s) {
    try {
      const raw: unknown = JSON.parse(s);
      /* old-format project: keep a copy of the original before it is overwritten as v2, so nothing is lost */
      if (raw && typeof raw === 'object' && !('schemaVersion' in raw) && !storage.get(KEY_BACKUP_V1))
        storage.set(KEY_BACKUP_V1, s);
      loadDef(raw);
      return true;
    } catch (e) {
      /* don't overwrite a project we can't read (e.g. from a newer version): keep a copy first */
      storage.set(KEY_UNREADABLE, s);
      console.warn('Saved project could not be opened; loading an example.', e);
    }
  }
  const ex = EXAMPLES.square;
  if (ex) loadDef({ ...ex(), pristine: true });
  return false;
}

/* ---------- messages (broadcast / when I receive) ---------- */
/** message names on the blocks open in the editor (not saved to the target yet) */
function liveMessages(): string[] {
  if (!ws) return [];
  const l: string[] = [];
  for (const b of ws.getAllBlocks(false))
    if (b.type === 'ev_recv' || b.type === 'ev_msgmenu') l.push(String(b.getFieldValue('M') ?? ''));
  return l;
}
