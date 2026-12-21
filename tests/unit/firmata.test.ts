import { describe, expect, it } from 'vitest';
import {
  FirmataError,
  FirmataLink,
  arduinoAnalogChannel,
  arduinoPinNumber,
  type FirmataPort
} from '../../src/hardware/firmata';

/* A fake EduBlockFirmata board behind a fake serial port: it answers the handshake questions
   like the real firmware and records every byte the app sends (docs/adr/0015). */
const SHAPES: Record<string, { pins: number; analogBase: number; analogCount: number }> = {
  uno: { pins: 20, analogBase: 14, analogCount: 6 },
  nano: { pins: 22, analogBase: 14, analogCount: 8 },
  mega: { pins: 70, analogBase: 54, analogCount: 16 }
};
const pairs = (text: string): number[] =>
  [...text].flatMap((ch) => [(ch.codePointAt(0) ?? 0) & 0x7f, ((ch.codePointAt(0) ?? 0) >> 7) & 0x7f]);

class FakeBoard implements FirmataPort {
  readable: ReadableStream<Uint8Array> | null = null;
  writable: WritableStream<Uint8Array> | null = null;
  sent: number[] = [];
  opened: { baudRate: number } | null = null;
  closed = false;
  /** 'firmata' answers the handshake; 'silent' is another program (or nothing) on the board */
  kind: 'firmata' | 'silent' = 'firmata';
  firmwareName = 'EduBlockFirmata';
  /** answer the capability question with another board's pin count */
  capabilityPins: number | null = null;
  private push: (bytes: number[]) => void = () => {};
  private end: () => void = () => {};
  constructor(private readonly boardId = 'uno') {}
  async open(o: { baudRate: number }) {
    this.opened = o;
    this.readable = new ReadableStream<Uint8Array>({
      start: (c) => {
        this.push = (bytes) => c.enqueue(new Uint8Array(bytes));
        this.end = () => c.close();
      }
    });
    this.writable = new WritableStream<Uint8Array>({ write: (chunk) => this.take([...chunk]) });
  }
  async close() {
    this.closed = true;
  }
  emit(bytes: number[]) {
    this.push(bytes);
  }
  unplug() {
    this.end();
  }
  private take(bytes: number[]) {
    this.sent.push(...bytes);
    if (this.kind === 'silent') return;
    const shape = SHAPES[this.boardId] as (typeof SHAPES)[string];
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] === 0xf9) this.push([0xf9, 2, 5]);
      if (bytes[i] !== 0xf0) continue;
      const command = bytes[i + 1];
      if (command === 0x79) this.push([0xf0, 0x79, 1, 0, ...pairs(this.firmwareName), 0xf7]);
      if (command === 0x6b) {
        const count = this.capabilityPins ?? shape.pins;
        const body: number[] = [0xf0, 0x6c];
        for (let pin = 0; pin < count; pin++) {
          body.push(0, 1, 1, 1); /* input, output */
          if (pin >= shape.analogBase && pin < shape.analogBase + shape.analogCount) body.push(2, 10);
          body.push(0x7f);
        }
        body.push(0xf7);
        this.push(body);
      }
      if (command === 0x69) {
        const body: number[] = [0xf0, 0x6a];
        for (let pin = 0; pin < shape.pins; pin++) body.push(pin >= shape.analogBase ? pin - shape.analogBase : 0x7f);
        body.push(0xf7);
        this.push(body);
      }
    }
  }
}
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
async function linked(boardId = 'uno', board = new FakeBoard(boardId)) {
  const strings: string[] = [];
  let closed = '';
  const link = new FirmataLink(board, boardId, {
    onString: (t) => strings.push(t),
    onClose: (w) => (closed = w),
    timeout: 240
  });
  await link.open();
  return { board, link, strings, closed: () => closed };
}
/** the bytes sent since a mark, so one step's exact bytes can be asserted */
const since = (board: FakeBoard, mark: number) => board.sent.slice(mark);

