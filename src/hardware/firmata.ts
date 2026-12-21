/* Live pin control of an Arduino Uno / Nano / Mega over Web Serial, speaking the Firmata
   protocol (57600 baud) to EduBlock's own Firmata-compatible firmware ("EduBlockFirmata",
   protocol 2.5; docs/adr/0015). The student's program runs in the browser; this link only
   moves pin values back and forth:
     open -> wait for the bootloader -> ask version + firmware name + capability +
     analog mapping -> switch on digital and analog reporting -> cache every report.
   A board that does not answer as EduBlockFirmata is 'needs-firmware': the port stays open
   so the installer (arduino-flash.ts) can be offered, but no pin is driven. A board whose
   capability answer has another board's pin count is 'wrong-board'.
   The port is reached through PortLike (esp-serial.ts), so the flow is tested with a fake. */
import type { PortLike } from './esp-serial';

/** a serial port that can also wiggle DTR/RTS (the real Web Serial port can; fakes may not) */
export interface FirmataPort extends PortLike {
  setSignals?(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
}
interface SerialLike {
  requestPort(options?: object): Promise<FirmataPort>;
}

export const FIRMATA_BAUD = 57600;
export const FIRMATA_FIRMWARE_NAME = 'EduBlockFirmata';

/** why a step failed, in words the app turns into a friendly message */
export type FirmataErrorCode = 'cancelled' | 'busy' | 'denied' | 'needs-firmware' | 'lost' | 'not-open' | 'wrong-board';
export class FirmataError extends Error {
  constructor(readonly code: FirmataErrorCode) {
    super(code);
  }
}

/* ---------- pin names ---------- */
/* The Firmata pin number of a printed pin name. Digital pins keep their number; analog pins
   continue after them: A0 is 14 on Uno/Nano and 54 on the Mega (A15 is 69). The Nano's A6/A7
   are analog-only pads but still have Firmata numbers (20/21). Anything else is not a pin of
   that board. This table lives here, not in pins.ts, so the driver stands on its own. */
interface BoardShape {
  /** highest digital pin number (D13 on Uno/Nano, D53 on the Mega) */
  digitalMax: number;
  /** analog channels (A0..A5 Uno, A0..A7 Nano, A0..A15 Mega) */
  analogCount: number;
  /** Firmata pin number of A0 */
  analogBase: number;
}
const BOARD_SHAPES: Record<string, BoardShape> = {
  uno: { digitalMax: 13, analogCount: 6, analogBase: 14 },
  nano: { digitalMax: 13, analogCount: 8, analogBase: 14 },
  mega: { digitalMax: 53, analogCount: 16, analogBase: 54 }
};
/** every Firmata pin of the board, digital and analog together */
const pinCountOf = (shape: BoardShape): number => shape.analogBase + shape.analogCount;

export function arduinoPinNumber(boardId: string, name: string): number | null {
  const shape = BOARD_SHAPES[boardId];
  if (!shape) return null;
  const m = /^([DA])(\d{1,2})$/.exec(name.trim().toUpperCase());
  if (!m) return null;
  const n = Number(m[2]);
  if (m[1] === 'D') {
    /* the Mega's analog pads are also printed as D54..D69 in some pin maps */
    if (n <= shape.digitalMax) return n;
    if (boardId === 'mega' && n >= shape.analogBase && n < pinCountOf(shape)) return n;
    return null;
  }
  return n < shape.analogCount ? shape.analogBase + n : null;
}

/** the analog channel of an analog pin name (A0 -> 0); null for digital or unknown names */
export function arduinoAnalogChannel(boardId: string, name: string): number | null {
  const shape = BOARD_SHAPES[boardId];
  if (!shape) return null;
  const m = /^A(\d{1,2})$/.exec(name.trim().toUpperCase());
  if (!m) return null;
  const n = Number(m[1]);
  return n < shape.analogCount ? n : null;
}

export interface FirmataOptions {
  /** text the firmware sends as a Firmata string, for the Serial Monitor */
  onString?: (text: string) => void;
  /** the cable was pulled out ('lost') or the link was closed on purpose ('closed') */
  onClose?: (why: 'closed' | 'lost') => void;
  /** a cached pin value or the link state changed; read the caches again */
  onState?: () => void;
  /** how long the handshake waits for the board to answer (ms) */
  timeout?: number;
}

/* Firmata message bytes (protocol 2.5) */
const DIGITAL_MESSAGE = 0x90;
const ANALOG_MESSAGE = 0xe0;
const REPORT_ANALOG = 0xc0;
const REPORT_DIGITAL = 0xd0;
const SET_PIN_MODE = 0xf4;
const REPORT_VERSION = 0xf9;
const START_SYSEX = 0xf0;
const END_SYSEX = 0xf7;
const ANALOG_MAPPING_QUERY = 0x69;
const ANALOG_MAPPING_RESPONSE = 0x6a;
const CAPABILITY_QUERY = 0x6b;
const CAPABILITY_RESPONSE = 0x6c;
const EXTENDED_ANALOG = 0x6f;
const SERVO_CONFIG = 0x70;
const STRING_DATA = 0x71;
const REPORT_FIRMWARE = 0x79;
/** pin modes a caller passes to setPinMode (the Firmata numbering) */
export const PIN_MODE = { input: 0, output: 1, analog: 2, pwm: 3, servo: 4, pullup: 11 } as const;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** a 14-bit value as the two 7-bit bytes Firmata sends */
const pair = (value: number): [number, number] => [value & 0x7f, (value >> 7) & 0x7f];
/** the text of a Firmata string/firmware-name payload: 7-bit byte pairs, one character each */
function decodePairs(bytes: readonly number[]): string {
  let text = '';
  for (let i = 0; i + 1 < bytes.length; i += 2)
    text += String.fromCharCode((bytes[i] ?? 0) | ((bytes[i + 1] ?? 0) << 7));
  return text;
}

export class FirmataLink {
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reading: Promise<void> | null = null;
  private closing = false;
  private closed = false;
  private openedAt = 0;
  private handshakes = 0;
  /** bytes received but not yet a whole message */
  private buffer: number[] = [];
  /** what the handshake has heard so far */
  private seen = { version: false, firmware: false, capability: false, mapping: false };
  private waiters: (() => void)[] = [];
  /** last reported value of every digital port (8 pins) and analog channel */
  private digitalPorts = new Map<number, number>();
  private analogChannels = new Map<number, number>();
  /** the value last sent to every digital port, so one pin's write keeps the others */
  private portShadow = new Map<number, number>();
  /** pins written as PWM or servo, so stopOutputs can silence them again */
  private analogOutPins = new Set<number>();
  private servoConfigured = new Set<number>();
  /** modes each pin reported in the capability answer; its length is the board's pin count */
  private capability: number[][] = [];
  /** analog channel of each pin from the mapping answer (127 = no analog input) */
  private analogMapping: number[] = [];
  /** writes run one after another; the same message twice in a row is sent once */
  private writeQueue: Promise<void> = Promise.resolve();
  private lastSent = '';
  /** live pin control is running (handshake ok, until stopOutputs or the cable goes) */
  running = false;
  /** the board did not answer as EduBlockFirmata: install the firmware first */
  needsFirmware = false;
  /** what the board calls its firmware, once it has answered ('' before that) */
  firmwareName = '';
  /** the Firmata protocol version the board reported, e.g. '2.5' ('' before that) */
  protocolVersion = '';

