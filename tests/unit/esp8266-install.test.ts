import { describe, expect, it } from 'vitest';
import {
  InstallError,
  installMicroPython,
  installMicroPythonEsp8266,
  type EspLoaderLike,
  type InstallOptions
} from '../../src/hardware/esp-flash';
import type { PortLike } from '../../src/hardware/esp-serial';

/* A fake ESP8266 behind a fake esptool loader: it records the order of every step, so the tests
   can prove the backup is saved before anything is erased (docs/adr/0014). */
class FakeLoader implements EspLoaderLike {
  calls: string[] = [];
  chip = 'ESP8266';
  flashSize = 4 * 1024 * 1024;
  /* a real ESP8266 flash image starts with the 0xe9 magic byte */
  backup = (() => {
    const b = new Uint8Array(4 * 1024 * 1024).fill(0x5a);
    b[0] = 0xe9;
    return b;
  })();
  failAt: '' | 'main' | 'readFlash' | 'eraseFlash' | 'writeFlash' = '';
  /* the stub sees no flash chip (Flash ID 0), as on the owner's NodeMCU V3 */
  stubFlashDetected = true;
  romFlashDetected = true;
  failReadIn: '' | 'stub' | 'rom' | 'both' = '';
  /* fail this many readFlash calls (per mode in failReadIn, or any mode when that is empty),
     then let reads succeed: proves a chunk retry recovers */
  failReadsLeft = 0;
  readError = 'read failed';
  mode: 'stub' | 'rom' = 'stub';
  written: { data: Uint8Array; address: number; flashSizeLabel: string } | null = null;
  disconnects = 0;
  async main() {
    this.calls.push('main');
    this.mode = 'stub';
    if (this.failAt === 'main') throw new Error('no sync');
    return {
      chip: this.chip,
      flashSize: this.stubFlashDetected ? this.flashSize : 0,
      flashSizeLabel: this.stubFlashDetected ? '4MB' : '',
      flashDetected: this.stubFlashDetected,
      mode: 'stub' as const
    };
  }
  async mainRom() {
    this.calls.push('mainRom');
    this.mode = 'rom';
    return {
      chip: this.chip,
      flashSize: this.romFlashDetected ? this.flashSize : 0,
      flashSizeLabel: this.romFlashDetected ? '4MB' : '',
      flashDetected: this.romFlashDetected,
      mode: 'rom' as const
    };
  }
  async readFlash(address: number, size: number, onPacket?: (w: number, t: number) => void) {
    this.calls.push(`readFlash:${address}:${size}`);
    /* permanent failure: failAt, or a failing mode with no counted failures left;
       counted failures (failReadsLeft) fail that many reads in the named mode, then recover */
    const counted =
      this.failReadsLeft > 0 && (!this.failReadIn || this.failReadIn === 'both' || this.failReadIn === this.mode);
    const permanent =
      this.failAt === 'readFlash' ||
      (this.failReadsLeft <= 0 && (this.failReadIn === 'both' || this.failReadIn === this.mode));
    if (counted || permanent) {
      if (counted) this.failReadsLeft--;
      throw new Error(this.readError);
    }
    onPacket?.(size / 2, size);
    onPacket?.(size, size);
    return this.backup.slice(address, address + size);
  }
  async eraseFlash() {
    this.calls.push('eraseFlash');
    if (this.failAt === 'eraseFlash') throw new Error('erase failed');
  }
  async writeFlash(options: {
    data: Uint8Array;
    address: number;
    flashSizeLabel: string;
    onProgress?: (w: number, t: number) => void;
  }) {
    this.calls.push('writeFlash');
    this.written = options;
    options.onProgress?.(options.data.length / 2, options.data.length);
    if (this.failAt === 'writeFlash') throw new Error('write failed');
    options.onProgress?.(options.data.length, options.data.length);
  }
  async hardReset() {
    this.calls.push('hardReset');
  }
  async disconnect() {
    this.disconnects++;
    this.calls.push('disconnect');
  }
}

