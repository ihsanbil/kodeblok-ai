# EduBlock Architecture

> The **target** architecture plus the current state. Big decisions are recorded as ADRs in [`docs/adr/`](adr/).
> When the code differs from this document, fix one of them in the same PR.

## 1. Current state (December 2026)

After R0 of the board rebuild (ADR-0007, branch `rombak/hardware`):
- Vite + TypeScript (`strict`), entry point `src/main.ts`. Blockly 13.5.1 from npm. Assets are self-hosted; PWA
  (vite-plugin-pwa/Workbox).
- Modules per §3: `assets` (fonts), `blocks`, `codegen`, `runtime`, `hardware` (board profiles), `editor`, `project`,
  `content`, `storage`, `i18n`, `app`, `ui`. Module boundaries are checked by ESLint. The runtime doesn't know the
  UI: effects (block highlight, Console lines, errors) go through the `RuntimeHost` interface.
- One program per project, kept in the workspace and stored as Blockly JSON (format v3, or v4 with stored components, §7).
- Block code is compiled to an `AsyncFunction` that calls the `api` object (`src/runtime/engine.ts`); `print` writes to
  the Console in the board panel. The micro:bit simulator (`src/ui/simulator.ts`) is drawn but not yet driven by
  blocks (R1).
- UI language: English (default) or Indonesian (§11).
- Tests: Vitest (`tests/unit`) + @playwright/test (`tests/e2e`, against `vite preview`, desktop & phone), through
  `npm test` and GitHub Actions.

## 2. Target overview

```
┌──────────────────────────── Browser (Chrome/Edge) ─────────────────────────────┐
│  UI (app shell, editor, stage, board manager, teacher dashboard)               │
│      │                                                                          │
│  editor/ (Blockly, palette, generators)  runtime/ (scheduler, sprites, render) │
│      │              │                          │                                │
│      │        codegen: js | micropython | cpp  │ hardware api (Live mode)       │
│      │                                         ▼                                │
│  project/ (format v2, validation, migration) hardware/ core ── drivers ── transports
│      │                                         │ WebUSB / Web Serial / Web Bluetooth
│  storage/ (local IndexedDB + sync queue)       ▼                                │
└──────┼─────────────────────────────────── micro:bit · ESP32 · Arduino · kits ─┘
       │ HTTPS
┌──────▼───────────── Supabase ──────────────┐     ┌── Optional services ─────────┐
│ Auth · Postgres + RLS · Storage · Edge Fn  │     │ Arduino compile server       │
│ (student login, invites, grade export)     │     │ (arduino-cli, container)     │
└────────────────────────────────────────────┘     │ LLM proxy (Phase 6, optional)│
                                                   └──────────────────────────────┘
```

Principles:
1. **Local-first.** The editor, runtime and hardware run fully in the browser. The cloud is only for accounts, sync and
   classes.
2. **Hardware is separate from the editor.** A new board = a new driver + block extension, without changing the
   editor/runtime.
3. **One source of truth per block.** The block definition, a generator for each target, and the supported modes are
   written side by side.
4. **Boring technology.** TypeScript, Vite, Blockly, Supabase, Playwright. Adding technology needs an ADR.

## 3. Target folder structure

```
src/
  app/            # the open project: load, autosave, select target
  ui/             # panels, library, tabs, paint editor (paint.ts, paintcore.ts), round + menus (fab.ts), menus, tour, Run/Stop controls, theme, language switch
  editor/         # Blockly injection, theme, dynamic palette, workspace settings
  blocks/         # block definitions per category: definition + generator + mode metadata
    core/         # motion, looks, sound, control, sensing, operators, variables
    ext/          # pen, music, speech, text AI, virtual robot, shapes, score, physics
  runtime/        # compile(), script scheduler, makeApi, stage rendering, input
  codegen/        # target generators: js-runtime, micropython, arduino-cpp
  hardware/
    core/         # Transport, BoardDriver, HardwareExtension, registry, KSP client
    transports/   # webusb.ts, webserial.ts, webbluetooth.ts, mock.ts
    boards/       # microbit/, esp32/, arduino-uno/, pico/  (driver + firmware + blocks)
    kits/         # robot kit extensions on top of boards
  project/        # v2 schema, validation, migration, .kbk import/export
  storage/        # IndexedDB, sync queue, autosave
  cloud/          # Supabase client, repositories (projects, classes, assignments)
  content/        # missions, example projects, tour, lessons (JSON data)
  ai/             # rule-based text AI, ML trainer (Phase 5)
  i18n/           # t() and the Indonesian dictionary (id.ts)
  assets/         # SVG sprites, backdrops, synthesized sounds; library.ts = Kenney pictures (files in public/library)
firmware/         # board firmware sources (MicroPython main.py, Arduino sketches) + build scripts
supabase/         # migrations/*.sql, functions/*, RLS tests
tests/
  unit/           # Vitest
  e2e/            # Playwright
docs/
```

