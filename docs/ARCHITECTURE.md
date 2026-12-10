# EduBlock Architecture

> The **target** architecture plus the current state. Big decisions are recorded as ADRs in [`docs/adr/`](adr/).
> When the code differs from this document, fix one of them in the same PR.

## 1. Current state (December 2026)

After Phase 0 and 0B.1:
- Vite + TypeScript (`strict`), entry point `src/main.ts`. Blockly 13.5.1 + `@blockly/field-colour` from npm. Assets
  are self-hosted; PWA (vite-plugin-pwa/Workbox).
- All code is strict TypeScript, split per §3: `assets`, `blocks`, `codegen`, `runtime`, `editor`, `project`,
  `content`, `ai`, `storage`, `i18n`, `app`, `ui`. Module boundaries are checked by ESLint. The runtime doesn't know the
  UI: effects outside the stage (block highlight, answer box, LEDs, status) go through the `RuntimeHost` interface.
- In memory, each target's block code is still XML; in storage/files it is Blockly JSON (format v2, §7). Conversion is
  done by `src/project/blockly-codec.ts`.
- Block code is compiled to an `AsyncFunction` that calls an `api` object per sprite (see `makeApi`).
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

## 7. Project format v2

> The product was renamed from KodeBlok to **EduBlock** (owner, 2026-12-10). Stored identifiers keep the old name so
> existing files and saved work still open: `app: "kodeblok"`, the `.kbk` extension, the `application/x-kodeblok` MIME
> type, `kb3-*` localStorage keys and the firmware handshake word.

Implemented in Phase 0 (`src/project/format.ts`). The shape stored in `localStorage` (`kb3-project`) and inside `.kbk`:

```jsonc
{
  "schemaVersion": 2,
  "app": "kodeblok",
  "name": "My project",
  "extensions": ["pn", "sc"],
  "pristine": false,              // true = an unchanged example (missions don't count)
  "current": 0,                   // the open target; -1 = stage
  "stage": { "backdrop": "putih", "backdrops": ["putih"], "sounds": [], "blocks": { /* Blockly JSON */ } },
  "sprites": [ { "name": "Blip", "costumes": ["blip"], "sounds": [], "home": { "x": 0, "y": 0, "dir": 90, "size": 100, "show": true, "costume": "blip" }, "blocks": null } ],
  "assets": { "u1a2b": { "name": "photo", "type": "image/png", "data": "data:image/png;base64,..." } }
}
```
- `blocks` = Blockly JSON serialization (all variables included, even ones not yet used by a block). If conversion
  fails, the code is stored as-is as `{ "legacyXml": "..." }` so no work is lost.
- `assets` holds the pictures a user painted or uploaded (`u…` IDs, PNG). They can be costumes (in a sprite's
  `costumes`) or backdrops (in `stage.backdrops`; drawn stretched to 480×360). Only pictures used by a sprite or the
  stage are saved. Painting on a built-in picture, or one another target uses, makes a new `u…` copy first.
- Asset/backdrop/sound IDs (e.g. `putih`) are stored IDs: they stay the same in every UI language; only their display
  names are translated.
- Format v1 (no `schemaVersion`, XML code) is read and migrated automatically; the original v1 copy in `localStorage`
  is kept once in `kb3-project-v1-backup`. Projects with a newer `schemaVersion` are rejected with a "reload to update"
  message and are not overwritten (copied to `kb3-project-unreadable`).
- One validation entry point: `readProject()` → v2 converted to the internal shape → `cleanDef()` (asset IDs, PNG data
  URIs, backdrop/sound/extension catalogs, number & size limits, unique names).
- A `.kbk` file = a ZIP (`fflate`) containing `project.json` (as above, but assets are `"file": "assets/<id>.png"`) +
  `assets/<id>.png`. Limits: file ≤ 20 MB, each entry ≤ 10 MB, total entries ≤ 40 MB; only `project.json` and
  `assets/u*.png` are read.
- New optional fields (e.g. `hardware` in Phase 1) don't bump `schemaVersion`; incompatible changes bump it, with a
  migration function and tests.
- Mission progress is stored in `kb3-missions` as a list of mission IDs (old index numbers are migrated).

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
