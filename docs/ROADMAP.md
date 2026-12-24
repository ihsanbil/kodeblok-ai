# EduBlock Roadmap

> The order of work from where we are now to the vision in the [PRD](PRD.md). Every phase has **exit criteria**:
> the next phase starts only after the previous phase's criteria are met.
>
> On 2026-12-19 the owner decided that EduBlock focuses on boards (micro:bit, ESP32, IoT) and removed the stage and
> sprites ([ADR-0007](adr/0007-board-first.md)). The full plan, with decisions K1–K9, is the Claude Doc "Rencana
> rombak EduBlock: micro:bit, ESP32 dan IoT". The old phases 0–0D (Scratch-style editor) are archived on the branch
> `arsip/scratch-v0.2.0`; their foundation work (Vite + TypeScript, PWA, CI, i18n, missions, My Blocks) is kept.
>
> Update the Status column whenever an item is finished.

Status legend: ⬜ not started · 🟨 in progress · ✅ done · ⛔ blocked

## Summary

| Phase | Theme | Main result |
| --- | --- | --- |
| R0 | Clean-up | Stage, sprites and Scratch features removed; one program per project, Console, board picker, micro:bit simulator drawing, format v3, yellow-white theme, elephant icon |
| R1 | Board core + micro:bit | Board layer (transports, drivers), micro:bit blocks running in the simulator, MicroPython generator, upload over WebUSB, live mode over USB |
| R2 | ESP32 and ESP8266 | Install MicroPython with esptool-js, upload `main.py`, live REPL over Web Serial; ESP32-S3/C3 variants |
| R3 | IoT | Wi-Fi blocks, MQTT over WebSocket with a broker the teacher enters, a small dashboard |
| R4 | Live mode + simulator | Live mode for every MicroPython board; simulator inputs (tilt, temperature, light, pins); pin metadata, explicit pin state and guided components in the simulator; then board identity, I2C suggestions and a digital twin after the live protocol |
| R5 | Pico + Arduino | Raspberry Pi Pico (MicroPython), Arduino Uno/Nano (Firmata live; Arduino C++ upload — compile server only as a plan, K4) |
| R6 | Modules, kits, Bluetooth, content | Sensor and actuator modules, existing extensions mapped onto component cards, robot kits the class owns, Bluetooth for micro:bit, lesson packs |

Board order (K7): micro:bit, ESP32, ESP32 variants, ESP8266, Pico, Arduino. Physical testing happens on the boards the
owner has: **ESP32 and micro:bit** (K8). Other boards are tested in simulators and marked "not yet tested on a real
board" until someone tests them (HARDWARE.md §6).

---

## R0 — Clean-up (branch `rombak/hardware`)

