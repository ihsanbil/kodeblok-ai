# Hardware in EduBlock

> Plans for boards & robot kits, browser limits, and how to test.
> Information marked **[spike]** hasn't been proven in this project yet and must be tested before it is built.
> Spike results are recorded in §7.

## 1. Browser support (hardware Web APIs)

| API | Chrome/Edge Windows | ChromeOS | Chrome Android | Firefox | Safari (Mac/iPad/iPhone) |
| --- | --- | --- | --- | --- | --- |
| WebUSB | ✅ | ✅ | ✅ (OTG cable) [spike] | ❌ | ❌ |
| Web Serial | ✅ | ✅ | ⚠️ limited [spike] | ❌ | ❌ |
| Web Bluetooth | ✅ | ✅ | ✅ | ❌ | ❌ |

Consequences:
- Classroom devices (Windows, Chromebook, Android) are covered as long as they use **Chrome or Edge**.
- Android tablets: rely on **Bluetooth** for micro:bit; USB is a bonus until proven.
- Other browsers: the editor & stage still work; the Connect button shows an explanation + a "Download .hex" button
  when the board supports it.
- All these APIs only work over **HTTPS** or on `localhost`, and the device picker must be triggered by a user click.

## 2. Board matrix

| Board | Phase | Live | Upload | Transport | Live firmware | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| micro:bit V2 (the class's board, owner 2026-12) | 1–2 | KSP | MicroPython | WebUSB (DAPLink), BLE | MicroPython + KSP `main.py` (USB); CODAL/MakeCode + BLE UART [spike] | Speaker, microphone, touch logo |
| micro:bit V1 | 1–2 | KSP | MicroPython | WebUSB | same, memory-saving version | 16 KB RAM: firmware must be small |
| ESP32 DevKit | 4 | KSP | MicroPython | Web Serial | MicroPython (installed via `esptool-js`) + KSP `main.py` | Windows may need CP210x/CH340 drivers |
| Arduino Uno/Nano | 4 | Firmata | C++ (compile server) | Web Serial | StandardFirmata | CH340 clones need a driver; old Nano bootloader uses a different baud rate |
| Raspberry Pi Pico/W | 4 (optional) | KSP | MicroPython | Web Serial | MicroPython (UF2 installed manually once) | UF2 can't be installed from the browser: download + drag |

## 3. micro:bit (first priority)

**Live over USB (Phase 1)**
1. The student clicks Connect → WebUSB dialog → chooses "BBC micro:bit CMSIS-DAP".
2. The driver reads the board version (V1/V2) and sends `0 hello 1` over serial.
3. No reply / old version → state `needs-firmware` → offer installation (flash MicroPython `.hex` + KSP `main.py`,
   ±10–20 s).
4. Once `ready`: subscribe to buttons & accelerometer, forward events to the runtime.

**Upload (Phase 2):** MicroPython generator → `microbit-fs` builds a universal hex (V1+V2) → flash over WebUSB, or
download the `.hex` to drag onto the `MICROBIT` drive. Official Micro:bit Educational Foundation libraries:
`@microbit/microbit-connection`, `@microbit/microbit-fs`, `@microbit/microbit-universal-hex` (check the license of
`microbit-connection` during the spike: its npm metadata doesn't list one).

**Bluetooth (Phase 2) [spike]:** MicroPython on the micro:bit does **not** support Bluetooth. The path to test:
MakeCode/CODAL-based firmware with the Bluetooth UART service speaking the same KSP protocol. Firmware is still
installed over USB or by dragging the `.hex`.

**micro:bit blocks (Phase 1–2):** buttons A/B/A+B · LEDs (built-in images, scrolling text, pixels, brightness) ·
gestures (shake, tilt, fall) · accelerometer x/y/z · compass · temperature · light · digital/analog/PWM pins · pin
touch · speaker & melodies (V2) · touch logo (V2) · microphone sound level (V2) · radio (Upload).

## 4. Other boards (Phase 4)

- **ESP32:** install MicroPython once via `esptool-js` (official Espressif, Apache-2.0). Live: KSP `main.py`. Upload:
  write `main.py` via the raw REPL. Blocks: GPIO, PWM/servo, ADC, capacitive touch, NeoPixel, basic Wi-Fi (P2).
- **Arduino Uno/Nano:** Live uses **Firmata** (standard protocol, StandardFirmata sketch). Upload needs C++ compilation
  on a **server** (`arduino-cli`), then STK500 flashing from the browser. The existing JS libraries (`stk500`,
  `avrgirl-arduino`, `firmata-io`) were last updated in 2022 and target Node.js → a **[spike]** is required; fallback:
  `.hex` download + instructions.
- **Pico:** reuses the MicroPython driver (KSP + raw REPL); MicroPython is installed by downloading the UF2.

## 5. Robot kits (Phase 5)

Kits are built as **block extensions on top of board drivers**, not new drivers, unless a kit uses closed firmware.
The order is decided by the kits the **class owns** (PRD Q3).

| Candidate | Base board | Initial feasibility | Notes |
| --- | --- | --- | --- |
| micro:bit-based car kits (e.g. Maqueen, Cutebot) | micro:bit | High | Motors & sensors through pins/I2C; open-source MakeCode extensions can serve as a pinout reference |
| Generic ESP32/Arduino-based kits | ESP32/Arduino | Medium | Depends on the motor driver module |
| Kits with vendor-specific firmware/protocols | various | Low–uncertain | Needs official protocol documentation; don't reverse-engineer closed firmware |

### Sensor blocks: rules for every board and kit

Lesson from class feedback (2026-12): with a cheap ultrasonic sensor (HC-SR04 and similar), "if distance < 20 → LED on"
kept the LED on when **nothing** was in front. The sensor's echo never came back, the library returned **0**, and 0 is
"less than 20". Our blocks must not set that trap:

- **A distance block never reports 0 for "nothing in front".** On an echo timeout or an out-of-range reading it reports
  the sensor's maximum range (e.g. 400 cm for HC-SR04), so "is something close?" stays false. 0 is only reported for
  a real reading of 0.
- Readings outside the sensor's range are clamped to that range; one wild reading is not passed on as a real value
  (take the median of a few readings within one block call).
- Every actuator that a block can switch on has a block to switch it off (LED, buzzer, motor), like the Virtual Robot's
  "light off" (PRD A9).
- The block's help text and an example project show the full pattern: `forever` + `if … else` that turns the output
  off again.
- Unit tests with `MockTransport` cover a timeout (no echo) and an out-of-range reading for every distance sensor.

Use kit/brand names only to state compatibility ("compatible with …"), never as feature/product names.
Follow the Micro:bit Educational Foundation brand guidelines when writing "micro:bit".

## 6. Manual hardware test checklist (required before a release that touches drivers/firmware)

Run on: Windows 10/11 + Chrome, Windows + Edge, Chromebook, Android tablet (Bluetooth). Record the results in the PR.

- [ ] Connect a new board (no firmware) → firmware installs, the progress bar is accurate.
- [ ] Connect a board with old firmware → an update is offered.
- [ ] All sensor blocks return sensible values; all actuator blocks work.
- [ ] Events (buttons, shake) trigger hat blocks in ≤ 100 ms and feel instant.
- [ ] Distance sensors with nothing in front report their maximum range, never 0 (§5 sensor block rules).
- [ ] Unplug the cable while a program runs → status "Disconnected", no unhandled errors; plug it back in → reconnects.
- [ ] Two tabs open the same board → a clear message, not a crash.
- [ ] Upload an example program → the board runs after unplugging (on battery).
- [ ] Power-only cable (not a data cable) → the right help message.
- [ ] Unsupported browser (Firefox) → explanation + alternative.
- [ ] Every message checked in English and Indonesian.

## 7. Spike notes

| Date | Spike | Result | Decision |
| --- | --- | --- | --- |
| – | – | – | – |