const port = {} as PortLike;
const firmware = new Uint8Array([0xe9, 3, 0, 0x20, 1, 2, 3]);

function setup(loader = new FakeLoader(), extra: Partial<InstallOptions> = {}) {
  const saved: { name: string; bytes: Uint8Array }[] = [];
  const progress: [string, number][] = [];
  const opts: InstallOptions = {
    serial: { requestPort: async () => port },
    createLoader: async () => loader,
    loadFirmware: async () => {
      loader.calls.push('loadFirmware');
      return firmware;
    },
    saveBackup: (file) => {
      loader.calls.push('saveBackup');
      saved.push(file);
    },
    verifyRepl: async () => {
      loader.calls.push('verifyRepl');
      return true;
    },
    onProgress: (stage, pct) => progress.push([stage, pct]),
    now: () => new Date(2026, 11, 21, 14, 16),
    ...extra
  };
  return { loader, opts, saved, progress };
}
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof InstallError ? e.code : String(e);
  }
};

describe('installing MicroPython on an ESP8266 from the browser', () => {
  it('backs up the whole flash and saves the backup file before erasing anything', async () => {
    const { loader, opts, saved, progress } = setup();
    const { backupName } = await installMicroPythonEsp8266(opts);
    expect(loader.calls).toEqual([
      'main',
      'loadFirmware',
      'readFlash:0:262144',
      'readFlash:262144:262144',
      'readFlash:524288:262144',
      'readFlash:786432:262144',
      'readFlash:1048576:262144',
      'readFlash:1310720:262144',
      'readFlash:1572864:262144',
      'readFlash:1835008:262144',
      'readFlash:2097152:262144',
      'readFlash:2359296:262144',
      'readFlash:2621440:262144',
      'readFlash:2883584:262144',
      'readFlash:3145728:262144',
      'readFlash:3407872:262144',
      'readFlash:3670016:262144',
      'readFlash:3932160:262144',
      'saveBackup',
      'eraseFlash',
      'writeFlash',
      'hardReset',
      'disconnect',
      'verifyRepl'
    ]);
    expect(backupName).toBe('esp8266-backup-20261221-1416.bin');
    expect(saved[0]?.bytes.length).toBe(4 * 1024 * 1024);
    expect(saved[0]?.bytes[0]).toBe(0xe9);
    expect(loader.written?.address).toBe(0);
    expect(loader.written?.data).toBe(firmware);
    expect(loader.written?.flashSizeLabel).toBe('4MB');
    expect(loader.disconnects).toBe(1);
    expect(progress).toContainEqual(['backup', 100]);
    expect(progress).toContainEqual(['writing', 100]);
    expect(progress.at(-1)).toEqual(['verifying', 100]);
  });

  it('does not erase while the backup file is still being saved', async () => {
    const loader = new FakeLoader();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const { opts } = setup(loader, {
      saveBackup: async () => {
        loader.calls.push('saveBackup');
        await gate;
      }
    });
    const done = installMicroPythonEsp8266(opts);
    await new Promise((r) => setTimeout(r, 20));
    expect(loader.calls).toContain('saveBackup');
    expect(loader.calls).not.toContain('eraseFlash');
    release();
    await done;
    expect(loader.calls).toContain('eraseFlash');
  });

  it('does not erase or write when reading the backup fails', async () => {
    const loader = new FakeLoader();
    loader.failAt = 'readFlash';
    const { opts, saved } = setup(loader);
    expect(await code(installMicroPythonEsp8266(opts))).toBe('backup-failed');
    expect(saved).toEqual([]);
    expect(loader.calls).not.toContain('eraseFlash');
    expect(loader.calls).not.toContain('writeFlash');
    expect(loader.disconnects).toBe(1);
  });

  it('does not erase when saving the backup file fails, or the backup is short', async () => {
    const a = setup(new FakeLoader(), {
      saveBackup: () => {
        throw new Error('disk full');
      }
    });
    expect(await code(installMicroPythonEsp8266(a.opts))).toBe('backup-failed');
    expect(a.loader.calls).not.toContain('eraseFlash');

    const loader = new FakeLoader();
    loader.backup = new Uint8Array(10);
    const b = setup(loader);
    /* readFlash returns only what the fake holds when it is shorter than the flash */
    loader.readFlash = async () => {
      loader.calls.push('readFlash');
      return new Uint8Array(10);
    };
    expect(await code(installMicroPythonEsp8266(b.opts))).toBe('backup-failed');
    expect(loader.calls).not.toContain('eraseFlash');
    expect(loader.calls).not.toContain('writeFlash');
  });

  it('rejects a non-ESP8266 chip before reading, erasing, or writing', async () => {
    for (const chip of ['ESP32', 'ESP32-S3', 'ESP32-C3', '']) {
      const loader = new FakeLoader();
      loader.chip = chip;
      const { opts } = setup(loader);
      expect(await code(installMicroPythonEsp8266(opts))).toBe('wrong-chip');
      expect(loader.calls).toEqual(['main', 'disconnect']);
    }
    const small = new FakeLoader();
    small.flashSize = 1024 * 1024;
    const { opts } = setup(small);
    expect(await code(installMicroPythonEsp8266(opts))).toBe('wrong-chip');
    expect(small.calls).not.toContain('eraseFlash');
  });

  it('does not erase when the firmware cannot be loaded', async () => {
    const { loader, opts } = setup(new FakeLoader(), {
      loadFirmware: async () => {
        throw new Error('missing asset');
      }
    });
    expect(await code(installMicroPythonEsp8266(opts))).toBe('firmware-failed');
    expect(loader.calls).not.toContain('eraseFlash');
    expect(loader.calls.some((c) => c.startsWith('readFlash'))).toBe(false);
  });

  it('does not erase when the backup read is dead (all zeros, no image magic)', async () => {
    const loader = new FakeLoader();
    loader.backup = new Uint8Array(4 * 1024 * 1024);
    const { opts, saved } = setup(loader);
    expect(await code(installMicroPythonEsp8266(opts))).toBe('backup-failed');
    expect(saved).toHaveLength(0);
    expect(loader.calls).not.toContain('erase');
    expect(loader.calls).not.toContain('write');
  });

  it('a flash failure halfway keeps the backup, skips reset and verify, and reports flash-failed', async () => {
    const loader = new FakeLoader();
    loader.failAt = 'writeFlash';
    const { opts, saved } = setup(loader);
    expect(await code(installMicroPythonEsp8266(opts))).toBe('flash-failed');
    expect(saved.length).toBe(1);
    expect(loader.calls).not.toContain('hardReset');
    expect(loader.calls).not.toContain('verifyRepl');
    expect(loader.disconnects).toBe(1);
  });

  it('an erase failure reports erase-failed and never writes', async () => {
    const loader = new FakeLoader();
    loader.failAt = 'eraseFlash';
    const { opts, saved } = setup(loader);
    expect(await code(installMicroPythonEsp8266(opts))).toBe('erase-failed');
    expect(saved.length).toBe(1);
    expect(loader.calls).not.toContain('writeFlash');
  });

  it('a board that does not answer the REPL after flashing reports verify-failed without flashing again', async () => {
    const { loader, opts } = setup(new FakeLoader(), { verifyRepl: async () => false });
    expect(await code(installMicroPythonEsp8266(opts))).toBe('verify-failed');
    expect(loader.calls.filter((c) => c === 'eraseFlash').length).toBe(1);
    expect(loader.calls.filter((c) => c === 'writeFlash').length).toBe(1);
  });

  it('a cancelled picker and a busy port get their own codes, and nothing is touched', async () => {
    const cancelled = setup(new FakeLoader(), {
      serial: {
        requestPort: async () => {
          throw Object.assign(new Error('no port'), { name: 'NotFoundError' });
        }
      }
    });
    expect(await code(installMicroPythonEsp8266(cancelled.opts))).toBe('cancelled');
    expect(cancelled.loader.calls).toEqual([]);

    const loader = new FakeLoader();
    loader.failAt = 'main';
    const busy = setup(loader);
    expect(await code(installMicroPythonEsp8266(busy.opts))).toBe('busy');
    expect(loader.calls).not.toContain('eraseFlash');
    expect(loader.disconnects).toBe(1);
  });

  it('falls back to the ROM bootloader when the stub cannot see the flash chip, and finishes there', async () => {
    const loader = new FakeLoader();
    loader.stubFlashDetected = false;
    const { opts, saved } = setup(loader);
    const { backupName } = await installMicroPythonEsp8266(opts);
    expect(backupName).toBe('esp8266-backup-20261221-1416.bin');
    expect(saved[0]?.bytes.length).toBe(4 * 1024 * 1024);
    expect(loader.calls).toEqual([
      'main',
      'mainRom',
      'loadFirmware',
      'readFlash:0:262144',
      'readFlash:262144:262144',
      'readFlash:524288:262144',
      'readFlash:786432:262144',
      'readFlash:1048576:262144',
      'readFlash:1310720:262144',
      'readFlash:1572864:262144',
      'readFlash:1835008:262144',
      'readFlash:2097152:262144',
      'readFlash:2359296:262144',
      'readFlash:2621440:262144',
      'readFlash:2883584:262144',
      'readFlash:3145728:262144',
      'readFlash:3407872:262144',
      'readFlash:3670016:262144',
      'readFlash:3932160:262144',
      'saveBackup',
      'eraseFlash',
      'writeFlash',
      'hardReset',
      'disconnect',
      'verifyRepl'
    ]);
  });

  it('reads the backup in chunks and retries a chunk that fails once', async () => {
    const loader = new FakeLoader();
    loader.failReadsLeft = 2;
    loader.readError = 'Failed to read memory: timeout';
    const logs: string[] = [];
    const { opts, saved, progress } = setup(loader, { onLog: (line) => logs.push(line) });
    await installMicroPythonEsp8266(opts);
    expect(saved[0]?.bytes.length).toBe(4 * 1024 * 1024);
    expect(saved[0]?.bytes[0]).toBe(0xe9);
    /* the first chunk took three attempts, the rest one each; no ROM fallback was needed */
    expect(loader.calls.filter((c) => c === 'readFlash:0:262144')).toHaveLength(3);
    expect(loader.calls).not.toContain('mainRom');
    expect(loader.calls.indexOf('saveBackup')).toBeLessThan(loader.calls.indexOf('eraseFlash'));
    expect(logs).toContain('Backup read failed at 0x0 (attempt 1/3): Failed to read memory: timeout. Retrying...');
    expect(progress).toContainEqual(['backup', 100]);
  });

  it('does not erase when a backup chunk keeps failing, and logs the error detail', async () => {
    const loader = new FakeLoader();
    loader.failReadIn = 'both';
    loader.readError = 'Failed to read memory: 0xc7';
    const logs: string[] = [];
    const { opts, saved } = setup(loader, { onLog: (line) => logs.push(line) });
    expect(await code(installMicroPythonEsp8266(opts))).toBe('backup-failed');
    expect(saved).toEqual([]);
    expect(loader.calls).not.toContain('eraseFlash');
    expect(loader.calls).not.toContain('writeFlash');
    /* three stub attempts, then the ROM fallback with its own three attempts */
    expect(loader.calls.filter((c) => c === 'readFlash:0:262144')).toHaveLength(6);
    expect(logs).toContain('Backup read failed at 0x0 (attempt 3/3): Failed to read memory: 0xc7');
    expect(logs).toContain('Backup read through the stub failed: Failed to read memory: 0xc7. Nothing was erased.');
    expect(logs).toContain(
      'Backup read through the ROM bootloader failed: Failed to read memory: 0xc7. Nothing was erased.'
    );
  });

  it('falls back to the ROM bootloader when the stub backup read fails, still before any erase', async () => {
    const loader = new FakeLoader();
    loader.failReadIn = 'stub';
    const { opts, saved } = setup(loader);
    await installMicroPythonEsp8266(opts);
    expect(saved.length).toBe(1);
    expect(loader.calls.indexOf('mainRom')).toBeLessThan(loader.calls.indexOf('saveBackup'));
    expect(loader.calls.indexOf('saveBackup')).toBeLessThan(loader.calls.indexOf('eraseFlash'));
  });

  it('does not erase when the ROM backup also fails', async () => {
    const loader = new FakeLoader();
    loader.stubFlashDetected = false;
    loader.failReadIn = 'rom';
    const { opts, saved } = setup(loader);
    expect(await code(installMicroPythonEsp8266(opts))).toBe('backup-failed');
    expect(saved).toEqual([]);
    expect(loader.calls).toContain('mainRom');
    expect(loader.calls).not.toContain('eraseFlash');
    expect(loader.calls).not.toContain('writeFlash');
  });

  it('does not erase when neither the stub nor the ROM can see the flash chip', async () => {
    const loader = new FakeLoader();
    loader.stubFlashDetected = false;
    loader.romFlashDetected = false;
    const { opts, saved } = setup(loader);
    expect(await code(installMicroPythonEsp8266(opts))).toBe('wrong-chip');
    expect(saved).toEqual([]);
    expect(loader.calls).not.toContain('eraseFlash');
    expect(loader.calls).not.toContain('writeFlash');
  });

  it.each([
    ['esp32', 'ESP32', 0x1000, 'esp32-backup-20261221-1416.bin'],
    ['esp32s3', 'ESP32-S3', 0, 'esp32s3-backup-20261221-1416.bin'],
    ['esp32c3', 'ESP32-C3', 0, 'esp32c3-backup-20261221-1416.bin']
  ])('%s installs at its chip offset after a verified backup', async (boardId, chip, offset, backupName) => {
    const loader = new FakeLoader();
    loader.chip = chip;
    /* a classic ESP32 flash starts with erased bytes; its bootloader image sits at 0x1000 */
    if (boardId === 'esp32') {
      loader.backup[0] = 0xff;
      loader.backup[0x1000] = 0xe9;
    }
    const { opts, saved } = setup(loader, { boardId });
    const result = await installMicroPython(opts);
    expect(result.backupName).toBe(backupName);
    expect(saved[0]?.bytes.length).toBe(4 * 1024 * 1024);
    expect(loader.written?.address).toBe(offset);
    expect(loader.calls.indexOf('saveBackup')).toBeLessThan(loader.calls.indexOf('eraseFlash'));
    expect(loader.calls).not.toContain('mainRom');
  });

  it.each([
    ['esp32', 'ESP32-S3'],
    ['esp32s3', 'ESP32'],
    ['esp32c3', 'ESP8266']
  ])('%s refuses a board that reports %s before reading or erasing', async (boardId, chip) => {
    const loader = new FakeLoader();
    loader.chip = chip;
    const { opts, saved } = setup(loader, { boardId });
    expect(await code(installMicroPython(opts))).toBe('wrong-chip');
    expect(saved).toEqual([]);
    expect(loader.calls).toEqual(['main', 'disconnect']);
  });

  it.each(['esp32', 'esp32s3', 'esp32c3'])('%s does not erase when the backup read fails', async (boardId) => {
    const loader = new FakeLoader();
    loader.chip = boardId === 'esp32' ? 'ESP32' : boardId === 'esp32s3' ? 'ESP32-S3' : 'ESP32-C3';
    loader.failAt = 'readFlash';
    const { opts, saved } = setup(loader, { boardId });
    expect(await code(installMicroPython(opts))).toBe('backup-failed');
    expect(saved).toEqual([]);
    expect(loader.calls).not.toContain('eraseFlash');
    expect(loader.calls).not.toContain('writeFlash');
    expect(loader.calls).not.toContain('mainRom');
  });
});