describe('Arduino pin names as Firmata numbers', () => {
  it('maps digital and analog names per board, and refuses unknown ones', () => {
    expect(arduinoPinNumber('uno', 'D13')).toBe(13);
    expect(arduinoPinNumber('uno', 'A0')).toBe(14);
    expect(arduinoPinNumber('uno', 'A5')).toBe(19);
    expect(arduinoPinNumber('uno', 'A6')).toBeNull();
    expect(arduinoPinNumber('nano', 'A7')).toBe(21);
    expect(arduinoPinNumber('mega', 'D53')).toBe(53);
    expect(arduinoPinNumber('mega', 'A0')).toBe(54);
    expect(arduinoPinNumber('mega', 'A15')).toBe(69);
    expect(arduinoPinNumber('mega', 'A16')).toBeNull();
    expect(arduinoPinNumber('uno', 'D14')).toBeNull();
    expect(arduinoPinNumber('uno', 'GPIO2')).toBeNull();
    expect(arduinoPinNumber('esp32', 'D13')).toBeNull();
    expect(arduinoAnalogChannel('uno', 'A0')).toBe(0);
    expect(arduinoAnalogChannel('mega', 'A15')).toBe(15);
    expect(arduinoAnalogChannel('uno', 'D13')).toBeNull();
    expect(arduinoAnalogChannel('uno', 'A6')).toBeNull();
  });
});

