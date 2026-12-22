# PRD — EduBlock

> Product Requirements Document. A living document: update it whenever a product decision is made.
> Status: **Draft v0.4** · Product owner: coding teacher (repo owner) · Last changed: 2026-12-19
>
> **Change 2026-12-19 (owner):** EduBlock now focuses on boards (micro:bit, ESP32, other boards, IoT). The stage,
> sprites and every Scratch feature were removed, including the AI Text extension ([ADR-0007](adr/0007-board-first.md)).
> Requirements in §7 A (stage runtime), F (AI text), G (paint, sound, camera) and the `.sb3` items no longer apply;
> B, C, E and I are now the core of the product, in the order of the [ROADMAP](ROADMAP.md) (R0–R6). The rest of
> this document is kept until it is rewritten section by section.

Related documents: [ROADMAP](ROADMAP.md) · [COMPETITIVE](COMPETITIVE.md) · [ARCHITECTURE](ARCHITECTURE.md) · [HARDWARE](HARDWARE.md) · [ADR](adr/) · [AGENTS.md](../AGENTS.md)

---

## 1. Summary

EduBlock is a web-based block coding studio for kids' and teens' coding classes, starting in Indonesia.
Teachers and students can make animations, games, interactive stories and **hardware** projects
(micro:bit, then ESP32, Arduino and robot kits) from one website, in English or Bahasa Indonesia.
The website will also have teacher and student accounts, classes, assignments and cloud storage.

Current state: the block editor + stage + core blocks (on par with Scratch) + extensions run as a static app
(Blockly 13, no backend, no hardware), in English (default) and Indonesian. See the README.

## 2. Background & problem

Teachers use several tools at once, and each has gaps:

| Tool | Strengths | Problems in class |
| --- | --- | --- |
| Scratch | Familiar, large community | Limited hardware (micro:bit only in live mode, needs Scratch Link on some OSes); no class management that fits courses |
| PictoBlox | Many boards & AI/ML | Desktop app must be installed; key features are paid; can't be adapted to the teacher's curriculum |
| MakeCode (micro:bit) | Excellent micro:bit upload | No stage/sprites; looks different from Scratch, so students must relearn |

Main problems to solve:
1. Teachers don't have **one place** for materials, student projects and hardware.
2. Teachers can't easily **see and grade student work** (projects are scattered over student laptops).
3. Students have to **switch tools** when the hardware lessons start.
4. Installing desktop apps in school labs is often not allowed or slow.

## 3. Vision

> "Open the browser, log in with a class code, plug in a micro:bit, start coding — in your own language."

## 4. Goals & non-goals

**Goals**
- G1. Students can make stage (sprite) projects and hardware projects in the same editor.
- G2. micro:bit V1/V2 work in **Live mode** and **Upload mode** without installing an app (Chrome/Edge).
- G3. Teachers can create classes, hand out assignments, see student projects and give grades/feedback.
- G4. The hardware architecture is ready for new boards and robot kits without rebuilding the editor.
- G5. Still usable when the classroom internet is slow or down (offline editor, sync when online).
- G6. **More complete than Scratch and PictoBlox** (owner goal, 2026-12-10): everything students use daily in those
  tools, plus classroom management, on-device AI, a debugger and a path to text code. See [COMPETITIVE](COMPETITIVE.md).

