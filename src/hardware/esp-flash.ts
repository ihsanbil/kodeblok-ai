/* Install MicroPython on an ESP8266 board (NodeMCU, Wemos D1 mini) from the browser, with
   esptool-js (Espressif, Apache-2.0) over Web Serial (docs/adr/0014).
   The order is the safety rule and must not change:
     pick the port -> check the chip really is an ESP8266 -> load the firmware ->
     read the whole flash and hand it to the saver as a backup file -> only then erase ->
     write the firmware at 0x0 -> reset -> check the board answers the MicroPython REPL.
   If the backup cannot be read or saved, nothing is erased. The ROM bootloader of the ESP8266
   cannot be overwritten, so a failed flash can always be retried.
   The loader sits behind a small interface so the flow is tested with a fake; the real
   esptool-js adapter is loaded lazily and never enters the first bundle. */
import { EspLink, type PortLike } from './esp-serial';

/** the official MicroPython firmware that ships with EduBlock (self-hosted, MIT) */
export const ESP8266_FIRMWARE = {
  version: '1.29.0',
  file: 'ESP8266_GENERIC-20260824-v1.29.0.bin',
  bytes: 643424,
  sha256: '94bfdf94a6c48ac5dfe79203577baad61a58c2525cc39a010b934a6666d4c551'
} as const;

export type InstallStage = 'backup' | 'erasing' | 'writing' | 'verifying';
export type InstallErrorCode =
  | 'cancelled'
  | 'busy'
  | 'denied'
  | 'wrong-chip'
  | 'backup-failed'
  | 'firmware-failed'
  | 'erase-failed'
  | 'flash-failed'
  | 'verify-failed'
  | 'not-open';
export class InstallError extends Error {
  constructor(
    readonly code: InstallErrorCode,
    /** what the board actually reported, for the message (for example the detected chip) */
    readonly detail = ''
  ) {
    super(code);
  }
}

/** the part of esptool-js the installer needs, so tests can fake it */
export interface EspLoaderLike {
  /** connect, identify the chip, start the stub; returns the chip name and its flash size */
  main(): Promise<{ chip: string; flashSize: number; flashSizeLabel: string }>;
  readFlash(address: number, size: number, onPacket?: (written: number, total: number) => void): Promise<Uint8Array>;
  eraseFlash(): Promise<void>;
  writeFlash(options: {
    data: Uint8Array;
    address: number;
    flashSizeLabel: string;
    onProgress?: (written: number, total: number) => void;
  }): Promise<void>;
  hardReset(): Promise<void>;
  disconnect(): Promise<void>;
}

export interface InstallOptions {
  /** hand the backup of the old flash to the user as a file; must finish before anything is erased */
  saveBackup: (file: { name: string; bytes: Uint8Array }) => Promise<void> | void;
  onProgress?: (stage: InstallStage, pct: number) => void;
  /** installer log lines for the Serial Monitor, so a failure says what the board reported */
  onLog?: (line: string) => void;
  /** seams for tests */
  serial?: { requestPort(): Promise<PortLike> };
  createLoader?: (port: PortLike, onLog?: (line: string) => void) => Promise<EspLoaderLike>;
  loadFirmware?: () => Promise<Uint8Array>;
  verifyRepl?: (port: PortLike) => Promise<boolean>;
  now?: () => Date;
}

const pct = (written: number, total: number) =>
  total > 0 ? Math.max(0, Math.min(100, Math.round((written / total) * 100))) : 0;

/** "20261221-1416" for the backup file name */
function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** the bundled official firmware, checked against its recorded size and hash before it is written */
export async function loadBundledFirmware(): Promise<Uint8Array> {
  const url = (await import('../assets/esp8266/ESP8266_GENERIC-20260824-v1.29.0.bin?url')).default;
  const res = await fetch(url);
  if (!res.ok) throw new InstallError('firmware-failed');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length !== ESP8266_FIRMWARE.bytes || bytes[0] !== 0xe9) throw new InstallError('firmware-failed');
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (hex !== ESP8266_FIRMWARE.sha256) throw new InstallError('firmware-failed');
  }
  return bytes;
}