Module dependency rules (checked by lint): `blocks` → `runtime`/`codegen` interfaces only; `hardware/boards/*` must not
import `editor`/`app`; `runtime` doesn't know Supabase; `cloud` doesn't know Blockly; data modules (`project`,
`content`, `ai`, `storage`, `assets`, `i18n`) don't import `runtime`.

## 4. Execution model

### 4.1 Stage / Live mode (exists, being extended)
- Every script starts from a hat (event) block and is compiled into `AsyncFunction(api, V)`.
- Scheduler: the loop waits for a frame only when something visual changed (`dirty`); otherwise it runs fast up to a
  12 ms budget.
- Live-mode hardware blocks call `api.hw.<board>.<command>()`, which forwards to the active board driver.
- **Sensors are read from a cache.** The driver subscribes to sensor data and stores the last value. Reporter blocks
  read the cache (without waiting), so game loops don't stutter from USB/BLE latency.
- Board events (buttons, shake) trigger hat blocks like keyboard events.

### 4.2 Upload mode
- The same workspace is compiled by a target generator (`micropython` / `arduino-cpp`).
- Every block declares the targets it supports; the palette hides blocks the active target doesn't support, and
  compilation rejects unsupported blocks with a message per block.
- The result is shown in the Code panel, then handed to `driver.upload(program)`.

### 4.3 Block metadata (example)
```ts
defineBlock({
  type: 'mb_led_show',
  category: 'microbit',
  message: 'show image %1',
  args: [{ type: 'field_dropdown', name: 'IMG', options: IMAGES }],
  modes: { live: true, upload: true },
  gen: {
    js:         b => `await api.hw.microbit.ledShow(${q(b.IMG)});`,
    micropython: b => `display.show(Image.${b.IMG})`,
  },
});
```

## 5. Hardware layer

### 5.1 Core interfaces
```ts
interface Transport {                       // one physical connection
  kind: 'webusb' | 'webserial' | 'webbluetooth' | 'mock';
  open(): Promise<void>;
  close(): Promise<void>;
  write(data: Uint8Array): Promise<void>;
  onData(cb: (chunk: Uint8Array) => void): () => void;
  onDisconnect(cb: () => void): () => void;
}

interface BoardDriver {
  id: string;                               // 'microbit', 'esp32', 'arduino-uno'
  name: string;
  transports: Transport['kind'][];          // in order of preference
  capabilities: { live: boolean; upload: boolean; firmware: boolean };
  connect(opts?: { transport?: Transport['kind'] }): Promise<Connection>;
}

interface Connection {
  state: 'connecting' | 'ready' | 'needs-firmware' | 'disconnected' | 'error';
  info: { board: string; firmwareVersion?: string; hardwareVersion?: string };
  installFirmware(onProgress: (p: number) => void): Promise<void>;
  call(cmd: string, ...args: (string | number)[]): Promise<string>;   // Live mode
  subscribe(sensor: string, periodMs: number): void;
  on(event: string, cb: (...a: string[]) => void): () => void;
  upload(program: CompiledProgram, onProgress: (p: number) => void): Promise<void>;
  disconnect(): Promise<void>;
}
```
Kit extensions (`hardware/kits/*`) only add blocks and map them to board commands (pins, I2C) — they don't create their
own transport, unless the kit uses special firmware (discussed per kit in HARDWARE.md).

### 5.2 Live protocol: KSP (EduBlock Serial Protocol) — draft v1
Used by EduBlock's MicroPython-based firmware (micro:bit, ESP32, Pico). Arduino uses standard **Firmata**.

- ASCII text per line, ending with `\n`, 115200 baud (USB). Easy to read in a serial monitor while debugging.
- Request: `<id> <command> <arg>...` → reply `<id> ok [value]` or `<id> err <code> [message]`.
- Board events: `! <name> <arg>...` (e.g. `! btn A down`, `! gesture shake`).
- Subscription data: `~ <sensor> <value>...` (e.g. `~ accel -120 40 1010`).
- Handshake: `0 hello 1` → `0 ok kodeblok <board> <firmware-version> <hw-version>`. Protocol version mismatch → offer a
  firmware update.