**Non-goals (for now)**
- N1. Becoming a public community like scratch.mit.edu (open sharing to the internet, public comments).
- N2. Full compatibility with Scratch `.sb3` files (partial import is A7).
- N3. iPad/iPhone support for hardware connections (Safari doesn't support WebUSB/Web Bluetooth/Web Serial).
- N4. Multi-school with billing (a public platform). The data model is prepared; the feature is not built.
- N5. Copying the look, names or assets of Scratch/PictoBlox. The product must have its own identity.

## 5. Users

| Persona | Description | Main needs |
| --- | --- | --- |
| **Teacher** (owner, also admin) | Teaches several classes/courses, manages physical boards | Create classes & student accounts fast, share assignments/templates, see & grade projects, ready-made lessons |
| **Primary student** (8–12 y) | New to coding, still reads slowly | Log in without email, big clear blocks, step-by-step guidance, quick visible results |
| **Secondary student** (12–17 y) | Already knows basic Scratch | Hardware, complex games, seeing the real Python code, challenges |
| **Parent** (passive) | Wants to see the child's work | View-only link to the child's project (P2) |

Classroom environment (from the teacher): **Windows laptops/PCs, Chromebooks, Android tablets**; Chrome/Edge;
classroom internet is not always stable; one board is shared by several students in turn.

## 6. Product principles

1. **Kids first.** Every screen must be understandable by a primary student without the teacher reading it aloud.
2. **Never lose work.** Autosave locally + to the cloud; conflicts must never delete data.
3. **Hardware should feel magical, not scary.** One "Connect" button, error messages that explain the next step.
4. **Children's privacy.** As little data as possible, no ads/trackers, in line with Indonesia's PDP Law No. 27/2022.
5. **Step by step.** Ship small finished features, not many half-built ones.

## 7. Feature scope

Priority: **P0** = required for the related phase's release, **P1** = important, **P2** = later.
The Phase column refers to the [ROADMAP](ROADMAP.md).

### A. Editor & stage runtime (exists, being improved)
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| A1 | Block editor, 480×360 stage, sprites, costumes, backdrops, sounds, extensions (exists) | P0 | ✅ |
| A2 | Code split into TypeScript modules + Vite build, without changing behavior | P0 | ✅ 0 |
| A3 | Versioned project format v2 + automatic migration from the old format | P0 | ✅ 0 |
| A4 | PWA: the editor opens offline after the first visit | P1 | ✅ 0 |
| A5 | "My Blocks" (custom blocks made with "Make a Block": name, number/text and yes/no inputs, labels, "Run without screen refresh"; edit later) and sprite clones | P1 | ✅ 0B |
| A6 | Costume paint editor — replaced by G1 | – | – |
| A7 | Partial import of Scratch `.sb3` projects (sprites, costumes, sounds; supported blocks only) | P1 | 0C |
| A8 | Two UI languages: English (default) and Bahasa Indonesia, switchable in the app | P0 | ✅ 0B |

### B. Hardware — general
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| B1 | **Board Manager**: choose a board, Connect/Disconnect button, clear connection status | P0 | 1 |
| B2 | Hardware block categories appear automatically for the chosen board | P0 | 1 |
| B3 | **Live mode**: the program runs in the browser, the board acts as sensor/actuator and can interact with sprites | P0 | 1 |
| B4 | **Upload mode**: the program is translated to board code and flashed; the board runs without a computer | P0 | 2 |
| B5 | A **Code** panel shows the translated Python/C++ code (read-only; text editing P2) | P1 | 2 |
| B6 | On-screen board simulator (try without a physical board) | P1 | 2 |
| B7 | Connection troubleshooting guide (data cable vs charging cable, drivers, browser permissions) | P0 | 1 |
| B8 | Automatic firmware install when the board doesn't have EduBlock firmware yet | P0 | 1 |
| B9 | **Pin capability metadata and explicit pin state** (implemented R4.4–R4.5, ADR-0011): every physical pin declares aliases, roles, ADC, input-only, pull-up/pull-down, boot/strapping, shared functions, voltage/current limits, power/ground identity and a drawing anchor; runtime state separates digital, PWM, servo, tone, analog, source, stale and unknown | P0 | R4.4–R4.5 |
| B10 | **Guided components in the simulator** (implemented R4.6, ADR-0011): a Components/Komponen panel with gallery and cards for a curated catalog of at most 12 instances per project — LED, relay, low-voltage lamp, active buzzer, passive buzzer, button, potentiometer, LDR, MQ2 and PIR — every instance with manual origin; EduBlock suggests pins in a pin picker, explains conflicts, draws labelled wires automatically, inserts existing pin blocks from component cards, and deletes only after confirmation with undo; no free-form circuit editor and no mains lamp in the children's catalog; no board detection and no ESP8266 upload | P0 | R4.6 |
| B11 | **Simulator bench and wiring checklist** (implemented R4.6): component drawings on a wired, labelled bench stay visible with the Console on desktop and work without dragging on a phone; teachers can open or print a checklist with terminals, pins, supply and signal limits, resistor/driver needs and warnings | P0 | R4.6 |
| B12 | **Electrical validation** (implemented R4.6 in the simulator): catalog data drives hard blocks and strong warnings for voltage, current, boot/strapping pins, input-only pins, shared pins, relay drivers, LED resistors, MQ2 output limits and unknown variants; a warning never becomes a claim that a physical circuit is safe, and the components are not yet tested on real hardware | P0 | R4.6 |
| B13 | **Existing extensions as components** (planned): servo, NeoPixel, ultrasonic, DHT, LCD, OLED, robot motors and kits map onto the same component cards while extensions remain data-only block categories (ADR-0009); old projects keep opening | P1 | R6.1 |
| B14 | **Honest device identification and digital twin** (planned): board identity is checked after connecting, I2C scan results are user-confirmed suggestions labelled Detected, Possible or Chosen manually, passive components are never claimed as detected, and component drawings follow versioned pin reports with stale/disconnected states | P1 | R4.7–R4.9, after R4.1–R4.2 |

### C. Boards & robot kits (step by step — see [HARDWARE](HARDWARE.md))
| ID | Board / kit | Live | Upload | Prio | Phase |
| --- | --- | --- | --- | --- | --- |
| C1 | micro:bit V2 & V1 (USB) | ✅ | ✅ MicroPython | P0 | 1–2 |
| C2 | micro:bit over Bluetooth (for Android tablets) | ✅ | – | P1 | 2 |
| C3 | ESP32 (common DevKit) | ✅ | ✅ MicroPython | P1 | 4 |
| C4 | Arduino Uno / Nano | ✅ Firmata | ✅ C++ (needs a compile server) | P1 | 4 |
| C5 | Raspberry Pi Pico / Pico W | ✅ | ✅ MicroPython | P2 | 4 |
| C6 | micro:bit-based robot kits (first 2 kits chosen by the teacher) | ✅ | ✅ | P1 | 5 |
| C7 | ESP32/Arduino-based robot kits (chosen by the teacher) | ✅ | ✅ | P2 | 5 |

### D. Accounts, classes and assignments
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| D1 | Teacher sign-up/login (email + password or Google) | P0 | 3 |
| D2 | Teacher creates a class; the system creates a **class code** | P0 | 3 |
| D3 | Teacher creates student accounts in bulk (name → username + PIN/picture password), prints login cards | P0 | 3 |
| D4 | Students log in with class code + username + PIN, **without email** | P0 | 3 |
| D5 | Projects are stored in the cloud, sync automatically, and can still be edited offline | P0 | 3 |
| D6 | Teacher creates **assignments** from project templates, with a due date | P0 | 3 |
| D7 | Students hand in assignments; the teacher opens student projects (read-only), gives grades & comments | P0 | 3 |
| D8 | Project version history (restore an earlier version) | P1 | 3 |
| D9 | Class gallery (only class members can see it) | P1 | 6 |
| D10 | View-only link for parents | P2 | 6 |
| D11 | Export grades to CSV/Excel | P1 | 3 |
| D12 | Auto-checked assignments: the teacher adds checks (like missions) and students see which pass before handing in | P1 | 3 |

### E. Curriculum & missions
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| E1 | Built-in missions (exist) moved to data, not code | P1 | ✅ 0 |
| E1b | Staged missions per category, never mixed (micro:bit, ESP32, Arduino Uno, IoT), each in the curriculum's levels (Starter → Expert): goal, steps with block chips, how to check it in the simulator; a coach card ticks steps off live and only the started mission earns its star (owner 2026-12-22, from the teachers' curriculum sheet) | P1 | ✅ |
| E2 | Teachers build **lesson modules**: steps with text, images and a starter project | P1 | 6 |
| E3 | Interactive tutorials inside the editor (highlight blocks, automatic check per step) | P1 | 6 |
| E4 | Ready-made lesson pack: 10 stage lessons + 10 micro:bit lessons | P1 | 6 |

