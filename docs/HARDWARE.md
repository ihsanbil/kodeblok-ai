# Hardware in EduBlock

> Plans for boards & robot kits, browser limits, and how to test.
> Information marked **[spike]** hasn't been proven in this project yet and must be tested before it is built.
> Spike results are recorded in §7.

## 1. Browser support (hardware Web APIs)

| API | Chrome/Edge Windows | ChromeOS | Chrome Android | Firefox | Safari (Mac/iPad/iPhone) |
| --- | --- | --- | --- | --- | --- |
| WebUSB | ✅ | ✅ | ✅ (OTG cable) [spike] | ❌ | ❌ |
| Web Serial | ✅ (Chrome/Edge 89+) | ✅ | 🟡 Chrome 148+ on Android 17, only devices that expose wired serial ports (Chromium intent to ship, checked 2026-12-19) | ✅ Firefox 151+ [spike] | ❌ |
| Web Bluetooth | ✅ | ✅ | ✅ | ❌ | ❌ |

Consequences:
- Classroom devices (Windows, Chromebook, Android) are covered as long as they use **Chrome or Edge**.
- Android tablets: rely on **Bluetooth** for micro:bit; USB is a bonus until proven.
- Other browsers: the editor, Console and simulator still work; the Connect button shows an explanation + a "Download .hex" button
  when the board supports it.
- All these APIs only work over **HTTPS** or on `localhost`, and the device picker must be triggered by a user click.

## 2. Board matrix

| Board | Phase | Live | Upload | Transport | Live firmware | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| micro:bit V2 | R1, R4 | KSP | MicroPython | WebUSB (DAPLink), BLE | MicroPython + KSP `main.py` (USB); CODAL/MakeCode + BLE UART [spike] | Speaker, microphone, touch logo |
| micro:bit V1 | R1, R4 | KSP | MicroPython | WebUSB | same, memory-saving version | 16 KB RAM: firmware must be small |
| ESP32 DevKit | R2 | KSP | MicroPython | Web Serial | MicroPython (installed via `esptool-js`) + KSP `main.py` | Windows may need CP210x/CH340 drivers |
| Arduino Uno/Nano | R5 | Firmata | C++ (compile server) | Web Serial | StandardFirmata | CH340 clones need a driver; old Nano bootloader uses a different baud rate |
| ESP32-S3 / ESP32-C3 | R2 | KSP | MicroPython | Web Serial | MicroPython via `esptool-js` | Native USB on S3/C3 (no driver) |
| ESP8266 | R2 | KSP | MicroPython | Web Serial | MicroPython via `esptool-js` | MicroPython support is Tier 3: less memory, test carefully |
| Raspberry Pi Pico/W | R5 | KSP | MicroPython | Web Serial | MicroPython (UF2 installed manually once) | UF2 can't be installed from the browser: download + drag |

## 3. micro:bit (first priority)

**Live over USB (Phase 1)**
1. The student clicks Connect → WebUSB dialog → chooses "BBC micro:bit CMSIS-DAP".
2. The driver reads the board version (V1/V2) and sends `0 hello 1` over serial.
3. No reply / old version → state `needs-firmware` → offer installation (flash MicroPython `.hex` + KSP `main.py`,
   ±10–20 s).
4. Once `ready`: subscribe to buttons & accelerometer, forward events to the runtime.

**Upload (implemented, ADR-0012; physical test §6 still owed):** the MicroPython generator
(`src/codegen/micropython-microbit.ts`) → `@microbit/microbit-fs` builds the hex from the vendored official
MicroPython firmware (`src/assets/microbit/`, V1 1.1.1 + V2 2.1.2, MIT with LICENSE files) → Run flashes it
over WebUSB with `@microbit/microbit-connection` 1.0.3 (MIT; the empty `license` field in its package.json is
a metadata gap, the tarball ships an MIT `LICENSE.md`), or Download .hex gives the universal hex (V1+V2) to
drag onto the `MICROBIT` drive. Serial `print()` lines arrive over the same USB connection. Stop sends
Ctrl-C; the program stays on the board and runs again after a reset. Live mode above is still planned.

**Bluetooth (Phase 2) [spike]:** MicroPython on the micro:bit does **not** support Bluetooth. The path to test:
MakeCode/CODAL-based firmware with the Bluetooth UART service speaking the same KSP protocol. Firmware is still
installed over USB or by dragging the `.hex`.

**micro:bit blocks (Phase 1–2):** buttons A/B/A+B · LEDs (built-in images, scrolling text, pixels, brightness) ·
gestures (shake, tilt, fall) · accelerometer x/y/z · compass · temperature · light · digital/analog/PWM pins · pin
touch · speaker & melodies (V2) · touch logo (V2) · microphone sound level (V2) · radio (Upload).