- Arguments with spaces are quoted with `"` and escaped as `\"`.

Examples: `12 led.show HEART` · `13 pin.write 0 1` · `14 sub accel 50` · `15 sound.play GIGGLE`.
The full specification is written in `firmware/PROTOCOL.md` during Phase 1.

### 5.3 Upload
| Board | Language | How | Libraries |
| --- | --- | --- | --- |
| micro:bit | MicroPython | Build a universal `.hex` (MicroPython + `main.py`) → flash over WebUSB (DAPLink) or download | `@microbit/microbit-fs`, `@microbit/microbit-connection` |
| ESP32 / Pico | MicroPython | Write `main.py` through the raw REPL (Web Serial); MicroPython firmware installed once | `esptool-js` (install ESP32 firmware) |
| Arduino Uno/Nano | C++ | Compile on a server (`arduino-cli`) → flash STK500 over Web Serial or download `.hex` | Phase 4 spike |

### 5.4 Guided components model (ADR-0011; R4.4–R4.6 implemented in the simulator)

The owner accepted guided components and wiring on 2026-12-21. Roadmap R4.4 is implemented: physical pin metadata
in `src/hardware/pins.ts` (unique pad identity, aliases, roles, ADC, input-only, pulls, boot/strapping, shared
functions, voltage/current limits, power/ground pads and drawing anchors) is the shared source for palette pin
choices, extension pin argument roles, board drawings and code generation, and the board pin lists are derived
from it. Roadmap R4.5 is also implemented: explicit pin state in `src/hardware/pin-state.ts` and stored component
instances with wiring in project format v4 (§7.1), validated by `src/project/components.ts`. Roadmap R4.6 is
implemented on top of that: the MVP catalog and electrical validation in `src/components/catalog.ts` (10 components,
manual origin only), pure component status derivation in `src/components/state.ts`, and the Components/Komponen
panel in `src/ui/components.ts` — gallery, cards, pin picker, printable wiring checklist, delete with confirmation
and undo, block insertion — together with the simulator bench whose automatic labelled wires are drawn from the
registered pin anchors, visible next to the Console on desktop. The `mq2led` starter example (ESP8266, MQ2 on A0,
LED on D1) exercises the path end to end, and stored wiring uses format v4. There is still no board detection, no
ESP8266 upload, no board identity check, no I2C suggestion flow and no digital twin, and the components are not yet
tested on real hardware. Saved blocks keep pins that are no longer offered: loading widens the dropdown options first, so
Blockly cannot silently replace a student's pin.

A component is a stored device instance, separate from an extension:

```ts
interface ComponentInstance {
  id: string;
  type: string; // MVP catalog type id, for example 'mq2' or 'led'
  label: string;
  origin: 'manual' | 'detected' | 'suggested';
  terminals: { id: string; role: PinRole; physicalId: string; shared?: boolean }[];
  links?: Record<string, string>; // for example a lamp controlled by a relay
  settings: Record<string, string | number | boolean>;
  position?: { column: number; row: number };
}
```

Module boundaries (implemented rows keep the same limits; the device layer is still planned):

| Module | Responsibility |
| --- | --- |
| `src/hardware/pins.ts` + `src/hardware/boards.ts` (done, R4.4) | Physical pin metadata: unique pad identity, aliases, roles, ADC, input-only, pulls, boot/strapping, shared functions, voltage/current limits, power/ground pads and drawing anchors |
| `src/components/catalog.ts` (done, R4.6) | Static component definitions for the 10-component MVP catalog: terminals, allowed settings, electrical limits and validation, pin suggestions, detection method, variant uncertainty and text keys; data and pure functions only, no runtime, editor or UI imports |
| `src/project/components.ts` (done, R4.5) | Stored instance validation, pin-role checks, physical-pad conflicts, links and limits; used by project validation |
| `src/components/state.ts` (done, R4.6) | Pure derivation of component status from pin state and settings, without UI or runtime imports |
| `src/hardware/pin-state.ts` + `src/runtime/engine.ts` (done, R4.5) | Explicit pin state, simulator inputs and program outputs |
| `src/ui/components.ts` (done, R4.6) | Components/Komponen panel (gallery, component list and cards, pin picker, warnings, printable wiring checklist, delete confirmation with undo, block insertion) and the simulator bench: component drawings driven by component status, with automatic labelled wires drawn from registered pin anchors |
| device layer beside `src/ui/device.ts` (planned, R4.7–R4.9) | Board identity, user-requested I2C scans, versioned pin reports and stale/disconnected state |

