/* Main controls: Run/Stop, status, theme, block size, Turbo, phone layout. */
import { boardLed, modulesChanged } from './modules';
import { componentsChanged } from './components';
import { compile, isActive, run, setHost, start, stopAll, type RuntimeHost } from '../runtime/engine';
import {
  editAction,
  highlight,
  resize,
  saveJson,
  setLargeBlocks,
  setTheme,
  zoom,
  zoomReset
} from '../editor/workspace';
import { storage } from '../storage/local';
import { t } from '../i18n';
import { $, toast } from './dom';
import { scheduleSave } from '../app/project';
import { evalMissions } from './missions';
import { markChoice } from './menubar';
import { clearConsole, print } from './board';
import { showLeds } from './simulator';
import { isMuted, setMuted, tone } from './audio';
import {
  codeEdited,
  deviceNeedsFirmware,
  deviceRunning,
  liveDevice,
  needsFirmwareLabel,
  onDevice,
  runOnDevice,
  setDeviceListener,
  stopDevice
} from './device';

const KEY_THEME = 'kb3-theme';
const stored = storage.get(KEY_THEME);
export let dark = stored ? stored === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;

export function setView(v: string): void {
  document.body.dataset.view = v;
  if (v === 'code') setTimeout(resize, 30);
}
export function applyTheme(): void {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  setTheme(dark);
  markChoice('setMenu', 'look', dark ? 'dark' : 'light');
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
/** Edit → Turbo mode: loops pause less often (for this visit only) */
export function setTurbo(on: boolean): void {
  run.turbo = on;
  $('turboItem').setAttribute('aria-checked', String(on));
  $('turboChip').hidden = !on;
  toast(on ? t('Turbo mode is on: loops run much faster.') : t('Turbo mode is off.'));
}

export function status(): void {
  if (deviceNeedsFirmware()) {
    document.body.classList.toggle('running', false);
    $('chip').className = 'chip wait';
    $('chipT').textContent = needsFirmwareLabel();
    return;
  }
  if (liveDevice()) {
    /* Arduino live: the program runs in the browser and drives the real pins (ADR-0015) */
    const r = isActive();
    document.body.classList.toggle('running', r);
    document.querySelectorAll<HTMLButtonElement>('.stopBtn').forEach((b) => (b.disabled = !(run.armed || r)));
    $('chip').className = 'chip' + (r ? ' run' : '');
    $('chipT').textContent = r ? t('Running live on the board') : t('Board connected');
    return;
  }
  if (onDevice()) {
    const r = deviceRunning();
    document.body.classList.toggle('running', r);
    document.querySelectorAll<HTMLButtonElement>('.stopBtn').forEach((b) => (b.disabled = false));
    $('chip').className = 'chip' + (r ? ' run' : '');
    $('chipT').textContent = r ? t('Running on the board') : t('Board connected');
    return;
  }
  const running = isActive();
  document.body.classList.toggle('running', running);
  document.querySelectorAll<HTMLButtonElement>('.stopBtn').forEach((b) => (b.disabled = !(run.armed || running)));
  $('chip').className = 'chip' + (running ? ' run' : run.armed ? ' wait' : '');
  $('chipT').textContent = running ? t('Running') : run.armed ? t('Waiting for a button') : t('Ready');
}

function showError(e: unknown) {
  console.error(e);
  const d = String((e as { message?: unknown } | null)?.message ?? e);
  const m = /is not defined|Unexpected|is not a function/.test(d)
    ? t('A block is incomplete or unknown. (Details: {d})', { d })
    : t('Something went wrong: {d}', { d });
  const el = $('err');
  el.textContent = m;
  el.style.display = 'block';
}

const host: RuntimeHost = {
  highlight,
  print,
  display: showLeds,
  tone,
  modules() {
    modulesChanged();
    boardLed();
    componentsChanged();
  },
  changed() {
    status();
    evalMissions();
  },
  error: showError
};

/** quiet = started again by itself after a change (no messages, no switch to the board view) */
export function runProject(quiet = false): void {
  stopAll();
  if (onDevice() && !liveDevice()) {
    /* a real board is connected: the program runs there (the simulator stays still) */
    if (!quiet)
      void runOnDevice().then(() => {
        status();
        if (innerWidth <= 900) setView('board');
      });
    return;
  }
  const { scripts, loose } = compile(saveJson());
  if (!scripts.length) {
    if (!quiet)
      toast(
        loose
          ? t('Your blocks are not inside "on start", "forever" or a block that starts with "on".')
          : t('No code yet. Start with "on start" or "forever" from the Basic category.')
      );
    return;
  }
  $('err').style.display = 'none';
  clearConsole();
  start(scripts);
  if (quiet) return;
  if (loose) toast(t('Some blocks do nothing because they are not inside "on start", "forever" or an event block.'));
  if (innerWidth <= 900) setView('board');
}
let restartT: ReturnType<typeof setTimeout> | undefined;
/** The code changed: like the board after a new upload, a running simulator starts the new program by itself. */
export function codeChanged(): void {
  codeEdited();
  if (!run.armed && !isActive()) return;
  clearTimeout(restartT);
  restartT = setTimeout(() => {
    if (run.armed || isActive()) runProject(true);
  }, 700);
}

export function initControls(): void {
  setHost(host);
  setDeviceListener(status);
  document.querySelectorAll<HTMLElement>('.flagBtn').forEach((b) => (b.onclick = () => runProject()));
  document.querySelectorAll<HTMLElement>('.stopBtn').forEach(
    (b) =>
      (b.onclick = () => {
        stopAll();
        void stopDevice().then(status);
      })
  );
  $('undoBtn').onclick = () => editAction('undo');
  $('redoBtn').onclick = () => editAction('redo');
  const mute = $('muteBtn');
  mute.onclick = () => {
    setMuted(!isMuted());
    mute.setAttribute('aria-pressed', String(isMuted()));
    mute.setAttribute('aria-label', isMuted() ? t('Sound on') : t('Sound off'));
    mute.title = mute.getAttribute('aria-label') ?? '';
    mute.querySelector('use')?.setAttribute('href', isMuted() ? '#i-mute' : '#i-sound');
  };
  const full = $('fullBtn');
  full.onclick = () => {
    const on = !document.body.classList.contains('bigsim');
    document.body.classList.toggle('bigsim', on);
    full.setAttribute('aria-pressed', String(on));
    full.setAttribute('aria-label', on ? t('Smaller simulator') : t('Bigger simulator'));
    full.title = full.getAttribute('aria-label') ?? '';
    setTimeout(resize, 50);
  };
  $('zIn').onclick = () => zoom(1);
  $('zOut').onclick = () => zoom(-1);
  $('zReset').onclick = zoomReset;
  document
    .querySelectorAll<HTMLElement>('.bnav button')
    .forEach((b) => (b.onclick = () => setView(b.dataset.v ?? 'code')));
  $('pname').oninput = scheduleSave;
}
export { run };