### F. AI & ML
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| F1 | Rule-based AI Text (exists, honestly labeled; understands English and Indonesian) | P0 | ✅ |
| F2 | **Image/sound model trainer** in the browser (camera/microphone, data never leaves the device) | P1 | 5 |
| F3 | Pose/face recognition blocks in the browser | P2 | 5 |
| F4 | LLM-based AI assistant for students, through a server with safety filters & quotas; teachers can turn it off | P2 | 6 |
| F5 | Train **text and number** models in the browser (e.g. sort sentences, predict from numbers) | P1 | 5 |
| F6 | Object detection and text recognition (OCR) from the camera, on the device | P2 | 5 |
| F7 | Speech recognition blocks (on the device where the browser allows; clear message when it doesn't) | P1 | 5 |

All AI/ML runs on the device: camera, microphone and training data never leave the computer (needs an ADR for the model
library and model hosting before F2–F7 start).

### G. Creative tools
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| G1 | Costume & backdrop **paint editor** (vector shapes + bitmap brush, fill, text, eraser, undo) | P0 | 0C |
| G2 | **Sound recorder & editor**: record from the microphone, trim, fade, louder/softer, faster/slower | P1 | 0C |
| G3 | Camera on the stage + video motion sensing blocks | P1 | 0C |
| G4 | **Backpack**: keep scripts, sprites and costumes to reuse in other projects (local first, cloud in Phase 3) | P1 | 0C |
| G5 | **Share my game**: export a project as one standalone, offline web page (no editor, no data collection) | P1 | 0C |
| G6 | Monitors like a dashboard: normal, large and slider modes; list monitors with scrolling | P1 | 0C |
| G7 | Bigger asset library (our own art): 100+ sprites, 30+ backdrops, 50+ sounds, sorted by theme | P1 | 0C |

### H. Growing into text code
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| H1 | Code view next to the blocks: the same program in JavaScript (stage) or Python (boards), highlighted as it runs | P1 | 0D |
| H2 | **Python mode**: write Python text that drives the same stage & boards (sandboxed in the browser) | P2 | 6 |
| H3 | **Debugger**: pause, step one block at a time, breakpoints, slow motion, watch variables | P1 | 0D |

### I. IoT
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| I1 | Wi-Fi boards (ESP32, Pico W) send sensor data to a class dashboard and receive commands — through our own backend, no third-party IoT services | P2 | 4 |

### J. Collaboration
| ID | Requirement | Prio | Phase |
| --- | --- | --- | --- |
| J1 | Pair programming: two students in the same class edit one project at the same time | P2 | 6 |
| J2 | Teacher live view: see each student's progress (missions/checks passed, last activity) during a lesson | P1 | 3 |
| J3 | Class cloud variables: a variable shared live by everyone in the same class (e.g. a class high score) | P2 | 6 |

## 8. Main user stories & acceptance criteria

**US-1 (micro:bit Live).** As a student, I press "Connect micro:bit", choose the board in the browser dialog, and
then the "when button A pressed" block moves a sprite.
- From board plugged in to sprite moving ≤ 30 seconds, including the first firmware install.
- If the board has no firmware yet, the app offers to install it with a progress bar.
- If the cable is unplugged, the status changes to "Disconnected" within ≤ 2 seconds and the program doesn't crash.
- Works in Chrome & Edge (Windows, ChromeOS). In unsupported browsers, an explanation and a suggestion appear.

**US-2 (micro:bit Upload).** As a student, I build a micro:bit program and press "Upload"; after unplugging the cable
and giving the board a battery, the program keeps running.
- The Code panel shows the equivalent MicroPython.
- If WebUSB isn't available, there is a "Download .hex" button + instructions to drag it to the MICROBIT drive.
- Blocks not supported in Upload mode (e.g. sprite blocks) are marked and block the upload with a clear message.

**US-3 (class).** As a teacher, I create the class "Saturday Robotics", type 20 student names, then print login cards.
- Done in ≤ 3 minutes. Cards show the class code, username, PIN and a QR code.
- Students don't need an email. The teacher can reset a PIN.

**US-4 (assignment).** As a teacher, I hand out an assignment from a template project; I see who has handed it in,
open their project, run it, then give a grade and a comment.
- The student's project opens read-only (the teacher's changes don't overwrite the student's).
- The student sees the grade & comment on their project.

