/* A real MicroPython board over a USB cable (ESP32 family, ESP8266/D1 mini, Pico/Pico W): Web Serial
   (navigator.serial, 115200 baud) and the MicroPython raw REPL (docs/adr/0010, docs/adr/0013). The raw
   REPL protocol is the same on all of them; only the generator's pin code differs per chip. Everything runs in the browser; nothing goes to a server.
   Run:   Ctrl-C Ctrl-C (stop the old program) → Ctrl-A (raw REPL) → the program → Ctrl-D (run it) → Ctrl-B (back to
          the normal REPL once it ends).
   Stop:  Ctrl-C Ctrl-C.
   Save:  a small program that writes main.py on the board, then machine.reset(), so the program runs at power-on.
   The port is reached through PortLike, so the flow can be tested with a fake port. */

export interface PortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
}
interface SerialLike {
  requestPort(options?: object): Promise<PortLike>;
}

export const BAUD = 115200;
const CTRL_A = '\x01',
  CTRL_B = '\x02',
  CTRL_C = '\x03',
  CTRL_D = '\x04';
/** what the board says when it is in the raw REPL and waits for a program */
const RAW_PROMPT = 'raw REPL; CTRL-B to exit\r\n>';
/** printed by the saving program when main.py is written */
const SAVED = 'EDUBLOCK_SAVED';

/* ---------- can this browser reach a board over a cable? ---------- */
export type SerialSupport = { ok: true } | { ok: false; reason: 'insecure' | 'android' | 'ios' | 'browser' };
export function serialSupport(
  nav: { userAgent?: string; maxTouchPoints?: number; serial?: unknown } | undefined = globalThis.navigator,
  secure: boolean = globalThis.isSecureContext ?? true
): SerialSupport {
  if (nav && 'serial' in nav && nav.serial) return secure ? { ok: true } : { ok: false, reason: 'insecure' };
  const ua = nav?.userAgent ?? '';
  if (/Android/i.test(ua)) return { ok: false, reason: 'android' };
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (nav?.maxTouchPoints ?? 0) > 1))
    return { ok: false, reason: 'ios' };
  if (!secure) return { ok: false, reason: 'insecure' };
  return { ok: false, reason: 'browser' };
}

/** why a step failed, in words the app turns into a friendly message */
export type LinkError = 'cancelled' | 'busy' | 'denied' | 'no-answer' | 'needs-firmware' | 'lost' | 'not-open';
export class EspError extends Error {
  constructor(readonly code: LinkError) {
    super(code);
  }
}

export type OutputKind = 'out' | 'err' | 'info';
export interface LinkOptions {
  /** text from the board for the Serial Monitor; kind 'info' with the text 'stopped' = the program was stopped */
  onOutput: (text: string, kind: OutputKind) => void;
  /** a program started or ended on the board */
  onState?: () => void;
  /** the cable was pulled out or the port closed */
  onClose?: (why: 'closed' | 'lost') => void;
  /** pause between pieces of the program, so the board's input never overflows (ms) */
  chunkDelay?: number;
  /** how long to wait for the board to answer (ms) */
  timeout?: number;
  /** how long the connect handshake waits for the raw REPL (ms) */
  handshakeTimeout?: number;
}

type State = 'idle' | 'entering' | 'sending' | 'running' | 'error' | 'ending';
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** lines the board prints that only mean "I am ready" or that the chip started: not the student's output */
const NOISE = [
  /^MicroPython v\d/,
  /^Type "help\(\)"/,
  /^raw REPL; CTRL-B to exit/,
  /^>>> ?$/,
  /^>$/,
  /^(ets |rst:|configsip|clk_drv|mode:|load:|entry 0x|ho \d|I \(\d+\)|ESP-ROM:|Build:|SPIWP:)/
];
const quiet = (line: string) => NOISE.some((r) => r.test(line.trim()));

export class EspLink {
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reading: Promise<void> | null = null;
  private decoder = new TextDecoder();
  private encoder = new TextEncoder();
  private state: State = 'idle';
  /** text of the current step, to find the board's answers */
  private acc = '';
  /** a line of normal output that has not ended yet */
  private line = '';
  private errText = '';
  /** the board's answers this run: the raw REPL prompt, and "OK" when it took the program */
  private seen = { ready: false, ok: false };
  private waiters: { want: 'ready' | 'ok'; resolve: () => void; reject: (e: Error) => void }[] = [];
  private closing = false;
  /** a run is under way (from Run until the program ends or is stopped) */
  running = false;
  private savedSeen = false;
  /** the handshake found no MicroPython on the board: it prints, but Run cannot reach it */
  needsFirmware = false;

