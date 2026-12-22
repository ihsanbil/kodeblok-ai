# Architecture Decision Records (ADR)

Records of architecture decisions: what was decided, why, and the consequences.
Write a new ADR when a change is hard to reverse or affects many modules
(new technology, data formats, protocols, third-party services, folder structure).

- File name: `NNNN-short-title.md`, numbered in order, numbers are never reused.
- Status: **Proposed** → **Accepted** / **Rejected** → (later) **Superseded by ADR-XXXX**.
- Don't edit the content of an Accepted ADR; write a new ADR that supersedes it.

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-own-editor-engine.md) | Our own editor engine on top of Blockly, not a Scratch fork | Accepted |
| [0002](0002-supabase-backend.md) | Supabase for accounts, database and storage | Accepted |
| [0003](0003-hardware-architecture.md) | Board drivers + transports + protocol; MicroPython first | Accepted |
| [0004](0004-vite-typescript.md) | Vite + TypeScript, gradual migration from static scripts | Accepted |
| [0005](0005-continuous-palette.md) | Always-open block palette with `@blockly/continuous-toolbox` | Superseded by ADR-0008 |
| [0006](0006-sb3-file-format.md) | Projects are saved as Scratch `.sb3` files | Superseded by ADR-0007 |
| [0007](0007-board-first.md) | Boards first: remove the stage and sprites, project format v3 | Accepted |
| [0008](0008-makecode-style-blocks.md) | Blocks in the pattern of the micro:bit block editor (MakeCode) | Accepted |
| [0009](0009-extensions-and-board-palettes.md) | Extensions as data-only manifests; a palette per board | Accepted |
| [0010](0010-esp32-micropython.md) | Run block programs on a real ESP32 as MicroPython over Web Serial | Proposed |
| [0011](0011-guided-components-wiring.md) | Guided components and wiring | Accepted |
| [0012](0012-microbit-usb.md) | Connect a real micro:bit over WebUSB and flash MicroPython | Accepted |
| [0013](0013-esp8266-pico-serial.md) | Connect ESP8266, D1 mini, Pico and Pico W over Web Serial | Accepted |
| [0014](0014-esp8266-install-micropython.md) | Install MicroPython on ESP8266 from the browser, backup first | Accepted |
| [0015](0015-two-editors-one-site.md) | Two editors on one site (EduBlock Game and EduBlock Hardware), with a landing page | Accepted |
| [0016](0016-code-view-both-ways.md) | Edit a program as blocks, Python or JavaScript, both ways | Proposed |
| [0017](0017-game-blocks-like-scratch-3.md) | EduBlock Game blocks follow Scratch 3 (names, order, inputs) | Accepted |
| [0018](0018-game-sounds-tab.md) | A Sounds tab like Scratch 3: record, upload, edit with effects | Accepted |

Template:

```markdown
# ADR-NNNN: Title
- Status: Proposed
- Date: YYYY-MM-DD
## Context
## Options considered
## Decision
## Consequences
```
