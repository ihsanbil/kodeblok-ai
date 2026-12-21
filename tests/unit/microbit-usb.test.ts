import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildHexes,
  mapError,
  MicrobitError,
  MicrobitLink,
  usbSupport,
  type BoardVersion,
  type UsbLike
} from '../../src/hardware/microbit-usb';

const hexes = {
  v1: readFileSync('src/assets/microbit/microbit-micropython-v1.hex', 'utf8'),
  v2: readFileSync('src/assets/microbit/microbit-micropython-v2.hex', 'utf8')
};

/** a fake @microbit/microbit-connection USB connection: no real board needed */
class FakeUsb implements UsbLike {
  written: string[] = [];
  flashed = '';
  listeners: Record<string, ((data: never) => void)[]> = {};
  constructor(
    private version: BoardVersion = 'V2',
    private fail: { at: 'connect' | 'flash'; code: string } | null = null
  ) {}
  addEventListener(type: string, listener: (data: never) => void): void {
    (this.listeners[type] ??= []).push(listener);
  }
  emit(type: string, data: unknown): void {
    for (const fn of this.listeners[type] ?? []) fn(data as never);
  }
  async connect(): Promise<void> {
    if (this.fail?.at === 'connect') throw Object.assign(new Error('x'), { code: this.fail.code });
  }
  async disconnect(): Promise<void> {
    this.emit('status', { status: 'Disconnected' });
  }
  getBoardVersion(): BoardVersion {
    return this.version;
  }
  async flash(
    dataSource: (boardVersion: BoardVersion) => Promise<string>,
    options: { partial?: boolean; progress?: (stage: string, progress?: number) => void }
  ): Promise<void> {
    options.progress?.('Initializing');
    this.flashed = await dataSource(this.version);
    options.progress?.('PartialFlashing', 0.25);
    if (this.fail?.at === 'flash') throw Object.assign(new Error('x'), { code: this.fail.code });
    options.progress?.('PartialFlashing', 0.75);
    options.progress?.('PartialFlashing', 1);
  }
  async serialWrite(data: string): Promise<void> {
    this.written.push(data);
  }
}

describe('usbSupport', () => {
  it('WebUSB in a secure context is fine, also on Android', () => {
    expect(usbSupport({ usb: {}, userAgent: 'Chrome Android' }, true)).toEqual({ ok: true });
    expect(usbSupport({ usb: {} }, false)).toEqual({ ok: false, reason: 'insecure' });
  });
  it('no WebUSB: iPhone/iPad, insecure pages and other browsers get their own reason', () => {
    expect(usbSupport({ userAgent: 'iPhone Safari' }, true)).toEqual({ ok: false, reason: 'ios' });
    expect(usbSupport({ userAgent: 'Macintosh', maxTouchPoints: 5 }, true)).toEqual({ ok: false, reason: 'ios' });
    expect(usbSupport({ userAgent: 'Firefox' }, false)).toEqual({ ok: false, reason: 'insecure' });
    expect(usbSupport({ userAgent: 'Firefox' }, true)).toEqual({ ok: false, reason: 'browser' });
  });
});

describe('buildHexes', () => {
  it('builds a universal .hex with main.py inside, and a smaller per-board hex', async () => {
    const { intel, universal } = await buildHexes('from microbit import *\ndisplay.show(Image.HEART)\n', hexes);
    expect(universal.startsWith(':')).toBe(true);
    expect(universal.length).toBeGreaterThan(1_000_000);
    const v2 = intel('V2');
    expect(v2.startsWith(':')).toBe(true);
    expect(v2.length).toBeLessThan(universal.length);
    expect(intel('V1').length).toBeLessThan(v2.length);
  });
});

describe('MicrobitLink', () => {
  it('connects, identifies the board, flashes with progress and streams serial lines', async () => {
    const out: string[] = [];
    const progress: number[] = [];
    const usb = new FakeUsb('V2');
    const link = new MicrobitLink(usb, { onOutput: (t) => out.push(t), onProgress: (p) => progress.push(p) }, (code) =>
      buildHexes(code, hexes)
    );
    await link.connect();
    expect(link.isOpen).toBe(true);
    expect(link.boardVersion).toBe('V2');
    await link.flashProgram('print("hi")\n');
    expect(usb.flashed.startsWith(':')).toBe(true);
    expect(progress).toEqual([25, 75, 100]);
    expect(link.running).toBe(true);
    usb.emit('serialdata', { data: 'MicroPython v2.1.2 on 2023-11-27; micro:bit v2.0.0 with nRF52833\r\n' });
    usb.emit('serialdata', { data: 'hel' });
    usb.emit('serialdata', { data: 'lo\r\n>>> ' });
    usb.emit('serialdata', { data: '\r\n' });
    expect(out).toEqual(['hello']);
    await link.stop();
    expect(usb.written).toEqual(['\x03\x03']);
    expect(link.running).toBe(false);
  });

  it('a cancelled picker is cancelled, a busy board is busy', async () => {
    const cancelled = new MicrobitLink(new FakeUsb('V2', { at: 'connect', code: 'no-device-selected' }), {
      onOutput: () => {}
    });
    await expect(cancelled.connect()).rejects.toMatchObject({ code: 'cancelled' });
    const busy = new MicrobitLink(new FakeUsb('V1', { at: 'connect', code: 'device-in-use' }), {
      onOutput: () => {}
    });
    await expect(busy.connect()).rejects.toMatchObject({ code: 'busy' });
  });

  it('losing the cable mid-flash is lost, and a status drop closes the link', async () => {
    const closes: string[] = [];
    const usb = new FakeUsb('V2', { at: 'flash', code: 'device-disconnected' });
    const link = new MicrobitLink(usb, { onOutput: () => {}, onClose: (why) => closes.push(why) }, (code) =>
      buildHexes(code, hexes)
    );
    await link.connect();
    await expect(link.flashProgram('pass\n')).rejects.toMatchObject({ code: 'lost' });
    usb.emit('status', { status: 'Disconnected' });
    expect(link.isOpen).toBe(false);
    expect(closes).toEqual(['lost']);
  });

  it('mapError keeps our own errors and falls back for unknown library codes', () => {
    expect(mapError(new MicrobitError('busy'), 'lost').code).toBe('busy');
    expect(mapError(Object.assign(new Error('x'), { code: 'firmware-update-required' }), 'lost').code).toBe(
      'wrong-board'
    );
    expect(mapError(new Error('boom'), 'flash-failed').code).toBe('flash-failed');
  });
});