  constructor(
    private readonly port: PortLike,
    private readonly opts: LinkOptions
  ) {}

  /** ask the student to pick the board's port (Chrome shows its own list) */
  static async request(opts: LinkOptions, serial = (globalThis.navigator as { serial?: SerialLike }).serial) {
    if (!serial) throw new EspError('not-open');
    let port: PortLike;
    try {
      port = await serial.requestPort();
    } catch (e) {
      throw new EspError((e as Error)?.name === 'SecurityError' ? 'denied' : 'cancelled');
    }
    const link = new EspLink(port, opts);
    await link.open();
    return link;
  }

  get isOpen(): boolean {
    return !!this.writer;
  }

  async open(): Promise<void> {
    try {
      await this.port.open({ baudRate: BAUD });
    } catch (e) {
      throw new EspError((e as Error)?.name === 'SecurityError' ? 'denied' : 'busy');
    }
    if (!this.port.readable || !this.port.writable) throw new EspError('busy');
    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    this.reading = this.readLoop();
  }

  private async readLoop(): Promise<void> {
    const r = this.reader;
    if (!r) return;
    try {
      for (;;) {
        const { value, done } = await r.read();
        if (done) break;
        if (value) this.feed(this.decoder.decode(value, { stream: true }));
      }
    } catch {
      /* the cable was pulled out */
    }
    if (!this.closing) {
      this.drop();
      this.opts.onClose?.('lost');
    }
  }

  /** the board's text, step by step: the answers of the raw REPL are kept out of the Serial Monitor */
  feed(text: string): void {
    for (const ch of text) {
      switch (this.state) {
        case 'entering':
          this.acc += ch;
          /* tee to the monitor: a board without MicroPython keeps printing while we ask,
             and its words belong in the Serial Monitor; the banner and prompt are filtered */
          this.out(ch);
          if (this.acc.endsWith(RAW_PROMPT)) {
            this.go('idle');
            this.mark('ready');
          }
          break;
        case 'sending':
          this.acc += ch;
          if (this.acc.endsWith('OK')) {
            this.go('running');
            this.running = true;
            this.mark('ok');
            this.opts.onState?.();
          } else if (this.acc.endsWith(RAW_PROMPT)) this.acc = '';
          break;
        case 'running':
          if (ch === CTRL_D) {
            this.flushLine(true);
            this.errText = '';
            this.go('error');
          } else this.out(ch);
          break;
        case 'error':
          if (ch === CTRL_D) {
            this.endRun();
            this.go('ending');
          } else this.errText += ch;
          break;
        case 'ending':
          /* the raw REPL's ">" after a program ends */
          if (ch !== '>') this.out(ch);
          this.go('idle');
          break;
        default:
          if (ch !== CTRL_D) this.out(ch);
      }
    }
    this.flushLine(false);
  }

  private out(ch: string): void {
    if (ch === '\r') return;
    this.line += ch;
    if (ch === '\n') this.flushLine(true);
  }
  private flushLine(force: boolean): void {
    if (!this.line) return;
    const ends = this.line.endsWith('\n');
    /* text without a line end waits for the rest of its line (print(..., end='')), unless it grows long */
    if (!ends && !force && this.line.length < 200 && !/^(>>> ?|>)$/.test(this.line)) return;
    const text = ends ? this.line.slice(0, -1) : this.line;
    this.line = '';
    if (text.includes(SAVED)) {
      this.savedSeen = true;
      return;
    }
    if (quiet(text)) return;
    /* empty lines outside a run are the board's own (around its banner) */
    if (!text && this.state !== 'running') return;
    this.opts.onOutput(text, 'out');
  }
  private endRun(): void {
    this.running = false;
    this.opts.onState?.();
    const err = this.errText.replace(/\r/g, '').trim();
    this.errText = '';
    if (!err) return;
    if (/KeyboardInterrupt/.test(err)) this.opts.onOutput('stopped', 'info');
    else this.opts.onOutput(err, 'err');
  }

