/* A real micro:bit over a USB cable (docs/adr/0012-microbit-usb.md): WebUSB through the official
   @microbit/microbit-connection library, MicroPython hex files built with @microbit/microbit-fs from the
   official MicroPython firmware (vendored in src/assets/microbit, MIT). Run flashes the program onto the
   board, so it stays there and runs by itself. The same connection carries the board's print() lines.
   Everything is loaded lazily, only when a student connects or downloads a .hex file. */

export type UsbSupport = { ok: true } | { ok: false; reason: 'insecure' | 'ios' | 'browser' };
export function usbSupport(
  nav: { userAgent?: string; maxTouchPoints?: number; usb?: unknown } | undefined = globalThis.navigator,
  secure: boolean = globalThis.isSecureContext ?? true
): UsbSupport {
  if (nav && 'usb' in nav && nav.usb) return secure ? { ok: true } : { ok: false, reason: 'insecure' };
  const ua = nav?.userAgent ?? '';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (nav?.maxTouchPoints ?? 0) > 1))
    return { ok: false, reason: 'ios' };
  if (!secure) return { ok: false, reason: 'insecure' };
  return { ok: false, reason: 'browser' };
}

/** why a step failed, in words the app turns into a friendly message */
export type MicrobitLinkError =
  'cancelled' | 'busy' | 'denied' | 'unsupported' | 'wrong-board' | 'lost' | 'flash-failed' | 'not-open';
export class MicrobitError extends Error {
  constructor(readonly code: MicrobitLinkError) {
    super(code);
  }
}

export type BoardVersion = 'V1' | 'V2';
export interface MicrobitOptions {
  /** one line of text from the board for the Serial Monitor */
  onOutput: (text: string) => void;
  /** a program started or ended on the board */
  onState?: () => void;
  /** the cable was pulled out or the connection closed */
  onClose?: (why: 'closed' | 'lost') => void;
  /** flashing progress, 0 to 100 */
  onProgress?: (pct: number) => void;
}

/** the part of @microbit/microbit-connection's USB connection EduBlock uses; a fake one drives the tests */
export interface UsbLike {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  getBoardVersion(): BoardVersion;
  flash(
    dataSource: (boardVersion: BoardVersion) => Promise<string>,
    options: { partial?: boolean; progress?: (stage: string, progress?: number) => void }
  ): Promise<void>;
  serialWrite(data: string): Promise<void>;
  addEventListener(type: 'serialdata', listener: (data: { data: string }) => void): void;
  addEventListener(type: 'status', listener: (data: { status: string }) => void): void;
  addEventListener(type: 'serialreset', listener: () => void): void;
}

/** lines the board prints that only mean "I am ready": not the student's output */
const NOISE = [/^MicroPython v\d/, /^Type "help\(\)"/, /^>>> ?$/, /^>$/];
const quiet = (line: string) => NOISE.some((r) => r.test(line.trim()));

/** turn a library error into our own code; the library's codes may grow, so unknown ones fall back */
export function mapError(e: unknown, fallback: MicrobitLinkError): MicrobitError {
  if (e instanceof MicrobitError) return e;
  const code = (e as { code?: string })?.code;
  switch (code) {
    case 'no-device-selected':
    case 'aborted':
      return new MicrobitError('cancelled');
    case 'device-in-use':
      return new MicrobitError('busy');
    case 'permission-denied':
      return new MicrobitError('denied');
    case 'unsupported':
    case 'disabled':
      return new MicrobitError('unsupported');
    case 'firmware-update-required':
      return new MicrobitError('wrong-board');
    case 'device-disconnected':
    case 'timeout':
      return new MicrobitError('lost');
    case 'not-connected':
      return new MicrobitError('not-open');
    default:
      return new MicrobitError(fallback);
  }
}

/* ---------- building the .hex file (firmware + the student's main.py) ---------- */

let hexCache: Promise<{ v1: string; v2: string }> | null = null;
function firmware(): Promise<{ v1: string; v2: string }> {
  hexCache ??= (async () => {
    const [v1Url, v2Url] = await Promise.all([
      import('../assets/microbit/microbit-micropython-v1.hex?url').then((m) => m.default as string),
      import('../assets/microbit/microbit-micropython-v2.hex?url').then((m) => m.default as string)
    ]);
    const [v1, v2] = await Promise.all([fetch(v1Url).then((r) => r.text()), fetch(v2Url).then((r) => r.text())]);
    return { v1, v2 };
  })();
  return hexCache;
}

