/* Install MicroPython on an ESP8266 (NodeMCU, Wemos D1 mini) or ESP32 / ESP32-S3 / ESP32-C3
   board from the browser, with esptool-js (Espressif, Apache-2.0) over Web Serial (docs/adr/0014).
   The order is the safety rule and must not change:
     pick the port -> check the chip matches the chosen board -> load the firmware ->
     read the whole flash and hand it to the saver as a backup file -> only then erase ->
     write the firmware at its chip offset -> reset -> check the board answers the REPL.
   If the backup cannot be read or saved, nothing is erased. The ROM bootloader of these chips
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

/** one installable board: the chip it must report, and its official firmware (self-hosted, MIT).
    Offsets are from the MicroPython download pages: ESP32 classic at 0x1000, S3/C3 and ESP8266
    at 0x0. Firmware files are the v1.29.0 stable builds from micropython.org. */
export interface InstallTarget {
  chip: string;
  version: string;
  file: string;
  bytes: number;
  sha256: string;
  offset: number;
  backupPrefix: string;
}
export const INSTALL_TARGETS: Record<string, InstallTarget> = {
  esp8266: { chip: 'ESP8266', ...ESP8266_FIRMWARE, offset: 0, backupPrefix: 'esp8266' },
  d1mini: { chip: 'ESP8266', ...ESP8266_FIRMWARE, offset: 0, backupPrefix: 'esp8266' },
  esp32: {
    chip: 'ESP32',
    version: '1.29.0',
    file: 'ESP32_GENERIC-20260824-v1.29.0.bin',
    bytes: 1790544,
    sha256: 'e67ad6015a0a504c1fec9aa9bbf589d0432ed28e62546f4f8dd8a147f8bd95f6',
    offset: 0x1000,
    backupPrefix: 'esp32'
  },
  esp32s3: {
    chip: 'ESP32-S3',
    version: '1.29.0',
    file: 'ESP32_GENERIC_S3-20260824-v1.29.0.bin',
    bytes: 1783296,
    sha256: '1dd9dcd27ba2d6a1cb7f7b49a063f46d3d807d68b0151161233920228285e300',
    offset: 0,
    backupPrefix: 'esp32s3'
  },
  esp32c3: {
    chip: 'ESP32-C3',
    version: '1.29.0',
    file: 'ESP32_GENERIC_C3-20260824-v1.29.0.bin',
    bytes: 1754736,
    sha256: 'bf72ed9eb88ad3a8f49d02c3d371f9ea34c90a8a303aeb9e324d8efd4a2a655a',
    offset: 0,
    backupPrefix: 'esp32c3'
  }
};
export const installTargetOf = (boardId: string): InstallTarget | undefined => INSTALL_TARGETS[boardId];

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

/** what a loader connection found: the chip, and whether its flash chip answered */
export interface LoaderInfo {
  chip: string;
  flashSize: number;
  flashSizeLabel: string;
  /** false when the flash chip did not answer (Flash ID 0), so no size could be detected */
  flashDetected: boolean;
  mode: 'stub' | 'rom';
}

