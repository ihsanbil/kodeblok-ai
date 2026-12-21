/* Install EduBlock's own Firmata-compatible firmware ("EduBlockFirmata") on an Arduino
   Uno / Nano / Mega from the browser, speaking to the board's own bootloader over Web
   Serial: STK500v1 for Uno/Nano, STK500v2 for the Mega (docs/adr/0015). No library: the
   two bootloader protocols are small, and owning them keeps the safety order exact:
     pick the port -> reset into the bootloader -> the chip signature must match the chosen
     board -> read the whole application area and hand it to the saver as a backup .hex ->
     load the bundled firmware and check its size, hash and bounds -> write its pages ->
     read them back and compare -> reopen at Firmata speed and check the firmware answers.
   If the backup cannot be read or saved, nothing is written. Only pages inside the
   firmware image are written; whatever the student had beyond it is left as it was, and
   the bootloader area above maxSize is never touched, so a failed install can be retried.
   The port is reached through PortLike (esp-serial.ts), so the flow is tested with a fake
   bootloader. */
import type { PortLike } from './esp-serial';

/** a serial port that can also wiggle DTR/RTS to reset the board into its bootloader */
interface FlashPort extends PortLike {
  setSignals?(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
}

/** one installable board: its chip signature, bootloader shape, and bundled firmware */
export interface ArduinoTarget {
  boardId: string;
  /** bundled firmware file in src/assets/arduino/ */
  file: string;
  /** byte size of the .hex file; 0 until the firmware build fills it in */
  size: number;
  /** sha256 of the .hex file, lowercase hex; '' until the firmware build fills it in */
  sha256: string;
  /** application flash the installer may read and write; the bootloader lives above it */
  maxSize: number;
  pageSize: number;
  /** the three signature bytes the chip must report before anything is read or written */
  signature: readonly number[];
  /** bootloader baud rates to try, in order */
  baudRates: readonly number[];
  version: string;
}
/* EduBlock's own Firmata-compatible firmware (MIT, bare-metal; firmware/arduino/, ADR-0015).
   size and sha256 pin the .hex file itself and are checked before anything is written;
   rebuild with firmware/arduino/build.sh and update both together. */
export const ARDUINO_TARGETS: Record<string, ArduinoTarget> = {
  uno: {
    boardId: 'uno',
    file: 'edublock-firmata-uno.hex',
    size: 19474,
    sha256: '3fead4044c57b852c45d9037d6b93ec169dd0518bf443b622cde55519499611e',
    maxSize: 32256, // ATmega328P with the 512-byte Optiboot bootloader
    pageSize: 128,
    signature: [0x1e, 0x95, 0x0f],
    baudRates: [115200],
    version: '1.0.0'
  },
  nano: {
    boardId: 'nano',
    file: 'edublock-firmata-nano.hex',
    size: 19503,
    sha256: 'af6ff9a77ac602ce9d3767f69d3e914a29bf2154ef68194fffe2d08867a12dd8',
    /* the old Nano bootloader keeps 2 KB for itself; staying below it is safe on both
       bootloader generations, and the old one also talks slower (57600) */
    maxSize: 30720,
    pageSize: 128,
    signature: [0x1e, 0x95, 0x0f],
    baudRates: [115200, 57600],
    version: '1.0.0'
  },
  mega: {
    boardId: 'mega',
    file: 'edublock-firmata-mega.hex',
    size: 22489,
    sha256: '4e8a892306a85f0ad203263b5681c5b3163aaaf9a094e5dddbaab3fc8a3866cd',
    maxSize: 253952, // ATmega2560 with the 8 KB STK500v2 bootloader
    pageSize: 256,
    signature: [0x1e, 0x98, 0x01],
    baudRates: [115200],
    version: '1.0.0'
  }
};
export const arduinoTargetOf = (boardId: string): ArduinoTarget | undefined => ARDUINO_TARGETS[boardId];

export type ArduinoInstallStage = 'backup' | 'writing' | 'verifying';
export type ArduinoInstallErrorCode =
  | 'cancelled'
  | 'busy'
  | 'denied'
  | 'wrong-chip'
  | 'backup-failed'
  | 'firmware-failed'
  | 'flash-failed'
  | 'verify-failed';
export class ArduinoInstallError extends Error {
  constructor(
    readonly code: ArduinoInstallErrorCode,
    /** what the board actually reported, for the message (for example its signature) */
    readonly detail = ''
  ) {
    super(code);
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const pct = (done: number, total: number) =>
  total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
const hex2 = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');
const signatureText = (sig: readonly number[]) => sig.map(hex2).join(' ');
/** "20261221-1416" for the backup file name */
function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/* ---------- Intel HEX ---------- */
/**
 * Parse an Intel HEX text into the flash image it describes (gaps filled with 0xFF, the
 * erased state). Extended segment (02) and linear (04) address records are honoured.
 * Throws on a bad checksum, overlapping records, data past maxSize, a missing end record,
 * or anything that is not a record: a firmware file that does not parse exactly is never
 * written to a board.
 */
export function parseIntelHex(text: string, maxSize: number): Uint8Array {
  const image = new Uint8Array(maxSize).fill(0xff);
  const filled = new Uint8Array(maxSize);
  let base = 0;
  let highest = 0;
  let ended = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (ended) throw new Error('Intel HEX: records after the end record');
    if (!line.startsWith(':') || line.length % 2 === 0 || !/^:[0-9a-fA-F]+$/.test(line))
      throw new Error(`Intel HEX: not a record: ${line.slice(0, 24)}`);
    const bytes: number[] = [];
    for (let i = 1; i < line.length; i += 2) bytes.push(parseInt(line.slice(i, i + 2), 16));
    const count = bytes[0] ?? 0;
    if (bytes.length !== count + 5) throw new Error('Intel HEX: record length does not match its byte count');
    if (bytes.reduce((sum, b) => sum + b, 0) % 256 !== 0) throw new Error('Intel HEX: checksum mismatch');
    const address = ((bytes[1] ?? 0) << 8) | (bytes[2] ?? 0);
    const type = bytes[3] ?? 0;
    const data = bytes.slice(4, 4 + count);
    switch (type) {
      case 0x00: {
        const at = base + address;
        if (at + count > maxSize)
          throw new Error(`Intel HEX: data at 0x${at.toString(16)} is past the ${maxSize}-byte application area`);
        for (let i = 0; i < count; i++) {
          if (filled[at + i]) throw new Error(`Intel HEX: overlapping data at 0x${(at + i).toString(16)}`);
          filled[at + i] = 1;
          image[at + i] = data[i] ?? 0xff;
        }
        highest = Math.max(highest, at + count);
        break;
      }
      case 0x01:
        ended = true;
        break;
      case 0x02:
        if (count !== 2) throw new Error('Intel HEX: bad extended segment address record');
        base = (((data[0] ?? 0) << 8) | (data[1] ?? 0)) << 4;
        break;
      case 0x04:
        if (count !== 2) throw new Error('Intel HEX: bad extended linear address record');
        base = (((data[0] ?? 0) << 8) | (data[1] ?? 0)) << 16;
        break;
      case 0x03:
      case 0x05:
        /* start-address records: nothing to write, but their shape must be right */
        if (count !== 4) throw new Error('Intel HEX: bad start address record');
        break;
      default:
        throw new Error(`Intel HEX: unsupported record type ${type}`);
    }
  }
  if (!ended) throw new Error('Intel HEX: no end record');
  if (highest === 0) throw new Error('Intel HEX: no data records');
  return image.slice(0, highest);
}

/** Write bytes as an Intel HEX text (16 bytes per record, extended linear addresses past 64 KB). */
export function toIntelHex(bytes: Uint8Array): string {
  const lines: string[] = [];
  const record = (address: number, type: number, data: readonly number[]) => {
    const body = [data.length, (address >> 8) & 0xff, address & 0xff, type, ...data];
    const checksum = (256 - (body.reduce((sum, b) => sum + b, 0) % 256)) % 256;
    lines.push(':' + [...body, checksum].map(hex2).join(''));
  };
  let upper = 0;
  for (let at = 0; at < bytes.length; at += 16) {
    const want = Math.floor(at / 0x10000);
    if (want !== upper) {
      upper = want;
      record(0, 0x04, [(upper >> 8) & 0xff, upper & 0xff]);
    }
    record(at & 0xffff, 0x00, [...bytes.slice(at, at + 16)]);
  }
  record(0, 0x01, []);
  return lines.join('\n') + '\n';
}

/* ---------- one serial port, opened and closed at several baud rates ---------- */
class TimeoutError extends Error {}
class SerialSession {
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reading: Promise<void> | null = null;
  private generation = 0;
  private buffer: number[] = [];
  private waiters = new Set<() => void>();
  lost = false;
  constructor(private readonly port: FlashPort) {}

