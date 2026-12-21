import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ARDUINO_TARGETS,
  ArduinoInstallError,
  arduinoTargetOf,
  installArduinoFirmware,
  parseIntelHex,
  toIntelHex,
  type ArduinoInstallOptions
} from '../../src/hardware/arduino-flash';
import type { PortLike } from '../../src/hardware/esp-serial';

/* A fake Arduino behind a fake serial port: a STK500v1 bootloader (Uno, Nano), a STK500v2
   bootloader (Mega), and after a successful install the EduBlockFirmata answers at 57600.
   It records the order of events, so the tests can prove the signature is checked and the
   backup saved before the first page is written (docs/adr/0015). */
type Kind = 'uno' | 'nano-old' | 'mega';
class FakeArduino implements PortLike {
  readable: ReadableStream<Uint8Array> | null = null;
  writable: WritableStream<Uint8Array> | null = null;
  events: string[] = [];
  openedBauds: number[] = [];
  signals: { dataTerminalReady?: boolean; requestToSend?: boolean }[] = [];
  loadAddresses: number[] = [];
  flash: Uint8Array;
  signature: number[];
  firmataName = 'EduBlockFirmata';
  /** answer this backup read with a not-ok byte, so the backup fails */
  failReadAddress: number | null = null;
  /** flip a byte after the first page write, so the read-back verification fails */
  corruptAfterWrite = false;
  private baud = 0;
  private installed = false;
  private hostBuffer: number[] = [];
  private address = 0;
  private wrote = false;
  private push: (bytes: number[]) => void = () => {};
  constructor(private readonly kind: Kind) {
    const maxSize = kind === 'mega' ? 253952 : kind === 'nano-old' ? 30720 : 32256;
    this.flash = Uint8Array.from({ length: maxSize }, (_, i) => (i * 7 + 3) & 0xff);
    this.signature = kind === 'mega' ? [0x1e, 0x98, 0x01] : [0x1e, 0x95, 0x0f];
  }
  async open(o: { baudRate: number }) {
    this.baud = o.baudRate;
    this.openedBauds.push(o.baudRate);
    this.hostBuffer = [];
    this.readable = new ReadableStream<Uint8Array>({
      start: (c) => {
        this.push = (bytes) => {
          try {
            c.enqueue(new Uint8Array(bytes));
          } catch {
            /* the stream was cancelled */
          }
        };
      }
    });
    this.writable = new WritableStream<Uint8Array>({ write: (chunk) => this.take([...chunk]) });
  }
  async close() {}
  async setSignals(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }) {
    this.signals.push(signals);
  }
  private get mode(): 'v1' | 'v2' | 'firmata' | 'garbage' {
    if (this.baud === 57600 && (this.installed || this.kind === 'uno' || this.kind === 'mega')) return 'firmata';
    if (this.kind === 'mega') return 'v2';
    if (this.kind === 'nano-old' && this.baud === 115200) return 'garbage';
    return 'v1';
  }
  private take(bytes: number[]) {
    if (this.mode === 'garbage') {
      /* the old Nano bootloader at the wrong baud: noise, never an in-sync answer */
      this.push([0x15, 0x00, 0xff, 0x42]);
      return;
    }
    if (this.mode === 'firmata') {
      for (let i = 0; i < bytes.length; i++) {
        if (bytes[i] === 0xf9) this.push([0xf9, 2, 5]);
        if (bytes[i] === 0xf0 && bytes[i + 1] === 0x79) {
          const name = [...this.firmataName].flatMap((ch) => [(ch.codePointAt(0) ?? 0) & 0x7f, 0]);
          this.push([0xf0, 0x79, 1, 0, ...name, 0xf7]);
        }
      }
      return;
    }
    this.hostBuffer.push(...bytes);
    if (this.mode === 'v1') this.takeV1();
    else this.takeV2();
  }
  private takeV1() {
    for (;;) {
      const op = this.hostBuffer[0];
      if (op === undefined) return;
      const size = ((this.hostBuffer[1] ?? 0) << 8) | (this.hostBuffer[2] ?? 0);
      const lengths: Record<number, number> = {
        0x30: 2,
        0x50: 2,
        0x51: 2,
        0x75: 2,
        0x55: 4,
        0x74: 5,
        0x64: 4 + size + 1
      };
      const length = lengths[op];
      if (!length || this.hostBuffer.length < length) return;
      const cmd = this.hostBuffer.splice(0, length);
      const ok = (payload: number[] = []) => this.push([0x14, ...payload, 0x10]);
      switch (op) {
        case 0x30:
          this.events.push('sync');
          this.push([0x00, 0xff, 0x78]); /* garbage before the answer: the parser must skip it */
          ok();
          break;
        case 0x50:
          this.events.push('enter');
          ok();
          break;
        case 0x51:
          this.events.push('leave');
          this.installed = true;
          ok();
          break;
        case 0x75:
          this.events.push('sign');
          ok(this.signature);
          break;
        case 0x55:
          this.address = (((cmd[2] ?? 0) << 8) | (cmd[1] ?? 0)) * 2;
          ok();
          break;
        case 0x74: {
          this.events.push(`read:${this.address}`);
          const data = [...this.flash.slice(this.address, this.address + size)];
          if (this.failReadAddress === this.address && !this.wrote) this.push([0x14, ...data, 0x11]);
          else ok(data);
          break;
        }
        case 0x64: {
          this.events.push(`write:${this.address}`);
          this.flash.set(cmd.slice(4, 4 + size), this.address);
          if (this.corruptAfterWrite && !this.wrote) this.flash[0] = (this.flash[0] ?? 0) ^ 0xff;
          this.wrote = true;
          ok();
          break;
        }
      }
    }
  }
  private takeV2() {
    for (;;) {
      const start = this.hostBuffer.indexOf(0x1b);
      if (start < 0) {
        this.hostBuffer = [];
        return;
      }
      if (start > 0) this.hostBuffer.splice(0, start);
      if (this.hostBuffer.length < 5) return;
      const size = ((this.hostBuffer[2] ?? 0) << 8) | (this.hostBuffer[3] ?? 0);
      if (this.hostBuffer.length < 5 + size + 1) return;
      const frame = this.hostBuffer.splice(0, 5 + size + 1);
      if (frame.reduce((xor, b) => xor ^ b, 0) !== 0) {
        this.events.push('bad-checksum');
        return;
      }
      const seq = frame[1] ?? 0;
      const body = frame.slice(5, 5 + size);
      const answer = (payload: number[]) => {
        const out = [0x1b, seq, (payload.length >> 8) & 0xff, payload.length & 0xff, 0x0e, ...payload];
        out.push(out.reduce((xor, b) => xor ^ b, 0));
        this.push(out);
      };
      switch (body[0]) {
        case 0x01:
          this.events.push('sync');
          this.push([0x00, 0x42]); /* garbage before the frame */
          answer([0x01, 0x00, 8, ...[...'AVRISP_2'].map((c) => c.charCodeAt(0))]);
          break;
        case 0x10:
          this.events.push('enter');
          answer([0x10, 0x00]);
          break;
        case 0x11:
          this.events.push('leave');
          this.installed = true;
          answer([0x11, 0x00]);
          break;
        case 0x1b:
          this.events.push('sign');
          answer([0x1b, 0x00, this.signature[body[3] ?? 0] ?? 0, 0x00]);
          break;
        case 0x06: {
          const raw = (((body[1] ?? 0) << 24) | ((body[2] ?? 0) << 16) | ((body[3] ?? 0) << 8) | (body[4] ?? 0)) >>> 0;
          this.loadAddresses.push(raw);
          this.address = (raw & 0x7fffffff) * 2;
          answer([0x06, 0x00]);
          break;
        }
        case 0x14: {
          const count = ((body[1] ?? 0) << 8) | (body[2] ?? 0);
          this.events.push(`read:${this.address}`);
          answer([0x14, 0x00, ...this.flash.slice(this.address, this.address + count), 0x00]);
          break;
        }
        case 0x13: {
          const count = ((body[1] ?? 0) << 8) | (body[2] ?? 0);
          this.events.push(`write:${this.address}`);
          this.flash.set(body.slice(10, 10 + count), this.address);
          this.wrote = true;
          answer([0x13, 0x00]);
          break;
        }
        default:
          answer([body[0] ?? 0, 0xc9]);
      }
    }
  }
}