  constructor(
    private readonly port: FirmataPort,
    private readonly boardId: string,
    private readonly opts: FirmataOptions = {}
  ) {}

  /** ask the student to pick the board's port (Chrome shows its own list) and open it */
  static async request(
    boardId: string,
    opts: FirmataOptions = {},
    serial: SerialLike | undefined = (globalThis.navigator as { serial?: SerialLike }).serial
  ): Promise<FirmataLink> {
    if (!BOARD_SHAPES[boardId]) throw new FirmataError('wrong-board');
    if (!serial) throw new FirmataError('not-open');
    let port: FirmataPort;
    try {
      port = await serial.requestPort();
    } catch (e) {
      throw new FirmataError((e as Error)?.name === 'SecurityError' ? 'denied' : 'cancelled');
    }
    const link = new FirmataLink(port, boardId, opts);
    await link.open();
    return link;
  }

  get isOpen(): boolean {
    return !!this.writer;
  }

  async open(): Promise<void> {
    if (!BOARD_SHAPES[this.boardId]) throw new FirmataError('wrong-board');
    try {
      await this.port.open({ baudRate: FIRMATA_BAUD });
    } catch (e) {
      throw new FirmataError((e as Error)?.name === 'SecurityError' ? 'denied' : 'busy');
    }
    if (!this.port.readable || !this.port.writable) throw new FirmataError('busy');
    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    this.openedAt = Date.now();
    this.reading = this.readLoop();
  }

