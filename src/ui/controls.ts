/* Main controls: Run/Stop, status, keyboard, click & drag on the stage, theme, phone layout. */
import { ac } from '../assets/sounds';
import {
  compile,
  isActive,
  keys,
  mouse,
  run,
  setHost,
  start,
  stopAll,
  trigger,
  type RuntimeHost
} from '../runtime/engine';
import { dirty, hit, invalidateBackdrop, stagePoint } from '../runtime/stage';
import { rt } from '../runtime/state';
import { highlight, resize, setLargeBlocks, setTheme, zoom, zoomReset } from '../editor/workspace';
import { isPaletteHidden, setPaletteHidden } from '../editor/palette';
import { storage } from '../storage/local';
import { t } from '../i18n';
import { $, $in, caption, icon, toast } from './dom';
import { project } from '../app/state';
import { saveCur, scheduleSave, selectTarget } from '../app/project';
import { renderSprites, renderStagePane, syncProps, updateThumb } from './panels';
import { evalMissions } from './missions';
import { markChoice } from './menubar';

const KEY_THEME = 'kb3-theme';
const KEY_BLOCKS_HIDDEN = 'kb3-blocks-hidden';
const stored = storage.get(KEY_THEME);
export let dark = stored ? stored === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;

export function setView(v: string): void {
  document.body.dataset.view = v;
  if (v === 'code') setTimeout(resize, 30);
}
/** Show or hide the palette; the choice is remembered for the next visit. */
function setBlocksHidden(hidden: boolean, remember = true): void {
  setPaletteHidden(hidden);
  if (remember) storage.set(KEY_BLOCKS_HIDDEN, hidden ? '1' : '0');
  $('blocksBtn').setAttribute('aria-pressed', String(!hidden));
  setTimeout(resize, 30);
}
export function applyTheme(): void {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  setTheme(dark);
  markChoice('setMenu', 'look', dark ? 'dark' : 'light');
  invalidateBackdrop();
  dirty();
}

/** Settings → Colours */
export function setDark(d: boolean): void {
  dark = d;
  storage.set(KEY_THEME, dark ? 'dark' : 'light');
  applyTheme();
}

const KEY_SIZE = 'kb3-blocksize';
export const largeBlocks = (): boolean => storage.get(KEY_SIZE) === 'large';
/** Settings → Block size (remembered on this computer) */
export function setBlockSize(large: boolean): void {
  storage.set(KEY_SIZE, large ? 'large' : 'normal');
  setLargeBlocks(large);
  markChoice('setMenu', 'size', large ? 'large' : 'normal');
}
/** Edit → Turbo mode: loops don't wait for the screen after every move (for this visit only) */
export function setTurbo(on: boolean): void {
  run.turbo = on;
  $('turboItem').setAttribute('aria-checked', String(on));
  $('turboChip').hidden = !on;
  toast(on ? t('Turbo mode is on: loops run much faster.') : t('Turbo mode is off.'));
}

export function status(): void {
  const running = isActive();
  document.body.classList.toggle('running', running);
  document.querySelectorAll<HTMLButtonElement>('.stopBtn').forEach((b) => (b.disabled = !(rt.armed || running)));
  $('chip').className = 'chip' + (running ? ' run' : rt.armed ? ' wait' : '');
  $('chipT').textContent = running ? t('Running') : rt.armed ? t('Waiting for action') : t('Ready');
}

/** Presentation mode: hide the editor and fill the screen with the stage.
 *  The Fullscreen API hides the browser's own bars when the browser allows it;
 *  the CSS overlay is the fallback for browsers (notably Chrome Android) that refuse it. */
function enterPresent(): void {
  document.body.classList.add('present');
  $('presentExit').setAttribute('aria-label', t('Exit full screen'));
  $('presentExit').title = t('Exit full screen');
  /* Fullscreen the document, not the stage element: Chrome forces a fullscreen
     element to 100vw x 100vh, which would stretch the 4:3 stage into letterbox. */
  const el = document.documentElement;
  const req = el.requestFullscreen?.bind(el);
  if (!req) return;
  req().catch(() => {
    /* CSS presentation mode already covers the screen; no error for the student. */
  });
}