Extensions remain data-only block categories under ADR-0009. A component definition may refer to an extension for
specialised blocks, and R6.1 maps existing extensions onto the same component cards. Component definitions and
instances never contain executable code.

Explicit pin state (`src/hardware/pin-state.ts`) replaced the single numeric pin value. One record per physical pad keeps program output and simulator input side by side:

```ts
interface PinState {
  label: string;
  physicalId: string;
  mode: 'unknown' | 'input' | 'output' | 'pwm' | 'servo' | 'tone' | 'analog-input';
  digital: 0 | 1 | null;
  pwmDuty: number | null; // 0 to 1
  pwmFrequencyHz: number | null;
  servoAngle: number | null;
  toneFrequencyHz: number | null;
  toneUntil: number | null;
  analogRaw: number | null;
  analogMax: number | null;
  analogVolts: number | null;
  pull: 'up' | 'down' | 'none' | null;
  source: 'simulator-input' | 'program' | 'device' | 'unknown';
  updatedAt: number | null;
  stale: boolean;
  conflict: boolean; // simulator input and program output are both present
  input: PinInputState | null; // student-set simulator input, retained under the output
  output: PinOutputState | null; // program or device output, retained under an active input
}
```

Digital write, PWM, servo, tone and analog input update different fields, so a servo angle of 90 is never a PWM
duty of 90. Aliases resolve to one physical state. While a simulator input is active it wins for reads and the
program output is retained underneath with `conflict` set; releasing the input restores the output. Analog reads
never fall back to a PWM or servo output value, and analog voltage comes from the pin's ADC profile. Start clears
program outputs and pulls while keeping student-set simulator inputs. Stop marks program outputs stale, so drawings
go dark instead of looking live. Changing to a board the stored wiring does not fit is refused with a message, so
autosave can never write a v4 project the next load would reject; components and blocks are never deleted silently.

Board identity, I2C suggestions and the digital twin come after the live protocol in R4.1–R4.2. I2C scan results are
suggestions labelled **Possible**, passive components stay **Chosen manually**, and stale pin reports are labelled as
last known data or disconnected.

## 6. Data & backend (Supabase, Phase 3)

### 6.1 Schema (sketch — final migrations in `supabase/migrations/`)
```sql
profiles      (id uuid pk = auth.users.id, role text check (role in ('teacher','student')),
               display_name text not null, username text, created_at timestamptz default now())
classes       (id uuid pk, teacher_id uuid fk profiles, name text not null,
               join_code text unique not null, archived_at timestamptz)
class_members (class_id fk, student_id fk profiles, primary key (class_id, student_id))
student_credentials (student_id pk fk, class_id fk, pin_hash text not null,
               failed_attempts int default 0, locked_until timestamptz)       -- not readable by clients
projects      (id uuid pk, owner_id fk profiles, title text not null, board text,
               revision int not null default 1, data_path text not null,     -- JSON in Storage
               thumbnail_path text, updated_at timestamptz, deleted_at timestamptz)
project_versions (id pk, project_id fk, revision int, data_path text, created_at)
assignments   (id pk, class_id fk, title text, instructions text, template_project_id fk,
               due_at timestamptz, created_at)
submissions   (id pk, assignment_id fk, student_id fk, project_id fk, submitted_at,
               score numeric, feedback text, graded_at, unique (assignment_id, student_id))
```
Indexes on every foreign key used in filters (`projects.owner_id`, `class_members.student_id`,
`submissions.assignment_id`).

### 6.2 Access rules (RLS) — summary
- Students: only read/change their own projects; read classes & assignments of classes they belong to; create/change
  their own submission before it is graded.
- Teachers: read student projects **only** through submissions/their classes; manage their own classes, assignments
  and grades.
- `student_credentials` has no client policy (only Edge Functions with the service role).
- Every policy has an automated test (`supabase/tests`).

### 6.3 Student login without email
1. A teacher creates a student → an Edge Function creates an Auth user with a synthetic email
   `<uuid>@student.invalid` and a strong random password that is **not stored**, plus a `pin_hash` (argon2/bcrypt).