/* the recorded size/hash are filled in by the firmware build; tests record their fake
   firmware the same way and put the table back afterwards */
const recorded = Object.fromEntries(
  Object.values(ARDUINO_TARGETS).map((t) => [t.boardId, { size: t.size, sha256: t.sha256 }])
);
afterEach(() => {
  for (const t of Object.values(ARDUINO_TARGETS)) {
    const was = recorded[t.boardId] as { size: number; sha256: string };
    t.size = was.size;
    t.sha256 = was.sha256;
  }
});
function recordFirmware(boardId: string, hex: string) {
  const target = arduinoTargetOf(boardId) as (typeof ARDUINO_TARGETS)[string];
  target.size = new TextEncoder().encode(hex).length;
  target.sha256 = createHash('sha256').update(hex).digest('hex');
  return target;
}
const image = (length: number) => Uint8Array.from({ length }, (_, i) => (i * 13 + 0x40) & 0xff);

function setup(kind: Kind, boardId: string, firmware: Uint8Array, extra: Partial<ArduinoInstallOptions> = {}) {
  const board = new FakeArduino(kind);
  const hex = toIntelHex(firmware);
  recordFirmware(boardId, hex);
  const saved: { name: string; bytes: Uint8Array }[] = [];
  const progress: [string, number][] = [];
  const logs: string[] = [];
  let picks = 0;
  const opts: ArduinoInstallOptions = {
    boardId,
    serial: {
      requestPort: async () => {
        picks++;
        return board;
      }
    },
    loadHex: async () => hex,
    saveBackup: (file) => {
      board.events.push('saveBackup');
      saved.push(file);
    },
    onProgress: (stage, pct) => progress.push([stage, pct]),
    onLog: (line) => logs.push(line),
    now: () => new Date(2026, 11, 21, 14, 16),
    ...extra
  };
  return { board, opts, saved, progress, logs, picks: () => picks };
}
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ArduinoInstallError ? e.code : String(e);
  }
};
const firstIndex = (events: string[], prefix: string) => events.findIndex((e) => e.startsWith(prefix));