/** the filesystem hex with the student's program as main.py; `hexes` is injectable for tests */
export async function buildHexes(
  code: string,
  hexes?: { v1: string; v2: string }
): Promise<{ intel: (version: BoardVersion) => string; universal: string }> {
  const [{ MicropythonFsHex, microbitBoardId }, fw] = await Promise.all([
    import('@microbit/microbit-fs'),
    hexes ?? firmware()
  ]);
  const fs = new MicropythonFsHex(
    [
      { hex: fw.v1, boardId: microbitBoardId.V1 },
      { hex: fw.v2, boardId: microbitBoardId.V2 }
    ],
    { maxFsSize: 20 * 1024 }
  );
  fs.write('main.py', code);
  return {
    intel: (version) => fs.getIntelHex(microbitBoardId[version]),
    universal: fs.getUniversalHex()
  };
}

/** the universal .hex a student can drag onto the MICROBIT drive (works for V1 and V2) */
export async function downloadHex(code: string): Promise<string> {
  return (await buildHexes(code)).universal;
}

export class MicrobitLink {
  private open = false;
  private closing = false;
  private line = '';
  /** the program was flashed in this session and is running on the board */
  running = false;
  boardVersion: BoardVersion | null = null;

  constructor(
    private readonly usb: UsbLike,
    private readonly opts: MicrobitOptions,
    private readonly build: typeof buildHexes = buildHexes
  ) {
    usb.addEventListener('serialdata', ({ data }) => this.feed(data));
    usb.addEventListener('serialreset', () => {
      this.line = '';
    });
    usb.addEventListener('status', ({ status }) => {
      if ((status === 'Disconnected' || status === 'NoAuthorizedDevice') && this.open && !this.closing) {
        this.open = false;
        this.running = false;
        this.opts.onState?.();
        this.opts.onClose?.('lost');
      }
    });
  }

  /** ask the student to pick the micro:bit (Chrome shows its own list, filtered to DAPLink boards) */
  static async request(opts: MicrobitOptions): Promise<MicrobitLink> {
    const { createUSBConnection } = await import('@microbit/microbit-connection/usb');
    const usb = createUSBConnection({ pauseOnHidden: false }) as unknown as UsbLike;
    const link = new MicrobitLink(usb, opts);
    await link.connect();
    return link;
  }

  get isOpen(): boolean {
    return this.open;
  }

  async connect(): Promise<void> {
    try {
      await this.usb.connect();
      this.boardVersion = this.usb.getBoardVersion();
    } catch (e) {
      throw mapError(e, 'not-open');
    }
    this.open = true;
    this.opts.onState?.();
  }

  /** Run: flash MicroPython plus the student's program; the board restarts and runs it by itself */
  async flashProgram(code: string): Promise<void> {
    if (!this.open) throw new MicrobitError('not-open');
    let last = -1;
    try {
      await this.usb.flash(async (version) => (await this.build(code)).intel(version), {
        partial: true,
        progress: (_stage, progress) => {
          if (progress === undefined) return;
          const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
          if (pct !== last) {
            last = pct;
            this.opts.onProgress?.(pct);
          }
        }
      });
    } catch (e) {
      throw mapError(e, 'flash-failed');
    }
    if (last < 100) this.opts.onProgress?.(100);
    this.running = true;
    this.opts.onState?.();
  }

  /** Stop: Ctrl-C over the serial channel interrupts main.py; it runs again after a reset */
  async stop(): Promise<void> {
    if (!this.open) return;
    try {
      await this.usb.serialWrite('\x03\x03');
    } catch (e) {
      throw mapError(e, 'lost');
    }
    this.running = false;
    this.opts.onState?.();
  }

  async close(): Promise<void> {
    this.closing = true;
    this.open = false;
    this.running = false;
    try {
      await this.usb.disconnect();
    } catch {
      /* already closed */
    }
    this.opts.onClose?.('closed');
  }

  private feed(data: string): void {
    this.line += data;
    let at: number;
    while ((at = this.line.indexOf('\n')) >= 0) {
      const raw = this.line.slice(0, at).replace(/\r$/, '');
      this.line = this.line.slice(at + 1);
      if (raw.trim() && !quiet(raw)) this.opts.onOutput(raw);
    }
    if (this.line.length > 200) {
      const raw = this.line;
      this.line = '';
      if (!quiet(raw)) this.opts.onOutput(raw);
    }
  }
}