/** the part of esptool-js the installer needs, so tests can fake it */
export interface EspLoaderLike {
  /** connect, identify the chip, start the stub; returns the chip name and its flash size */
  main(): Promise<LoaderInfo>;
  /** reset and reconnect to the ROM bootloader without the stub, then detect the flash there */
  mainRom(): Promise<LoaderInfo>;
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
  /** the board the student chose; its chip must match before anything is erased */
  boardId?: string;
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
const FIRMWARE_URLS: Record<string, () => Promise<{ default: string }>> = {
  'ESP8266_GENERIC-20260824-v1.29.0.bin': () => import('../assets/esp8266/ESP8266_GENERIC-20260824-v1.29.0.bin?url'),
  'ESP32_GENERIC-20260824-v1.29.0.bin': () => import('../assets/esp32/ESP32_GENERIC-20260824-v1.29.0.bin?url'),
  'ESP32_GENERIC_S3-20260824-v1.29.0.bin': () => import('../assets/esp32/ESP32_GENERIC_S3-20260824-v1.29.0.bin?url'),
  'ESP32_GENERIC_C3-20260824-v1.29.0.bin': () => import('../assets/esp32/ESP32_GENERIC_C3-20260824-v1.29.0.bin?url')
};
export async function loadBundledFirmware(
  target: InstallTarget = INSTALL_TARGETS['esp8266'] as InstallTarget
): Promise<Uint8Array> {
  const load = FIRMWARE_URLS[target.file];
  if (!load) throw new InstallError('firmware-failed');
  const url = (await load()).default;
  const res = await fetch(url);
  if (!res.ok) throw new InstallError('firmware-failed');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length !== target.bytes || bytes[0] !== 0xe9) throw new InstallError('firmware-failed');
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (hex !== target.sha256) throw new InstallError('firmware-failed');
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
 * Install MicroPython on the board the student picks. Resolves with the backup file name
 * once the board answers the REPL; throws InstallError with a code the UI turns into words.
 */
export async function installMicroPython(opts: InstallOptions): Promise<{ backupName: string }> {
  const target = installTargetOf(opts.boardId ?? 'esp8266');
  if (!target) throw new InstallError('wrong-chip', opts.boardId ?? '');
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
    const active = loader;
    const connect = async (rom: boolean): Promise<LoaderInfo> => {
      try {
        return rom ? await active.mainRom() : await active.main();
      } catch (e) {
        if (e instanceof InstallError) throw e;
        /* the port would not open or the chip would not sync: another app, or a charge-only cable */
        throw new InstallError(rom ? 'backup-failed' : 'busy');
      }
    };
    let info = await connect(false);
    /* On the owner's NodeMCU V3 the stub ran but the flash chip never answered it (Flash ID: 0 at
       every baud rate), while the old program still ran from that flash. The ROM bootloader is the
       fallback: reset into it without the stub and detect the flash there instead. */
    if (info.chip === 'ESP8266' && !info.flashDetected) {
      opts.onLog?.('The stub could not see the flash chip. Trying the ROM bootloader without the stub...');
      info = await connect(true);
    }
    const { chip, flashSize, flashSizeLabel } = info;
    /* never write one chip's firmware to another chip, and never guess the flash size */
    if (chip !== target.chip || !info.flashDetected || !(flashSize >= 2 * 1024 * 1024))
      throw new InstallError('wrong-chip', flashSizeLabel ? `${chip}, flash ${flashSizeLabel}` : chip);

    let firmware: Uint8Array;
    try {
      firmware = await (opts.loadFirmware ?? (() => loadBundledFirmware(target)))();
    } catch {
      throw new InstallError('firmware-failed');
    }
    if (!firmware.length || firmware[0] !== 0xe9) throw new InstallError('firmware-failed');

    /* the backup comes first: read the whole flash and save it before anything is erased.
       A backup that is not a real flash image must never unlock the erase: the first byte of
       image is 0xe9 (at 0x0, or at 0x1000 on the classic ESP32), and a dead flash read comes
       back as all zeros or all ones.
       The flash is read in 256 KB chunks with retries per chunk, never in one 4 MB call:
       esptool-js appends every 4 KB packet by copying the whole buffer so far, so one big
       read is quadratic copying that stalls the per-packet acknowledgement until the stub
       gives up (the owner's NodeMCU V3: flash detected, whole-flash read failed). A chunk
       that still fails after its retries stops the install before erase, and the exception
       message goes to the log so the next failure says why instead of just "backup-failed". */
    const BACKUP_CHUNK = 256 * 1024;
    const BACKUP_ATTEMPTS = 3;
    const errorDetail = (e: unknown): string => {
      const message = e instanceof Error ? e.message : String(e);
      /* exception text only, never backup bytes; keep it one printable log line */
      return message.replace(/[^\x20-\x7e]/g, '?').slice(0, 200) || 'unknown error';
    };
    const readBackup = async (): Promise<Uint8Array> => {
      progress('backup', 0);
      const backup = new Uint8Array(flashSize);
      for (let at = 0; at < flashSize; at += BACKUP_CHUNK) {
        const size = Math.min(BACKUP_CHUNK, flashSize - at);
        let chunk: Uint8Array | null = null;
        let lastError: unknown = null;
        for (let attempt = 1; attempt <= BACKUP_ATTEMPTS && !chunk; attempt++) {
          try {
            const read = await active.readFlash(at, size, (w) =>
              progress('backup', pct(at + Math.min(w, size), flashSize))
            );
            if (read.length !== size) throw new Error(`short read: ${read.length} of ${size} bytes`);
            chunk = read;
          } catch (e) {
            lastError = e;
            opts.onLog?.(
              `Backup read failed at 0x${at.toString(16)} (attempt ${attempt}/${BACKUP_ATTEMPTS}): ${errorDetail(e)}` +
                (attempt < BACKUP_ATTEMPTS ? '. Retrying...' : '')
            );
          }
        }
        if (!chunk) throw lastError instanceof Error ? lastError : new Error(errorDetail(lastError));
        backup.set(chunk, at);
        progress('backup', pct(at + size, flashSize));
      }
      if (backup.length !== flashSize || (backup[0] !== 0xe9 && backup[0x1000] !== 0xe9))
        throw new Error('backup is not a flash image');
      let varied = false;
      for (let i = 1; i < Math.min(backup.length, 65536); i++) {
        if (backup[i] !== backup[0]) {
          varied = true;
          break;
        }
      }
      if (!varied) throw new Error('backup is uniform');
      return backup;
    };
    let backup: Uint8Array;
    try {
      backup = await readBackup();
    } catch (e) {
      opts.onLog?.(`Backup read through the ${info.mode} failed: ${errorDetail(e)}. Nothing was erased.`);
      /* the ROM fallback is ESP8266-only; the ESP32 family stub reads flash normally */
      if (info.mode !== 'stub' || target.chip !== 'ESP8266') throw new InstallError('backup-failed');
      /* the stub saw the flash size but could not read it back: one ROM attempt, still before erase */
      opts.onLog?.('Reading the backup through the stub failed. Trying the ROM bootloader without the stub...');
      const rom = await connect(true);
      if (rom.chip !== 'ESP8266' || !rom.flashDetected || rom.flashSize !== flashSize)
        throw new InstallError('backup-failed');
      info = rom;
      try {
        backup = await readBackup();
      } catch (e) {
        opts.onLog?.(`Backup read through the ROM bootloader failed: ${errorDetail(e)}. Nothing was erased.`);
        throw new InstallError('backup-failed');
      }
    }
    const backupName = `${target.backupPrefix}-backup-${stamp((opts.now ?? (() => new Date()))())}.bin`;
    try {
      await opts.saveBackup({ name: backupName, bytes: backup });
    } catch (e) {
      opts.onLog?.(`Saving the backup file failed: ${errorDetail(e)}. Nothing was erased.`);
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
        address: target.offset,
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

/** the ESP8266 spelling, kept for the original callers and tests */
export const installMicroPythonEsp8266 = (opts: InstallOptions) => installMicroPython({ boardId: 'esp8266', ...opts });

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
  let mode: 'stub' | 'rom' = 'stub';
  let flashSizeBytes = 0;
  let stubEraseSize: ((offset: number, size: number) => number) | null = null;

  /* esptool-js 0.7.1 bug, ESP8266 only: the chip definition sets SPI_MOSI_DLEN_OFFS and
     SPI_MISO_DLEN_OFFS to 0 ("not in esp8266"), but runSpiflashCommand checks `!= null`, so it
     takes the ESP32 branch, writes the data lengths to SPI_CMD and never sets the ESP8266
     SPI_USR1 bit lengths. The JEDEC read then returns 0 bits: "Flash ID: 0" on a healthy board.
     Nulling the offsets selects the ESP8266 branch. The chip object is a library singleton, so
     this is done after every detectChip and is harmless for other chips (never nulled there). */
  const fixEsp8266SpiOffsets = () => {
    if (loader.chip.CHIP_NAME !== 'ESP8266') return;
    const chip = loader.chip as unknown as { SPI_MOSI_DLEN_OFFS: number | null; SPI_MISO_DLEN_OFFS: number | null };
    chip.SPI_MOSI_DLEN_OFFS = null;
    chip.SPI_MISO_DLEN_OFFS = null;
  };

  const info = async (m: 'stub' | 'rom'): Promise<LoaderInfo> => {
    const label = await loader.detectFlashSize();
    const match = /^(\d+)(KB|MB)$/.exec(label ?? '');
    flashSizeBytes = match ? Number(match[1]) * (match[2] === 'MB' ? 1024 * 1024 : 1024) : 0;
    return {
      chip: loader.chip.CHIP_NAME,
      flashSize: flashSizeBytes,
      flashSizeLabel: label ?? '',
      flashDetected: !!match,
      mode: m
    };
  };

  /* The ESP8266 ROM loader has no read-flash command (only FLASH_BEGIN/DATA/END, MEM_*,
     SYNC, READ_REG, WRITE_REG), and the stub READ_FLASH / ERASE_FLASH commands do not exist
     there. The backup is therefore read through the SPI flash registers directly: one READ
     (0x03) transaction fills the 64-byte W0..W15 window. It is slow, and the log says so. */
  let romReadLogged = false;
  const readFlashRom = async (
    address: number,
    size: number,
    onPacket?: (written: number, total: number) => void
  ): Promise<Uint8Array> => {
    if (!romReadLogged) {
      romReadLogged = true;
      onLog?.(
        'Reading the backup through the ROM bootloader. This is slow: keep this tab open and do not unplug the cable.'
      );
    }
    const base = loader.chip.SPI_REG_BASE;
    const CMD = base;
    const ADDR = base + 0x04;
    const USR = base + loader.chip.SPI_USR_OFFS;
    const USR1 = base + loader.chip.SPI_USR1_OFFS;
    const USR2 = base + loader.chip.SPI_USR2_OFFS;
    const W0 = base + loader.chip.SPI_W0_OFFS;
    const oldUsr = await loader.readReg(USR);
    const oldUsr1 = await loader.readReg(USR1);
    const oldUsr2 = await loader.readReg(USR2);
    const out = new Uint8Array(size);
    try {
      /* 24-bit address, 512-bit (64-byte) read, command 0x03 READ */
      await loader.writeReg(USR1, ((24 - 1) << 26) | ((512 - 1) << 8));
      await loader.writeReg(USR, (1 << 31) | (1 << 30) | (1 << 28));
      await loader.writeReg(USR2, (7 << 28) | 0x03);
      for (let offset = 0; offset < size; offset += 64) {
        /* one 64-byte SPI transaction, retried a few times: a single lost register
           round-trip must not fail the whole backup, but a dead flash still must */
        let read = false;
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3 && !read; attempt++) {
          try {
            /* the address register takes the address in its most significant bits */
            await loader.writeReg(ADDR, ((address + offset) << 8) >>> 0);
            await loader.writeReg(CMD, 1 << 18);
            let done = false;
            for (let i = 0; i < 100 && !done; i++) done = ((await loader.readReg(CMD)) & (1 << 18)) === 0;
            if (!done) throw new Error('SPI read did not finish');
            for (let w = 0; w < 16; w++) {
              const word = (await loader.readReg(W0 + w * 4)) >>> 0;
              const at = offset + w * 4;
              for (let b = 0; b < 4 && at + b < size; b++) out[at + b] = (word >> (b * 8)) & 0xff;
            }
            read = true;
          } catch (e) {
            lastError = e;
          }
        }
        if (!read)
          throw new Error(
            `ROM SPI read failed at 0x${(address + offset).toString(16)}: ${
              lastError instanceof Error ? lastError.message : String(lastError)
            }`
          );
        if (offset % (64 * 64) === 0) onPacket?.(Math.min(offset + 64, size), size);
      }
      onPacket?.(size, size);
      return out;
    } finally {
      await loader.writeReg(USR, oldUsr).catch(() => {});
      await loader.writeReg(USR1, oldUsr1).catch(() => {});
      await loader.writeReg(USR2, oldUsr2).catch(() => {});
    }
  };

  return {
    async main() {
      mode = 'stub';
      /* loader.main() would read the flash ID before the SPI offsets can be fixed, so its
         steps are spelled out here: detect, fix, describe, stub, then flash detection. */
      await loader.detectChip();
      fixEsp8266SpiOffsets();
      loader.FLASH_WRITE_SIZE = 0x4000;
      /* the chip object is a library singleton: a ROM install earlier in this page session may
         have left the ROM erase-size workaround on it, which the stub must not use */
      if (loader.chip.CHIP_NAME === 'ESP8266')
        loader.chip.getEraseSize = stubEraseSize ?? ((_offset: number, size: number) => size);
      onLog?.(`Chip is ${await loader.chip.getChipDescription(loader)}`);
      onLog?.(`Features: ${(await loader.chip.getChipFeatures(loader)).join(', ')}`);
      onLog?.(`Crystal is ${await loader.chip.getCrystalFreq(loader)}MHz`);
      onLog?.(`MAC: ${await loader.chip.readMac(loader)}`);
      await loader.runStub();
      const flashId = await loader.readFlashId();
      onLog?.(`Flash ID: ${flashId.toString(16)}`);
      if (flashId === 0 || flashId === 0xffffff)
        onLog?.('WARNING: Failed to communicate with the flash chip through the stub.');
      return info('stub');
    },
    async mainRom() {
      mode = 'rom';
      onLog?.('Resetting into the ROM bootloader (no stub)...');
      await transport.disconnect().catch(() => {});
      loader.IS_STUB = false;
      /* the ROM loader writes 1 KB blocks; 16 KB blocks are a stub feature */
      loader.FLASH_WRITE_SIZE = 0x400;
      /* the ESP8266 ROM misreads the FLASH_BEGIN erase size; this is the documented workaround
         shape (sectors per 64 KB block), applied only while talking to the ROM */
      stubEraseSize ??= loader.chip.getEraseSize;
      loader.chip.getEraseSize = (offset: number, size: number) => {
        const sector = 4096;
        const sectors = Math.ceil(size / sector);
        const start = Math.floor(offset / sector) % 16;
        return sectors < 16 - start ? Math.floor((sectors + 1) / 2) * sector : (sectors - (16 - start)) * sector;
      };
      await loader.detectChip();
      fixEsp8266SpiOffsets();
      if (loader.chip.CHIP_NAME === 'ESP8266') {
        onLog?.(`Chip is ${await loader.chip.getChipDescription(loader)} (ROM bootloader)`);
        /* FLASH_BEGIN with size 0 erases nothing; on the ESP8266 it is what enables SPI flash */
        await loader.flashBegin(0, 0);
        const flashId = await loader.readFlashId();
        onLog?.(`Flash ID: ${flashId.toString(16)}`);
      }
      return info('rom');
    },
    readFlash: (address, size, onPacket) =>
      mode === 'rom'
        ? readFlashRom(address, size, onPacket)
        : loader.readFlash(address, size, (_packet, progress, total) => onPacket?.(progress, total)),
    eraseFlash: async () => {
      if (mode !== 'rom') {
        await loader.eraseFlash();
        return;
      }
      /* no chip-erase command in the ROM: FLASH_BEGIN over the whole flash erases it, and
         FLASH_END with reboot=false stays in the bootloader for the write that follows */
      onLog?.('Erasing the whole flash through the ROM bootloader...');
      await loader.flashBegin(flashSizeBytes, 0);
      await loader.flashFinish(false);
    },
    writeFlash: ({ data, address, flashSizeLabel, onProgress }) =>
      loader.writeFlash({
        fileArray: [{ data, address }],
        flashMode: 'dio',
        flashFreq: '40m',
        flashSize: flashSizeLabel as never,
        eraseAll: false,
        /* compressed download is not supported by the ESP8266 ROM loader; MD5 is skipped
           there too, and the REPL check after reset is the verification */
        compress: mode !== 'rom',
        reportProgress: (_i, written, total) => onProgress?.(written, total)
      }),
    hardReset: () => loader.after('hard_reset'),
    disconnect: () => transport.disconnect()
  };
}