| # | Work | Status |
| --- | --- | --- |
| R0.1 | Keep the old app: branch `arsip/scratch-v0.2.0` (the tag push was refused, so a branch is used) | ✅ |
| R0.2 | Remove the stage, sprites, costumes, sounds, paint editor, Kenney library, extensions (Pen, Music, Speech, AI Text, Robot, Shapes, Score, Game), `.sb3` helpers | ✅ |
| R0.3 | One program per project; browser runtime with a Console (`print`), Serial and Time categories, `map`/`constrain` | ✅ |
| R0.4 | Board picker (micro:bit, ESP32, ESP32-S3, ESP8266, Pico, Uno) with board profiles in `src/hardware/boards.ts` | ✅ |
| R0.5 | micro:bit simulator, our own drawing: 25 LEDs, buttons A/B, touch logo, pins 0, 1, 2, 3V, GND (owner's request) | ✅ |
| R0.6 | Project format v3; old projects kept as a backup copy and downloadable (K2, K5) | ✅ |
| R0.7 | Yellow-white theme and elephant icon (owner's request) | ✅ |
| R0.8 | New missions and example projects for the Console; unit and e2e tests rewritten | ✅ |
| R0.9 | Docs: README, AGENTS.md, ROADMAP, ADR-0007 | ✅ |
| R0.14 | Staged missions (PRD E1b): `content/missions/{microbit,esp32,uno,iot}.json`, mission window with categories and levels, coach card, micro:bit light/temperature/compass sliders | ✅ |
| R0.15 | Kit missions (owner 2026-12-22: "Buat misi Zoombit Edubit"): `content/missions/{zoombit,edubit}.json` from the teachers' curriculum sheet, own categories; starting a mission adds the kit's blocks; kit outputs and sensor reads count for mission checks (docs/KITS.md) | ✅ |
| R0.10 | Blocks in the pattern of the micro:bit block editor (owner's request after the first preview, ADR-0008): Basic, Input, Music, LED, Radio, Loops, Logic, Variables, Math, Advanced; "on start" and "forever"; LED, buttons, logo, pins and music drive the simulator; ESP32 and other boards get Pins and Serial | ✅ |
| R0.12 | Extensions (owner: "fitur wajib"): data-only manifests, gallery under the palette, load from a file or an https link with safety limits; built in: NeoPixel, servo, ultrasonic, DHT, LCD, OLED, motors, Cytron REKA:BIT, ZOOM:BIT, EDU:BIT (ADR-0009, docs/KITS.md) | ✅ |
| R0.13 | A palette per board (ESP32: GPIO, ADC, PWM, touch, WiFi, web, MQTT, Bluetooth, time; the same for ESP32-S3, ESP8266, Pico, Uno by what each can do); blocks a board can't run are switched off, not deleted; simulated network | ✅ |
| R0.11 | Owner tries the preview and approves the merge to `main` | ⬜ |

**Exit criteria:** `npm test` passes in CI; the preview opens offline; the owner approves the merge.

## R1 — Board core + micro:bit

| # | Work | Status |
| --- | --- | --- |
| R1.1 | `src/hardware/core`: `Transport`, `BoardDriver` interfaces, `MockTransport` for tests (ADR-0003) | ⬜ |
| R1.2 | micro:bit blocks: LED display (icon, text, pixel), buttons A/B/A+B, touch logo, pins, temperature, light, accelerometer/gesture, compass, sound (V2) | ✅ (browser runtime, R0.10) |
| R1.3 | The blocks run in the browser and drive the simulator (LEDs, buttons, logo) | ✅ (R0.10) |
| R1.4 | MicroPython generator for the micro:bit; read-only Python view | ✅ |
| R1.5 | Build the `.hex` with `@microbit/microbit-fs` + MicroPython; flash over WebUSB with `@microbit/microbit-connection`; "Download .hex" fallback | ✅ (ADR-0012; physical test R1.8 still owed) |
| R1.6 | Serial over USB into the Console | ✅ (same WebUSB connection; physical test R1.8 still owed) |
| R1.7 | Child-friendly connection errors in both languages; connection help | ✅ |
| R1.8 | Physical test on the owner's micro:bit (HARDWARE.md §6) | ⬜ |

**Exit criteria:** 10 example programs run in the simulator and on a real micro:bit; driver tests with `MockTransport`.

## R2 — ESP32 and ESP8266

| # | Work | Status |
| --- | --- | --- |
| R2.1 | Install MicroPython with `esptool-js` (Web Serial) from a self-hosted firmware file | 🟡 built for ESP8266 NodeMCU, Wemos D1 mini, ESP32, ESP32-S3 and ESP32-C3 (ADR-0014): chip must match the chosen board, backup of the whole flash downloaded before erase, official MicroPython v1.29.0 per chip at its offset (ESP32 0x1000, others 0x0), REPL check after, ESP8266 ROM-bootloader fallback; the §6 physical test still owed |
| R2.2 | Raw REPL: upload `main.py`, run, stop, read serial into the Console | 🟡 built for ESP32, ESP32-S3/C3, ESP8266 NodeMCU and Wemos D1 mini (ADR-0010, ADR-0013): Connect handshake, Run, Stop, Save to board, Serial Monitor, MicroPython tab; waits for R2.5 and the §6 checklist on ESP8266/D1 mini |
| R2.3 | ESP32 blocks: GPIO, PWM/servo, ADC, touch, built-in LED, NeoPixel | ✅ blocks, simulator and MicroPython (safe output pins, buttons with pull-up, ADC1 0–4095, servo at 50 Hz); NeoPixel extension code next |
| R2.4 | ESP32-S3/C3 and ESP8266 profiles (pins, firmware address) | 🟡 pin profiles and metadata done (R4.4), ESP8266/D1 mini connect over Web Serial (ADR-0013); MicroPython install from the browser for ESP8266/D1 mini at 0x0 and ESP32 at 0x1000, ESP32-S3/C3 at 0x0 (ADR-0014), physical test still owed |
| R2.5 | Physical test on the owner's ESP32 | ⬜ |

## R3 — IoT

| # | Work | Status |
| --- | --- | --- |
| R3.1 | Wi-Fi blocks (connect, status) for ESP32/ESP8266/Pico W | 🟡 blocks, simulated network (R0.13) and real-board MicroPython; web get/send (`http://` and `https://`, reply cut to 2000 letters) run on the board too; not yet tested on a real board |
| R3.2 | MQTT blocks on the board (`umqtt`) and in the browser (`mqtt` over WebSocket) | 🟡 on the board: `umqtt.simple` from MicroPython, one check for new messages per round of the loop, every "on MQTT message" block runs; a missing step prints the next step; browser side ⬜; not yet tested on a real board |
| R3.3 | Broker settings entered by the teacher; no public broker for students (K3) | ⬜ |
| R3.4 | A small dashboard: show values, buttons that send messages | ⬜ |

## R4 — Live mode + simulator

| # | Work | Status |
| --- | --- | --- |
| R4.1 | Live firmware (KSP protocol) for MicroPython boards, with a version check | ⬜ |
| R4.2 | Live mode: blocks run in the browser and talk to the board (K1: Upload + Live) | ⬜ |
| R4.3 | Simulator inputs: tilt, shake, temperature, light, pin values | ⬜ |
| R4.4 | Pin capability metadata (PRD B9, ADR-0011): physical pad identity, aliases, roles, ADC, input-only, pull-up/pull-down, boot/strapping, shared functions, voltage/current limits, power/ground pads and drawing anchors, shared by palette, extension pin arguments, board drawing and code generation | ✅ done |
| R4.5 | Explicit pin state and project format v4 (PRD B9–B10, ADR-0011): digital, PWM, servo, tone, analog, source, stale and unknown state kept separate; v3 projects migrate to an empty component list, wiring round-trips through autosave and `.kbk`, older apps reject v4 clearly | ✅ done |
| R4.6 | Guided components simulator (PRD B10–B12, ADR-0011): Components/Komponen panel with gallery and cards for the curated MVP catalog (LED, relay, low-voltage lamp, active/passive buzzer, button, potentiometer, LDR, MQ2, PIR; maximum 12 per project, origin always manual), pin picker with suggested pins and conflict explanations, automatic labelled wires on a bench that stays visible with the Console on desktop, electrical validation, a printable teacher wiring checklist, delete with confirmation and undo, and block insertion from component cards; starter example `mq2led` (ESP8266, MQ2 on A0 + LED on D1). Simulator only: no board detection, no ESP8266 upload, and not yet tested on real hardware | ✅ done |
| R4.7 | Board identity check (PRD B14, ADR-0011), after the live protocol in R4.1–R4.2: probe the connected board, compare it with the project board, ask before changing anything, keep Disconnect available while a link is open; first real-board proof is ESP32 | ⬜ not started |
| R4.8 | I2C device suggestions (PRD B14, ADR-0011), after R4.1–R4.2 and R4.7: scan only when the student or teacher asks, show answering addresses as **Possible** device suggestions with ambiguity explained, add a component only after confirmation, never claim passive components were detected | ⬜ not started |
| R4.9 | Digital twin (PRD B14, ADR-0011), after R4.1–R4.2 and R4.7: versioned pin reports drive component drawings, with source, stale and disconnected states; start with the most mature driver instead of promising every board at once | ⬜ not started |

R4.4–R4.6 are the manual simulator path and do not depend on the live protocol. R4.7–R4.9 must wait for R4.1–R4.2.
Adding R4.4–R4.9 does not change the exit criteria of earlier phases.

## R5 — Pico + Arduino

| # | Work | Status |
| --- | --- | --- |
| R5.1 | Raspberry Pi Pico / Pico W with the MicroPython driver (UF2 install help) | 🟡 built (ADR-0013): Connect, Run, Stop, Save to board, Serial Monitor, MicroPython tab, UF2 guidance when the board does not answer; waits for the §6 checklist on a real Pico/Pico W |
| R5.2 | Arduino Uno/Nano live with StandardFirmata | ⬜ |
| R5.3 | Arduino C++ generator; compile server with `arduino-cli` **only as a plan** until the owner approves a server (K4) | ⬜ |

## R6 — Modules, kits, Bluetooth, content

| # | Work | Status |
| --- | --- | --- |
| R6.1 | Common modules: ultrasonic, servo, DHT, I2C LCD/OLED, buzzer, relay; map existing extensions onto guided component cards (PRD B13, ADR-0011) while extensions remain data-only block categories and old projects keep opening | 🟡 extensions in the simulator (R0.12); NeoPixel, servo, ultrasonic, DHT11, LCD and OLED (ESP/Pico) run on real boards in MicroPython (docs/KITS.md; distance never 0 with nothing in front, class feedback 2026-12; not yet tested on real modules); robot motors through a two-pin driver after a new "motor pins" block; ⬜ component-card integration not started |
| R6.2 | Robot kits the class owns, as a layer on top of the board drivers | 🟡 Cytron kits in the simulator (R0.12); REKA:BIT, ZOOM:BIT and EDU:BIT run on a real micro:bit in MicroPython (every block; not yet tested on a real kit); more kits by priority in docs/KITS.md; event blocks in extensions next |
| R6.3 | micro:bit Bluetooth (UART service) for tablets | ⬜ (ESP32 and Pico W Bluetooth blocks already run on the board: the usual UART service, so a phone's Bluetooth terminal app can talk to them; not yet tested on a real board) |
| R6.4 | Lesson packs and interactive tutorials for boards | ⬜ |

---

## Later A — Accounts, classes, assignments (Supabase)

| # | Work | Status |
| --- | --- | --- |
| A.1 | Approve ADR-0002; create dev & prod Supabase projects; schema migrations from [ARCHITECTURE](ARCHITECTURE.md) §6 | ⬜ |
| A.2 | RLS policies + automated RLS tests (students can't read other students' projects, etc.) | ⬜ |
| A.3 | Teacher login (email/Google), profile, acceptance of terms & privacy policy | ⬜ |
| A.4 | Classes + class code; bulk student account creation; login cards (PDF/print with QR) | ⬜ |
| A.5 | Student login (class code + username + PIN) through an Edge Function; PIN reset by the teacher | ⬜ |
| A.6 | Cloud storage + offline sync (local queue, versions, never silently overwriting data) | ⬜ |
| A.7 | Version history & restore | ⬜ |
| A.8 | Assignments: create from a template, due date, hand-in status, open student projects read-only, grade + comment | ⬜ |
| A.9 | Teacher dashboard per class; CSV grade export | ⬜ |
| A.9a | Auto-checked assignments (PRD D12) and teacher live view of class progress (PRD J2) | ⬜ |
| A.9b | Backpack and version history synced to the cloud (PRD G4, D8) | ⬜ |
| A.10 | Privacy policy, parental consent form, account & data deletion | ⬜ |
| A.11 | Security audit (use the `security-audit` skill) before students use it | ⬜ |

**Exit criteria:** US-3, US-4, US-5 met; security audit with no open critical/high findings; trial with 1 real class for
2 weeks.

## Later B — Machine learning

| # | Work | Status |
| --- | --- | --- |
| B.1 | The teacher picks 2–3 kits the class **owns** (PRD Q3); research their pinout & protocol | ⬜ |
| B.2 | Kit extensions as a layer on top of the board drivers (motors, line sensor, ultrasonic, kit LEDs) | ⬜ |
| B.3 | Image & sound model trainer in the browser (TensorFlow.js); the model is saved in the project | ⬜ |
| B.4 | ML blocks: "camera label", "confidence", combinable with boards (e.g. a robot following gestures) | ⬜ |
| B.0 | ADR: on-device ML library & model hosting (self-hosted models, no cloud inference) | ⬜ |
| B.5 | Face, hand and body pose detection blocks (PRD F3) | ⬜ |
| B.6 | Text & number model trainer (PRD F5) | ⬜ |
| B.7 | Speech recognition blocks (PRD F7) | ⬜ |
| B.8 | (P2) Object detection & text recognition (PRD F6) | ⬜ |

---

## How to use this roadmap

1. Take the top unfinished item in the active phase. One item = one branch/PR (split it if > 3 working days).
2. **Spike** items are time-boxed; their result is notes + a decision (an ADR if it changes the architecture), not a
   finished feature.
3. Change the status in this table in the PR that finishes the item.
4. New items go into the PRD first (ID + priority), then get a place in a phase.
