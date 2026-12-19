# EduBlock AI

A block coding studio for programming boards: **micro:bit** first, then **ESP32**, other boards and **IoT**. Stack
blocks, press Run, and see the result in the Console and on the on-screen micro:bit simulator. The app is in
**English** by default; students can switch to **Bahasa Indonesia** under **Settings → Language**.

> Version 0.2.0 and older were a Scratch-style editor with a stage and sprites. That version is kept on the branch
> `arsip/scratch-v0.2.0`. See [ADR-0007](docs/adr/0007-board-first.md) for why it was removed.

## Planning documents

| Document | Contents |
| --- | --- |
| [docs/PRD.md](docs/PRD.md) | Product requirements: users, features & priorities, non-functional needs, risks, open decisions |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Work phases R0–R6 (boards first) with exit criteria and status |
| [docs/COMPETITIVE.md](docs/COMPETITIVE.md) | Comparison with other block tools for boards (MakeCode, PictoBlox, BIPES, mBlock) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Target architecture, hardware layer, data model, security, testing |
| [docs/HARDWARE.md](docs/HARDWARE.md) | Boards & robot kits, browser support, hardware test checklist |
| [docs/adr/](docs/adr/) | Architecture decision records |
| [AGENTS.md](AGENTS.md) | Working rules for AI agents & developers (Claude Code reads it through CLAUDE.md) |

## Running

```bash
npm ci                              # once (Node 22)
npm run dev                         # dev server at http://localhost:5173
npm run build && npm run preview    # production build at http://localhost:4173
```

`npm run build` writes to `dist/`, which can be hosted on any static host (relative paths, a subfolder is fine).
Every asset (Blockly, fonts, icons) is self-hosted; no CDN. After the first visit the app opens
**without internet** (PWA) and can be installed on a Chromebook/Android home screen.

Browsers: current Chrome/Edge, Firefox and Safari (Blockly officially supports the last two versions of the major
browsers). Older browsers may work but are not tested.

Projects are saved automatically in the browser (format v3: name, board, blocks). **File → Save to your computer**
downloads the project as a `.kbk` file that can be opened again with **Open from your computer…** on any device. A
project from the old stage-and-sprites EduBlock is not converted: it is kept as a copy in the browser and can be
downloaded with **File → Download old project**.

## Features

- One program per project: events, control, Serial (`print` → Console), time, operators (including `map` and
  `constrain`), variables, lists and My Blocks.
- A board picker: micro:bit, ESP32, ESP32-S3, ESP8266, Raspberry Pi Pico and Arduino Uno. Boards get their blocks,
  upload and live mode phase by phase (see the [roadmap](docs/ROADMAP.md)).
- An on-screen micro:bit simulator, drawn for EduBlock (25 LEDs, buttons A and B, pins 0, 1, 2, 3V, GND).
- 8 learning missions, example projects, a guided tour, light and dark colours (yellow and white), phone layout.
- Two languages: English (default) and Bahasa Indonesia. See [Languages](#languages).

## Languages

All English text lives in the code; the Indonesian translation is the dictionary `src/i18n/id.ts`, keyed by the
English text. Write new UI text in English inside `t('…')` and add its Indonesian translation to `id.ts`;
`tests/unit/i18n.test.ts` fails if a translation is missing. Switching language saves the project and reloads the
page. Stored values (dropdown choices, board IDs) are the same in both languages, so a project made in
one language opens in the other.

## Privacy

The app loads nothing from outside servers and sends no data. Projects are stored only in the user's browser. On a
shared computer, use **File → New project** when you are done so the next user can't see your project.

## Layout

| Folder | Contents |
| --- | --- |
| `src/main.ts` | Entry point: wires all modules together |
| `src/i18n/` | `t()` and the Indonesian dictionary |
| `src/assets/` | Fonts |
| `src/blocks/`, `src/codegen/` | Block catalog, Blockly registration, JavaScript generator |
| `src/runtime/` | Execution engine (browser runtime with the Console) |
| `src/hardware/` | Board profiles; later transports, drivers and code generators per board |
| `src/editor/` | Blockly workspace, theme, palette |
| `src/project/` | Validation, format v3, old-project detection, `.kbk` files |
| `src/content/`, `content/missions/` | Missions, example projects, tour steps |
| `src/app/`, `src/ui/` | The open project and the interface (board panel, simulator, menus, tour, language switch) |
| `tests/unit/`, `tests/e2e/` | Vitest; @playwright/test (desktop & phone) |
| `.github/workflows/` | `test.yml` (CI), `deploy.yml` (GitHub Pages: production + staging per branch) |

Blockly, its plugin and its English/Indonesian messages are imported from npm (versions locked in
`package-lock.json`). To update: `npm install blockly@<version> -E`, then `npm test`.

## Tests

```bash
npx playwright install chromium   # once
npm test                          # typecheck, lint+format, unit, build, e2e
```

The e2e tests block all network access except the local server and check that: every example project runs without
errors, menus can be clicked, harmful project imports are rejected, missions can't be earned without changing the
code, old projects are kept as a copy, `.kbk` files round-trip, the simulator buttons work, the app works offline, the phone layout works, the language
switch keeps the project, and other regressions found earlier stay fixed.

## Deploy

`deploy.yml` publishes the build to the `gh-pages` branch after the tests pass: `main` → site root (production),
other branches → `preview/<branch-name>/` (staging, removed when the branch is deleted). Enable it once under
**Settings → Pages → Source: Deploy from a branch → `gh-pages` / root**.

## License

Not decided yet for EduBlock's own code. npm dependencies use their own licenses (Blockly & plugin: Apache-2.0;
fflate: MIT). The fonts in `src/assets/fonts/` use the SIL OFL 1.1 (see `OFL.txt`).