**US-5 (offline).** As a student, I can keep working when the Wi-Fi drops; when it reconnects, my work syncs without
losing data.

**US-6 (language).** As a student or teacher, I press the language button and the whole app (menus, blocks, missions,
messages) switches between English and Bahasa Indonesia without losing my project.

**US-7 (guided components, implemented R4.6 in the simulator).** As a student, I open an ESP8266 simulator project
(the `mq2led` starter) with an MQ2 chosen manually on A0 and an LED on D1, move the MQ2 control, and see the program
decide when the LED lights.
- The MQ2, LED, labelled wires, Console values and LED state are visible together on desktop; the same task works on a
  phone without dragging wires.
- The MQ2 card is labelled **Chosen manually**, shows the raw analog value rather than ppm, and warns that a typical
  5 V MQ2 module output must be checked against the ESP8266 A0 limit before a real circuit is powered.
- Moving the MQ2 control does not light the LED by itself; the LED changes only because the student's program reads the
  value and crosses the threshold in the blocks.
- A pin conflict is explained in child-friendly words and can be fixed by choosing a free pin or swapping pins;
  deleting a component asks first, can be undone, and does not silently delete blocks.
- Saving, reloading, exporting and importing the project keeps the components and wiring (project format v4). This
  story is implemented in the simulator only: it is not a claim that EduBlock can upload to or detect devices on a
  real ESP8266, and the components are not yet tested on real hardware.

## 9. Non-functional requirements

