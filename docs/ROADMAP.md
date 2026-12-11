# EduBlock Roadmap

> The order of work from where we are now to the vision in the [PRD](PRD.md). Every phase has **exit criteria**:
> the next phase starts only after the previous phase's criteria are met.
>
> Duration estimates are very rough, assuming 1 part-time developer helped by AI agents.
> Update the Status column whenever an item is finished.

Status legend: ⬜ not started · 🟨 in progress · ✅ done · ⛔ blocked

## Summary

| Phase | Theme | Main result | Estimate |
| --- | --- | --- | --- |
| 0 | Foundation | Modular TypeScript code, project format v2, PWA, CI, staging | 2–4 weeks |
| 0B | Complete blocks & look | Scratch-level core blocks, English + Indonesian, editor redesign, tablets, game blocks | 3–6 weeks |
| 0C | Creative tools | Paint editor, sound recorder, camera, backpack, share-my-game export, `.sb3` import | 4–6 weeks |
| 0D | Debugger & code view | Step/pause/breakpoints, variable watch, live JavaScript view next to the blocks | 2–3 weeks |
| 1 | micro:bit Live (USB) | Plug in a micro:bit → hardware blocks → interact with sprites | 3–5 weeks |
| 2 | micro:bit Upload + Bluetooth | Programs flashed to the micro:bit, Python panel, simulator, Bluetooth | 3–5 weeks |
| 3 | Accounts & classes | Teachers, students (no email), classes, cloud save, assignments, grading | 5–8 weeks |
| 4 | Other boards | ESP32, Arduino Uno/Nano (Live + Upload), optional Pico | 6–10 weeks |
| 5 | Robot kits & ML | 2–3 robot kits the teacher owns, image/sound model trainer | 4–8 weeks |
| 6 | Content & class community | Lesson modules, interactive tutorials, class gallery, paint, .sb3 import | ongoing |

This order deliberately puts micro:bit **before** accounts: micro:bit is the main differentiator and needs no backend,
so it can be used in class right away while accounts are being built.

---

## Phase 0 — Foundation

Goal: code that is ready to grow, without changing what users see.

| # | Work | Status |
| --- | --- | --- |
| 0.1 | Approve ADR-0001 (own engine) & ADR-0004 (Vite + TypeScript) | ✅ |
| 0.2 | Set up Vite + TypeScript (`strict`), ESLint, Prettier; Blockly & plugin from npm (not vendored files) | ✅ |
| 0.3 | Split `js/app.js` into `src/` modules per [ARCHITECTURE](ARCHITECTURE.md) §3, one module per PR, e2e tests stay green | ✅ |
| 0.4 | Project format v2 (`schemaVersion`), schema validation, migration from format v1 (localStorage & old copied text) | ✅ |
| 0.5 | Save/open projects as `.kbk` files (download/upload), besides copy-pasting text | ✅ |
| 0.6 | Unit tests (Vitest) for the runtime, project validation, text AI; existing Playwright e2e moved to `@playwright/test` | ✅ |
| 0.7 | PWA (service worker) — the editor opens offline | ✅ |
| 0.8 | Automatic deploy: staging per branch + production from `main` (GitHub Pages through the `gh-pages` branch) | ✅ |
| 0.9 | Built-in missions moved to data files (`content/missions/*.json`) | ✅ |

**Exit criteria:** all old tests pass on the new code; first download ≤ 2 MB (gzip); teachers can reach staging;
old projects in localStorage open without losing anything.

## Phase 0B — Complete blocks & look (owner request, 2026-12-09)

Goal: students used to Scratch/PictoBlox can build the same programs in EduBlock, with a tidy look on laptops and
tablets, in English or Indonesian. Work from the top down.

