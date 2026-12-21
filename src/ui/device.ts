/* A real board on a USB cable: ESP32 family, ESP8266/D1 mini and Pico/Pico W over Web Serial
   (docs/adr/0010, docs/adr/0013) and micro:bit over WebUSB (docs/adr/0012). Connect/Disconnect, Run and Stop on the board, Save to board (ESP main.py) or
   Download .hex (micro:bit), the MicroPython code panel that follows the blocks, and the board's
   print() lines in the Serial Monitor. Everything stays in the browser. Browsers that can't reach a
   board over a cable get a plain message and the simulator keeps working. */
import { toMicroPython } from '../codegen/micropython';
import { EspError, EspLink, serialSupport, type LinkError, type OutputKind } from '../hardware/esp-serial';
import { downloadHex, MicrobitError, MicrobitLink, usbSupport, type MicrobitLinkError } from '../hardware/microbit-usb';
import { download } from './filemenu';
import { boardById } from '../hardware/boards';
import { saveJson } from '../editor/workspace';
import { app } from '../app/state';
import { t } from '../i18n';
import { $, toast } from './dom';
import { clearConsole, printLine } from './board';
import { onPane, openPane, setPaneAvailable, showPane } from './dock';

let link: EspLink | MicrobitLink | null = null;
/** flashing progress for the micro:bit, 0-100, or null when not flashing */
let flashPct: number | null = null;
/** an error note that stays until the next try, so render() does not wipe it */
let stickyNote: string | null = null;
/** the board the sticky note belongs to, so it never shows for another board */
let stickyBoard = '';
/** the board restarts after Save: losing the port then is expected */
let savedAt = 0;
let busy = false;
let listener: () => void = () => {};
/** told when the board starts or ends a program, or connects or disconnects (the status chip follows it) */
export function setDeviceListener(fn: () => void): void {
  listener = fn;
}

const board = () => boardById(app.proj?.board ?? '');
const isEsp = () => board().device === 'micropython';
const isMicrobit = () => board().device === 'microbit-flash';
const canDevice = () => isEsp() || isMicrobit();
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
      /* the next step depends on the board: how MicroPython gets onto it differs per family */
      if (board().id === 'esp8266' || board().id === 'd1mini')
        return t(
          'The board did not answer. Check the USB cable, press its RST button, then try again. If it still does not answer, it may not have MicroPython yet. Ask a teacher to install the official MicroPython firmware for ESP8266 with Thonny or esptool, then connect again.'
        );
      if (board().family === 'rp2')
        return t(
          'The board did not answer. Check the USB cable, then try again. If it still does not answer, it may not have MicroPython yet. Ask a teacher to hold the BOOTSEL button while plugging it in, then copy the official MicroPython UF2 file for {board} onto the RPI-RP2 drive. Connect again after the board restarts.',
          { board: board().name }
        );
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

/** why this browser can't reach a micro:bit over WebUSB, and what to do instead */
export function usbSupportMessage(reason: 'insecure' | 'ios' | 'browser'): string {
  switch (reason) {
    case 'ios':
      return t(
        'iPhone and iPad cannot connect to a micro:bit over a cable. Use Chrome or Edge on a laptop, or download the .hex file instead.'
      );
    case 'insecure':
      return t(
        'Connecting a micro:bit only works when EduBlock is opened from an https address. You can still download the .hex file.'
      );
    default:
      return t(
        'This browser cannot connect to a micro:bit over a cable. Use Chrome or Edge on a laptop, or download the .hex file instead.'
      );
  }
}
/** a message a student can act on, for each way a micro:bit step can fail */
export function microbitMessage(code: MicrobitLinkError | string): string {
  switch (code) {
    case 'cancelled':
      return t(
        'No micro:bit was chosen. Press Connect and pick your micro:bit from the list. If it is not in the list, try another cable. Some cables only charge.'
      );
    case 'busy':
      return t('The micro:bit is in use by another app or tab. Close it, then try again.');
    case 'wrong-board':
      return t('That does not look like a micro:bit. Unplug it, then connect your micro:bit.');
    case 'lost':
      return t('The micro:bit stopped answering. Check the cable, press its reset button, then connect again.');
    case 'flash-failed':
      return t('Putting the program on the board did not finish. Keep the cable plugged in and press Run again.');
    case 'unsupported':
      return usbSupportMessage('browser');
    default:
      return t('Could not reach the micro:bit. Connect it again.');
  }
}

function output(text: string, kind: OutputKind): void {
  if (kind === 'info') printLine(t('The program on the board was stopped.'), 'info');
  else printLine(text, kind);
}

async function connectMicrobit(): Promise<void> {
  const s = usbSupport();
  if (!s.ok) {
    note(usbSupportMessage(s.reason), true);
    toast(usbSupportMessage(s.reason));
    return;
  }
  busy = true;
  stickyNote = null;
  stickyBoard = board().id;
  render();
  try {
    link = await MicrobitLink.request({
      onOutput: (text) => printLine(text, 'out'),
      onState: () => listener(),
      onProgress: (pct) => {
        flashPct = pct;
        render();
      },
      onClose: (why) => {
        link = null;
        flashPct = null;
        render();
        if (why === 'lost') toast(microbitMessage('lost'));
      }
    });
    clearConsole();
    printLine(t('Connected to micro:bit. Run puts your program on the board.'), 'info');
  } catch (e) {
    link = null;
    const code = e instanceof MicrobitError ? e.code : 'not-open';
    stickyNote = microbitMessage(code);
    stickyBoard = board().id;
    note(stickyNote, true);
    if (code !== 'cancelled') toast(microbitMessage(code));
  } finally {
    busy = false;
    render();
  }
}

