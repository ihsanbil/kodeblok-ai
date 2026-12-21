/* A fake MicroPython board behind navigator.serial (ESP32, ESP8266, Pico): it records what the app
   sends in window.__sent and answers the raw REPL the way MicroPython does. */
import type { Page } from '@playwright/test';

declare global {
  interface Window {
    __sent: string;
    __portRequests: number;
    __bytes: number[];
    __analog: (ch: number, v: number) => void;
  }
}

/** mode 'serial-text' is a board with another program on it: it prints, but has no MicroPython */
export async function fakeSerialBoard(page: Page, mode: 'micropython' | 'serial-text' = 'micropython') {
  await page.addInitScript((kind) => {
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    window.__sent = '';
    window.__portRequests = 0;
    let push: (s: string) => void = () => {};
    let raw = false,
      running = false,
      program = '';
    const port = {
      readable: null as ReadableStream<Uint8Array> | null,
      writable: null as WritableStream<Uint8Array> | null,
      async open() {
        port.readable = new ReadableStream<Uint8Array>({ start: (c) => (push = (s) => c.enqueue(enc.encode(s))) });
        port.writable = new WritableStream<Uint8Array>({
          write(chunk) {
            const s = dec.decode(chunk);
            window.__sent += s;
            if (kind === 'serial-text') {
              push('Raw: 13 | Level air: 2% | Pompa: OFF | Fault: YA\r\n');
              return;
            }
            for (const ch of s) {
              if (ch === '\x03') {
                if (running) {
                  running = false;
                  push('\x04Traceback (most recent call last):\r\nKeyboardInterrupt: \r\n\x04>');
                }
              } else if (ch === '\x01') {
                raw = true;
                push('\r\nraw REPL; CTRL-B to exit\r\n>');
              } else if (!raw || running) continue;
              else if (ch === '\x02') {
                raw = false;
                push('\r\nMicroPython v1.24.1; Generic ESP32 module with ESP32\r\n>>> ');
              } else if (ch === '\x04') {
                push('OK');
                if (program.includes('EDUBLOCK_SAVED')) push('EDUBLOCK_SAVED\r\n');
                else {
                  push('Blinking!\r\n');
                  running = program.includes('while True');
                  if (!running) push('\x04\x04>');
                }
                program = '';
              } else program += ch;
            }
          }
        });
      },
      async close() {}
    };
    Object.defineProperty(navigator, 'serial', {
      value: {
        requestPort: async () => {
          window.__portRequests++;
          return port;
        }
      },
      configurable: true
    });
  }, mode);
}

/** A fake Arduino running the EduBlock board program (Firmata, ADR-0015): answers the handshake
 *  questions for a board with `pinCount` pins and `analogCount` analog channels, records every
 *  byte EduBlock sends in window.__bytes, and can push an analog report with window.__analog. */
export async function fakeFirmataBoard(page: Page, pinCount = 20, analogCount = 6): Promise<void> {
  await page.addInitScript(
    ({ pinCount, analogCount }) => {
      const w = window as unknown as { __bytes: number[]; __analog: (ch: number, v: number) => void };
      w.__bytes = [];
      let ctrl: ReadableStreamDefaultController<Uint8Array> | null = null;
      const send = (bytes: number[]) => ctrl?.enqueue(new Uint8Array(bytes));
      const pairs = (text: string) => [...text].flatMap((c) => [c.charCodeAt(0) & 0x7f, c.charCodeAt(0) >> 7]);
      const capability: number[] = [0xf0, 0x6c];
      for (let pin = 0; pin < pinCount; pin++) capability.push(0, 1, 1, 1, 0x7f);
      capability.push(0xf7);
      const mapping: number[] = [0xf0, 0x6a];
      for (let pin = 0; pin < pinCount; pin++)
        mapping.push(pin >= pinCount - analogCount ? pin - (pinCount - analogCount) : 0x7f);
      mapping.push(0xf7);
      w.__analog = (ch, v) => send([0xe0 | ch, v & 0x7f, (v >> 7) & 0x7f]);
      const port = {
        readable: null as ReadableStream<Uint8Array> | null,
        writable: null as WritableStream<Uint8Array> | null,
        async open() {
          this.readable = new ReadableStream<Uint8Array>({
            start(c) {
              ctrl = c;
            }
          });
          this.writable = new WritableStream<Uint8Array>({
            write(chunk) {
              const bytes = [...chunk];
              w.__bytes.push(...bytes);
              const text = String.fromCharCode(...bytes);
              if (bytes.includes(0xf9)) send([0xf9, 2, 5]);
              if (text.includes('\xf0\x79\xf7')) send([0xf0, 0x79, 1, 0, ...pairs('EduBlockFirmata'), 0xf7]);
              if (text.includes('\xf0\x6b\xf7')) send(capability);
              if (text.includes('\xf0\x69\xf7')) send(mapping);
            }
          });
        },
        async close() {
          ctrl?.close();
          ctrl = null;
        },
        async setSignals() {},
        getInfo: () => ({ usbVendorId: 0x2341, usbProductId: 0x0043 })
      };
      Object.defineProperty(navigator, 'serial', {
        configurable: true,
        value: { requestPort: async () => port, getPorts: async () => [port] }
      });
    },
    { pinCount, analogCount }
  );
}