  private go(s: State): void {
    this.state = s;
    this.acc = '';
  }
  private mark(s: 'ready' | 'ok'): void {
    this.seen[s] = true;
    for (const w of this.waiters.filter((x) => x.want === s)) w.resolve();
    this.waiters = this.waiters.filter((x) => x.want !== s);
  }
  private until(s: 'ready' | 'ok', ms = this.opts.timeout ?? 3000): Promise<void> {
    if (this.seen[s]) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const w = {
        want: s,
        resolve: () => (clearTimeout(timer), resolve()),
        reject: (e: Error) => (clearTimeout(timer), reject(e))
      };
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((x) => x !== w);
        reject(new EspError('no-answer'));
      }, ms);
      this.waiters.push(w);
    });
  }

  private async write(text: string): Promise<void> {
    if (!this.writer) throw new EspError('not-open');
    try {
      await this.writer.write(this.encoder.encode(text));
    } catch {
      throw new EspError('lost');
    }
  }
  /** send a program in small pieces: the board reads them as they come */
  private async writeSlow(text: string): Promise<void> {
    const bytes = this.encoder.encode(text);
    const delay = this.opts.chunkDelay ?? 10;
    for (let i = 0; i < bytes.length; i += 256) {
      if (!this.writer) throw new EspError('not-open');
      try {
        await this.writer.write(bytes.slice(i, i + 256));
      } catch {
        throw new EspError('lost');
      }
      if (delay) await sleep(delay);
    }
  }

  /**
   * Ask the board for the MicroPython raw REPL, right after the port opens. A board that answers
   * is 'connected'. A board that only prints (another program, no MicroPython) or stays silent is
   * 'needs-firmware': the port stays open and its serial text keeps reaching the monitor, but Run
   * is refused until MicroPython is installed. Losing the cable throws 'lost'.
   */
  async handshake(): Promise<'connected' | 'needs-firmware'> {
    if (!this.writer) throw new EspError('not-open');
    await this.write('\r' + CTRL_C + CTRL_C);
    await sleep(this.opts.chunkDelay ?? 10);
    this.seen = { ready: false, ok: false };
    this.go('entering');
    await this.write(CTRL_A);
    try {
      await this.until('ready', this.opts.handshakeTimeout ?? 2500);
    } catch (e) {
      this.go('idle');
      if (e instanceof EspError && e.code === 'lost') throw e;
      this.needsFirmware = true;
      return 'needs-firmware';
    }
    this.needsFirmware = false;
    /* back to the normal REPL, so the board is as we found it */
    await this.write(CTRL_B).catch(() => {});
    return 'connected';
  }

  /** stop what runs, enter the raw REPL and start the program; resolves once the board has taken it */
  async run(code: string): Promise<void> {
    if (this.needsFirmware) throw new EspError('needs-firmware');
    await this.write('\r' + CTRL_C + CTRL_C);
    await sleep(this.opts.chunkDelay ?? 10);
    this.line = '';
    this.seen = { ready: false, ok: false };
    this.go('entering');
    await this.write(CTRL_A);
    try {
      await this.until('ready');
    } catch (e) {
      this.go('idle');
      throw e;
    }
    this.go('sending');
    await this.writeSlow(code);
    await this.write(CTRL_D);
    try {
      await this.until('ok');
    } catch (e) {
      this.go('idle');
      throw e;
    }
    /* back to the normal REPL once the program ends (the board keeps the key until then) */
    await this.write(CTRL_B);
  }

  /** stop the program on the board (a forever loop too) */
  async stop(): Promise<void> {
    await this.write(CTRL_C + CTRL_C);
  }

  /** write the program to main.py on the board, then restart it so the program runs by itself */
  async save(code: string): Promise<void> {
    this.savedSeen = false;
    await this.run(saveProgram(code));
    const ms = (this.opts.timeout ?? 3000) * 3;
    const t0 = Date.now();
    while (!this.savedSeen && Date.now() - t0 < ms) {
      if (!this.running && this.state === 'idle' && !this.savedSeen) break;
      await sleep(20);
    }
    if (!this.savedSeen) throw new EspError('no-answer');
  }

  async close(): Promise<void> {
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
    this.opts.onClose?.('closed');
  }
  private drop(): void {
    for (const w of this.waiters) w.reject(new EspError('lost'));
    this.waiters = [];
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
    this.running = false;
    this.state = 'idle';
  }
}

/** A Python string literal for any text (JSON's escapes are valid in Python too). */
export const pyString = (text: string): string => JSON.stringify(text);

/** the program that writes main.py on the board, then restarts it */
export function saveProgram(code: string): string {
  const chars = Array.from(code);
  const parts: string[] = [];
  for (let i = 0; i < chars.length; i += 200) parts.push(chars.slice(i, i + 200).join(''));
  return [
    "f = open('main.py', 'w')",
    ...parts.map((p) => `f.write(${pyString(p)})`),
    'f.close()',
    `print('${SAVED}')`,
    'import time, machine',
    'time.sleep(0.2)',
    'machine.reset()',
    ''
  ].join('\n');
}