describe('Firmata live pin control over Web Serial', () => {
  it('opens at 57600, handshakes, and switches reporting on for every port and channel', async () => {
    const { board, link } = await linked();
    expect(board.opened).toEqual({ baudRate: 57600 });
    expect(await link.handshake()).toBe('ok');
    expect(link.needsFirmware).toBe(false);
    expect(link.running).toBe(true);
    expect(link.firmwareName).toBe('EduBlockFirmata');
    expect(link.protocolVersion).toBe('2.5');
    /* digital ports 0..2 and analog channels 0..5, each switched on */
    expect(board.sent).toContain(0xd0);
    const reporting = board.sent.slice(board.sent.indexOf(0xd0));
    expect(reporting).toEqual([0xd0, 1, 0xd1, 1, 0xd2, 1, 0xc0, 1, 0xc1, 1, 0xc2, 1, 0xc3, 1, 0xc4, 1, 0xc5, 1]);
    await link.close();
  });

  it('caches digital and analog reports, resynchronises after garbage, and passes strings on', async () => {
    const { board, link, strings } = await linked();
    await link.handshake();
    expect(link.digitalRead(13)).toBeNull();
    expect(link.analogRead(0)).toBeNull();
    /* garbage and serial text first, then port 1 with pin 13 high, channel 0 at 512 */
    board.emit([0x00, 0x41, 0x0a, 0x91, 0x20, 0x00, 0xe0, 0x00, 0x04]);
    /* a command byte where data belongs must not wedge the parser */
    board.emit([0xe1, 0xe1, 0x7f, 0x07]);
    board.emit([0xf0, 0x71, ...pairs('hello'), 0xf7]);
    await tick();
    expect(link.digitalRead(13)).toBe(1);
    expect(link.digitalRead(8)).toBe(0);
    expect(link.analogRead(0)).toBe(512);
    expect(link.analogRead(1)).toBe(1023);
    expect(strings).toEqual(['hello']);
    await link.close();
  });

  it('writes a whole digital port from its shadow, and does not repeat the same write', async () => {
    const { board, link } = await linked();
    await link.handshake();
    let mark = board.sent.length;
    link.setPinMode(13, 1);
    link.digitalWrite(13, 1);
    await tick();
    expect(since(board, mark)).toEqual([0xf4, 13, 1, 0x91, 0x20, 0x00]);
    expect(link.digitalRead(13)).toBe(1);
    /* pin 8 joins the same port without dropping pin 13 */
    mark = board.sent.length;
    link.digitalWrite(8, 1);
    link.digitalWrite(8, 1);
    await tick();
    expect(since(board, mark)).toEqual([0x91, 0x21, 0x00]);
    mark = board.sent.length;
    link.digitalWrite(13, 0);
    await tick();
    expect(since(board, mark)).toEqual([0x91, 0x01, 0x00]);
    await link.close();
  });

  it('sends PWM on a low pin directly and on a Mega pin above 15 as extended analog', async () => {
    const uno = await linked('uno');
    await uno.link.handshake();
    let mark = uno.board.sent.length;
    uno.link.analogWrite(9, 255);
    await tick();
    expect(since(uno.board, mark)).toEqual([0xe9, 0x7f, 0x01]);
    await uno.link.close();

    const mega = await linked('mega');
    expect(await mega.link.handshake()).toBe('ok');
    mark = mega.board.sent.length;
    mega.link.analogWrite(44, 200);
    await tick();
    expect(since(mega.board, mark)).toEqual([0xf0, 0x6f, 44, 72, 1, 0xf7]);
    await mega.link.close();
  });

  it('configures a servo once per pin, then only sends angles', async () => {
    const { board, link } = await linked();
    await link.handshake();
    let mark = board.sent.length;
    link.servoWrite(9, 90);
    await tick();
    /* servo config: pin 9, 544..2400 us as 7-bit pairs, then the angle */
    expect(since(board, mark)).toEqual([0xf0, 0x70, 9, 0x20, 0x04, 0x60, 0x12, 0xf7, 0xe9, 90, 0]);
    mark = board.sent.length;
    link.servoWrite(9, 45);
    await tick();
    expect(since(board, mark)).toEqual([0xe9, 45, 0]);
    await link.close();
  });

  it('sends strings and stops every output again', async () => {
    const { board, link } = await linked();
    await link.handshake();
    link.digitalWrite(13, 1);
    link.analogWrite(9, 128);
    await tick();
    let mark = board.sent.length;
    link.sendString('Hi');
    await tick();
    expect(since(board, mark)).toEqual([0xf0, 0x71, 72, 0, 105, 0, 0xf7]);
    mark = board.sent.length;
    link.stopOutputs();
    await tick();
    expect(since(board, mark)).toEqual([0x91, 0, 0, 0xe9, 0, 0]);
    expect(link.running).toBe(false);
    expect(link.digitalRead(13)).toBe(0);
    await link.close();
  });

  it('a silent board needs firmware, and the port stays open', async () => {
    const board = new FakeBoard();
    board.kind = 'silent';
    const { link } = await linked('uno', board);
    expect(await link.handshake()).toBe('needs-firmware');
    expect(link.needsFirmware).toBe(true);
    expect(link.isOpen).toBe(true);
    expect(link.running).toBe(false);
    await link.close();
  });

  it('another Firmata firmware still needs the EduBlock firmware', async () => {
    const board = new FakeBoard();
    board.firmwareName = 'StandardFirmata';
    const { link } = await linked('uno', board);
    expect(await link.handshake()).toBe('needs-firmware');
    expect(link.firmwareName).toBe('StandardFirmata');
    await link.close();
  });

  it("a board with another board's pin count is the wrong board", async () => {
    const board = new FakeBoard('uno');
    board.capabilityPins = 70; /* a Mega plugged in while Uno is chosen */
    const { link } = await linked('uno', board);
    await expect(link.handshake()).rejects.toEqual(new FirmataError('wrong-board'));
    expect(link.isOpen).toBe(true);
    await link.close();
  });

  it('request picks a port, and a cancelled picker or unknown board says so', async () => {
    const board = new FakeBoard();
    const link = await FirmataLink.request('uno', { timeout: 240 }, { requestPort: async () => board });
    expect(await link.handshake()).toBe('ok');
    await link.close();
    await expect(
      FirmataLink.request(
        'uno',
        {},
        {
          requestPort: async () => {
            throw Object.assign(new Error('no port'), { name: 'NotFoundError' });
          }
        }
      )
    ).rejects.toEqual(new FirmataError('cancelled'));
    await expect(FirmataLink.request('esp32', {}, { requestPort: async () => board })).rejects.toEqual(
      new FirmataError('wrong-board')
    );
  });

  it('losing the cable is lost, closing on purpose is closed, and writes then refuse', async () => {
    const a = await linked();
    await a.link.handshake();
    a.board.unplug();
    await tick(20);
    expect(a.closed()).toBe('lost');
    expect(a.link.isOpen).toBe(false);
    expect(a.link.running).toBe(false);
    expect(() => a.link.digitalWrite(13, 1)).toThrow(new FirmataError('not-open'));

    const b = await linked();
    await b.link.handshake();
    await b.link.close();
    expect(b.board.closed).toBe(true);
    expect(b.closed()).toBe('closed');
  });
});