function leavePresent(exitBrowser = true): void {
  document.body.classList.remove('present');
  if (exitBrowser && document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
  setTimeout(resize, 30);
}

function showError(e: unknown) {
  console.error(e);
  const d = String((e as { message?: unknown } | null)?.message ?? e);
  const m = /is not defined|Unexpected|is not a function/.test(d)
    ? t('Blip is confused: a block is incomplete or unknown. (Details: {d})', { d })
    : t('Something went wrong: {d}', { d });
  const el = $('err');
  el.textContent = m;
  el.style.display = 'block';
}

const host: RuntimeHost = {
  highlight,
  openAsk(onOk) {
    const bar = $('askbar'),
      inp = $in('askin'),
      okBtn = $('askok');
    bar.classList.add('on');
    inp.value = '';
    setTimeout(() => inp.focus(), 30);
    const ok = () => onOk(inp.value);
    okBtn.onclick = ok;
    inp.onkeydown = (e) => {
      if (e.key === 'Enter') ok();
    };
    return () => {
      bar.classList.remove('on');
      okBtn.onclick = null;
      inp.onkeydown = null;
    };
  },
  led: (c) => {
    $('led').style.background = c;
  },
  note: (t) => {
    $('note').textContent = t;
  },
  caption,
  costumeChanged: updateThumb,
  backdropChanged: renderStagePane,
  changed() {
    status();
    evalMissions();
  },
  error: showError
};

export function runProject(): void {
  stopAll();
  saveCur();
  const { scripts, loose } = compile(project());
  if (!scripts.length) {
    toast(
      loose
        ? t('Your blocks are not attached under a yellow block from the Events category.')
        : t('No code yet. Start with a yellow block from the Events category.')
    );
    return;
  }
  $('err').style.display = 'none';
  $('led').style.background = '#ddd';
  $('note').textContent = '–';
  $('caption').classList.remove('on');
  ac(); /* sound may only start after a user action */
  start(scripts);
  syncProps();
  renderSprites();
  renderStagePane();
  if (loose) toast(t('Some blocks do nothing because they are not attached under a yellow block.'));
  if (innerWidth <= 900) setView('stage');
}

function initStagePointer() {
  const cv = $<HTMLCanvasElement>('stage');
  let drag: { sp: import('../runtime/model').Target; dx: number; dy: number } | null = null;
  cv.addEventListener('pointerdown', (e) => {
    const [px, py] = stagePoint(cv, e);
    mouse.down = true;
    mouse.x = px;
    mouse.y = py;
    const sp = hit(px, py);
    if (rt.armed) {
      trigger((s) => (sp ? s.kind === 'click' && s.sp === sp : s.kind === 'stageclick'));
      return;
    }
    if (!sp) return;
    if (sp !== rt.selected) selectTarget(sp);
    drag = { sp, dx: sp.live.x - px, dy: sp.live.y - py };
    cv.setPointerCapture(e.pointerId);
    cv.style.cursor = 'grabbing';
  });
  cv.addEventListener('pointermove', (e) => {
    const [px, py] = stagePoint(cv, e);
    mouse.x = px;
    mouse.y = py;
    if (!drag) return;
    drag.sp.home.x = drag.sp.live.x = Math.max(-240, Math.min(240, Math.round(px + drag.dx)));
    drag.sp.home.y = drag.sp.live.y = Math.max(-180, Math.min(180, Math.round(py + drag.dy)));
    syncProps();
    dirty();
  });
  const endDrag = () => {
    mouse.down = false;
    if (drag) {
      drag = null;
      cv.style.cursor = 'default';
      scheduleSave();
    }
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
}

export function initControls(): void {
  setHost(host);
  document.querySelectorAll<HTMLElement>('.flagBtn').forEach((b) => (b.onclick = runProject));
  document.querySelectorAll<HTMLElement>('.stopBtn').forEach((b) => (b.onclick = stopAll));
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.key === 'Escape' && document.body.classList.contains('present')) {
      leavePresent();
      return;
    }
    keys.add(e.key);
    if (trigger((s) => s.kind === 'key' && s.arg === e.key)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.key));
  addEventListener('blur', () => keys.clear());
  setInterval(() => {
    if (isActive() || rt.armed) syncProps();
  }, 250);
  initStagePointer();
  $('zIn').onclick = () => zoom(1);
  $('zOut').onclick = () => zoom(-1);
  $('zReset').onclick = zoomReset;
  document
    .querySelectorAll<HTMLElement>('.bnav button')
    .forEach((b) => (b.onclick = () => setView(b.dataset.v ?? 'code')));
  $('sizeBtn').onclick = () => {
    const small = document.body.classList.toggle('stage-small');
    $('sizeBtn').innerHTML = icon(small ? 'normal' : 'small');
    $('sizeBtn').setAttribute('aria-pressed', String(small));
    setTimeout(resize, 30); /* the code area changed width */
  };
  $('blocksBtn').onclick = () => setBlocksHidden(!isPaletteHidden());
  setBlocksHidden(storage.get(KEY_BLOCKS_HIDDEN) === '1', false);
  $('presentBtn').onclick = () => enterPresent();
  $('presentExit').onclick = () => leavePresent();
  /* The browser may exit full screen with its own UI (or Esc); keep our overlay in sync. */
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('present')) leavePresent(false);
  });
  $('pname').oninput = scheduleSave;
}
export { run };
