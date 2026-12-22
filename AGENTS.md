# AGENTS.md — Guide for AI agents & developers

Coding agents read this file automatically (Claude Code through `CLAUDE.md`, Codex, Cursor, etc.).
It holds the working rules for this repo. If it conflicts with a direct request from the repo owner, follow the owner
and propose an update to this file.

## 1. The product in 30 seconds

EduBlock is a block coding studio for programming boards in kids' and teens' coding classes: micro:bit first, then
ESP32 and its variants, ESP8266, Raspberry Pi Pico and Arduino, plus IoT (MQTT). Students build one program per
project, run it in the browser (Console + on-screen micro:bit simulator) and, phase by phase, upload it to the board
or run it live over USB/Bluetooth. The stage and sprites were removed on 2026-12-19 (ADR-0007) and came back on
2026-12-22 as a separate editor, **EduBlock Game** in `game/` (ADR-0015). The site root is a landing page that leads to
both editors; this board editor is **EduBlock Hardware** at `hardware/`.
Main users: **children aged 8–17** and **teachers**. The app is in **English** by default with
**Bahasa Indonesia** as a built-in second language.

Read before working on a feature:
- [`docs/PRD.md`](docs/PRD.md) — what & why (requirement IDs such as `B3`, `D4`)
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — the active phase & order of work
- [`docs/COMPETITIVE.md`](docs/COMPETITIVE.md) — other block tools for boards and where EduBlock goes further
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — structure, interfaces, data model
- [`docs/HARDWARE.md`](docs/HARDWARE.md) — boards, protocols, test checklist
- [`docs/adr/`](docs/adr/) — decisions already taken

## 2. Current state of the code

Vite + TypeScript `strict` (ADR-0004). Blockly 13.5.1 from npm — do not copy it into the repo. Work on the board
rebuild happens on the branch `rombak/hardware` (ROADMAP R0–R6).

| Folder | Contents |
| --- | --- |
| `index.html` + `landing/` | Landing page at the site root: chooses EduBlock Game or EduBlock Hardware; loads no editor code |
| `hardware/index.html` | The board editor's page skeleton (English text), SVG icons; loads `src/main.ts` (wires all modules) |
| `game/` | EduBlock Game (stage and sprites, restored from `arsip/scratch-v0.2.0`): its own `src/`, `tests/`, `content/`; pictures in `public/game/library/`; saves under `kbg-*` keys |
| `src/i18n/` | `t()` (English source text → current language) and `id.ts`, the Indonesian dictionary |
| `src/assets/` | Fonts (OFL) |
| `src/blocks/` | `catalog.ts` (block table `ROWS`, categories `CATS`), `register.ts` (registers with Blockly), `myblocks.ts` (My Blocks made with "Make a Block") |
| `src/codegen/js-runtime.ts` | Block → JavaScript generator that calls `api` |
| `src/codegen/js-text.ts` | Block → the JavaScript a student reads and edits in the code view (never run) |
| `src/codetext/` | Code view readers (ADR-0016): Python and JavaScript text → blocks, patterns made from the MicroPython generator |
| `src/runtime/` | `engine.ts` (compile, scheduler, `api`): the browser runtime; `print` goes to the Console |
| `src/hardware/` | `boards.ts` (board profiles: transports, upload method, phase); later transports, drivers, generators |
| `src/editor/` | Blockly workspace, theme, palette contents (`toolbox.ts`) and always-open palette (`palette.ts`), save/load the program as Blockly JSON |
| `src/project/` | `cleanProject` validation, format v3, old-project detection, `.kbk` files |
| `src/content/` + `content/missions/` | Missions (JSON data), example projects, tour steps |
| `src/storage/` | `localStorage` that never throws |
| `src/app/` | The open project: load, autosave, keep the old project's backup (`project.ts`, `state.ts`) |
| `src/ui/` | Menu bar, board panel (`board.ts`: picker + Console), micro:bit simulator (`simulator.ts`), missions, tour, language switch, Run/Stop controls |
| `tests/unit/` | Vitest (jsdom, canvas mock in `setup.ts`) |
| `tests/e2e/` | @playwright/test against `vite preview`; `*.spec.*` = desktop, `*.m.ts` = phone (iPhone 13) |

Module boundaries (ARCHITECTURE §3) are enforced by ESLint (`no-restricted-imports`): `runtime`/`codegen`/`blocks`/`hardware`
must not import `editor`/`ui`/`app`; data modules (`project`, `content`, `storage`, `assets`, `i18n`) must not
import `runtime` either. The runtime talks to the UI only through the `RuntimeHost` interface
(`src/runtime/engine.ts`).

Commands:
```bash
npm ci                             # once (Node 22)
npx playwright install chromium    # once
npm run dev                        # http://localhost:5173
npm test                           # typecheck + lint/format + unit + build + e2e — MUST pass before committing
npm run format                     # format the code (Prettier)
```

## 3. Mandatory rules

### Security & privacy (the users are children)
- All project data (import, file, localStorage, cloud) is **untrusted input**: validate it first through
  `readProject()` in `src/project/format.ts` (the one entry point; it also detects old v1/v2 projects).
- Never put user data into `innerHTML` without `esc()`. Prefer `textContent`.
- Code that runs comes only from the **block generator**, never from text inside a project. Code a student types in
  the code view is only read back into blocks (ADR-0016).
- No secrets (service-role keys, tokens) in client code or in the repo. Use environment variables / secrets.
- No analytics, ads, trackers or third-party CDNs. Every asset is self-hosted.
- Minimal student data: never ask for a student's email, address, school or photo.
- Every Supabase table needs RLS + RLS tests. Schema changes only through `supabase/migrations/`.

