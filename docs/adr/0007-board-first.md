# ADR-0007: Boards first: remove the stage and sprites, project format v3

- Status: Accepted (decided by the product owner 2026-12-19)
- Date: 2026-12-19
- Supersedes: ADR-0006 (`.sb3` files). Changes the scope of ADR-0001 (no stage or sprites any more); the rest of
  ADR-0001 still holds. Builds on ADR-0003 (board drivers, transports, MicroPython first).

## Context
The owner decided on 2026-12-19 that EduBlock focuses on programming boards (micro:bit, ESP32, IoT) and asked to
remove every Scratch feature, the stage and sprites included ("Hapus total"). The owner also wants as many boards as
possible, using open-source tools (MicroPython, esptool-js, micro:bit libraries) so that any board can work. The
owner approved the plan's recommendations K1–K9 ("Setujui semua"), including:

- K2: back up the old project, then start empty (no conversion of stage-and-sprites projects).
- K5: stop using `.sb3`; use our own format.
- K6: remove the AI Text extension.
- K9: do the work on the branch `rombak/hardware`; merge to `main` after the owner approves.

## Options considered
| | A. Keep the stage, add boards | B. Remove the stage, keep `.sb3` | C. Remove the stage, own format |
| --- | --- | --- | --- |
| Matches the owner's request | No | Partly | Yes |
| File stays small and simple | No | No (Scratch needs targets, costumes) | Yes |
| Board settings fit the file | Awkward | Awkward | Yes (`board` field) |

## Decision
Choose **C**.

- The app has one program per project, a Console (the browser stand-in for the board's USB serial port), a board
  picker and an on-screen micro:bit simulator drawn for EduBlock (no official artwork copied).
- Project format v3: `{ schemaVersion: 3, app: 'kodeblok', name, board, pristine, extensions, blocks }`, where
  `blocks` is Blockly's JSON serialization. `.kbk` is a ZIP with `project.json` only.
- A project from v0.2 (format v1 with sprites, format v2, or a `.sb3`) is not converted. On first load it is kept in
  `localStorage` under `kb3-project-scratch-backup` and the student can download it as JSON. A `.kbk` with assets is
  refused with a clear message. The old app stays on the branch `arsip/scratch-v0.2.0`.
- The AI Text, Pen, Music, Speech, Virtual Robot, Shapes, Score and Game extensions are removed with the stage.

## Consequences
- Old projects can't be opened in the new app; the backup copy and the archive branch keep them safe.
- Scratch can no longer open EduBlock files; teachers who need Scratch keep using Scratch.
- Every new block needs a generator for each target it supports (browser runtime now; MicroPython and Arduino C++
  in later phases), as AGENTS.md §3 says.
- The bundle is smaller (about 1.3 MB precached instead of 2.1 MB) because the sprite library and paint editor are gone.