/** after the reset: open the port again and ask the board for the MicroPython raw REPL */
export async function verifyMicroPython(port: PortLike): Promise<boolean> {
  const link = new EspLink(port, { onOutput: () => {}, chunkDelay: 0, timeout: 3000 });
  try {
    await link.open();
    /* the board may still be booting and formatting its filesystem on the first start */
    for (let i = 0; i < 3; i++) {
      if ((await link.handshake()) === 'connected') return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    await link.close().catch(() => {});
  }
}

/**
 * Install MicroPython on the ESP8266 board the student picks. Resolves with the backup file name
 * once the board answers the REPL; throws InstallError with a code the UI turns into words.
 */
export async function installMicroPythonEsp8266(opts: InstallOptions): Promise<{ backupName: string }> {
  const serial = opts.serial ?? (globalThis.navigator as { serial?: { requestPort(): Promise<PortLike> } }).serial;
  if (!serial) throw new InstallError('not-open');
  let port: PortLike;
  try {
    port = await serial.requestPort();
  } catch (e) {
    throw new InstallError((e as Error)?.name === 'SecurityError' ? 'denied' : 'cancelled');
  }
  const progress = (stage: InstallStage, p: number) => opts.onProgress?.(stage, p);
  let loader: EspLoaderLike | null = null;
  let disconnected = false;
  const disconnect = async () => {
    if (!loader || disconnected) return;
    disconnected = true;
    await loader.disconnect().catch(() => {});
  };
  try {
    loader = await (opts.createLoader ?? createEspToolLoader)(port, opts.onLog);
    let chip: string, flashSize: number, flashSizeLabel: string;
    try {
      ({ chip, flashSize, flashSizeLabel } = await loader.main());
    } catch (e) {
      if (e instanceof InstallError) throw e;
      /* the port would not open or the chip would not sync: another app, or a charge-only cable */
      throw new InstallError('busy');
    }
    /* never write ESP8266 firmware to another chip, and never guess the flash size */
    if (chip !== 'ESP8266' || !(flashSize >= 2 * 1024 * 1024))
      throw new InstallError('wrong-chip', flashSizeLabel ? `${chip}, flash ${flashSizeLabel}` : chip);

    let firmware: Uint8Array;
    try {
      firmware = await (opts.loadFirmware ?? loadBundledFirmware)();
    } catch {
      throw new InstallError('firmware-failed');
    }
    if (!firmware.length || firmware[0] !== 0xe9) throw new InstallError('firmware-failed');

    /* the backup comes first: read the whole flash and save it before anything is erased */
    progress('backup', 0);
    let backup: Uint8Array;
    try {
      backup = await loader.readFlash(0, flashSize, (w, total) => progress('backup', pct(w, total)));
    } catch {
      throw new InstallError('backup-failed');
    }
    /* a backup that is not a real flash image must never unlock the erase: the first byte of
       an ESP8266 image is 0xe9, and a dead flash read comes back as all zeros or all ones */
    if (backup.length !== flashSize || backup[0] !== 0xe9) throw new InstallError('backup-failed');
    let varied = false;
    for (let i = 1; i < Math.min(backup.length, 65536); i++) {
      if (backup[i] !== backup[0]) {
        varied = true;
        break;
      }
    }
    if (!varied) throw new InstallError('backup-failed');
    const backupName = `esp8266-backup-${stamp((opts.now ?? (() => new Date()))())}.bin`;
    try {
      await opts.saveBackup({ name: backupName, bytes: backup });
    } catch {
      throw new InstallError('backup-failed');
    }
    progress('backup', 100);

    progress('erasing', 0);
    try {
      await loader.eraseFlash();
    } catch {
      throw new InstallError('erase-failed');
    }
    progress('writing', 0);
    try {
      await loader.writeFlash({
        data: firmware,
        address: 0,
        flashSizeLabel,
        onProgress: (w, total) => progress('writing', pct(w, total))
      });
    } catch {
      throw new InstallError('flash-failed');
    }
    progress('writing', 100);
    await loader.hardReset().catch(() => {});
    await disconnect();

    progress('verifying', 0);
    const ok = await (opts.verifyRepl ?? verifyMicroPython)(port);
    if (!ok) throw new InstallError('verify-failed');
    progress('verifying', 100);
    return { backupName };
  } finally {
    await disconnect();
  }
}

/** the real esptool-js adapter, loaded only when a student installs firmware */
export async function createEspToolLoader(port: PortLike, onLog?: (line: string) => void): Promise<EspLoaderLike> {
  const { ESPLoader, Transport } = await import('esptool-js');
  const transport = new Transport(port as never, false);
  const loader = new ESPLoader({
    transport,
    /* Raising the baud rate lost the flash chip on a real NodeMCU V3 (Flash ID: 0 at both
       460800 and 230400), so never change it: install at the ROM rate. Slower, but it holds. */
    baudrate: 115200,
    romBaudrate: 115200,
    terminal: { clean: () => {}, writeLine: (line: string) => onLog?.(line), write: () => {} }
  });
  return {
    async main() {
      await loader.main();
      const label = await loader.detectFlashSize();
      const m = /^(\d+)(KB|MB)$/.exec(label ?? '');
      if (m) {
        return {
          chip: loader.chip.CHIP_NAME,
          flashSize: Number(m[1]) * (m[2] === 'MB' ? 1024 * 1024 : 1024),
          flashSizeLabel: label ?? ''
        };
      }
      /* Some NodeMCU boards report Flash ID 0 to the stub even though their program runs
         from flash. NodeMCU and D1 mini boards carry 4 MB, so read the backup at that size
         and let the backup content check decide: a dead read fails before anything is erased. */
      onLog?.('Flash size not detected; reading a 4 MB backup and checking it before erasing.');
      return { chip: loader.chip.CHIP_NAME, flashSize: 4 * 1024 * 1024, flashSizeLabel: '4MB' };
    },
    readFlash: (address, size, onPacket) =>
      loader.readFlash(address, size, (_packet, progress, total) => onPacket?.(progress, total)),
    eraseFlash: async () => {
      await loader.eraseFlash();
    },
    writeFlash: ({ data, address, flashSizeLabel, onProgress }) =>
      loader.writeFlash({
        fileArray: [{ data, address }],
        flashMode: 'dio',
        flashFreq: '40m',
        flashSize: flashSizeLabel as never,
        eraseAll: false,
        compress: true,
        reportProgress: (_i, written, total) => onProgress?.(written, total)
      }),
    hardReset: () => loader.after('hard_reset'),
    disconnect: () => transport.disconnect()
  };
}
