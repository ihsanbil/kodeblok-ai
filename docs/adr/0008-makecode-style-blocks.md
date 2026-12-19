# ADR-0008: Blocks in the pattern of the micro:bit block editor (MakeCode)

- Status: Accepted (decided by the product owner 2026-12-19)
- Date: 2026-12-19
- Supersedes: ADR-0005 (always-open palette). Changes the "distinctive look" rule of ADR-0001 for the micro:bit
  block editor only; ADR-0001 still holds for Scratch and PictoBlox.

## Context
After trying the R0 preview, the owner said the blocks still looked like Scratch and asked for them to match the
blocks of MakeCode for micro:bit ("harusnya samain kayak kode block dari makecode:microbit"). Teachers and students
who use micro:bit know that editor: its categories, colours, "on start" and "forever", and its block words.

Licence check (2026-12-19, from the official sources):
- `microsoft/pxt` and `microsoft/pxt-microbit` are under the MIT License (LICENSE.txt of the pxt-microbit npm
  package 9.1.3: "The MIT License (MIT) Copyright (c) Microsoft Corporation"; makecode.microbit.org/open-source).
- "MICROSOFT, the Microsoft Logo, and MAKECODE are registered trademarks of Microsoft Corporation" (pxt README);
  they may only be used under Microsoft's trademark guidelines.

## Options considered
| | A. Keep our Scratch-like blocks | B. Embed pxt / pxt-blockly | C. Our own blocks in the same pattern |
| --- | --- | --- | --- |
| Matches the owner's request | No | Yes | Yes |
| Size and complexity | Small | Very large (whole toolchain) | Small |
| Fits our board layer (ESP32, Pico, Arduino) | — | Hard | Yes |
| Licence | — | MIT | MIT data with attribution |

## Decision
Choose **C**.
- Our own Blockly definitions (`src/blocks/catalog.ts`, `src/blocks/register.ts`) with the same category names and
  order (Basic, Input, Music, LED, Radio, Loops, Logic, Variables, Math, then Advanced: Functions, Arrays, Text, Pins,
  Serial), the same category colours, the same block words and the same shapes: "on start", "forever" and events
  are blocks with a mouth that stand alone; loops and "if" say "do", "then", "else"; "show leds" is a 5×5 grid.
- Data copied from pxt-microbit under MIT, with its notice in `src/hardware/microbit-data.ts` and a credit in
  Help → About: the 5×5 font, the icon and arrow patterns, and the category colour values.
- A category list with a flyout (Blockly's normal toolbox) and a collapsible "Advanced", instead of the always-open
  palette; our own category icons. A small renderer (`src/editor/renderer.ts`) on top of Blockly's zelos gives
  rounded inputs and a straight-sided notch. The board panel and simulator sit left of the code.
- The micro:bit simulator stays our own drawing. No MakeCode name, logo, icon font or artwork is used; the name only
  appears in docs to say what the pattern follows.
- Other boards (ESP32, ESP8266, Pico, Arduino) get the same pattern without the micro:bit's screen, buttons and
  radio: Basic, Input, Loops, Logic, Variables, Math, and Pins (with the board's own pin names) and Serial.
- Arrays count from 0, as on the boards.

## Consequences
- Projects made with the R0 blocks (Events, Control, print) don't load their old blocks; R0 was never on `main`,
  so no student work is affected.
- White bold text on the micro:bit category colours: some colours (Loops green, Text gold) are below WCAG AA for
  small text. We accept this to match what students know; block text is bold 12 pt and the blocks can be made
  larger (Settings → Block size). Revisit with a high-contrast theme.
- Every new block follows the same pattern and needs a generator for each target (AGENTS.md §3).