describe('Intel HEX parsing and writing', () => {
  const record = (address: number, type: number, data: number[]) => {
    const body = [data.length, (address >> 8) & 0xff, address & 0xff, type, ...data];
    const checksum = (256 - (body.reduce((s, b) => s + b, 0) % 256)) % 256;
    return ':' + [...body, checksum].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join('');
  };
  const eof = record(0, 0x01, []);

  it('round-trips past 64 KB with extended linear address records', () => {
    const bytes = image(70000);
    const hex = toIntelHex(bytes);
    expect(hex).toContain(':020000040001');
    expect(parseIntelHex(hex, 253952)).toEqual(bytes);
  });

  it('honours extended segment (02) and linear (04) address records, gaps stay erased', () => {
    const segmented = [record(0, 0x02, [0x01, 0x00]), record(0x10, 0x00, [1, 2, 3]), eof].join('\n');
    const a = parseIntelHex(segmented, 0x2000);
    expect(a.length).toBe(0x1013);
    expect([...a.slice(0x1010)]).toEqual([1, 2, 3]);
    expect(a[0]).toBe(0xff);
    const linear = [record(0, 0x04, [0x00, 0x02]), record(0x20, 0x00, [9]), eof].join('\n');
    const b = parseIntelHex(linear, 0x30000);
    expect(b.length).toBe(0x20021);
    expect(b[0x20020]).toBe(9);
  });

  it('refuses a bad checksum, overlapping data, data past the limit, and a missing end', () => {
    const good = record(0, 0x00, [1, 2, 3, 4]);
    const badChecksum = good.slice(0, -1) + (good.endsWith('0') ? '1' : '0');
    expect(() => parseIntelHex([badChecksum, eof].join('\n'), 1024)).toThrow(/checksum/);
    expect(() => parseIntelHex([good, record(2, 0x00, [5]), eof].join('\n'), 1024)).toThrow(/overlapping/);
    expect(() => parseIntelHex([record(0x3fe, 0x00, [1, 2, 3]), eof].join('\n'), 1024)).toThrow(/past/);
    expect(() => parseIntelHex(good, 1024)).toThrow(/no end record/);
    expect(() => parseIntelHex(['not a record', eof].join('\n'), 1024)).toThrow(/not a record/);
    expect(() => parseIntelHex(eof, 1024)).toThrow(/no data/);
  });
});

