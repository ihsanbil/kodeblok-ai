# ADR-0013: Connect ESP8266, D1 mini, Pico and Pico W over Web Serial

- Status: Accepted (owner asked for the remaining MicroPython boards, 2026-12-21)
- Date: 2026-12-21

## Context

After the micro:bit connection (ADR-0012) the owner confirmed a real micro:bit connects, and asked for
the other boards. ESP8266 NodeMCU, Wemos D1 mini, Raspberry Pi Pico and Pico W were simulator-only:
Connect was disabled with a "later update" note, and the MicroPython generator only knew `GPIO<n>` pin
names, so every `D1`, `A0` or `GP26` block became a stand-in. ADR-0010 built the Web Serial raw REPL
link for the ESP32 family and explicitly left ESP8266 and Pico for later; ROADMAP R2.2/R2.4 and R5.1
held that work. Arduino Uno/Nano/Mega stay out: they run C++ and need a compile path (R5.2/R5.3).

## Decision

1. **Same link, no new transport.** The MicroPython raw REPL protocol is identical on ESP8266 and RP2040,
   so `EspLink` (115200 baud, Ctrl-A/D/B, `main.py` + `machine.reset()`) is reused unchanged. The four
   board profiles gain `device: 'micropython'`, which is the single gate for Connect, Run, Stop, Save to
   board, the Serial Monitor and the MicroPython tab. No `setSignals` (DTR/RTS) handling is added until a
   real board proves it is needed; the ESP32 path the owner already uses is untouched.
2. **Generator resolves pins through the metadata.** `toMicroPython` looks pin names up in the board's
   pin profiles (R4.4): D0–D8 are GPIO16/5/4/0/2/14/12/13/15, A0 is the ESP8266 `ADC(0)` (0–1023, no
   `atten()`, volts over the board's ~3.2 V divider), GP26–28 are `ADC(Pin(n)).read_u16()` scaled to the
   block range 0–1023, RP2040 PWM uses `duty_u16()` (servo and tone included), ESP8266 PWM frequency is
   clamped to its 1–1000 Hz clock, the built-in LED is D4 active-low, GP25, or `Pin('LED')` on the
   Pico W (GP25 there belongs to the wireless chip). Temperature on Pico/Pico W is the internal `ADC(4)`
   sensor. A pin the board does not have, a job it cannot do (D0 PWM, D0 pull-up, A0 output), Wi-Fi on
   the Pico without W, touch or temperature where the chip has none: all become the same honest stand-in
   plus note as before, never wrong code. ESP32 output is unchanged.
3. **No automatic firmware install.** Installing MicroPython stays a teacher step outside EduBlock
   (R2.1 `esptool-js` remains separate; no firmware binary is downloaded by this change). When a board
   does not answer, the message names the next step per family in English and Indonesian: RST button and
   official ESP8266 firmware via Thonny/esptool, or BOOTSEL plus the official UF2 for that Pico model
   onto the RPI-RP2 drive.
4. **Honest state.** All four profiles stay `planned` and are labelled not yet tested on a real board
   until the HARDWARE.md §6 checklist passes on each. Tests use a fake serial board (unit generator
   tests per board, e2e Connect/Run/Stop/Save for ESP8266 and Pico, Connect + code tab for all four,
   desktop and phone).

## Consequences

- Students with an ESP8266 or Pico can run and save block programs from the browser, with the MQ2-on-A0
  example generating real `ADC(0)` code.
- A board without MicroPython still shows "Connected" (Connect only opens the port, as on ESP32, so a
  running `main.py` is never interrupted by a probe); the guidance appears when Run or Save gets no answer.
- On Pico/Pico W, Save restarts the board and its USB port disappears and re-enumerates, so the student
  connects again to see prints; the existing "board restarted" message covers this.
- Known risks to prove on real boards: DTR/RTS auto-reset behaviour on NodeMCU/D1 mini clones, ESP8266
  heap limits on large programs, boot-log noise at 115200 after a reset, and whether Pico W Wi-Fi needs
  a country setting before it connects.
