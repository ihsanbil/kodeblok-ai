/* A real board on a USB cable: ESP32 family, ESP8266/D1 mini and Pico/Pico W over Web Serial
   (docs/adr/0010, docs/adr/0013) and micro:bit over WebUSB (docs/adr/0012). Connect/Disconnect, Run and Stop on the board, Save to board (ESP main.py) or
   Download .hex (micro:bit), the MicroPython code panel that follows the blocks, and the board's
   print() lines in the Serial Monitor. Everything stays in the browser. Browsers that can't reach a
   board over a cable get a plain message and the simulator keeps working. */
import { toMicroPython } from '../codegen/micropython';
import { toArduino } from '../codegen/arduino';
import {
  FirmataError,
  FirmataLink,
  PIN_MODE,
  arduinoAnalogChannel,
  arduinoPinNumber,
  type FirmataErrorCode
} from '../hardware/firmata';
import {
  ArduinoInstallError,
  arduinoTargetOf,
  installArduinoFirmware,
  type ArduinoInstallErrorCode,
  type ArduinoInstallStage
} from '../hardware/arduino-flash';
import { setLiveBoard, type LiveBoardSink } from '../runtime/engine';
import { EspError, EspLink, serialSupport, type LinkError, type OutputKind } from '../hardware/esp-serial';
import {
  InstallError,
  installMicroPython,
  installTargetOf,
  type InstallErrorCode,
  type InstallStage
} from '../hardware/esp-flash';
import { downloadHex, MicrobitError, MicrobitLink, usbSupport, type MicrobitLinkError } from '../hardware/microbit-usb';
import { download } from './filemenu';
import { boardById } from '../hardware/boards';
import { saveJson } from '../editor/workspace';
import { app } from '../app/state';
import { t } from '../i18n';
import { $, bindModal, toast } from './dom';
import { clearConsole, printLine } from './board';
import { onPane, openPane, setPaneAvailable, showPane } from './dock';

let link: EspLink | MicrobitLink | FirmataLink | null = null;
/** flashing progress (micro:bit program or MicroPython install), 0-100, or null when not flashing */
let flashPct: number | null = null;
/** which install step is running, for the note under the buttons */
let installStage: InstallStage | ArduinoInstallStage | null = null;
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
const isArduino = () => board().device === 'firmata';
/** boards EduBlock can install MicroPython on from the browser (docs/adr/0014) */
const canInstall = () => !!installTargetOf(board().id);
/** boards EduBlock can install its own Firmata board program on (docs/adr/0015) */
const canInstallArduino = () => !!arduinoTargetOf(board().id);
const canDevice = () => isEsp() || isMicrobit() || isArduino();
/** the port is open, but the board has no firmware EduBlock can run: Run cannot reach it */
export const deviceNeedsFirmware = (): boolean =>
  (link instanceof EspLink || link instanceof FirmataLink) && link.isOpen && link.needsFirmware;