  get isOpen(): boolean {
    return !!this.writer;
  }
  async open(baudRate: number): Promise<void> {
    await this.port.open({ baudRate });
    if (!this.port.readable || !this.port.writable) throw new Error('port has no streams');
    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    this.buffer = [];
    this.lost = false;
    const generation = ++this.generation;
    this.reading = this.readLoop(this.reader, generation);
  }
  private async readLoop(reader: ReadableStreamDefaultReader<Uint8Array>, generation: number): Promise<void> {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value?.length) {
          for (const b of value) this.buffer.push(b);
          this.wake();
        }
      }
    } catch {
      /* the cable was pulled out */
    }
    if (generation === this.generation && this.writer) {
      this.lost = true;
      this.wake();
    }
  }
  private wake(): void {
    const waiters = [...this.waiters];
    this.waiters.clear();
    for (const w of waiters) w();
  }
  async close(): Promise<void> {
    this.generation++;
    try {
      await this.reader?.cancel();
    } catch {
      /* already closed */
    }
    await this.reading;
    try {
      this.reader?.releaseLock();
    } catch {
      /* the stream is gone */
    }
    try {
      this.writer?.releaseLock();
    } catch {
      /* the stream is gone */
    }
    this.reader = null;
    this.writer = null;
    this.wake();
    try {
      await this.port.close();
    } catch {
      /* already closed */
    }
  }
  /** toggle DTR/RTS: the edge resets the board into its bootloader */
  async reset(): Promise<void> {
    if (this.port.setSignals) {
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false }).catch(() => {});
      await sleep(50);
      await this.port.setSignals({ dataTerminalReady: true, requestToSend: true }).catch(() => {});
    }
    this.buffer = [];
  }
  async write(bytes: readonly number[]): Promise<void> {
    if (!this.writer) throw new Error('port is not open');
    await this.writer.write(new Uint8Array(bytes));
  }
  clear(): void {
    this.buffer = [];
  }
  /** the next byte, or a TimeoutError when the deadline passes; garbage is the caller's to skip */
  async readByte(deadline: number): Promise<number> {
    for (;;) {
      const byte = this.buffer.shift();
      if (byte !== undefined) return byte;
      if (this.lost || !this.writer) throw new Error('the board went away');
      const left = deadline - Date.now();
      if (left <= 0) throw new TimeoutError('timed out');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiters.add(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }
}

/* ---------- the two bootloaders, behind one shape ---------- */
interface Bootloader {
  /** keep asking until the bootloader answers; false when it never does at this baud rate */
  sync(): Promise<boolean>;
  enter(): Promise<void>;
  signature(): Promise<number[]>;
  readPage(address: number, size: number): Promise<Uint8Array>;
  writePage(address: number, data: Uint8Array): Promise<void>;
  leave(): Promise<void>;
}

/* STK500v1 (Uno Optiboot, Nano both generations): commands end with 0x20, answers are
   0x14 (in sync) + payload + 0x10 (ok). Addresses are word addresses. */
class Stk500v1 implements Bootloader {
  constructor(private readonly session: SerialSession) {}
  private async readAnswer(payloadLength: number, timeoutMs: number): Promise<number[]> {
    const deadline = Date.now() + timeoutMs;
    /* skip whatever the board said before (its old program, line noise) until in-sync */
    for (;;) {
      if ((await this.session.readByte(deadline)) === 0x14) break;
    }
    const payload: number[] = [];
    for (let i = 0; i < payloadLength; i++) payload.push(await this.session.readByte(deadline));
    if ((await this.session.readByte(deadline)) !== 0x10) throw new Error('bootloader did not say ok');
    return payload;
  }
  private async command(bytes: number[], payloadLength: number, timeoutMs: number): Promise<number[]> {
    await this.session.write(bytes);
    return this.readAnswer(payloadLength, timeoutMs);
  }
  async sync(): Promise<boolean> {
    for (let attempt = 0; attempt < 8; attempt++) {
      this.session.clear();
      try {
        await this.command([0x30, 0x20], 0, 180);
        return true;
      } catch (e) {
        if (this.session.lost) throw e;
        /* not in sync yet: the bootloader may still be starting, or this baud is wrong */
      }
    }
    return false;
  }
  async enter(): Promise<void> {
    await this.command([0x50, 0x20], 0, 600);
  }
  async signature(): Promise<number[]> {
    return this.command([0x75, 0x20], 3, 600);
  }
  private async loadAddress(address: number): Promise<void> {
    const word = address >> 1;
    await this.command([0x55, word & 0xff, (word >> 8) & 0xff, 0x20], 0, 600);
  }
  async readPage(address: number, size: number): Promise<Uint8Array> {
    await this.loadAddress(address);
    const data = await this.command([0x74, (size >> 8) & 0xff, size & 0xff, 0x46, 0x20], size, 2000);
    return new Uint8Array(data);
  }
  async writePage(address: number, data: Uint8Array): Promise<void> {
    await this.loadAddress(address);
    await this.command([0x64, (data.length >> 8) & 0xff, data.length & 0xff, 0x46, ...data, 0x20], 0, 3000);
  }
  async leave(): Promise<void> {
    await this.command([0x51, 0x20], 0, 600);
  }
}

/* STK500v2 (Mega): framed messages 0x1B, sequence, size, 0x0E, body, XOR checksum.
   Flash addresses are word addresses with bit 31 set. Read answers carry a status byte
   at both ends of the data. */
class Stk500v2 implements Bootloader {
  private sequence = 0;
  constructor(private readonly session: SerialSession) {}
  private async readFrame(timeoutMs: number): Promise<number[]> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      /* skip garbage until a frame start, then take the frame only if it checks out */
      let head = await this.session.readByte(deadline);
      while (head !== 0x1b) head = await this.session.readByte(deadline);
      const frame = [head];
      for (let i = 0; i < 4; i++) frame.push(await this.session.readByte(deadline));
      const size = ((frame[2] ?? 0) << 8) | (frame[3] ?? 0);
      if (frame[4] !== 0x0e || size > 1100) continue;
      for (let i = 0; i < size + 1; i++) frame.push(await this.session.readByte(deadline));
      const checksum = frame.reduce((xor, b) => xor ^ b, 0);
      if (checksum !== 0) continue;
      if (frame[1] !== this.sequence) continue; /* a stale answer to an earlier command */
      return frame.slice(5, 5 + size);
    }
  }
  private async command(body: number[], timeoutMs: number): Promise<number[]> {
    this.sequence = (this.sequence + 1) & 0xff;
    const frame = [0x1b, this.sequence, (body.length >> 8) & 0xff, body.length & 0xff, 0x0e, ...body];
    frame.push(frame.reduce((xor, b) => xor ^ b, 0));
    await this.session.write(frame);
    const answer = await this.readFrame(timeoutMs);
    if (answer[0] !== body[0]) throw new Error('bootloader answered a different command');
    if (answer[1] !== 0x00) throw new Error(`bootloader status 0x${hex2(answer[1] ?? 0)}`);
    return answer;
  }
  async sync(): Promise<boolean> {
    for (let attempt = 0; attempt < 8; attempt++) {
      this.session.clear();
      try {
        await this.command([0x01], 250); /* sign on */
        return true;
      } catch (e) {
        if (this.session.lost) throw e;
      }
    }
    return false;
  }
  async enter(): Promise<void> {
    /* enter programming mode (ISP): timeouts, then the 0xAC 0x53 programming-enable bytes */
    await this.command([0x10, 200, 100, 25, 32, 0, 0x53, 3, 0xac, 0x53, 0x00, 0x00], 1000);
  }
  async signature(): Promise<number[]> {
    const sig: number[] = [];
    for (let i = 0; i < 3; i++) {
      const answer = await this.command([0x1b, 0x00, 0x30, i, 0x00], 600);
      if (answer.length < 4 || answer[3] !== 0x00) throw new Error('bootloader signature read failed');
      sig.push(answer[2] ?? 0);
    }
    return sig;
  }
  private async loadAddress(address: number): Promise<void> {
    const word = (address >> 1) | 0x80000000;
    await this.command([0x06, (word >>> 24) & 0xff, (word >> 16) & 0xff, (word >> 8) & 0xff, word & 0xff], 600);
  }
  async readPage(address: number, size: number): Promise<Uint8Array> {
    await this.loadAddress(address);
    const answer = await this.command([0x14, (size >> 8) & 0xff, size & 0xff, 0x20], 3000);
    if (answer.length !== size + 3 || answer[size + 2] !== 0x00)
      throw new Error('bootloader flash read did not finish cleanly');
    return new Uint8Array(answer.slice(2, 2 + size));
  }
  async writePage(address: number, data: Uint8Array): Promise<void> {
    await this.loadAddress(address);
    /* program flash (ISP): paged mode with page erase, the load-page / write-page /
       read-back command bytes of the ATmega2560 */
    await this.command(
      [0x13, (data.length >> 8) & 0xff, data.length & 0xff, 0xc1, 10, 0x40, 0x4c, 0x20, 0xff, 0xff, ...data],
      5000
    );
  }
  async leave(): Promise<void> {
    await this.command([0x11, 1, 1], 600);
  }
}