async function connect(): Promise<void> {
  if (isMicrobit()) return connectMicrobit();
  const s = serialSupport();
  if (!s.ok) {
    note(supportMessage(s.reason), true);
    toast(supportMessage(s.reason));
    return;
  }
  busy = true;
  stickyNote = null;
  stickyBoard = board().id;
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
    if (code !== 'cancelled') {
      stickyNote = linkMessage(code);
      stickyBoard = board().id;
      note(stickyNote, true);
      toast(linkMessage(code));
    }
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
  if (!onDevice() || !link || busy) return onDevice();
  const { code, unsupported } = toMicroPython(saveJson(), board().id);
  clearConsole();
  showPane('console');
  if (link instanceof MicrobitLink) {
    busy = true;
    flashPct = 0;
    render();
    printLine(t('Putting your program on the micro:bit…'), 'info');
    if (unsupported.length)
      printLine(t('Some blocks do not run on the real board yet and are skipped. See the MicroPython tab.'), 'info');
    try {
      await link.flashProgram(code);
      printLine(t('Done! Your program is on the micro:bit and runs by itself.'), 'info');
    } catch (e) {
      printLine(microbitMessage(e instanceof MicrobitError ? e.code : 'flash-failed'), 'err');
    } finally {
      busy = false;
      flashPct = null;
      render();
    }
    return true;
  }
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
  if (!onDevice() || !link || busy) return;
  try {
    await link.stop();
    if (link instanceof MicrobitLink)
      printLine(
        t('The program on the micro:bit was stopped. It will run again if you press the reset button.'),
        'info'
      );
  } catch (e) {
    printLine(
      link instanceof MicrobitLink
        ? microbitMessage(e instanceof MicrobitError ? e.code : 'lost')
        : linkMessage(e instanceof EspError ? e.code : 'not-open'),
      'err'
    );
  }
  render();
}

/** Download .hex: the universal file a student drags onto the MICROBIT drive (any browser) */
async function downloadHexFile(): Promise<void> {
  if (!isMicrobit() || busy) return;
  busy = true;
  render();
  try {
    const { code, unsupported } = toMicroPython(saveJson(), board().id);
    const hex = await downloadHex(code);
    const name = (app.proj?.name ?? 'edublock').replace(/[^A-Za-z0-9 _-]/g, '').trim() || 'edublock';
    download(new Blob([hex], { type: 'text/plain' }), `${name}.hex`);
    stickyNote = t('.hex file downloaded. Drag it onto the MICROBIT drive.');
    stickyBoard = board().id;
    if (unsupported.length)
      toast(t('Some blocks do not run on the real board yet and are skipped. See the MicroPython tab.'));
  } catch {
    note(t('The .hex file could not be made. Try again.'), true);
  } finally {
    busy = false;
    render();
  }
}
async function saveToDevice(): Promise<void> {
  if (!onDevice() || !(link instanceof EspLink) || busy) return;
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
const pyOpen = () => openPane() === 'py';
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
  save.hidden = !on || isMicrobit();
  save.disabled = busy;
  const hex = $<HTMLButtonElement>('hexBtn');
  hex.hidden = !isMicrobit();
  hex.disabled = busy;
  $('hexLbl').textContent = t('Download .hex');
  const prog = $<HTMLProgressElement>('flashProg');
  prog.hidden = flashPct === null;
  if (flashPct !== null) prog.value = flashPct;
  $<HTMLSelectElement>('boardSel').disabled = on || busy;
  setPaneAvailable('py', dev);
  $('consLbl').textContent = dev ? t('Serial Monitor') : t('Console');
  document.body.classList.toggle('ondevice', on);
  listener();
  if (!dev) {
    if (board().upload === 'cpp')
      note(
        t(
          '{board} runs C++, not MicroPython. Uploading to it waits for a compile server; for now, try your program here.',
          { board: board().name }
        )
      );
    else note(t('Connecting this board comes in a later update. For now, try your program here.'));
    return;
  }
  if (isMicrobit()) {
    const s = usbSupport();
    if (flashPct !== null)
      note(t('Putting your program on the micro:bit… {pct}% Do not unplug the cable yet.', { pct: flashPct }));
    else if (!s.ok) note(usbSupportMessage(s.reason), true);
    else if (on) note(t('micro:bit is connected. Run puts your program on the board, and it stays there.'));
    else if (stickyNote && stickyBoard === board().id) note(stickyNote);
    else note(t('Connect your micro:bit with a USB cable, then press Connect.'));
  } else {
    const s = serialSupport();
    if (!s.ok) note(supportMessage(s.reason), true);
    else if (on)
      note(t('{board} is connected. Run runs your program on the board; Stop stops it.', { board: board().name }));
    else if (stickyNote && stickyBoard === board().id) note(stickyNote);
    else
      note(
        t('Connect an {board} with MicroPython over a USB cable to run your program on the real board.', {
          board: board().name
        })
      );
  }
  if (pyOpen()) refreshCode();
}

export function initDevice(): void {
  $('connectBtn').onclick = () => void (onDevice() ? disconnect() : connect());
  $('saveDevBtn').onclick = () => void saveToDevice();
  $('hexBtn').onclick = () => void downloadHexFile();
  onPane((p) => {
    if (p === 'py') refreshCode();
  });
  $('copyPy').onclick = () => {
    const text = $('pyCode').textContent ?? '';
    void navigator.clipboard?.writeText(text).then(
      () => toast(t('Code copied.')),
      () => toast(t('Could not copy the code.'))
    );
  };
}
