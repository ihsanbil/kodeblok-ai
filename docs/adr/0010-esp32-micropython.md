# ADR-0010: Run block programs on a real ESP32 as MicroPython over Web Serial

- Status: Proposed (owner's spec, 2026-12-19; merging into `main` waits for the owner's yes)
- Owner's words: "Tolong integrasikan dukungan papan mikrokontroler ESP32 berbasis MicroPython ke dalam platform
  block coding yang sudah ada di proyek ini."

## Context
ADR-0003 chose MicroPython first for ESP boards. R0.13 gave the ESP32 its own palette and a simulator, but programs
only ran in the browser. The owner asked for: education blocks for the ESP32 with a MicroPython generator
(`pythonGenerator`), a Web Serial link at 115200 baud using the MicroPython raw REPL (Run, Stop, Save to device),
a read-only MicroPython panel that follows the blocks, a Serial Monitor for `print()`, client-side only, and friendly
messages where a browser has no Web Serial.

## Decision
1. **One palette, not two.** The ESP32 keeps the board palette of ADR-0009; its blocks get MicroPython code.
   The board profile now says which pins each job may use, so students only see safe choices:
   output pins GPIO 2, 4, 5, 18, 19, 21, 22, 23 (`outPins`); button pins GPIO 0, 13, 14, 27 (`buttonPins`);
   ADC1 pins GPIO 32–35 (`analogPins`, ADC2 stops while WiFi is on); `analogMax` 4095.
   New blocks: `button on pin … is pressed` (Input) and a `HIGH/LOW` value used by `digital write`.
2. **Generator** (`src/codegen/micropython.ts`) on Blockly's `pythonGenerator`. Pins become objects set up once at
   the top (`pin2 = Pin(2, Pin.OUT)`, `button13 = Pin(13, Pin.IN, Pin.PULL_UP)` read as `value() == 0`,
   `adc34 = ADC(Pin(34))` + `atten(ADC.ATTN_11DB)`, `servo18 = PWM(Pin(18), freq=50)` with a `servo_angle` helper,
   `pwm4 = PWM(Pin(4), freq=1000)` for LED brightness so the LED doesn't flicker). `wait (ms)` becomes
   `time.sleep(seconds)`, `serial write line` becomes `print()`. "on start" runs first; every "forever", "every …
   ms" and touch event share one `while True:` loop. Blocks with no MicroPython yet (web, MQTT, Bluetooth) become
   `pass` plus a note at the top of the program, so the program still runs.
3. **Link** (`src/hardware/esp-serial.ts`): `navigator.serial`, 115200 baud. Run sends Ctrl-C Ctrl-C, Ctrl-A, the
   program in 256-byte pieces, Ctrl-D, then Ctrl-B (taken by the board once the program ends). Stop sends Ctrl-C
   Ctrl-C. Save runs a small program that writes `main.py` and calls `machine.reset()`. The raw REPL's own answers
   are kept out of the Serial Monitor; errors show in red; a stop says "stopped", not an error. The port is behind a
   `PortLike` interface, so the flow is tested with a fake board (unit and e2e).
4. **Client only.** Nothing goes to a server. No new dependency.
5. **Browsers without Web Serial** get a plain message and keep the simulator: Android (Chrome ships Web Serial from
   Chrome 148 on Android 17, and only lists ports on devices that expose wired serial ports), iPhone/iPad, other
   browsers, and pages that are not https.

## Options considered
- A second ESP32 block set next to the palette: rejected, two blocks for one job confuse students.
- `esptool-js` to install MicroPython from the browser: still R2.1, not part of this step; the board must already
  have MicroPython.
- On Android, Google's `web-serial-polyfill` (Apache-2.0) over WebUSB: only for boards with a native USB CDC-ACM port
  (ESP32-S3/C3), not for CP210x/CH340 bridges on most ESP32 DevKits. Not added; it would be a new dependency and
  needs the owner's yes.

## Consequences
- Students see the same program as blocks and as MicroPython, which helps the step from blocks to text.
- The physical test on the owner's ESP32 (R2.5) is still needed: timing of the raw REPL, drivers, `main.py` boot.
- ESP8266, Pico and Uno keep the simulator only until their own steps in the roadmap.