| Area | Requirement |
| --- | --- |
| Browsers | Latest Chrome & Edge on Windows/ChromeOS/Android: every feature. Firefox/Safari: the editor works, hardware doesn't (with an explanation). |
| Performance | Editor ready in ≤ 3 s on a school laptop (4 GB RAM) on the second visit; stage at 60 fps for ≤ 12 sprites. |
| Offline | Editor & local projects work without internet (PWA). No third-party CDNs. |
| Reliability | Autosave ≤ 2 s after a change; no data loss when the tab closes or the connection drops. |
| Security | All account-based data is protected by Row Level Security; every loaded project is validated; no secrets in client code. |
| Privacy | Student accounts without email; only a display name + username. No ads/third-party analytics. Parent/guardian consent for minors per PDP Law No. 27/2022. Teachers can delete student accounts & data. |
| Accessibility | WCAG AA contrast, keyboard navigation for the main UI, touch targets ≥ 40 px. |
| Language | English (default) and Bahasa Indonesia, switchable in the app. Every UI text has both; tests fail when a translation is missing. |
| Cost | Early phases fit in Supabase's free/low tier + free static hosting. |
| Quality | Every feature has automated tests; hardware drivers are tested with a mock transport + a manual checklist on real boards. |

## 10. Success metrics

| Metric | Target 3 months after Phase 3 |
| --- | --- |
| Weekly active students in the teacher's classes | ≥ 80% of enrolled students |
| Average time "plug in micro:bit → program runs" | ≤ 30 seconds |
| Class sessions without a technical problem that stops the lesson | ≥ 90% |
| Reported lost projects | 0 |
| Teacher time to grade one assignment | ≤ 1 minute per student |

## 11. Risks & mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| "More than Scratch and PictoBlox" + many boards: scope is too big | Nothing gets finished | Strict phases: micro:bit until mature first; new boards only after the phase's exit criteria are met |
| JS libraries for Arduino are unmaintained (last update 2022) | Arduino upload fails/is fragile | Technical spike before Phase 4; fallback: compile server + file download |
| USB driver differences on old Windows | Board not detected | Driver guide, testing on real school laptops |
| Android tablets don't support USB well | Tablet students can't use hardware | Prioritize Bluetooth for micro:bit (C2) |
| Children's data leaks | Legal & trust | RLS, a security audit per phase, minimal data |
| Forking/copying Scratch code (AGPL-3.0) | The whole site must be AGPL open source | Own engine on top of Blockly (ADR-0001); never copy Scratch code/assets |
| Trademarks (Scratch, PictoBlox, micro:bit, kit names) | Legal warnings | Use names only to state compatibility; follow the micro:bit brand guidelines |
| Depending on a single developer | The project stops | Documentation (this document, AGENTS.md, ADRs), automated tests, modular code |
| Translations drift apart | Indonesian students see English or wrong text | One dictionary keyed by the English text; a test fails when a translation is missing |

## 12. Open decisions (need the product owner's answer)

| # | Question | Impact | Proposal |
| --- | --- | --- | --- |
| Q1 | Final product name & domain (keep "EduBlock AI"?) | Branding, domain, email | Check domain & trademark availability before Phase 3 |
| Q2 | License for EduBlock's code (closed / MIT / AGPL) | Who may reuse it | Closed until there is a community plan |
| Q3 | Which robot kits does the teacher **own** now? | Order of Phase 5 | Start with the kits already in class |
| Q4 | Student login: number PIN or picture password? | Primary-student UX | 4–6 digit PIN + picture option for young classes |
| Q5 | How long is student data kept after a course ends? | Privacy | 12 months, then deleted, with a warning to the teacher |
| Q6 | Monthly hosting/backend budget | Plan choice | ≤ IDR 500k/month until ≥ 200 active students |
| Q7 | Is an LLM-based AI assistant needed? (cost per use + content risk) | Phase 6 | Optional, off by default |

## 13. Glossary

- **Live mode**: the browser runs the program; the board stays connected (USB/Bluetooth) as sensor & actuator.
- **Upload mode**: the program is translated into the board's language (MicroPython/C++) and flashed to the board;
  the board runs on its own.
- **EduBlock firmware**: a small program on the board that receives commands from the browser in Live mode.
- **Board driver**: a code module that knows how to connect to, install firmware on and upload programs to one board
  type.
- **Transport**: the physical communication path (WebUSB, Web Serial, Web Bluetooth).
- **RLS**: Row Level Security in Postgres; rules for who may read/change rows of data.