| # | Work | Status |
| --- | --- | --- |
| 0B.1 | Core blocks on par with Scratch: clones, lists, My Blocks (procedures), variable/list monitors on the stage, effects & layers, rotation style, point towards/go to a sprite or the mouse, distance to, date/time, text & math operators, broadcast and wait, when backdrop switches, stop with options, stop all sounds | ✅ |
| 0B.1a | English as the default language, Indonesian as a switchable second language (`src/i18n`); code, docs and commits in English | ✅ |
| 0B.2 | Editor redesign: a familiar layout (palette left, stage top right, sprite list bottom right), bigger and easier-to-read blocks, consistent category colors, our own icons & illustrations (no copying Scratch's assets or distinctive look — ADR-0001) | ✅ |
| 0B.2a | Menus at least as complete as Scratch & PictoBlox (owner's request): Settings → block size; File → save a picture of the stage; Edit → fold/unfold all blocks, bring back a deleted sprite, Turbo mode; a Help menu (tutorial, keyboard shortcuts, About with version & licenses). Still to do: export/import one sprite, recent projects, high-contrast blocks | 🟨 |
| 0B.3 | Tablet/touch Chromebook layout: touch targets ≥ 44 px, comfortable block dragging, full-screen stage | ⬜ |
| 0B.4 | Game block pack: collisions, scrolling backgrounds, automatic costume animation, game timer, levels | ⬜ |
| 0B.5 | ~~PictoBlox-style AI extensions~~ — moved to Phase 0C (camera) and Phase 5 (ML, after its ADR) | – |

micro:bit blocks are built in Phase 1 (below) after 0B.1–0B.3, 0C and 0D.

Notes on 0B.1: new **Lists** and **My Blocks** categories; variables use their own category (`KB_VARS`). Clones are
limited to 300 per project and disappear on Stop. The "Make a Variable/List" buttons are still small — they get bigger
in 0B.2/0B.3.

Notes on 0B.2 (done; ADR-0005 still waits for the owner's approval): always-open palette (ADR-0005; opens on tap on phones) with a Blocks button that hides it when the student wants the full canvas,
category colours in the colour families students know from Scratch (owner's request), each block exactly its category's
colour (lists = Variables, all extensions one teal), dark block text for WCAG AA, message dropdowns for broadcast / when I receive with "New
message…", sprite info in two rows, a menu bar with words (Settings: language & colours; File; Edit: undo, redo,
tidy up; project name box; "Saved" note; Missions; Tutorial) that works with the keyboard, round zoom buttons
(bigger, smaller, normal size) in the corner of the code area on every screen (they zoom only the code canvas: the palette and tab labels keep their size), block sizes like Scratch (owner's request: Blockly's zelos shapes — 48-unit blocks, 32-unit inputs — 12 pt text, normal
zoom 0.675; on phones 0.85 so blocks stay ≥ 40 px to tap; flat 20 px category balls), C blocks without "do"/"then"
words beside the mouth, else on its own row, no gear on if, one joined flat screen (no floating rounded cards; panels meet at thin lines, owner's request) with the Extensions button as a bar under the category column that covers no category,
and labels on every editor tab. Categories come in the order students know (Motion, Looks, Sound, Events,
Control, Sensing, Operators, Variables, My Blocks); lists are inside Variables, under the variable blocks. Pen is now a normal extension: new projects start without
it, and a project that uses Pen (or any extension's) blocks gets that extension back when it opens. Sprite
pane: tiles with the name under the picture and a delete button on the selected sprite (undoable); dragging a script
onto another sprite's tile copies the code there (the source keeps its script), with Undo; bigger
"Make a Variable" / "Make a List" buttons; the empty-code hint is no longer hidden behind the palette. My Blocks
work like other block tools: "Make a Block" opens a dialog (name, number/text and yes/no inputs, labels); the
define block's inputs are dragged out as copies; right-click → Edit renames the block, its uses and its inputs.
The dialog shows the block as a real block (a trash button above the part being edited) and has "Run without
screen refresh" (loops skip frames, capped at 0.5 s so the app never freezes). Operators has one block per
operation (+ - * /, > < =, and, or, not) with white slots; text slots have no quote marks.
Old projects with Blockly's "to do something" blocks still load and run.

Notes on 0B.1a: the language choice (now in Settings) saves the project and reloads the page. Stored values (dropdown values, IDs, message
names) are the same in both languages. Block outputs that are words (the AI feeling block, word groups, chatbot
replies) follow the app language, so a project comparing against "positif" needs "positive" in English.

**Exit criteria:** 10 class projects usually made in Scratch (catch game, maze, quiz, story animation, piano, etc.) can
be rebuilt without missing blocks; layout tested on a 1366×768 laptop, a Chromebook and a 10" Android tablet, in both
languages.

## Phase 0C — Creative tools (owner goal "more complete than Scratch and PictoBlox", 2026-12-10)

Goal: everything a Scratch student expects on day one, so nobody has to switch tools. See [COMPETITIVE](COMPETITIVE.md).

| # | Work | Status |
| --- | --- | --- |
| 0C.1 | Paint editor for costumes & backdrops: vector shapes, bitmap brush, fill, text, eraser, undo (PRD G1) | 🟨 Parts 1–2 done: Costumes/Backdrops tab with tiles on the left, a round + button (choose, paint, surprise, upload) and a bitmap editor (costumes 320×320, backdrops 480×360: brush, eraser, bucket, text, line, circle, rectangle, fill & outline colour, thickness, undo/redo, flip, clear, zoom). The sprite and stage + buttons also offer Paint and (stage) Upload. Painting a built-in or shared picture makes the target its own copy. Still to do: part 3 vector mode (needs an ADR) |
| 0C.2 | Sound recorder & editor: record, trim, fade, volume, speed (PRD G2) | ⬜ |
| 0C.3 | Camera on the stage + video motion sensing (PRD G3) | ⬜ |
| 0C.4 | Backpack: keep scripts/sprites/costumes for other projects, stored locally (PRD G4) | ⬜ |
| 0C.5 | Monitor modes: large, slider, scrolling list (PRD G6) | ⬜ |
| 0C.6 | Bigger asset library of our own art (PRD G7) | 🟨 Added Kenney's CC0 packs (owner-approved 2026-12-10): 30 animals, 6 fish, 6 characters with 8 poses each (idle, walk, jump, cheer), space ships & UFOs, 8 nature backdrops — PNGs in `public/library/`, made by `tools/import-kenney.py`. Still to do: more themes (food, sports, music), sounds |
| 0C.7 | Share my game: export one standalone offline web page (PRD G5) | ⬜ |
| 0C.8 | Partial `.sb3` import: sprites, costumes, sounds, supported blocks; a report of what was skipped (PRD A7) | ⬜ |

**Exit criteria:** a student can draw a sprite, record a sound and share a finished game without any other tool; 5 real
Scratch class projects import with a clear report of anything skipped.

## Phase 0D — Debugger & code view

| # | Work | Status |
| --- | --- | --- |
| 0D.1 | Pause / step one block / continue; slow-motion speed; breakpoints on blocks (PRD H3) | ⬜ |
| 0D.2 | Watch panel: variables and lists of the selected sprite, updating live (PRD H3) | ⬜ |
| 0D.3 | Code view next to the blocks: readable JavaScript, the running line highlighted (PRD H1) | ⬜ |

**Exit criteria:** a student can find the bug in 3 prepared "broken" projects using only the debugger.

## Phase 1 — micro:bit Live mode (USB)

| # | Work | Status |
| --- | --- | --- |
| 1.1 | **Spike** (max. 3 days): test `@microbit/microbit-connection` for flashing + serial in Chrome on Windows & ChromeOS; record the results in HARDWARE.md | ⬜ |
| 1.2 | `hardware/core` layer: `Transport`, `BoardDriver`, `HardwareExtension` interfaces, mock transport for tests | ⬜ |
| 1.3 | micro:bit Live firmware (MicroPython `main.py` running the KSP protocol), with the version in the firmware | ⬜ |
| 1.4 | Board Manager UI: choose a board, Connect, status, install/update firmware with a progress bar | ⬜ |
| 1.5 | micro:bit Live blocks: buttons A/B/A+B, LED display (image, text, pixel), accelerometer & gestures, compass, temperature, light, digital/analog pins, sound (V2), touch logo (V2), microphone (V2) | ⬜ |
| 1.6 | Event hat blocks: "when button A pressed", "when micro:bit shaken" | ⬜ |
| 1.7 | Disconnect/reconnect handling, child-friendly error messages in both languages, connection help page | ⬜ |
| 1.8 | Example projects: steer a sprite by tilting, thermometer, button game | ⬜ |
| 1.9 | Manual test in a real class (checklist in HARDWARE.md §6) | ⬜ |

**Exit criteria:** PRD US-1 met on 3 kinds of classroom devices; tested on ≥ 5 micro:bit boards (V1 & V2) without
failures; automated driver tests with the mock transport.

## Phase 2 — micro:bit Upload, simulator, Bluetooth

| # | Work | Status |
| --- | --- | --- |
| 2.1 | **MicroPython** generator from blocks (upload target); unsupported blocks are marked | ⬜ |
| 2.2 | Build the `.hex` (MicroPython + `main.py`) with `@microbit/microbit-fs`; flash over WebUSB; "Download .hex" fallback | ⬜ |
| 2.3 | Code panel: show the translated Python (read-only), copyable | ⬜ |
| 2.4 | On-screen micro:bit simulator for Live mode (no physical board) | ⬜ |
| 2.5 | ~~"My Blocks" (procedures) + sprite clones (PRD A5)~~ — done in 0B.1 | ✅ |
| 2.6 | **Spike** Bluetooth: MakeCode/CODAL-based Live firmware with the BLE UART service for Android tablets | ⬜ |
| 2.7 | Live mode over Bluetooth (if the spike succeeds) | ⬜ |
| 2.8 | micro:bit radio in Upload mode (send/receive between boards) | ⬜ |

**Exit criteria:** US-2 met; 10 example programs pass the automated upload test (hex built & Python passes a syntax
check) and the manual test on a board.

## Phase 3 — Accounts, classes, assignments (Supabase)

| # | Work | Status |
| --- | --- | --- |
| 3.1 | Approve ADR-0002; create dev & prod Supabase projects; schema migrations from [ARCHITECTURE](ARCHITECTURE.md) §6 | ⬜ |
| 3.2 | RLS policies + automated RLS tests (students can't read other students' projects, etc.) | ⬜ |
| 3.3 | Teacher login (email/Google), profile, acceptance of terms & privacy policy | ⬜ |
| 3.4 | Classes + class code; bulk student account creation; login cards (PDF/print with QR) | ⬜ |
| 3.5 | Student login (class code + username + PIN) through an Edge Function; PIN reset by the teacher | ⬜ |
| 3.6 | Cloud storage + offline sync (local queue, versions, never silently overwriting data) | ⬜ |
| 3.7 | Version history & restore | ⬜ |
| 3.8 | Assignments: create from a template, due date, hand-in status, open student projects read-only, grade + comment | ⬜ |
| 3.9 | Teacher dashboard per class; CSV grade export | ⬜ |
| 3.9a | Auto-checked assignments (PRD D12) and teacher live view of class progress (PRD J2) | ⬜ |
| 3.9b | Backpack and version history synced to the cloud (PRD G4, D8) | ⬜ |
| 3.10 | Privacy policy, parental consent form, account & data deletion | ⬜ |
| 3.11 | Security audit (use the `security-audit` skill) before students use it | ⬜ |

**Exit criteria:** US-3, US-4, US-5 met; security audit with no open critical/high findings; trial with 1 real class for
2 weeks.

## Phase 4 — Other boards

| # | Work | Status |
| --- | --- | --- |
| 4.1 | **ESP32 spike**: `esptool-js` to install MicroPython; REPL over Web Serial | ⬜ |
| 4.2 | ESP32 Live (KSP firmware in MicroPython) + Upload (`main.py` via raw REPL) + GPIO, PWM/servo, ADC, touch, basic Wi-Fi blocks | ⬜ |
| 4.3 | **Arduino spike**: Firmata over Web Serial (Live); hex upload via STK500 from the browser | ⬜ |
| 4.4 | Arduino Uno/Nano Live (StandardFirmata) | ⬜ |
| 4.5 | Arduino C++ generator + **compile server** (`arduino-cli` in a container, queue, timeouts, no network access) | ⬜ |
| 4.6 | Arduino Upload: compile on the server → flash from the browser; `.hex` download fallback | ⬜ |
| 4.7 | (Optional) Raspberry Pi Pico/Pico W — reusing the MicroPython driver | ⬜ |
| 4.8 | Common sensor/module blocks: ultrasonic, servo, RGB LED (NeoPixel), DHT, I2C LCD, buzzer | ⬜ |
| 4.9 | (P2) IoT: Wi-Fi boards send data to a class dashboard through our own backend (PRD I1) — needs an ADR | ⬜ |

**Exit criteria:** every board passes the HARDWARE.md §6 test checklist; boards that haven't passed are hidden from
students (feature flag).

## Phase 5 — Robot kits & ML

| # | Work | Status |
| --- | --- | --- |
| 5.1 | The teacher picks 2–3 kits the class **owns** (PRD Q3); research their pinout & protocol | ⬜ |
| 5.2 | Kit extensions as a layer on top of the board drivers (motors, line sensor, ultrasonic, kit LEDs) | ⬜ |
| 5.3 | Image & sound model trainer in the browser (TensorFlow.js); the model is saved in the project | ⬜ |
| 5.4 | ML blocks: "camera label", "confidence", combinable with boards (e.g. a robot following gestures) | ⬜ |
| 5.0 | ADR: on-device ML library & model hosting (self-hosted models, no cloud inference) | ⬜ |
| 5.5 | Face, hand and body pose detection blocks (PRD F3) | ⬜ |
| 5.6 | Text & number model trainer (PRD F5) | ⬜ |
| 5.7 | Speech recognition blocks (PRD F7) | ⬜ |
| 5.8 | (P2) Object detection & text recognition (PRD F6) | ⬜ |

## Phase 6 — Content & class community

Teacher-made lesson modules, interactive tutorials, a lesson pack (10 stage + 10 micro:bit), class gallery, parent
links, Python text mode (PRD H2), pair programming (PRD J1), class cloud variables (PRD J3), more UI languages, AI
assistant (optional, PRD Q7).

---

## How to use this roadmap

1. Take the top unfinished item in the active phase. One item = one branch/PR (split it if > 3 working days).
2. **Spike** items are time-boxed; their result is notes + a decision (an ADR if it changes the architecture), not a
   finished feature.
3. Change the status in this table in the PR that finishes the item.
4. New items go into the PRD first (ID + priority), then get a place in a phase.