describe('installing EduBlockFirmata on an Uno (STK500v1)', () => {
  it('checks the signature, saves the full backup, then writes, verifies, and hears Firmata', async () => {
    const firmware = image(300);
    const { board, opts, saved, progress, logs } = setup('uno', 'uno', firmware);
    const before = board.flash.slice();
    const { backupName } = await installArduinoFirmware(opts);
    expect(backupName).toBe('arduino-backup-20261221-1416.hex');
    /* the backup is the whole application area, exactly as it was */
    expect(saved).toHaveLength(1);
    expect(parseIntelHex(new TextDecoder().decode(saved[0]?.bytes), 32256)).toEqual(before);
    /* signature before any read, backup saved before any write */
    expect(firstIndex(board.events, 'sign')).toBeLessThan(firstIndex(board.events, 'read:'));
    expect(firstIndex(board.events, 'saveBackup')).toBeLessThan(firstIndex(board.events, 'write:'));
    /* the image landed, padded to its last page; past it the old bytes stayed */
    expect(board.flash.slice(0, 300)).toEqual(firmware);
    expect([...board.flash.slice(300, 384)]).toEqual(new Array(84).fill(0xff));
    expect(board.flash[400]).toBe(before[400]);
    expect(board.openedBauds).toEqual([115200, 57600]);
    expect(board.signals.length).toBeGreaterThan(0);
    expect(progress).toContainEqual(['backup', 100]);
    expect(progress).toContainEqual(['writing', 100]);
    expect(progress.at(-1)).toEqual(['verifying', 100]);
    expect(logs.some((l) => l.includes('left as they were'))).toBe(true);
  });

  it('refuses a chip with the wrong signature before reading or writing anything', async () => {
    const { board, opts, saved } = setup('uno', 'uno', image(300));
    board.signature = [0x1e, 0x95, 0x14];
    expect(await code(installArduinoFirmware(opts))).toBe('wrong-chip');
    expect(saved).toEqual([]);
    expect(board.events.some((e) => e.startsWith('read:') || e.startsWith('write:'))).toBe(false);
  });

  it('does not write when the backup read or the backup save fails', async () => {
    const a = setup('uno', 'uno', image(300));
    a.board.failReadAddress = 256;
    expect(await code(installArduinoFirmware(a.opts))).toBe('backup-failed');
    expect(a.saved).toEqual([]);
    expect(a.board.events.some((e) => e.startsWith('write:'))).toBe(false);

    const b = setup('uno', 'uno', image(300), {
      saveBackup: () => {
        throw new Error('disk full');
      }
    });
    expect(await code(installArduinoFirmware(b.opts))).toBe('backup-failed');
    expect(b.board.events.some((e) => e.startsWith('write:'))).toBe(false);
  });

  it('does not write when the firmware hash does not match its record', async () => {
    const { board, opts, saved } = setup('uno', 'uno', image(300));
    (arduinoTargetOf('uno') as (typeof ARDUINO_TARGETS)[string]).sha256 = '0'.repeat(64);
    expect(await code(installArduinoFirmware(opts))).toBe('firmware-failed');
    expect(saved).toHaveLength(1); /* the backup was still made first */
    expect(board.events.some((e) => e.startsWith('write:'))).toBe(false);
  });

  it('refuses to start while the firmware build is unrecorded (size/sha256 placeholders)', async () => {
    const { opts, picks } = setup('uno', 'uno', image(300));
    const target = arduinoTargetOf('uno') as (typeof ARDUINO_TARGETS)[string];
    target.size = 0;
    target.sha256 = '';
    expect(await code(installArduinoFirmware(opts))).toBe('firmware-failed');
    expect(picks()).toBe(0);
  });

  it('reports verify-failed when a page reads back differently or Firmata does not answer', async () => {
    const a = setup('uno', 'uno', image(300));
    a.board.corruptAfterWrite = true;
    expect(await code(installArduinoFirmware(a.opts))).toBe('verify-failed');

    const b = setup('uno', 'uno', image(300));
    b.board.firmataName = 'StandardFirmata';
    expect(await code(installArduinoFirmware(b.opts))).toBe('verify-failed');
    expect(b.board.events.some((e) => e.startsWith('write:'))).toBe(true);
  });

  it('a cancelled picker is cancelled, and an unknown board is wrong-chip', async () => {
    const { opts } = setup('uno', 'uno', image(300), {
      serial: {
        requestPort: async () => {
          throw Object.assign(new Error('no port'), { name: 'NotFoundError' });
        }
      }
    });
    expect(await code(installArduinoFirmware(opts))).toBe('cancelled');
    expect(await code(installArduinoFirmware({ ...opts, boardId: 'esp32' }))).toBe('wrong-chip');
  });
});

