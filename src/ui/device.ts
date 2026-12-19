/* A real ESP32 on a USB cable (docs/adr/0010-esp32-micropython.md): Connect/Disconnect, Run and Stop on the board,
   Save to board (main.py), the MicroPython code panel that follows the blocks, and the board's print() lines in the
   Serial Monitor. Everything stays in the browser. Browsers that can't reach a board over a cable get a plain
   message and the simulator keeps working. */
import { toMicroPython } from '../codegen/micropython';
import { EspError, EspLink, serialSupport, type LinkError, type OutputKind } from '../hardware/esp-serial';
import { boardById } from '../hardware/boards';
import { saveJson } from '../editor/workspace';
import { app } from '../app/state';
import { t } from '../i18n';
import { $, toast } from './dom';
import { clearConsole, printLine } from './board';

let link: EspLink | null = null;
/** the board restarts after Save: losing the port then is expected */
let savedAt = 0;
let busy = false;
let listener: () => void = () => {};
/** told when the board starts or ends a program, or connects or disconnects (the status chip follows it) */
export function setDeviceListener(fn: () => void): void {
  listener = fn;
}

const board = () => boardById(app.proj?.board ?? '');
const canDevice = () => board().device === 'micropython';
/** the program runs on the real board (connected, and the project's board can run MicroPython from here) */
export const onDevice = (): boolean => !!link?.isOpen && canDevice();
export const deviceRunning = (): boolean => onDevice() && !!link?.running;

/** a message a student can act on, for each way a step can fail */
export function linkMessage(code: LinkError | string): string {
  switch (code) {
    case 'busy':
      return t(
        'The board is in use by another app (for example Thonny or Arduino IDE). Close that app, then try again.'
      );
    case 'denied':
      return t('The browser did not allow access to the USB port.');
    case 'no-answer':
      return t(
        'The board did not answer. Check that it has MicroPython on it, press its EN (reset) button, then try again.'
      );
    case 'lost':
      return t('The board was disconnected. Check the USB cable, then connect again.');
    default:
      return t('Could not reach the board. Connect it again.');
  }
}
/** why this browser can't reach a board over a cable, and what to do instead */
export function supportMessage(reason: 'insecure' | 'android' | 'ios' | 'browser'): string {
  switch (reason) {
    case 'android':
      return t(
        'Chrome on Android cannot open a board over a USB cable on this device yet (Google is adding it from Chrome 148 on Android 17, on devices that support it). Try your program in the simulator for now, or connect the board from Chrome or Edge on a laptop.'
      );
    case 'ios':
      return t('iPhone and iPad cannot connect to a board over a cable. Use Chrome or Edge on a laptop or computer.');
    case 'insecure':
      return t('Connecting a board only works when EduBlock is opened from an https address.');
    default:
      return t(
        'This browser cannot connect to a board over a cable. Use the newest Chrome or Edge on a laptop or computer.'
      );
  }
}

function output(text: string, kind: OutputKind): void {
  if (kind === 'info') printLine(t('The program on the board was stopped.'), 'info');
  else printLine(text, kind);
}

async function connect(): Promise<void> {
  const s = serialSupport();
  if (!s.ok) {
    note(supportMessage(s.reason), true);
    toast(supportMessage(s.reason));
    return;
  }
  busy = true;
  render();
  try {
    link = await EspLink.request({
      onOutput: output,
      onState: () => listener(),
      onClose: (why) => {
        const restarting = Date.now() - savedAt < 8000;
        link = null;
        render();
        if (why === 'lost')
          toast(
            restarting
              ? t('The board restarted with your program. Connect again to see what it prints.')
              : linkMessage('lost')
          );
      }
    });
    clearConsole();
    printLine(t('Connected to {board}. Run now runs your program on the board.', { board: board().name }), 'info');
  } catch (e) {
    link = null;
    const code = e instanceof EspError ? e.code : 'not-open';
    if (code !== 'cancelled') toast(linkMessage(code));
  } finally {
    busy = false;
    render();
  }
}
async function disconnect(): Promise<void> {
  const l = link;
  link = null;
  try {
    await l?.close();
  } catch {
    /* already closed */
  }
  render();
}

