import { describe, expect, it } from 'vitest';
import { EspError, EspLink, saveProgram, serialSupport, type PortLike } from '../../src/hardware/esp-serial';

/* A fake ESP32 with MicroPython behind a fake serial port: it answers the raw REPL like the real board
   (docs/adr/0010-esp32-micropython.md) and records every byte the app sends. */
class FakeBoard implements PortLike {
  readable: ReadableStream<Uint8Array> | null = null;
  writable: WritableStream<Uint8Array> | null = null;
  sent = '';
  opened: { baudRate: number } | null = null;
  closed = false;
  mode: 'normal' | 'raw' = 'normal';
  program = '';
  running = false;
  /** what the "program" prints, and whether it runs forever */
  prints = 'hello\r\n';
  forever = false;
  error = '';
  busy = false;
  /** 'micropython' answers the raw REPL; 'serial-text' only prints; 'silent' says nothing */
  kind: 'micropython' | 'serial-text' | 'silent' = 'micropython';
  emit(s: string) {
    this.push(s);
  }
  private push: (s: string) => void = () => {};
  private end: () => void = () => {};
  async open(o: { baudRate: number }) {
    if (this.busy) throw Object.assign(new Error('Failed to open serial port.'), { name: 'NetworkError' });
    this.opened = o;
    const enc = new TextEncoder();
    this.readable = new ReadableStream<Uint8Array>({
      start: (c) => {
        this.push = (s) => c.enqueue(enc.encode(s));
        this.end = () => c.close();
      }
    });
    const dec = new TextDecoder();
    this.writable = new WritableStream<Uint8Array>({ write: (chunk) => this.take(dec.decode(chunk)) });
  }
  async close() {
    this.closed = true;
  }
  unplug() {
    this.end();
  }
  private take(s: string) {
    this.sent += s;
    if (this.kind === 'silent') return;
    if (this.kind === 'serial-text') {
      /* another program on the board: it prints its own lines and ignores the REPL keys */
      this.push('Raw: 13 | Level air: 2% | Pompa: OFF | Fault: YA\r\n');
      return;
    }
    for (const ch of s) {
      if (ch === '\x03') {
        if (this.running) {
          this.running = false;
          this.push(
            '\x04Traceback (most recent call last):\r\n  File "<stdin>", line 3, in <module>\r\nKeyboardInterrupt: \r\n\x04>'
          );
        }
      } else if (this.mode === 'normal') {
        if (ch === '\x01') {
          this.mode = 'raw';
          this.push('\r\nraw REPL; CTRL-B to exit\r\n>');
        }
      } else if (this.running) {
        /* keys typed while a program runs wait until it ends */
      } else if (ch === '\x01') {
        this.push('\r\nraw REPL; CTRL-B to exit\r\n>');
      } else if (ch === '\x02') {
        this.mode = 'normal';
        this.push(
          '\r\nMicroPython v1.24.1 on 2024-11-29; Generic ESP32 module with ESP32\r\nType "help()" for more information.\r\n>>> '
        );
      } else if (ch === '\x04') {
        this.push('OK');
        if (this.program.includes('EDUBLOCK_SAVED')) this.push('EDUBLOCK_SAVED\r\n');
        else this.push(this.prints);
        if (this.forever) this.running = true;
        else this.push('\x04' + this.error + '\x04>');
        this.program = '';
      } else this.program += ch;
    }
  }
}
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
async function linked(board = new FakeBoard()) {
  const out: [string, string][] = [];
  let closed = '';
  const link = new EspLink(board, {
    onOutput: (t, k) => out.push([k, t]),
    onClose: (w) => (closed = w),
    chunkDelay: 0,
    timeout: 300,
    handshakeTimeout: 120
  });
  await link.open();
  return { board, link, out, closed: () => closed };
}