/* ---------- the bundled firmware ---------- */
const HEX_URLS: Record<string, () => Promise<{ default: string }>> = {
  'edublock-firmata-uno.hex': () => import('../assets/arduino/edublock-firmata-uno.hex?url'),
  'edublock-firmata-nano.hex': () => import('../assets/arduino/edublock-firmata-nano.hex?url'),
  'edublock-firmata-mega.hex': () => import('../assets/arduino/edublock-firmata-mega.hex?url')
};
async function loadBundledHex(target: ArduinoTarget): Promise<string> {
  const load = HEX_URLS[target.file];
  if (!load) throw new ArduinoInstallError('firmware-failed', target.file);
  const url = (await load()).default;
  const res = await fetch(url);
  if (!res.ok) throw new ArduinoInstallError('firmware-failed', target.file);
  return res.text();
}
async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) return '';
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** after the write: reopen at Firmata speed and ask who is there (version + firmware name) */
async function verifyFirmata(session: SerialSession, log: (line: string) => void): Promise<boolean> {
  try {
    await session.open(57600);
  } catch {
    return false;
  }
  try {
    await session.reset();
    const heard: number[] = [];
    const deadline = Date.now() + 6000;
    let nextQuery = Date.now() + 250; /* the bootloader gets its moment first */
    while (Date.now() < deadline) {
      if (Date.now() >= nextQuery) {
        await session.write([0xf9, 0xf0, 0x79, 0xf7]).catch(() => {});
        nextQuery = Date.now() + 700;
      }
      let byte: number;
      try {
        byte = await session.readByte(Math.min(deadline, nextQuery));
      } catch (e) {
        if (e instanceof TimeoutError) continue;
        return false;
      }
      heard.push(byte);
      if (heard.length > 8192) heard.splice(0, heard.length - 8192);
      /* protocol version answer: 0xF9, major, minor */
      let version = '';
      for (let i = 0; i + 2 < heard.length; i++)
        if (heard[i] === 0xf9 && (heard[i + 1] ?? 0x80) < 0x80 && (heard[i + 2] ?? 0x80) < 0x80)
          version = `${heard[i + 1]}.${heard[i + 2]}`;
      /* firmware answer: 0xF0 0x79 major minor, name as 7-bit pairs, 0xF7 */
      let name: string | null = null;
      for (let i = 0; i + 1 < heard.length; i++) {
        if (heard[i] !== 0xf0 || heard[i + 1] !== 0x79) continue;
        const end = heard.indexOf(0xf7, i + 2);
        if (end < 0) continue;
        const body = heard.slice(i + 4, end);
        name = '';
        for (let j = 0; j + 1 < body.length; j += 2)
          name += String.fromCharCode((body[j] ?? 0) | ((body[j + 1] ?? 0) << 7));
      }
      if (name !== null && name !== 'EduBlockFirmata') {
        log(`The board answers as "${name}", not EduBlockFirmata.`);
        return false;
      }
      if (version && !version.startsWith('2.')) {
        log(`The board speaks Firmata protocol ${version}, not 2.x.`);
        return false;
      }
      if (name === 'EduBlockFirmata' && version.startsWith('2.')) {
        log(`EduBlockFirmata answers (protocol ${version}).`);
        return true;
      }
    }
    log('The board did not answer as EduBlockFirmata after the install.');
    return false;
  } finally {
    await session.close();
  }
}