/** Run with a board connected: the blocks as MicroPython, sent to the board. Returns false to use the simulator. */
export async function runOnDevice(): Promise<boolean> {
  if (!onDevice() || !link) return false;
  const { code, unsupported } = toMicroPython(saveJson(), board().id);
  clearConsole();
  printLine(t('Running on {board}…', { board: board().name }), 'info');
  if (unsupported.length)
    printLine(t('Some blocks do not run on the real board yet and are skipped. See the MicroPython tab.'), 'info');
  try {
    await link.run(code);
  } catch (e) {
    printLine(linkMessage(e instanceof EspError ? e.code : 'not-open'), 'err');
  }
  render();
  return true;
}
/** Stop: the program on the board stops too */
export async function stopDevice(): Promise<void> {
  if (!onDevice() || !link) return;
  try {
    await link.stop();
  } catch (e) {
    printLine(linkMessage(e instanceof EspError ? e.code : 'not-open'), 'err');
  }
}
async function saveToDevice(): Promise<void> {
  if (!onDevice() || !link || busy) return;
  const { code } = toMicroPython(saveJson(), board().id);
  busy = true;
  render();
  printLine(t('Saving your program to the board as main.py…'), 'info');
  try {
    savedAt = Date.now();
    await link.save(code);
    printLine(t('Saved. The board restarts and runs your program by itself, even without the computer.'), 'info');
  } catch (e) {
    savedAt = 0;
    printLine(linkMessage(e instanceof EspError ? e.code : 'not-open'), 'err');
  } finally {
    busy = false;
    render();
  }
}

function note(text: string, warn = false): void {
  const el = $('boardNote');
  el.textContent = text;
  el.classList.toggle('warn', warn);
}

/* ---------- the MicroPython tab ---------- */
let pyT: ReturnType<typeof setTimeout> | undefined;
function showTab(py: boolean): void {
  $('consTab').classList.toggle('on', !py);
  $('pyTab').classList.toggle('on', py);
  $('consTab').setAttribute('aria-selected', String(!py));
  $('pyTab').setAttribute('aria-selected', String(py));
  $('consPane').hidden = py;
  $('pyPane').hidden = !py;
  $('clearConsole').hidden = py;
  $('copyPy').hidden = !py;
  if (py) refreshCode();
}
const pyOpen = () => !$('pyPane').hidden;
/** the code panel follows the blocks (read only) */
export function refreshCode(): void {
  if (!canDevice()) return;
  $('pyCode').textContent = toMicroPython(saveJson(), board().id).code;
}
/** the blocks changed: update the code panel a moment later */
export function codeEdited(): void {
  if (!canDevice() || !pyOpen()) return;
  clearTimeout(pyT);
  pyT = setTimeout(refreshCode, 250);
}

/** show what the chosen board can do with a cable */
export function render(): void {
  const dev = canDevice();
  const on = onDevice();
  const c = $<HTMLButtonElement>('connectBtn');
  c.disabled = !dev || busy;
  c.classList.toggle('on', on);
  $('connectLbl').textContent = on ? t('Disconnect') : t('Connect');
  const save = $<HTMLButtonElement>('saveDevBtn');
  save.hidden = !on;
  save.disabled = busy;
  $('pyTab').hidden = !dev;
  $('consLbl').textContent = dev ? t('Serial Monitor') : t('Console');
  if (!dev && pyOpen()) showTab(false);
  document.body.classList.toggle('ondevice', on);
  listener();
  if (!dev) {
    note(t('Connecting this board comes in a later update. For now, try your program here.'));
    return;
  }
  const s = serialSupport();
  if (!s.ok) note(supportMessage(s.reason), true);
  else if (on)
    note(t('{board} is connected. Run runs your program on the board; Stop stops it.', { board: board().name }));
  else
    note(
      t('Connect an {board} with MicroPython over a USB cable to run your program on the real board.', {
        board: board().name
      })
    );
  if (pyOpen()) refreshCode();
}

export function initDevice(): void {
  $('connectBtn').onclick = () => void (onDevice() ? disconnect() : connect());
  $('saveDevBtn').onclick = () => void saveToDevice();
  $('consTab').onclick = () => showTab(false);
  $('pyTab').onclick = () => showTab(true);
  $('copyPy').onclick = () => {
    const text = $('pyCode').textContent ?? '';
    void navigator.clipboard?.writeText(text).then(
      () => toast(t('Code copied.')),
      () => toast(t('Could not copy the code.'))
    );
  };
}