  private async readLoop(): Promise<void> {
    const r = this.reader;
    if (!r) return;
    try {
      for (;;) {
        const { value, done } = await r.read();
        if (done) break;
        if (value?.length) this.feed(value);
      }
    } catch {
      /* the cable was pulled out */
    }
    if (!this.closing && !this.closed) {
      this.drop();
      this.opts.onClose?.('lost');
    }
  }

  /* ---------- receiving: a resynchronising parser ----------
     Whole messages are taken from the front of the buffer. A byte that cannot start a
     message (serial text from another program, line noise) is dropped one at a time, and a
     command byte where a 7-bit data byte belongs restarts the message, so one bad byte
     never wedges the stream. */
  private feed(chunk: Uint8Array): void {
    for (const b of chunk) this.buffer.push(b);
    for (;;) {
      const head = this.buffer[0];
      if (head === undefined) return;
      if (head === START_SYSEX) {
        const end = this.buffer.indexOf(END_SYSEX, 1);
        const restart = this.buffer.indexOf(START_SYSEX, 1);
        if (restart > 0 && (end < 0 || restart < end)) {
          this.buffer.splice(0, restart);
          continue;
        }
        if (end < 0) {
          /* an unfinished sysex that only grows is noise, not a message */
          if (this.buffer.length > 4096) this.buffer.splice(0, this.buffer.length);
          return;
        }
        const body = this.buffer.slice(1, end);
        this.buffer.splice(0, end + 1);
        this.onSysex(body);
        continue;
      }
      const isDigital = head >= DIGITAL_MESSAGE && head < DIGITAL_MESSAGE + 16;
      const isAnalog = head >= ANALOG_MESSAGE && head < ANALOG_MESSAGE + 16;
      if (isDigital || isAnalog || head === REPORT_VERSION) {
        if (this.buffer.length < 3) {
          /* wait for the two data bytes, unless a new command proves they never come */
          if (this.buffer.length === 2 && (this.buffer[1] ?? 0) >= 0x80) {
            this.buffer.shift();
            continue;
          }
          return;
        }
        const lo = this.buffer[1] ?? 0;
        const hi = this.buffer[2] ?? 0;
        if (lo >= 0x80 || hi >= 0x80) {
          this.buffer.shift();
          continue;
        }
        this.buffer.splice(0, 3);
        if (head === REPORT_VERSION) {
          this.protocolVersion = `${lo}.${hi}`;
          this.seen.version = true;
          this.wake();
        } else if (isDigital) {
          const port = head - DIGITAL_MESSAGE;
          const value = lo | (hi << 7);
          if (this.digitalPorts.get(port) !== value) {
            this.digitalPorts.set(port, value);
            this.opts.onState?.();
          }
        } else {
          const channel = head - ANALOG_MESSAGE;
          const value = lo | (hi << 7);
          if (this.analogChannels.get(channel) !== value) {
            this.analogChannels.set(channel, value);
            this.opts.onState?.();
          }
        }
        continue;
      }
      /* not a message start: drop it and look at the next byte */
      this.buffer.shift();
    }
  }

  private onSysex(body: number[]): void {
    const [command, ...rest] = body;
    switch (command) {
      case REPORT_FIRMWARE: {
        /* major, minor, then the name as 7-bit pairs */
        this.firmwareName = decodePairs(rest.slice(2));
        this.seen.firmware = true;
        this.wake();
        break;
      }
      case CAPABILITY_RESPONSE: {
        const pins: number[][] = [];
        let modes: number[] = [];
        for (let i = 0; i < rest.length; i++) {
          if (rest[i] === 0x7f) {
            pins.push(modes);
            modes = [];
          } else {
            modes.push(rest[i] ?? 0);
            i++; /* skip the resolution byte of the pair */
          }
        }
        this.capability = pins;
        this.seen.capability = true;
        this.wake();
        break;
      }
      case ANALOG_MAPPING_RESPONSE:
        this.analogMapping = rest;
        this.seen.mapping = true;
        this.wake();
        break;
      case STRING_DATA:
        this.opts.onString?.(decodePairs(rest));
        break;
      default:
        /* pin state, I2C replies and the rest are not used yet */
        break;
    }
  }