2. The student enters class code + username + PIN → the `student-login` Edge Function checks the PIN, limits attempts
   (15-minute lock after 5 failures), then creates a session for that user and returns the token.
3. The details of session creation are verified in the Phase 3 spike and must get a security review.

### 6.4 Sync
- The main working copy is local IndexedDB. Save locally ≤ 2 s after a change; upload queue while online.
- Uploads use **optimistic concurrency**: `update ... where revision = :expected`. On failure → save as a copy
  "(conflict dd/mm hh:mm)" and tell the user. **Never silently overwrite.**
- Every Nth upload or every 10 minutes creates a `project_versions` row.

## 7. Project formats v3 and v4

> The product was renamed from KodeBlok to **EduBlock** (owner, 2026-12-10). Stored identifiers keep the old name:
> `app: "kodeblok"`, the `.kbk` extension, the `application/x-kodeblok` MIME type, `kb3-*` localStorage keys and the
> firmware handshake word.

Decided in [ADR-0007](adr/0007-board-first.md) (`src/project/format.ts`). The shape stored in `localStorage`
(`kb3-project`) and inside `.kbk`:

```jsonc
{
  "schemaVersion": 3,
  "app": "kodeblok",
  "name": "My project",
  "board": "microbit",            // a board ID from src/hardware/boards.ts; unknown IDs become "microbit"
  "pristine": false,              // true = an unchanged example (missions don't count)
  "extensions": [],               // board extensions (modules, kits) in later phases
  "blocks": { /* Blockly JSON: blocks + variables */ }
}
```
- `blocks` = Blockly JSON serialization; only `blocks` and `variables` are kept, with a size limit.
- One validation entry point: `readProject()` → `cleanProject()` (board and extension catalogs, name length, size).
- Projects from the old stage-and-sprites EduBlock (format v1 with sprites, format v2, anything with `targets`) are
  not converted. In `localStorage` the original is kept once in `kb3-project-scratch-backup` before anything is
  saved (`holdSaves`), and File → Download old project saves it as JSON. A Scratch `.sb3` gets its own message.
- Projects with a newer `schemaVersion` are rejected with a "reload to update" message and are copied to
  `kb3-project-unreadable`, never overwritten. Autosave stays held until the student explicitly starts a
  new project; the kept copy can be downloaded from the notice or the File menu and stays until the
  student deletes it there. The same hold applies when unknown blocks are left out on load: the student
  is told how many, and the smaller program is only saved after they confirm (Undo stays available).
- Replacing the project or changing its board disconnects the physical board first, with a note, so a
  program is never sent to the previous project's board. Board operations (Connect, Run, Stop, Save,
  Install) share one busy lock. A service-worker update never reloads the page while a board operation
  is in flight or the project is not safely saved; it waits and tells the student.
- Custom extension manifests are per project: reading a project first forgets every non-built-in
  manifest an earlier project loaded, so extensions never leak between projects in one session.
- A `.kbk` file = a ZIP (`fflate`) containing `project.json` only. A `.kbk` with `assets/` or `edublock/` entries is
  an old project and is refused with a clear message. Limits: file ≤ 20 MB, each entry ≤ 10 MB.
- New optional fields don't bump `schemaVersion`; incompatible changes bump it, with a migration and tests.
- Mission progress is stored in `kb4-missions` as a list of mission IDs (the old missions were for the stage); the
  first 8 micro:bit missions' IDs move to the mission that teaches the same thing. The started mission's ID is in
  `kb4-mission-active`.
- Missions live in `content/missions/<category>.json` (one category per file, validated by `parseMissionPack`):
  `boards`, `levels`, and missions with `icon` (5×5), `title`/`goal`/`test` (`{en, id}`), `steps` (text with
  `[block_type]` chips and a `check` list), optional `ref` (curriculum code), `adapted` and `boards`. Checks are
  `usesBlock`, `anyBlock`, `part` (a component in the project) and `stat` (`printed`, `shown`, `tones`, `events`,
  `pinOut`, `sensed`, `sent`, counted by the runtime). Mission texts carry both languages instead of `id.ts`.

### 7.1 Project format v4 (ADR-0011, implemented in R4.5)

Stored wiring uses format **v4** because an optional v3 field could be ignored by an older app and then lost
silently on the next save. A project with no components still saves as v3, so older apps keep opening it; as soon
as components are stored, serialization writes v4. The shape adds `components` inside `project.json`, not as a
separate `.kbk` entry:

