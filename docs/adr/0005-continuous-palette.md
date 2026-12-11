# ADR-0005: Always-open block palette with `@blockly/continuous-toolbox`

- Status: Proposed (needs the product owner's approval; used on the 0B.2 branch)
- Date: 2026-12-10

## Context
ROADMAP 0B.2 asks for an editor layout that feels familiar to students who know other block tools. In those tools the
block palette is always open: all categories sit in one scrolling list and clicking a category scrolls to it. Blockly's
default palette only opens after a category is clicked and closes after every drag, which confused students.

## Options considered
1. **`@blockly/continuous-toolbox` 13.5.1** — the official Blockly plugin for this (Apache-2.0, same version as
   Blockly, no other dependencies).
2. Write our own continuous flyout on top of Blockly's flyout classes.
3. Keep Blockly's default palette.

## Decision
Use option 1, wrapped in `src/editor/palette.ts`, which adds what EduBlock needs on top:
- dynamic categories (Variables, Lists, My Blocks) are filled by our toolbox class (Blockly 13 otherwise logs a
  warning for them);
- round category buttons in the category colour;
- a "Blocks" button in the editor tab bar lets the student hide the palette so the code canvas gets the full editor
  width; the choice is remembered. The palette still starts open, so the familiar layout is the default;
- on narrow editors (< 640 px: phones, small tablets) the palette opens when a category is tapped and closes after a
  block is dragged out, so the workspace keeps its full width; the "Blocks" button is hidden there.

## Consequences
- One more npm dependency, from the Blockly project; upgrade it together with Blockly (same version number).
- The palette now builds all blocks at start-up, before a project is loaded: dynamic dropdowns must work without a
  project (they return no options instead of throwing).
- Palette blocks are rebuilt when the open target or project changes, so their dropdowns show the project's names.