## 4. Other boards (Phase 4)

- **ESP32:** install MicroPython once via `esptool-js` (official Espressif, Apache-2.0). Live: KSP `main.py`. Upload:
  write `main.py` via the raw REPL. Blocks: GPIO, PWM/servo, ADC, capacitive touch, NeoPixel, basic Wi-Fi (P2).
- **ESP8266 NodeMCU / Wemos D1 mini and Raspberry Pi Pico / Pico W (implemented, ADR-0013; physical test §6
  still owed for all four):** the same Web Serial raw REPL link as the ESP32 (Connect, Run, Stop, Save to board,
  Serial Monitor, MicroPython tab). Connect asks the board for the raw REPL first (ADR-0014): a board with
  another program on it is shown as needing MicroPython, its serial text still reaches the monitor, and Run is
  refused honestly. The generator resolves pin names through the pin metadata (D1 = GPIO5, A0 = `ADC(0)`,
  GP26 = `ADC(Pin(26))` read with `read_u16()`, Pico W LED = `Pin('LED')`).
- **Installing MicroPython on ESP8266 and ESP32 family (implemented, ADR-0014; physical test §6 still
  owed):** "Install MicroPython" (ESP8266 NodeMCU, Wemos D1 mini, ESP32 DevKit, ESP32-S3 DevKit and
  ESP32-C3 SuperMini) uses `esptool-js` 0.7.1 (Apache-2.0) over Web Serial. The detected chip must match
  the chosen board with at least 2 MB flash, the whole flash is read and downloaded as a backup `.bin`
  **before** anything is erased, then the self-hosted official MicroPython v1.29.0 generic image for
  that chip (SHA-256 pinned in `src/hardware/esp-flash.ts`, MIT) is written at its offset (`0x1000` for
  the classic ESP32, `0x0` for ESP8266, ESP32-S3 and ESP32-C3; `dio`, `40m`, detected flash size), the
  board resets, and EduBlock checks it answers the REPL. A
  failed backup stops the install before erase; a failed flash can be retried because the ROM bootloader
  cannot be overwritten. If the stub cannot see the flash chip (the owner's NodeMCU V3 reported
  `Flash ID: 0` at every baud rate; an esptool-js 0.7.1 ESP8266 SPI-offset bug, worked around in the
  adapter) or the stub backup read fails, the installer falls back to the ROM bootloader without the
  stub: flash detection there, backup read slowly through the SPI flash registers (the ESP8266 ROM has
  no read-flash command), erase via `FLASH_BEGIN`, uncompressed 1 KB-block write, REPL check after
  reset (ADR-0014 decision 6). The backup is read in 256 KB chunks with retries per chunk in both
  modes, and a failed chunk logs its address and the exception message to the Serial Monitor and
  stops before erase. The ROM fallback is not yet tested on a real board. Pico/Pico W still get MicroPython from a teacher copying the official UF2 onto the
  RPI-RP2 drive while holding BOOTSEL.
- **Arduino Uno/Nano:** Live uses **Firmata** (standard protocol, StandardFirmata sketch). Upload needs C++ compilation
  on a **server** (`arduino-cli`), then STK500 flashing from the browser. The existing JS libraries (`stk500`,
  `avrgirl-arduino`, `firmata-io`) were last updated in 2022 and target Node.js → a **[spike]** is required; fallback:
  `.hex` download + instructions.

## 5. Robot kits (Phase 5)

Kits are built as **block extensions on top of board drivers**, not new drivers, unless a kit uses closed firmware.
The order is decided by the kits the **class owns** (PRD Q3).

| Candidate | Base board | Initial feasibility | Notes |
| --- | --- | --- | --- |
| micro:bit-based car kits (e.g. Maqueen, Cutebot) | micro:bit | High | Motors & sensors through pins/I2C; open-source MakeCode extensions can serve as a pinout reference |
| Generic ESP32/Arduino-based kits | ESP32/Arduino | Medium | Depends on the motor driver module |
| Kits with vendor-specific firmware/protocols | various | Low–uncertain | Needs official protocol documentation; don't reverse-engineer closed firmware |

### Sensor blocks: rules for every board and kit

Lesson from class feedback (2026-12): on a real micro:bit, "if distance < 20 → LED on, else LED off" kept the LED on
with **nothing** in front. The ultrasonic block had no MicroPython yet, so it was sent to the board as the stand-in
**0**, and 0 is "less than 20". Many sensor libraries make the same trap by reporting 0 when the echo never comes back.