  private wake(): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const w of waiters) w();
  }
  /** wait until `done` holds or the time runs out; false when it ran out */
  private async until(done: () => boolean, ms: number): Promise<boolean> {
    const deadline = Date.now() + ms;
    while (!done()) {
      if (!this.writer) throw new FirmataError('lost');
      const left = deadline - Date.now();
      if (left <= 0) return false;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    return true;
  }

  /* ---------- sending ---------- */
  private enqueue(bytes: number[], dedupeKey?: string): void {
    if (!this.writer) throw new FirmataError('not-open');
    const key = dedupeKey ?? '';
    if (key && key === this.lastSent) return;
    this.lastSent = key;
    const data = new Uint8Array(bytes);
    this.writeQueue = this.writeQueue.then(async () => {
      if (!this.writer) return;
      try {
        await this.writer.write(data);
      } catch {
        if (!this.closing && !this.closed) {
          this.drop();
          this.opts.onClose?.('lost');
        }
      }
    });
  }

  /**
   * Ask the board who it is, right after the port opens. Opening the port resets an Arduino,
   * so the bootloader gets its moment first (it would swallow the questions), then version,
   * firmware name, capability and analog mapping are asked, with one retry while time is
   * left. 'ok' also switches reporting on. A board that stays silent, speaks another
   * firmware, or never finishes the answers is 'needs-firmware' with the port left open.
   * A board with another board's pin count throws 'wrong-board'. Losing the cable throws 'lost'.
   */
  async handshake(): Promise<'ok' | 'needs-firmware'> {
    if (!this.writer) throw new FirmataError('not-open');
    const shape = BOARD_SHAPES[this.boardId] as BoardShape;
    const timeout = this.opts.timeout ?? 4000;
    if (this.handshakes > 0) {
      /* ask again from scratch; the first handshake may use the greeting the firmware
         sends by itself while the bootloader moment passes */
      this.seen = { version: false, firmware: false, capability: false, mapping: false };
      this.firmwareName = '';
      this.protocolVersion = '';
    }
    this.handshakes++;
    const bootWait = Math.min(1200, Math.max(0, timeout / 4));
    const sinceOpen = Date.now() - this.openedAt;
    if (sinceOpen < bootWait) await sleep(bootWait - sinceOpen);
    const complete = () => this.seen.version && this.seen.firmware && this.seen.capability && this.seen.mapping;
    const deadline = Date.now() + timeout;
    while (!complete()) {
      this.enqueue([
        REPORT_VERSION,
        START_SYSEX,
        REPORT_FIRMWARE,
        END_SYSEX,
        START_SYSEX,
        CAPABILITY_QUERY,
        END_SYSEX,
        START_SYSEX,
        ANALOG_MAPPING_QUERY,
        END_SYSEX
      ]);
      const left = deadline - Date.now();
      if (left <= 0) break;
      /* one retry halfway, in case the first questions fell into the bootloader */
      if (await this.until(complete, Math.min(left, Math.max(50, timeout / 2)))) break;
      if (Date.now() >= deadline) break;
    }
    if (!complete() || this.firmwareName !== FIRMATA_FIRMWARE_NAME || !this.protocolVersion.startsWith('2.')) {
      this.needsFirmware = true;
      this.running = false;
      this.opts.onState?.();
      return 'needs-firmware';
    }
    if (this.capability.length !== pinCountOf(shape)) {
      this.running = false;
      this.opts.onState?.();
      throw new FirmataError('wrong-board');
    }
    this.needsFirmware = false;
    this.enableReporting();
    this.running = true;
    this.opts.onState?.();
    return 'ok';
  }

  /** switch on a report for every digital port and every analog channel of this board */
  enableReporting(): void {
    const shape = BOARD_SHAPES[this.boardId] as BoardShape;
    const bytes: number[] = [];
    const ports = Math.ceil(pinCountOf(shape) / 8);
    for (let port = 0; port < ports; port++) bytes.push(REPORT_DIGITAL | port, 1);
    const channels =
      this.analogMapping.length > 0
        ? [...new Set(this.analogMapping.filter((c) => c !== 0x7f))].sort((a, b) => a - b)
        : Array.from({ length: shape.analogCount }, (_, i) => i);
    for (const channel of channels) if (channel < 16) bytes.push(REPORT_ANALOG | channel, 1);
    this.enqueue(bytes, `reporting:${bytes.join(',')}`);
  }

  /** the last reported level of a digital pin (0/1), or null when no report has arrived yet */
  digitalRead(pin: number): number | null {
    const value = this.digitalPorts.get(Math.floor(pin / 8));
    return value === undefined ? null : (value >> (pin % 8)) & 1;
  }
  /** the last reported value of an analog channel (0..1023), or null before the first report */
  analogRead(channel: number): number | null {
    return this.analogChannels.get(channel) ?? null;
  }

  setPinMode(pin: number, mode: number): void {
    /* a pin that changed jobs must be written again even to the same value */
    const repeat = this.lastSent === `mode:${pin}:${mode}`;
    this.lastSent = '';
    if (!repeat) this.enqueue([SET_PIN_MODE, pin & 0x7f, mode & 0x7f], `mode:${pin}:${mode}`);
  }

  digitalWrite(pin: number, value: number): void {
    const port = Math.floor(pin / 8);
    const shadow = this.portShadow.get(port) ?? 0;
    const next = value ? shadow | (1 << (pin % 8)) : shadow & ~(1 << (pin % 8));
    this.portShadow.set(port, next);
    /* reading an output pin back gives what was written to it */
    this.digitalPorts.set(port, next);
    const [lo, hi] = pair(next);
    this.enqueue([DIGITAL_MESSAGE | port, lo, hi], `digital:${port}:${next}`);
  }

  /** PWM duty 0..255; pins above 15 (the Mega's 44/45/46) travel as extended analog */
  analogWrite(pin: number, value255: number): void {
    const value = Math.max(0, Math.min(255, Math.round(value255)));
    this.analogOutPins.add(pin);
    this.enqueue(this.analogMessage(pin, value), `analog:${pin}:${value}`);
  }

  /** servo angle 0..180; the pulse range is configured once per pin, before its first move */
  servoWrite(pin: number, angle: number): void {
    const value = Math.max(0, Math.min(180, Math.round(angle)));
    this.analogOutPins.add(pin);
    const bytes: number[] = [];
    if (!this.servoConfigured.has(pin)) {
      this.servoConfigured.add(pin);
      /* 544..2400 microseconds, the usual hobby-servo pulse range */
      bytes.push(START_SYSEX, SERVO_CONFIG, pin & 0x7f, ...pair(544), ...pair(2400), END_SYSEX);
    }
    bytes.push(...this.analogMessage(pin, value));
    this.enqueue(bytes, `servo:${pin}:${value}`);
  }

  private analogMessage(pin: number, value: number): number[] {
    const [lo, hi] = pair(value);
    return pin <= 15 ? [ANALOG_MESSAGE | pin, lo, hi] : [START_SYSEX, EXTENDED_ANALOG, pin & 0x7f, lo, hi, END_SYSEX];
  }

  sendString(text: string): void {
    const bytes = [START_SYSEX, STRING_DATA];
    for (const ch of text) {
      const code = ch.codePointAt(0) ?? 0;
      bytes.push(...pair(code <= 0x3fff ? code : 0x3f));
    }
    bytes.push(END_SYSEX);
    this.enqueue(bytes);
  }

  /** every output off: digital ports to 0 and PWM/servo pins to 0; safe to call when closed */
  stopOutputs(): void {
    this.running = false;
    if (!this.writer) return;
    const bytes: number[] = [];
    for (const [port, shadow] of this.portShadow) {
      if (shadow !== 0) bytes.push(DIGITAL_MESSAGE | port, 0, 0);
      this.portShadow.set(port, 0);
      this.digitalPorts.set(port, 0);
    }
    for (const pin of this.analogOutPins) bytes.push(...this.analogMessage(pin, 0));
    this.analogOutPins.clear();
    this.lastSent = '';
    if (bytes.length) this.enqueue(bytes);
    this.opts.onState?.();
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closing = true;
    try {
      await this.reader?.cancel();
    } catch {
      /* already closed */
    }
    await this.reading;
    this.drop();
    try {
      await this.port.close();
    } catch {
      /* already closed */
    }
    this.closed = true;
    this.opts.onClose?.('closed');
  }
  private drop(): void {
    this.running = false;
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
  }
}