/** the program runs on the real board (connected with firmware, ready for Run) */
export const onDevice = (): boolean => !!link?.isOpen && canDevice() && !deviceNeedsFirmware();
/** Arduino live mode: the program runs in the browser and drives the board's pins (ADR-0015) */
export const liveDevice = (): boolean => onDevice() && link instanceof FirmataLink;
export const deviceRunning = (): boolean => onDevice() && !!link?.running;
/** chip text while the board has no firmware EduBlock can run, named per family */
export const needsFirmwareLabel = (): string =>
  isArduino() ? t('Board needs its program') : t('Board needs MicroPython');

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
    case 'needs-firmware':
      /* the next step depends on the board: how the firmware gets onto it differs per family */
      if (isArduino())
        return t(
          'This board does not have the EduBlock board program yet, so Run cannot reach it. Press Install board program to put it on the board, then connect again.'
        );
      if (canInstall())
        return t(
          'This board does not have MicroPython yet, so Run cannot reach it. Press Install MicroPython to put it on the board, then connect again.'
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

/** a message a student can act on, for each way an Arduino step can fail */
export function firmataMessage(code: FirmataErrorCode | string): string {
  switch (code) {
    case 'cancelled':
      return t(
        'No board was chosen. Press Connect and pick your board from the list. If it is not in the list, try another cable. Some cables only charge.'
      );
    case 'busy':
      return t('The board is in use by another app (for example Arduino IDE). Close that app, then try again.');
    case 'denied':
      return t('The browser did not allow access to the USB port.');
    case 'wrong-board':
      return t(
        'That board answered, but it is not the board you chose at the top. Check the board you chose, then connect again.'
      );
    case 'lost':
      return t('The board was disconnected. Check the USB cable, then connect again.');
    case 'needs-firmware':
      return linkMessage('needs-firmware');
    default:
      return t('Could not reach the board. Connect it again.');
  }
}

/** a message a student can act on, for each way installing the Arduino board program can fail */
export function arduinoInstallMessage(code: ArduinoInstallErrorCode | string, detail = ''): string {
  switch (code) {
    case 'cancelled':
      return t(
        'No board was chosen. Press Install board program and pick your board from the list. If it is not in the list, try another cable. Some cables only charge.'
      );
    case 'busy':
      return t(
        'The board did not answer. It may be in use by another app (for example Arduino IDE). Close that app, check the USB cable, press the RESET button, then try again.'
      );
    case 'denied':
      return t('The browser did not allow access to the USB port.');
    case 'wrong-chip':
      return detail
        ? t(
            'That board reported {detail}, not the board you chose. Nothing was written. Check the board you chose at the top, then try again.',
            { detail }
          )
        : t(
            'That does not look like the board you chose. Nothing was written. Check the board you chose at the top, then try again.'
          );
    case 'backup-failed':
      return t(
        'The backup of the board could not be saved, so nothing was written. Check the USB cable, then try again.'
      );
    case 'firmware-failed':
      return t(
        'The board program file in EduBlock could not be read. Nothing was written. Reload the page, then try again.'
      );
    case 'flash-failed':
      return t(
        'Installing did not finish. The board is not broken: keep the cable plugged in, press the RESET button, and press Install board program again.'
      );
    case 'verify-failed':
      return t(
        'The board program was written, but the board did not answer yet. Press the RESET button, then press Connect. If it still does not answer, install again.'
      );
    default:
      return t('Could not reach the board. Connect it again.');
  }
}

/** a message a student can act on, for each way installing MicroPython can fail */
export function installMessage(code: InstallErrorCode | string, detail = ''): string {
  switch (code) {
    case 'cancelled':
      return t(
        'No board was chosen. Press Install MicroPython and pick your board from the list. If it is not in the list, try another cable. Some cables only charge.'
      );
    case 'busy':
      return t(
        'The board did not answer. It may be in use by another app (for example Thonny or Arduino IDE). Close that app, check the USB cable, press the RST button, then try again.'
      );
    case 'denied':
      return t('The browser did not allow access to the USB port.');
    case 'wrong-chip':
      return detail
        ? t(
            'That board reported {detail}, not the board you chose with enough flash. Nothing was erased. Check the board you chose at the top, then try again.',
            { detail }
          )
        : t(
            'That does not look like the board you chose. Nothing was erased. Check the board you chose at the top, then try again.'
          );
    case 'backup-failed':
      return t(
        'The backup of the board could not be saved, so nothing was erased. Check the USB cable, then try again.'
      );
    case 'firmware-failed':
      return t(
        'The MicroPython file in EduBlock could not be read. Nothing was erased. Reload the page, then try again.'
      );
    case 'erase-failed':
    case 'flash-failed':
      return t(
        'Installing did not finish. The board is not broken: keep the cable plugged in, press the RST button, and press Install MicroPython again.'
      );
    case 'verify-failed':
      return t(
        'MicroPython was written, but the board did not answer yet. Press the RST button, then press Connect. If it still does not answer, install again.'
      );
    default:
      return t('Could not reach the board. Connect it again.');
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

/** the runtime sink for Arduino live mode: block pin names become Firmata pin numbers (ADR-0015) */
function firmataSink(link: FirmataLink): LiveBoardSink {
  const boardId = board().id;
  let toneNoted = false;
  const num = (pin: string) => arduinoPinNumber(boardId, pin);
  return {
    digitalWrite(pin, value) {
      const n = num(pin);
      if (n === null) return;
      link.setPinMode(n, PIN_MODE.output);
      link.digitalWrite(n, value);
    },
    analogWrite(pin, duty1023) {
      const n = num(pin);
      if (n === null) return;
      link.setPinMode(n, PIN_MODE.pwm);
      link.analogWrite(n, Math.max(0, Math.min(255, Math.round((duty1023 * 255) / 1023))));
    },
    servoWrite(pin, angle) {
      const n = num(pin);
      if (n !== null) link.servoWrite(n, angle);
    },
    builtinLed(on) {
      const n = num(board().ledPin ?? 'D13');
      if (n === null) return;
      link.setPinMode(n, PIN_MODE.output);
      link.digitalWrite(n, on ? 1 : 0);
    },
    pinPull(pin, pull) {
      const n = num(pin);
      if (n !== null) link.setPinMode(n, pull === 'up' ? PIN_MODE.pullup : PIN_MODE.input);
    },
    pinTone() {
      /* Firmata has no tone command: the note sounds in the browser only, said once per connect */
      if (!toneNoted) {
        toneNoted = true;
        printLine(
          t(
            'Tone blocks do not sound on the Arduino board in live mode. They sound here, and on the board in the .ino program.'
          ),
          'info'
        );
      }
      return false;
    },
    digitalRead(pin) {
      const n = num(pin);
      return n === null ? null : link.digitalRead(n);
    },
    analogRead(pin) {
      const ch = arduinoAnalogChannel(boardId, pin);
      return ch === null ? null : link.analogRead(ch);
    },
    pinButton(pin) {
      const n = num(pin);
      if (n === null) return null;
      link.setPinMode(n, PIN_MODE.pullup);
      const v = link.digitalRead(n);
      return v === null ? null : v === 0;
    },
    serial(text) {
      link.sendString(text);
    },
    stopOutputs() {
      if (link.isOpen) link.stopOutputs();
    }
  };
}

async function connectArduino(): Promise<void> {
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
    link = await FirmataLink.request(board().id, {
      onString: (text) => printLine(text, 'out'),
      onState: () => listener(),
      onClose: (why) => {
        setLiveBoard(null);
        link = null;
        render();
        if (why === 'lost') toast(firmataMessage('lost'));
      }
    });
    clearConsole();
    const firmata = link as FirmataLink;
    if ((await firmata.handshake()) === 'needs-firmware') {
      showPane('console');
      printLine(linkMessage('needs-firmware'), 'info');
    } else {
      setLiveBoard(firmataSink(firmata));
      printLine(
        t('Connected to {board}. Run drives the real pins while the cable stays plugged in.', {
          board: board().name
        }),
        'info'
      );
    }
  } catch (e) {
    setLiveBoard(null);
    link = null;
    const code = e instanceof FirmataError ? e.code : 'not-open';
    if (code !== 'cancelled') {
      stickyNote = firmataMessage(code);
      stickyBoard = board().id;
      note(stickyNote, true);
      toast(firmataMessage(code));
    }
  } finally {
    busy = false;
    render();
  }
}

async function connect(): Promise<void> {
  if (isMicrobit()) return connectMicrobit();
  if (isArduino()) return connectArduino();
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
    /* ask for the MicroPython REPL before claiming the board is ready: a board with another
       program on it prints to the monitor, but Run cannot reach it (docs/adr/0014) */
    const esp = link as EspLink;
    if ((await esp.handshake()) === 'needs-firmware') {
      showPane('console');
      printLine(linkMessage('needs-firmware'), 'info');
    } else {
      printLine(t('Connected to {board}. Run now runs your program on the board.', { board: board().name }), 'info');
    }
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
  setLiveBoard(null);
  if (l instanceof FirmataLink && l.isOpen) l.stopOutputs();
  try {
    await l?.close();
  } catch {
    /* already closed */
  }
  render();
}

/** Run with a board connected: the blocks as MicroPython, sent to the board. Returns false to use the simulator. */
export async function runOnDevice(): Promise<boolean> {
  if (liveDevice()) return false; /* Arduino live: controls runs the program in the browser */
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
    await (link as EspLink).run(code);
  } catch (e) {
    printLine(linkMessage(e instanceof EspError ? e.code : 'not-open'), 'err');
  }
  render();
  return true;
}
/** Stop: the program on the board stops too */
export async function stopDevice(): Promise<void> {
  if (!onDevice() || !link || busy) return;
  if (link instanceof FirmataLink) {
    link.stopOutputs();
    render();
    return;
  }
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
/** Download .ino: the blocks as an Arduino sketch, the legacy exit for a teacher with Arduino IDE */
function downloadInoFile(): void {
  if (!isArduino() || busy) return;
  const { code, unsupported } = toArduino(saveJson(), board().id);
  const name = (app.proj?.name ?? 'edublock').replace(/[^A-Za-z0-9 _-]/g, '').trim() || 'edublock';
  download(new Blob([code], { type: 'text/plain' }), `${name}.ino`);
  stickyNote = t('.ino file downloaded. It is the same program as an Arduino sketch; Run here needs no Arduino IDE.');
  stickyBoard = board().id;
  if (unsupported.length)
    toast(t('Some blocks do not run on the real board yet and are skipped. See the Arduino tab.'));
  render();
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

/** Install MicroPython on the chosen board: backup file first, then erase and flash (docs/adr/0014) */
async function installArduino(): Promise<void> {
  if (!canInstallArduino() || busy) return;
  const s = serialSupport();
  if (!s.ok) {
    note(supportMessage(s.reason), true);
    toast(supportMessage(s.reason));
    return;
  }
  busy = true;
  stickyNote = null;
  stickyBoard = board().id;
  installStage = 'backup';
  flashPct = 0;
  render();
  try {
    if (link) await disconnect();
    showPane('console');
    printLine(
      t('Installing the EduBlock board program {version} on {board}…', {
        version: arduinoTargetOf(board().id)?.version ?? '',
        board: board().name
      }),
      'info'
    );
    const { backupName } = await installArduinoFirmware({
      boardId: board().id,
      saveBackup: ({ name, bytes }) => {
        download(new Blob([bytes as BlobPart], { type: 'text/plain' }), name);
        printLine(t('Backup saved as {name}. Now the board program is written.', { name }), 'info');
      },
      onLog: (line) => printLine(line, 'info'),
      onProgress: (stage, pct) => {
        if (stage !== installStage || pct !== flashPct) {
          installStage = stage;
          flashPct = pct;
          render();
        }
      }
    });
    stickyNote = t(
      'The board program is installed. The backup of the old program is in {name}. Press Connect to run your program on the board.',
      { name: backupName }
    );
    stickyBoard = board().id;
    printLine(stickyNote, 'info');
    toast(t('The board program is installed. Press Connect.'));
  } catch (e) {
    const code = e instanceof ArduinoInstallError ? e.code : 'flash-failed';
    const detail = e instanceof ArduinoInstallError ? e.detail : '';
    stickyNote = arduinoInstallMessage(code, detail);
    stickyBoard = board().id;
    note(stickyNote, true);
    printLine(stickyNote, 'err');
    if (code !== 'cancelled') toast(arduinoInstallMessage(code, detail));
  } finally {
    busy = false;
    installStage = null;
    flashPct = null;
    render();
  }
}

async function installFirmware(): Promise<void> {
  if (isArduino()) return installArduino();
  if (!canInstall() || busy) return;
  const s = serialSupport();
  if (!s.ok) {
    note(supportMessage(s.reason), true);
    toast(supportMessage(s.reason));
    return;
  }
  busy = true;
  stickyNote = null;
  stickyBoard = board().id;
  installStage = 'backup';
  flashPct = 0;
  render();
  try {
    /* the installer opens the port itself, so let go of the monitor connection first */
    if (link) await disconnect();
    showPane('console');
    printLine(
      t('Installing MicroPython {version} on {board}…', {
        version: installTargetOf(board().id)?.version ?? '',
        board: board().name
      }),
      'info'
    );
    const { backupName } = await installMicroPython({
      boardId: board().id,
      saveBackup: ({ name, bytes }) => {
        download(new Blob([bytes as BlobPart], { type: 'application/octet-stream' }), name);
        printLine(t('Backup saved as {name}. Now the board is erased.', { name }), 'info');
      },
      onLog: (line) => printLine(line, 'info'),
      onProgress: (stage, pct) => {
        if (stage !== installStage || pct !== flashPct) {
          installStage = stage;
          flashPct = pct;
          render();
        }
      }
    });
    stickyNote = t(
      'MicroPython is installed. The backup of the old program is in {name}. Press Connect to run your program on the board.',
      {
        name: backupName
      }
    );
    stickyBoard = board().id;
    printLine(stickyNote, 'info');
    toast(t('MicroPython is installed. Press Connect.'));
  } catch (e) {
    const code = e instanceof InstallError ? e.code : 'flash-failed';
    const detail = e instanceof InstallError ? e.detail : '';
    stickyNote = installMessage(code, detail);
    stickyBoard = board().id;
    note(stickyNote, true);
    printLine(stickyNote, 'err');
    if (code !== 'cancelled') toast(installMessage(code, detail));
  } finally {
    busy = false;
    installStage = null;
    flashPct = null;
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
  $('pyCode').textContent = isArduino()
    ? toArduino(saveJson(), board().id).code
    : toMicroPython(saveJson(), board().id).code;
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
  const needsFw = deviceNeedsFirmware();
  const c = $<HTMLButtonElement>('connectBtn');
  c.disabled = !dev || busy;
  c.classList.toggle('on', on);
  $('connectLbl').textContent = on || needsFw ? t('Disconnect') : t('Connect');
  const save = $<HTMLButtonElement>('saveDevBtn');
  save.hidden = !on || isMicrobit();
  save.disabled = busy;
  const hex = $<HTMLButtonElement>('hexBtn');
  hex.hidden = !isMicrobit();
  hex.disabled = busy;
  $('hexLbl').textContent = t('Download .hex');
  const install = $<HTMLButtonElement>('installFwBtn');
  install.hidden = !(canInstall() || canInstallArduino()) || on;
  install.disabled = busy;
  install.classList.toggle('run', needsFw);
  $('installFwLbl').textContent = isArduino() ? t('Install board program') : t('Install MicroPython');
  const ino = $<HTMLButtonElement>('inoBtn');
  ino.hidden = !isArduino();
  ino.disabled = busy;
  $('inoLbl').textContent = t('Download .ino');
  $('pyTab').textContent = isArduino() ? t('Arduino') : t('MicroPython');
  const prog = $<HTMLProgressElement>('flashProg');
  prog.hidden = flashPct === null;
  if (flashPct !== null) prog.value = flashPct;
  $<HTMLSelectElement>('boardSel').disabled = on || needsFw || busy;
  setPaneAvailable('py', dev);
  $('consLbl').textContent = dev ? t('Serial Monitor') : t('Console');
  document.body.classList.toggle('ondevice', on);
  listener();
  if (!dev) {
    note(t('Connecting this board comes in a later update. For now, try your program here.'));
    return;
  }
  if (isArduino()) {
    const s = serialSupport();
    if (installStage === 'backup')
      note(t('Saving a backup of the board… {pct}% Do not unplug the cable yet.', { pct: flashPct ?? 0 }));
    else if (installStage === 'writing')
      note(t('Installing the board program… {pct}% Do not unplug the cable yet.', { pct: flashPct ?? 0 }));
    else if (installStage === 'verifying') note(t('Checking the board…'));
    else if (!s.ok) note(supportMessage(s.reason), true);
    else if (needsFw) note(linkMessage('needs-firmware'), true);
    else if (on)
      note(
        t('{board} is connected. Run drives the real pins while the cable stays plugged in.', {
          board: board().name
        })
      );
    else if (stickyNote && stickyBoard === board().id) note(stickyNote);
    else note(t('Connect an {board} with a USB cable to run your program on the real pins.', { board: board().name }));
    if (pyOpen()) refreshCode();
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
    if (installStage === 'backup')
      note(t('Saving a backup of the board… {pct}% Do not unplug the cable yet.', { pct: flashPct ?? 0 }));
    else if (installStage === 'erasing') note(t('Erasing the board… Do not unplug the cable yet.'));
    else if (installStage === 'writing')
      note(t('Installing MicroPython… {pct}% Do not unplug the cable yet.', { pct: flashPct ?? 0 }));
    else if (installStage === 'verifying') note(t('Checking the board…'));
    else if (!s.ok) note(supportMessage(s.reason), true);
    else if (needsFw) note(linkMessage('needs-firmware'), true);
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
  $('connectBtn').onclick = () => void (onDevice() || deviceNeedsFirmware() ? disconnect() : connect());
  $('saveDevBtn').onclick = () => void saveToDevice();
  $('hexBtn').onclick = () => void downloadHexFile();
  $('inoBtn').onclick = () => downloadInoFile();
  const closeFw = bindModal('fwModal', 'fwClose');
  $('fwCancel').onclick = closeFw;
  $('installFwBtn').onclick = () => {
    if (busy) return;
    const s = serialSupport();
    if (!s.ok) {
      note(supportMessage(s.reason), true);
      toast(supportMessage(s.reason));
      return;
    }
    if (isArduino()) {
      $('fwTitle').textContent = t('Install the board program on {board}?', { board: board().name });
      $('fwBody').textContent = t(
        'This first saves a backup file of the program on the board, then replaces it with the EduBlock board program so Run can drive the pins. Your blocks in EduBlock stay safe. The program runs while the cable stays plugged in. Keep the cable plugged in until it finishes.'
      );
    } else {
      $('fwTitle').textContent = t('Install MicroPython on {board}?', { board: board().name });
      $('fwBody').textContent = t(
        'This first saves a backup file of everything on the board, then erases the board, including the program saved on it, and installs MicroPython. Your blocks in EduBlock stay safe. Keep the cable plugged in until it finishes.'
      );
    }
    $('fwModal').classList.add('on');
  };
  $('fwOk').onclick = () => {
    closeFw();
    void installFirmware();
  };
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