describe('installing EduBlockFirmata on a Nano and a Mega', () => {
  it('falls back to 57600 for a Nano with the old bootloader', async () => {
    const firmware = image(200);
    const { board, opts, saved } = setup('nano-old', 'nano', firmware);
    const before = board.flash.slice();
    const { backupName } = await installArduinoFirmware(opts);
    expect(backupName).toBe('arduino-backup-20261221-1416.hex');
    expect(parseIntelHex(new TextDecoder().decode(saved[0]?.bytes), 30720)).toEqual(before);
    expect(board.flash.slice(0, 200)).toEqual(firmware);
    expect(board.openedBauds).toEqual([115200, 57600, 57600]);
  });

  it('installs on a Mega over STK500v2 with bit-31 word addresses', async () => {
    const firmware = image(600);
    const { board, opts, saved, progress } = setup('mega', 'mega', firmware);
    const before = board.flash.slice();
    await installArduinoFirmware(opts);
    expect(board.events).not.toContain('bad-checksum');
    expect(parseIntelHex(new TextDecoder().decode(saved[0]?.bytes), 253952)).toEqual(before);
    expect(firstIndex(board.events, 'sign')).toBeLessThan(firstIndex(board.events, 'read:'));
    expect(firstIndex(board.events, 'saveBackup')).toBeLessThan(firstIndex(board.events, 'write:'));
    /* load address: word address with bit 31 set (page 0, then page 1 at word 128) */
    expect(board.loadAddresses[0]).toBe(0x80000000);
    expect(board.loadAddresses).toContain(0x80000080);
    expect(board.flash.slice(0, 600)).toEqual(firmware);
    expect([...board.flash.slice(600, 768)]).toEqual(new Array(168).fill(0xff));
    expect(board.flash[1000]).toBe(before[1000]);
    expect(board.openedBauds).toEqual([115200, 57600]);
    expect(progress.at(-1)).toEqual(['verifying', 100]);
  });

  it('refuses a Mega-shaped board whose signature is not an ATmega2560', async () => {
    const { board, opts, saved } = setup('mega', 'mega', image(600));
    board.signature = [0x1e, 0x95, 0x0f];
    expect(await code(installArduinoFirmware(opts))).toBe('wrong-chip');
    expect(saved).toEqual([]);
    expect(board.events.some((e) => e.startsWith('read:') || e.startsWith('write:'))).toBe(false);
  });
});