### Quality
- Every bug fix includes a test that fails before the fix and passes after it.
- Every new feature includes tests (unit or e2e). Never skip, disable or weaken tests to make them pass.
- `npm test` must be green. Don't say "done" without running it; report the results as they are.
- No new `console.error`/warnings in the console when running the example projects (tested automatically).
- UI changes: check desktop (1400×900) **and** phone (iPhone 13 in Playwright), light & dark, **English and
  Indonesian**.

### Language
- Code, comments, test names, docs and commit messages are in **English**.
- User-facing text is written in English inside `t('…')` (from `src/i18n`). Every such text needs an Indonesian
  translation in `src/i18n/id.ts`; `tests/unit/i18n.test.ts` fails when one is missing. Use `{name}` placeholders,
  never string concatenation, so the translation can reorder words.
- Never translate stored values (dropdown values, IDs, message names): only the labels the user sees.
- Don't translate the user's own data (project names, variable names, message names).

### Hardware
- Never write code that can make a board unusable (e.g. overwriting the bootloader/DAPLink).
- Every driver is tested with `MockTransport`; driver/firmware changes include the HARDWARE.md §6 checklist results in
  the PR, or are clearly labeled "not yet tested on a real board".
- Firmware has a version number that is checked during the handshake; bump it whenever the protocol changes.
- Connection errors must tell the **next step** in child-friendly words (e.g. "Try another cable — this one may only
  charge.").

### UX for children
- Simple UI text in short sentences, without technical terms on student screens (in both languages).
- Touch targets ≥ 40 px, WCAG AA contrast, support `prefers-reduced-motion`.
- Never delete a student's work without confirmation + a way to undo it.

### Law & trademarks
- Don't copy code, assets or the distinctive look of Scratch/PictoBlox (Scratch is AGPL-3.0 — ADR-0001).
- The blocks follow the pattern of the micro:bit block editor (MakeCode) by the owner's decision (ADR-0008): category
  names, order and colours, block words and shapes. Data taken from pxt-microbit (MIT) keeps its notice and a line in
  Help → About. Never use the MakeCode name, logo, icons or artwork (Microsoft trademarks); write our own definitions.
- Third-party names (micro:bit, Arduino, robot kit names) only to state compatibility, never as feature names.
- Extensions are data-only manifests (ADR-0009): never add a way for an extension to run its own code, and never
  send anything over a real network from the simulator. A kit's blocks may follow its maker's MakeCode extension
  only when its licence allows it (see docs/KITS.md); credit it in Help → About.
- New dependencies: check the license (allowed: MIT, Apache-2.0, BSD, ISC, OFL for fonts, CC0 for pictures and
  sounds — approved by the owner 2026-12-10). GPL/AGPL needs the
  owner's approval. Include the license file when vendoring.

### Dependencies & architecture
- New technology (framework, service, database, protocol) needs an approved **ADR** before it is used.
- Follow the module boundaries in ARCHITECTURE §3 (e.g. board drivers don't import editor/UI code).
- New blocks: definition, a generator for every supported target, mode metadata (`live`/`upload`), palette entry and
  Indonesian translation are written together.

## 4. Workflow

1. Find the item in the active ROADMAP phase (or the PRD ID requested). If the request isn't in the PRD, ask whether
   it should be added.
2. One item = one branch & one small PR. Split work longer than ±3 days.
3. **Spike** items are time-boxed experiments; their result is a note in HARDWARE.md §7 / an ADR, not production code.
4. Update the affected docs in the same PR: ROADMAP status, PRD (if behavior changes), ARCHITECTURE (if the structure
   changes), section 2 of this file (if commands change).
5. Commit messages in English: a short first line (≤ 72 characters), the body explains *why*.
6. Don't push to `main` directly; don't force-push other people's branches; don't open a PR unless the repo owner
   asks.

## 5. Definition of Done

- [ ] Meets the acceptance criteria in the PRD/ROADMAP for the item
- [ ] `npm test` passes; new tests cover the new behavior/fixed bug
- [ ] No new console errors/warnings; checked on desktop & phone, in English & Indonesian
- [ ] User data validated & escaped; no secrets in the client
- [ ] New UI text has an Indonesian translation
- [ ] Related docs updated (ROADMAP status, PRD, ARCHITECTURE, AGENTS.md)
- [ ] For hardware: the HARDWARE.md §6 checklist or the label "not yet tested on a real board"

## 6. Common mistakes (lessons from the December 2026 audit)

- Blockly generators need **helper functions** (`gen.definitions_`, e.g. `mathRandomInt`) — include them when
  compiling.
- Blockly's JSON serialization keeps all variables with their type, so lists stay lists; keep using it for saving.
- Loading a workspace must disable events (`Blockly.Events.disable()`) so it doesn't enter undo or mark the project as
  changed.
- Blockly toolbox CSS class names change between major versions; check the palette after an upgrade.
- Header dropdowns need a `z-index` above the workspace (it was once hidden behind the editor).
- `localStorage` can be full/blocked: always handle a failed save and tell the user.
- Reporter blocks in `catalog.ts` without an output type still need an output connection (`output: null`).
- Blockly's language is fixed when blocks are registered: switching language reloads the page.
- An old project must never be overwritten before its backup copy is saved (`holdSaves` in `src/app/project.ts`).
- The micro:bit simulator is our own drawing; never copy the official micro:bit artwork or MakeCode's simulator.