- **A distance block never reports 0 for "nothing in front".** On an echo timeout it reports the sensor's far end:
  400 cm for the Ultrasonic extension (HC-SR04), 255 cm for ZOOM:BIT (as Cytron's own extension does), so "is
  something close?" stays false.
- Readings are clamped to the sensor's range. The Ultrasonic block takes the median of three pings, 60 ms apart (the
  HC-SR04 cycle), so one wild echo is not passed on; ZOOM:BIT reads at most every 200 ms (RCWL-9610).
- A sensor reporter must never be a silent stand-in on a real board when a program decides with it: give it
  MicroPython, or it stays in the "Some blocks do not run on the real board yet" note.
- Every actuator a block can switch on has a block to switch it off (LED, buzzer, motor), and examples show the full
  `forever` + `if … else` pattern that turns the output off again.
- Unit tests cover a timeout (no echo) for every distance sensor (`tests/unit/sonar.test.ts`).

Use kit/brand names only to state compatibility ("compatible with …"), never as feature/product names.
Follow the Micro:bit Educational Foundation brand guidelines when writing "micro:bit".

## 6. Manual hardware test checklist (required before a release that touches drivers/firmware)

Real boards available for testing (owner, 2026-12-19): **one ESP32 and one micro:bit**. Every other board is tested
in simulators (`avr8js`, `rp2040js`, the EduBlock micro:bit simulator) and is shown to students with the label
"not yet tested on a real board" until someone runs this checklist on it.

Run on: Windows 10/11 + Chrome, Windows + Edge, Chromebook, Android tablet (Bluetooth). Record the results in the PR.

- [ ] Connect a new board (no firmware) → firmware installs, the progress bar is accurate.
- [ ] Connect a board with old firmware → an update is offered.
- [ ] All sensor blocks return sensible values; all actuator blocks work.
- [ ] Events (buttons, shake) trigger hat blocks in ≤ 100 ms and feel instant.
- [ ] Distance sensors with nothing in front report their far end (400 cm, ZOOM:BIT 255 cm), never 0 (§5 sensor rules).
- [ ] Unplug the cable while a program runs → status "Disconnected", no unhandled errors; plug it back in → reconnects.
- [ ] Two tabs open the same board → a clear message, not a crash.
- [ ] Upload an example program → the board runs after unplugging (on battery).
- [ ] Power-only cable (not a data cable) → the right help message.
- [ ] Unsupported browser (Firefox) → explanation + alternative.
- [ ] WiFi, web, MQTT (ESP32, ESP8266, Pico W): connect to the class network and the teacher's broker; "web get"
      prints the reply; a message published from a phone app reaches "on MQTT message"; with WiFi off the board says
      "Connect to WiFi first" and keeps running.
- [ ] Bluetooth (ESP32, Pico W): the board shows up under its name in a phone's Bluetooth terminal app (UART
      service); text sent from the phone reaches "on Bluetooth received"; "Bluetooth send" shows on the phone.
- [ ] Every message checked in English and Indonesian.

## 7. Spike notes

| Date | Spike | Result | Decision |
| --- | --- | --- | --- |
| – | – | – | – |

## 8. Guided components: electrical validation and honest detection (ADR-0011)

Pin capability metadata (R4.4) is implemented in `src/hardware/pins.ts` and drives the palette's pin choices.
Guided components in the simulator (R4.6) are also implemented: the MVP catalog in `src/components/catalog.ts`
carries the electrical data below, validation runs in the Components/Komponen panel and on the simulator bench, and
every component is labelled **Chosen manually** (manual origin). The rest of this section still records planned
rules for R4.7–R4.9 and R6.1. In particular, EduBlock can now run and save programs on a real ESP8266 over Web Serial (ADR-0013), but it
cannot yet identify a connected ESP8266, scan its I2C bus or mirror its pins, and the components are not yet
tested on real hardware: passing simulator validation is not proof that a physical circuit is safe. The first
ESP8266 proof is the simulator (`mq2led` starter, MQ2 on A0 + LED on D1); the real-board proofs (ESP32,
ESP8266, D1 mini, Pico, Pico W) are all subject to the §6 checklist.

### 8.1 Electrical validation rules

Component catalog data, not hand-written warning text alone, drives validation in the simulator. Each definition records supply
voltage, maximum signal voltage, estimated current, active level, series-resistor or driver needs, warm-up or settling
time, possible detection method, variant uncertainty and teacher warnings. Board pin metadata records roles, ADC range,
input-only pins, pulls, boot/strapping requirements, shared functions, voltage/current limits and power/ground pads.

Hard blocks in the simulator UI:

- a component signal can exceed the pin or ADC limit and no divider or level shifter is declared;
- output is assigned to an input-only pin, or a forbidden flash/system pin is used;
- two outputs drive one physical pin, including through aliases of that pin;
- an LED is declared without a series resistor;
- a mains lamp is selected as a children's component;
- probing would send a signal to a pin the student or teacher has not declared.

