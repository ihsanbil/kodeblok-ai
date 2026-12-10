# KodeBlok AI

A Scratch-style block coding editor for students and everyone else: stack blocks, press Run, and watch sprites act
on the stage. The app is in **English** by default; students can switch to **Bahasa Indonesia** with the **EN/ID**
button in the top bar.

## Planning documents

| Document | Contents |
| --- | --- |
| [docs/PRD.md](docs/PRD.md) | Product requirements: users, features & priorities, non-functional needs, risks, open decisions |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Work phases 0–6 with exit criteria and status |
| [docs/COMPETITIVE.md](docs/COMPETITIVE.md) | Feature comparison with Scratch & PictoBlox and where KodeBlok goes further |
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

Projects are saved automatically in the browser (format v2). **File → Save to file (.kbk)** downloads the project as
a file that can be opened again with **Open file…** on any device.

## Features

- **Code**, **Costumes/Backdrops** and **Sounds** tabs; many sprites, each with its own code.
- Core blocks on par with Scratch: clones, lists, My Blocks (with inputs), variable/list monitors, effects & layers,
  broadcast and wait, and more.
- Sprite library (SVG), backdrops (drawn with canvas) and sounds (synthesized with WebAudio), nothing to download.
- Upload your own images (converted to PNG, max 220 px).
- Extensions: Pen, Music, Speech (Web Speech), AI Text, Virtual Robot, Shapes & Text, Score & Lives, Game Physics.
- 8 learning missions, 8 example projects, a guided tour, dark mode, phone layout.
- Two languages: English (default) and Bahasa Indonesia. See [Languages](#languages).

## Languages

All English text lives in the code; the Indonesian translation is the dictionary `src/i18n/id.ts`, keyed by the
English text. Write new UI text in English inside `t('…')` and add its Indonesian translation to `id.ts`;
`tests/unit/i18n.test.ts` fails if a translation is missing. Switching language saves the project and reloads the
page. Stored values (dropdown choices, sprite and backdrop IDs) are the same in both languages, so a project made in
one language opens in the other.

## About "AI Text"

The AI Text extension is a **simple rule-based AI**: lists of positive/negative words, a ~40-word translation
dictionary (word by word), word-group lists and a pattern-based chatbot. It understands English and Indonesian words
and answers in the app language. There is no machine-learning model and no data is sent to the internet. It is meant
to introduce the idea of text classification, not to give accurate results.

## Privacy

The app loads nothing from outside servers and sends no data. Projects are stored only in the user's browser. On a
shared computer, use **File → Empty project** when you are done so the next user can't see your project.

## Layout

| Folder | Contents |
| --- | --- |
| `src/main.ts` | Entry point: wires all modules together |
| `src/i18n/` | `t()` and the Indonesian dictionary |
| `src/assets/` | Sprites, backdrops, sounds, fonts |
| `src/blocks/`, `src/codegen/` | Block catalog, Blockly registration, JavaScript generator |
| `src/runtime/` | Execution engine and stage drawing |
| `src/editor/` | Blockly workspace, theme, palette |
| `src/project/` | Validation, format v2 + v1 migration, `.kbk` files |
| `src/content/`, `content/missions/` | Missions, example projects, tour steps |
| `src/app/`, `src/ui/` | The open project and the interface (panels, library, menus, tour, language switch) |
| `tests/unit/`, `tests/e2e/` | Vitest; @playwright/test (desktop & phone) |
| `.github/workflows/` | `test.yml` (CI), `deploy.yml` (GitHub Pages: production + staging per branch) |

Blockly, its plugin and its English/Indonesian messages are imported from npm (versions locked in
`package-lock.json`). To update: `npm install blockly@<version> @blockly/field-colour@<version> -E`, then `npm test`.

## Tests

```bash
npx playwright install chromium   # once
npm test                          # typecheck, lint+format, unit, build, e2e
```

The e2e tests block all network access except the local server and check that: every example project runs without
errors, menus can be clicked, harmful project imports are rejected, missions can't be earned without changing the
code, old projects migrate, `.kbk` files round-trip, the app works offline, the phone layout works, the language
switch keeps the project, and other regressions found earlier stay fixed.

## Deploy

`deploy.yml` publishes the build to the `gh-pages` branch after the tests pass: `main` → site root (production),
other branches → `preview/<branch-name>/` (staging, removed when the branch is deleted). Enable it once under
**Settings → Pages → Source: Deploy from a branch → `gh-pages` / root**.

## License

Not decided yet for KodeBlok's own code. npm dependencies use their own licenses (Blockly & plugin: Apache-2.0;
fflate: MIT). The fonts in `src/assets/fonts/` use the SIL OFL 1.1 (see `OFL.txt`).
