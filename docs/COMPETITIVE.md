# EduBlock vs Scratch & PictoBlox — gap analysis

> **Outdated since 2026-12-19:** EduBlock no longer has a stage or sprites ([ADR-0007](adr/0007-board-first.md)).
> The comparison that matters now is with block tools for boards (MakeCode, PictoBlox hardware mode, mBlock, BIPES,
> Arduino block editors). This file is kept for history until it is rewritten for boards.

> Goal from the product owner (2026-12-10): **EduBlock should be more complete than Scratch and PictoBlox.**
> This document lists what those tools offer, where EduBlock stands today, and what EduBlock adds on top.
> Competitor features are from public product knowledge (late 2026); re-check a row before building against it.
> Rule (ADR-0001): match the *capability*, never copy code, assets, names or distinctive look.

Legend: ✅ has it · 🟨 partly · ⬜ planned (PRD ID) · ➕ EduBlock-only differentiator

## 1. Feature matrix

| Area | Feature | Scratch 3 | PictoBlox | EduBlock today | EduBlock plan |
| --- | --- | --- | --- | --- | --- |
| **Core coding** | Events, motion, looks, sound, control, sensing, operators | ✅ | ✅ | ✅ | — |
| | Variables, lists, My Blocks, clones | ✅ | ✅ | ✅ | — |
| | Variable/list monitors (sliders, large readout) | ✅ | ✅ | 🟨 normal readout | G6 |
| | Cloud variables (shared between users) | ✅ (logged in) | ✅ | ⬜ | J3 (class-only) |
| | Backpack (reuse scripts/sprites across projects) | ✅ (logged in) | ✅ | ⬜ | G4 |
| **Creative tools** | Paint editor (vector + bitmap) | ✅ | ✅ | 🟨 bitmap | A6 → G1 (moved up) |
| | Sound recorder & editor (trim, effects) | ✅ | ✅ | ⬜ | G2 |
| | Camera / video motion sensing | ✅ | ✅ | ⬜ | F3, G3 |
| | Text to speech | ✅ | ✅ | ✅ | — |
| | Translate (online service) | ✅ | ✅ | 🟨 offline dictionary | — (no third-party services) |
| | Music, pen | ✅ | ✅ | ✅ | — |
| | Large asset library | ✅ | ✅ | 🟨 small, our own | G7 |
| **Game making** | Physics, score/lives, shapes | ⬜ | ⬜ | ✅ ➕ | 0B.4 game pack |
| | Tilemaps, scrolling camera, levels | ⬜ | ⬜ | ⬜ | 0B.4 ➕ |
| | Export as a standalone web page / app to share | 🟨 (via site) | ⬜ | ⬜ | G5 ➕ |
| **AI & ML** | Rule-based text AI | ⬜ | ⬜ | ✅ ➕ | — |
| | Train image/sound models | ⬜ (needs outside tool) | ✅ | ⬜ | F2 |
| | Train text & number models | ⬜ | ✅ | ⬜ | F5 |
| | Face, hand, body pose detection | ⬜ | ✅ | ⬜ | F3 |
| | Object detection, text recognition (OCR) | ⬜ | ✅ | ⬜ | F6 |
| | Speech recognition | ⬜ | ✅ | ⬜ | F7 |
| | LLM chat blocks | ⬜ | ✅ | ⬜ | F4 (safe proxy, off by default) |
| | All AI runs **on the device**, child data never leaves | — | ⬜ (several are cloud) | ✅ | F2–F7 ➕ |
| **Hardware** | micro:bit Live | ✅ (needs helper app on some OSes) | ✅ | ⬜ | C1 (no install) |
| | Upload mode (board runs alone) | ⬜ | ✅ | ⬜ | B4 |
| | ESP32, Arduino, Pico | ⬜ | ✅ | ⬜ | C3–C5 |
| | Robot kits | 🟨 (LEGO) | ✅ | ⬜ | C6–C7 |
| | On-screen board simulator | ⬜ | ⬜ | ⬜ | B6 ➕ |
| | IoT (Wi-Fi boards sending data to a dashboard) | ⬜ | ✅ | ⬜ | I1 |
| **Text coding growth** | See generated Python/JS next to blocks | ⬜ | ✅ (Python) | 🟨 JS view | H1 |
| | Python text mode | ⬜ | ✅ | ⬜ | H2 |
| | Debugger: step, breakpoints, slow motion, variable watch | ⬜ | ⬜ | 🟨 block highlight | H3 ➕ |
| **Classroom** | Teacher accounts, classes | 🟨 (teacher accounts, no grading) | 🟨 | ⬜ | D1–D4 |
| | Students log in without email | ✅ (teacher-made accounts) | ⬜ | ⬜ | D4 |
| | Assignments, hand-in, grades, comments | ⬜ | ⬜ | ⬜ | D6–D7 ➕ |
| | Auto-checked assignments (missions as tests) | ⬜ | ⬜ | 🟨 missions | D12 ➕ |
| | Teacher sees class progress live | ⬜ | ⬜ | ⬜ | J2 ➕ |
| | Step-by-step tutorials inside the editor | ✅ | ✅ | 🟨 tour + missions | E3 |
| | Lesson modules written by the teacher | ⬜ | ⬜ | ⬜ | E2 ➕ |
| **Platform** | Works offline (no install) | ⬜ (desktop app needed) | ⬜ (desktop app needed) | ✅ PWA ➕ | — |
| | No ads, trackers or third-party CDNs | ✅ | ⬜ | ✅ | — |
| | Indonesian + English UI | ✅ (many languages) | ✅ | ✅ | more languages: Phase 6 |
| | Open Scratch `.sb3` projects | ✅ | ✅ | ⬜ | A7 |
| | Turbo mode, bring back a deleted sprite, stage picture, fold all blocks | ✅ | 🟨 | ✅ | 0B.2a |
| | Export/import one sprite, recent projects | ✅ | ✅ | ⬜ | 0B.2a |
| | Version history / restore | ⬜ | ⬜ | 🟨 undo | D8 ➕ |
| | Real-time pair programming | ⬜ | ⬜ | ⬜ | J1 ➕ |

## 2. Where EduBlock can win

Copying every feature is not a plan for one developer. EduBlock wins by being **as complete as both** on the things
students touch every day, and **clearly better** on five things neither tool does well:

1. **Built for the classroom.** Classes, no-email logins, assignments that check themselves, grades, live progress,
   version history. Scratch and PictoBlox are mostly single-user tools.
2. **Nothing to install, works offline.** One website for stage, AI and hardware, even on a Chromebook or when the Wi-Fi
   drops.
3. **AI that stays on the device.** Every trainer and detector runs in the browser; children's photos and voices never
   leave the computer.
4. **A path to real code.** Blocks → see the same program in JavaScript/Python → step through it with a debugger →
   write Python. Neither tool has a debugger.
5. **Real games.** Physics, tilemaps, cameras, levels and a "share my game" export — the projects kids actually want to
   build.

## 3. How this changes the roadmap

The new PRD items (G, H, I, J and new D/F rows) are placed into the existing phases in [ROADMAP](ROADMAP.md), keeping
the principle "small finished features over many half-built ones". The new Phase 0C collects the creative tools that
Scratch students expect on day one.