Strong warnings that need a clear explanation or teacher confirmation:

- boot or strapping pins, with the level that must not occur at reset;
- ESP32 ADC2 use while Wi-Fi is active, shared display or USB pins, and Uno A4/A5 shared with I2C;
- pin or regulator current budgets, 5 V relay modules on 3.3 V logic, and unknown board or module variants;
- MQ2 warm-up, PIR settling time, and ambiguous I2C addresses.

A simulator warning may still allow program-logic learning, but EduBlock must not call the wiring ready for a real
board. A wiring checklist is a checking aid, not a certificate that a physical circuit is safe.

### 8.2 MQ2 output and ESP8266 A0

A typical MQ2 module needs a supply of about 5 V and its heater draws a substantial current for a small board, roughly
160 mA as a budgeting estimate. Its analog output AO can rise toward the module supply. The ESP8266 chip ADC input is
0–1.0 V; NodeMCU and D1 mini boards commonly add a divider so board pin A0 is full-scale at roughly 3.2 V, not 5 V and
not exactly 3.3 V. Clone boards can differ.

Therefore AO must never be declared automatically safe for ESP8266 A0. The simulator UI warns the teacher to check the
class module and divider, caps the simulator at the board ADC scale, shows saturation instead of an ever-rising value,
and reports a raw value or estimated voltage rather than ppm. An MQ2 in EduBlock is a learning sensor, not a gas-safety
detector. The optional digital output DO has a teacher-changeable active level because module clones differ.

### 8.3 Boot, strapping, relay and lamp rules

- ESP8266 boot pins need explicit metadata and warnings: D8/GPIO15 must be LOW to boot from flash, while D3/GPIO0 and
  D4/GPIO2 must be HIGH or released with pull-up. Components that pull those pins the wrong way at reset are a strong
  warning, and relays or buzzers should not be suggested there for children.
- ESP32 strapping pins, input-only GPIO34/35/36/39, flash pins GPIO6–11 and ADC2/Wi-Fi interaction are modelled per
  pin. ESP32-S3 and ESP32-C3 get their own profiles; ESP32 rules are not generalised by family name alone.
- An LED always shows a series resistor. The simulator estimates current from board voltage, LED forward voltage and
  resistor value, and checks it against a conservative pin budget.
- A relay must be a module with a driver. A GPIO does not power the coil. An optocoupler alone does not prove isolation:
  isolation also needs the supply jumper removed, a separate coil supply and no shared ground between coil and board
  sides. The safe initial state and normally-open contact choice are part of the component settings.
- The catalog lamp is a low-voltage lamp switched by the relay. A mains lamp needs an enclosure, fuse, cable restraint,
  isolation and adult supervision, so it is not a children's catalog component and is not drawn as a safe desk circuit.

### 8.4 Honest detection and safe probing

| Target | Label (manual row implemented in R4.6; detection rows still planned) | Reason |
| --- | --- | --- |
| Board unit identified by firmware | Detected as a unit | A unique identifier can be read when firmware supports it |
| Board model from MicroPython build info or USB VID/PID | Possible | Firmware build and USB-serial chips are shared across boards and adapters |
| 1-Wire device | Detected | ROM contains family code, serial and CRC |
| Answering I2C address | Detected as an address | It proves a device answered there, not what the device is |
| Device type guessed from an I2C address | Possible | Addresses are shared and can be changed by jumpers |
| DHT on a user-declared pin | Possible | A valid response shows something answered like a DHT, not a certain identity |
| LED, lamp, relay, buzzer, button, potentiometer, LDR, MQ2, PIR | Chosen manually | No digital identity; the board sees only voltage or a logic level |
| Physical wiring | Chosen manually | The board cannot know where student wires go |

I2C ambiguity must be shown, not hidden. For example, `0x3C` may be an SSD1306 or SH1106 OLED or another device;
`0x27`/`0x3F` may be an LCD backpack or another I/O expander; `0x68` may be an MPU6050 or an RTC; `0x76`/`0x77` may be
different environmental sensors. The UI asks for confirmation and never auto-adds an ambiguous device.

Safe probing rules:

- Scan I2C only when the student or teacher presses the check action; stop the running program or warn that pins may be
  disturbed.
- Use SDA/SCL from the board profile or a teacher declaration, and confirm bus voltage before reading identity
  registers from an allow-list of read-only candidates.
- Probe a DHT only on a user-declared pin. Never drive every pin in turn, because that can move a relay, sound a buzzer
  or disturb a boot pin.
- Listen to UART first at a declared baud rate; do not send blind commands to an unknown device.
- Do not change the project board or wiring from a detection result without confirmation. Keep Disconnect available
  while a link is open, and mark pin reports stale or disconnected when updates stop.
