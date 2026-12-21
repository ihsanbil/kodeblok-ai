/* A fake MicroPython board behind navigator.serial (ESP32, ESP8266, Pico): it records what the app
   sends in window.__sent and answers the raw REPL the way MicroPython does. */
import type { Page } from '@playwright/test';

declare global {
  interface Window {
    __sent: string;
  }
}

export async function fakeSerialBoard(page: Page) {
  await page.addInitScript(() => {
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    window.__sent = '';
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
    Object.defineProperty(navigator, 'serial', { value: { requestPort: async () => port }, configurable: true });
  });
}