```jsonc
{
  "schemaVersion": 4,
  "app": "kodeblok",
  "name": "MQ2 alarm",
  "board": "esp8266",
  "pristine": false,
  "extensions": [],
  "components": [
    {
      "id": "mq2-1",
      "type": "mq2",
      "label": "MQ2",
      "origin": "manual",
      "terminals": [
        { "id": "ao", "role": "analog-in", "physicalId": "A0" },
        { "id": "vcc", "role": "power", "physicalId": "VIN-1" },
        { "id": "gnd", "role": "ground", "physicalId": "GND-1" }
      ],
      "settings": { "threshold": 600, "doActiveLevel": "low" },
      "position": { "column": 1, "row": 0 }
    }
  ],
  "blocks": { /* Blockly JSON: blocks + variables */ }
}
```

Migration and validation rules (`src/project/format.ts`, `src/project/components.ts`):

- The app reads v3 with `components: []` in memory and saves v3 again while the list stays empty. A v3 file that
  carries components is refused; wiring requires v4.
- Older apps reject v4 with the existing newer-format message instead of dropping wiring. Versions above 4 are
  refused here the same way.
- Autosave, `.kbk` export/import, examples and undo carry components consistently.
- At most 12 components; IDs are unique; labels are length-limited plain text; types must be MVP catalog ids;
  terminals name a real pad by `physicalId` on the project board and the pad's role must fit; signal pads are
  unique unless both terminals explicitly share an I2C bus; power and ground pads may be shared; settings hold
  only short scalar values under safe keys; positions stay in a small grid; links must exist and cannot cycle.
  Unknown or dangerous fields are refused, and component data never contains executable code.
- Damaged or conflicting wiring refuses the whole project with a clear message. Wiring is never opened partially
  and then lost on the next save.

## 8. Security & privacy

- No secrets in the client. The Supabase `anon` key may be public **only** because RLS is on for every table.
- Projects are untrusted input: schema validation, size limits, project text never goes into `innerHTML` without
  escaping, code is only generated by the generator (never from project text).
- Strict Content Security Policy (no `unsafe-inline` for scripts; `unsafe-eval` is needed by the runtime — a
  replacement is to be evaluated).
- Arduino compile server: a container with no outbound network, CPU/time/size limits, code only from the generator +
  validation.
- Minimal student data (display name + username). Logs without personal data. Deleting an account deletes its projects
  & submissions.

## 9. Environments & releases

| Environment | Frontend | Backend |
| --- | --- | --- |
| Local | `npm run dev` | Local Supabase (`supabase start`) |
| Staging | Preview per branch | Supabase project `kodeblok-dev` |
| Production | From `main` | Supabase project `kodeblok-prod` |

Database migrations only through reviewed files in `supabase/migrations/`; no manual schema changes in production.

## 10. Testing strategy

| Layer | Tool | Required for |
| --- | --- | --- |
| Unit | Vitest | runtime, codegen (snapshots of generated code + Python syntax check), project validation/migration, KSP parser, i18n coverage |
| Driver | Vitest + `MockTransport` | connect/firmware/disconnect/upload flows per board |
| E2E | Playwright (offline) | main user flows, example projects, language switch, regressions |
| RLS | Supabase SQL tests | every table & role |
| Real hardware | Manual checklist (HARDWARE.md §6) | every release that touches drivers/firmware |

## 11. Languages (i18n)

- `src/i18n/index.ts` exports `t(text, vars?)`. The argument is the **English** source text; `{name}` placeholders are
  filled from `vars`. `src/i18n/id.ts` maps English text → Indonesian.
- The language is read once at start-up from `localStorage` (`kb3-lang`, default `en`). Blockly fixes block labels when
  blocks are registered, so switching language saves the project and reloads the page.
- What gets translated: block messages and dropdown labels (`blocks/register.ts`, `blocks/catalog.ts`), palette
  category names (`editor/toolbox.ts`), static page text (`index.html`, via `ui/lang.ts` `translatePage()`), UI
  messages, missions, tour, example projects and asset display names.
- What never gets translated: stored values (dropdown values, IDs, message names), and the user's own data (sprite,
  upload and project names).
- `tests/unit/i18n.test.ts` fails when a `t('…')` text, catalog label, mission, tour step or page text has no
  Indonesian translation, or when placeholders don't match.