describe('ESP32 over Web Serial: the MicroPython raw REPL', () => {
  it('opens the port at 115200 baud', async () => {
    const { board } = await linked();
    expect(board.opened).toEqual({ baudRate: 115200 });
  });

  it('Run sends Ctrl-C Ctrl-C, Ctrl-A, the program, Ctrl-D, then Ctrl-B; print() reaches the Serial Monitor', async () => {
    const { board, link, out } = await linked();
    await link.run("print('hello')\n");
    await tick();
    expect(board.sent).toBe("\r\x03\x03\x01print('hello')\n\x04\x02");
    expect(out).toEqual([['out', 'hello']]);
    /* the board's own banner and prompts stay out of the monitor */
    expect(out.some(([, t]) => t.includes('MicroPython v') || t.includes('raw REPL'))).toBe(false);
    expect(link.running).toBe(false);
  });

  it('Stop sends Ctrl-C Ctrl-C and stops a forever loop; the monitor says it stopped, not an error', async () => {
    const board = new FakeBoard();
    board.forever = true;
    const { link, out } = await linked(board);
    await link.run('while True:\n    pass\n');
    await tick();
    expect(link.running).toBe(true);
    await link.stop();
    await tick();
    expect(board.sent.endsWith('\x03\x03')).toBe(true);
    expect(link.running).toBe(false);
    expect(out).toContainEqual(['info', 'stopped']);
    expect(out.some(([k]) => k === 'err')).toBe(false);
  });

  it('an error in the program is shown as an error', async () => {
    const board = new FakeBoard();
    board.prints = '';
    board.error =
      "Traceback (most recent call last):\r\n  File \"<stdin>\", line 1\r\nNameError: name 'x' isn't defined\r\n";
    const { link, out } = await linked(board);
    await link.run('print(x)\n');
    await tick();
    expect(out.at(-1)?.[0]).toBe('err');
    expect(out.at(-1)?.[1]).toContain('NameError');
  });

  it('Save to device writes main.py and restarts the board', async () => {
    const { board, link } = await linked();
    await link.save("print('hi')\n");
    expect(board.sent).toContain("f = open('main.py', 'w')");
    expect(board.sent).toContain('f.write("print(\'hi\')\\n")');
    expect(board.sent).toContain('machine.reset()');
  });

  it('the saving program keeps any text safe inside Python strings', () => {
    const code = 'print("kata \\"kutip\\" dan \\\\ garis")\n' + 'x'.repeat(450);
    const p = saveProgram(code);
    const writes = [...p.matchAll(/^f\.write\((.*)\)$/gm)].map((m) => JSON.parse(m[1] ?? '""') as string);
    expect(writes.join('')).toBe(code);
    expect(writes.length).toBe(3);
  });

  it('the handshake connects a MicroPython board, and Run still works afterwards', async () => {
    const { board, link, out } = await linked();
    expect(await link.handshake()).toBe('connected');
    expect(link.needsFirmware).toBe(false);
    expect(board.sent).toBe('\r\x03\x03\x01\x02');
    await tick();
    expect(out.some(([, t]) => t.includes('MicroPython v') || t.includes('raw REPL'))).toBe(false);
    await link.run("print('hello')\n");
    await tick();
    expect(out).toContainEqual(['out', 'hello']);
  });

  it('a board that prints non-MicroPython serial text needs firmware, and its text reaches the monitor', async () => {
    const board = new FakeBoard();
    board.kind = 'serial-text';
    const { link, out } = await linked(board);
    expect(await link.handshake()).toBe('needs-firmware');
    expect(link.needsFirmware).toBe(true);
    expect(link.isOpen).toBe(true);
    await tick();
    expect(out.some(([, t]) => t.includes('Level air: 2%'))).toBe(true);
    /* the serial monitor keeps working after the handshake */
    board.emit('Raw: 20 | Level air: 4% | Pompa: OFF | Fault: YA\r\n');
    await tick();
    expect(out.some(([, t]) => t.includes('Level air: 4%'))).toBe(true);
    /* Run is refused honestly instead of being sent into the void */
    await expect(link.run('print(1)\n')).rejects.toEqual(new EspError('needs-firmware'));
  });

  it('a silent board needs firmware instead of waiting forever', async () => {
    const board = new FakeBoard();
    board.kind = 'silent';
    const { link, out } = await linked(board);
    expect(await link.handshake()).toBe('needs-firmware');
    expect(link.isOpen).toBe(true);
    expect(out).toEqual([]);
  });

  it('losing the cable during the handshake is lost, not needs-firmware', async () => {
    const board = new FakeBoard();
    board.kind = 'silent';
    const { link, closed } = await linked(board);
    const shaking = link.handshake();
    await tick(20);
    board.unplug();
    await expect(shaking).rejects.toEqual(new EspError('lost'));
    expect(closed()).toBe('lost');
    expect(link.isOpen).toBe(false);
  });

  it('a board that does not answer gives a clear error instead of waiting forever', async () => {
    const board = new FakeBoard();
    const { link } = await linked(board);
    /* a board without MicroPython never prints the raw REPL prompt */
    (board as unknown as { take: (s: string) => void }).take = function (this: FakeBoard, s: string) {
      this.sent += s;
    };
    await expect(link.run('print(1)\n')).rejects.toEqual(new EspError('no-answer'));
  });

  it('a port in use by another app is reported as busy', async () => {
    const board = new FakeBoard();
    board.busy = true;
    const link = new EspLink(board, { onOutput: () => {} });
    await expect(link.open()).rejects.toEqual(new EspError('busy'));
  });

  it('pulling out the cable closes the link and says so', async () => {
    const { board, link, closed } = await linked();
    board.unplug();
    await tick(20);
    expect(closed()).toBe('lost');
    expect(link.isOpen).toBe(false);
  });

  it('Disconnect closes the port', async () => {
    const { board, link, closed } = await linked();
    await link.close();
    expect(board.closed).toBe(true);
    expect(closed()).toBe('closed');
  });

  it('knows which browsers can reach a board over a cable, with a reason for the others', () => {
    expect(serialSupport({ serial: {} }, true)).toEqual({ ok: true });
    expect(serialSupport({ serial: {} }, false)).toEqual({ ok: false, reason: 'insecure' });
    expect(serialSupport({ userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/131' }, true)).toEqual({
      ok: false,
      reason: 'android'
    });
    expect(serialSupport({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' }, true)).toEqual({
      ok: false,
      reason: 'ios'
    });
    expect(serialSupport({ userAgent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/133.0' }, true)).toEqual({
      ok: false,
      reason: 'browser'
    });
  });
});