export interface ArduinoInstallOptions {
  boardId: string;
  /** hand the backup of the old program to the user as a .hex file; must finish before any write */
  saveBackup: (file: { name: string; bytes: Uint8Array }) => void | Promise<void>;
  onLog?: (line: string) => void;
  onProgress?: (stage: ArduinoInstallStage, pct: number) => void;
  /** seams for tests */
  serial?: unknown;
  loadHex?: (target: ArduinoTarget) => Promise<string>;
  now?: () => Date;
}

/**
 * Install EduBlockFirmata on the board the student picks. Resolves with the backup file
 * name once the new firmware answers; throws ArduinoInstallError with a code the UI turns
 * into words. Nothing is written before the signature matches and the backup is saved.
 */
export async function installArduinoFirmware(opts: ArduinoInstallOptions): Promise<{ backupName: string }> {
  const target = arduinoTargetOf(opts.boardId);
  if (!target) throw new ArduinoInstallError('wrong-chip', opts.boardId);
  const log = (line: string) => opts.onLog?.(line);
  /* an unrecorded firmware build is never written, and the student is not even asked
     to pick a port for it */
  if (!target.size || !target.sha256) {
    log(`The ${target.boardId} firmware build is not recorded yet (size/sha256 missing). Nothing was written.`);
    throw new ArduinoInstallError('firmware-failed', 'firmware build not recorded');
  }
  const serial = (opts.serial ?? (globalThis.navigator as { serial?: unknown }).serial) as
    { requestPort(): Promise<FlashPort> } | undefined;
  if (!serial) throw new ArduinoInstallError('busy', 'Web Serial is not available');
  let port: FlashPort;
  try {
    port = await serial.requestPort();
  } catch (e) {
    throw new ArduinoInstallError((e as Error)?.name === 'SecurityError' ? 'denied' : 'cancelled');
  }
  const progress = (stage: ArduinoInstallStage, p: number) => opts.onProgress?.(stage, p);
  const session = new SerialSession(port);
  let bootloader: Bootloader | null = null;
  let inProgMode = false;
  try {
    /* reset into the bootloader and sync, trying each baud rate the board may use
       (a Nano with the old bootloader only answers at 57600) */
    let connected = false;
    for (const baud of target.baudRates) {
      try {
        await session.open(baud);
      } catch (e) {
        throw new ArduinoInstallError((e as Error)?.name === 'SecurityError' ? 'denied' : 'busy');
      }
      await session.reset();
      bootloader = target.boardId === 'mega' ? new Stk500v2(session) : new Stk500v1(session);
      let synced = false;
      try {
        synced = await bootloader.sync();
      } catch {
        synced = false;
      }
      if (synced) {
        log(`Bootloader answered at ${baud} baud.`);
        connected = true;
        break;
      }
      log(`No bootloader answer at ${baud} baud.`);
      await session.close();
    }
    if (!connected || !bootloader) throw new ArduinoInstallError('busy', 'the bootloader did not answer');
    const boot = bootloader;
    try {
      await boot.enter();
    } catch {
      throw new ArduinoInstallError('busy', 'the bootloader would not enter programming mode');
    }
    inProgMode = true;

    /* the signature decides: another chip never gets read, let alone written */
    let signature: number[];
    try {
      signature = await boot.signature();
    } catch {
      throw new ArduinoInstallError('busy', 'the chip signature could not be read');
    }
    log(`Chip signature ${signatureText(signature)}.`);
    if (signature.length !== 3 || signature.some((b, i) => b !== target.signature[i]))
      throw new ArduinoInstallError('wrong-chip', signatureText(signature));

    /* the backup comes first: the whole application area, saved before anything is written */
    progress('backup', 0);
    const backup = new Uint8Array(target.maxSize);
    try {
      for (let at = 0; at < target.maxSize; at += target.pageSize) {
        const size = Math.min(target.pageSize, target.maxSize - at);
        const page = await boot.readPage(at, size);
        if (page.length !== size) throw new Error('short backup read');
        backup.set(page, at);
        progress('backup', pct(at + size, target.maxSize));
      }
    } catch (e) {
      log(`Reading the backup failed: ${e instanceof Error ? e.message : String(e)}. Nothing was written.`);
      throw new ArduinoInstallError('backup-failed');
    }
    const backupName = `arduino-backup-${stamp((opts.now ?? (() => new Date()))())}.hex`;
    try {
      await opts.saveBackup({ name: backupName, bytes: new TextEncoder().encode(toIntelHex(backup)) });
    } catch {
      log('Saving the backup file failed. Nothing was written.');
      throw new ArduinoInstallError('backup-failed');
    }
    progress('backup', 100);
    log(`Backup saved as ${backupName}.`);

    /* the bundled firmware, checked whole before the first page goes out */
    let image: Uint8Array;
    try {
      const hexText = await (opts.loadHex ?? loadBundledHex)(target);
      const hexBytes = new TextEncoder().encode(hexText);
      if (hexBytes.length !== target.size)
        throw new Error(`firmware file is ${hexBytes.length} bytes, expected ${target.size}`);
      const digest = await sha256Hex(hexBytes);
      if (!digest || digest !== target.sha256.toLowerCase()) throw new Error('firmware hash does not match');
      image = parseIntelHex(hexText, target.maxSize);
      if (!image.length) throw new Error('firmware image is empty');
    } catch (e) {
      log(
        `The bundled firmware did not check out: ${e instanceof Error ? e.message : String(e)}. Nothing was written.`
      );
      throw new ArduinoInstallError('firmware-failed');
    }
    log(`Firmware ${target.file} v${target.version}: ${image.length} bytes.`);

    /* write the image page by page; the last page is padded with the erased state.
       Pages past the image keep the student's old bytes, on purpose. */
    progress('writing', 0);
    const pages = Math.ceil(image.length / target.pageSize);
    const paddedPage = (index: number): Uint8Array => {
      const page = new Uint8Array(target.pageSize).fill(0xff);
      page.set(image.slice(index * target.pageSize, (index + 1) * target.pageSize));
      return page;
    };
    try {
      for (let i = 0; i < pages; i++) {
        await boot.writePage(i * target.pageSize, paddedPage(i));
        progress('writing', pct(i + 1, pages));
      }
    } catch (e) {
      log(`Writing the firmware failed: ${e instanceof Error ? e.message : String(e)}.`);
      throw new ArduinoInstallError('flash-failed');
    }
    progress('writing', 100);
    if (image.length < target.maxSize)
      log(`The ${target.maxSize - image.length} bytes past the firmware image were left as they were.`);

    /* read every written page back and compare, before trusting the install */
    progress('verifying', 0);
    try {
      for (let i = 0; i < pages; i++) {
        const read = await boot.readPage(i * target.pageSize, target.pageSize);
        const want = paddedPage(i);
        if (read.length !== want.length || read.some((b, j) => b !== want[j]))
          throw new Error(`page ${i} read back differently`);
        progress('verifying', Math.round(pct(i + 1, pages) * 0.9));
      }
    } catch (e) {
      log(`Verifying the firmware failed: ${e instanceof Error ? e.message : String(e)}.`);
      throw new ArduinoInstallError('verify-failed');
    }

    await boot.leave().catch(() => {});
    inProgMode = false;
    await session.close();
    progress('verifying', 95);
    if (!(await verifyFirmata(session, log))) throw new ArduinoInstallError('verify-failed');
    progress('verifying', 100);
    return { backupName };
  } finally {
    if (inProgMode && bootloader) await bootloader.leave().catch(() => {});
    if (session.isOpen) await session.close();
  }
}
