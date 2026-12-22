# ADR-0016: Edit a program as blocks, Python or JavaScript, both ways

- Status: Proposed (owner's ask, 2026-12-22; merging into `main` waits for the owner's yes)
- Owner's words: "kita bisa editor di bahasa python jadi nanti ke convert juga ke block, jadi saling bisa edit",
  then "Iya kek gitu, bahkan javascript juga".

## Context
The code area had a Blocks / MicroPython switch; the MicroPython view was the board code made from the blocks, read
only. The owner wants the code to be typed too, with the blocks following it, as in the micro:bit block editors, and
the same for JavaScript.

## Decision
1. **One switch:** Blocks | Python | JavaScript above the code area (`src/ui/codeview.ts`). Python shows for boards
   whose program is MicroPython (micro:bit, ESP32 family, ESP8266, D1 mini, Pico, Pico W). JavaScript shows for every
   board, Uno/Nano/Mega included.
2. **Python is the real board code.** The Python view is exactly what `micropython.ts` sends to the board, so a
   student who edits it edits what runs. Reading it back (`src/codetext/frompython.ts`) uses patterns that are
   not written by hand: each block is put through the real generator once per board with placeholders in its
   sockets and every choice of its dropdowns (`src/codetext/pytemplates.ts`), and the code that comes out is the
   pattern. Generator and reader can't drift apart. The reader also takes freer code: its own name for a pin object
   (`led = Pin(2, Pin.OUT)`), `display.scroll("Hi")` without `str()`, `time.sleep(0.5)` for "pause 500 ms",
   `for i in range(4):` for "repeat 4 times".
3. **JavaScript is a text form of the blocks**, in the style of the micro:bit block editors: one call per block,
   named after its category and the block's runtime call (`basic.showNumber(5)`,
   `input.onButtonPressed("A", function () { … })`, `pins.digitalWrite("GPIO2", 1)`, extension blocks as
   `zoombit.<block>(…)`). It is never run: the browser runs the blocks (`js-runtime.ts`) and a board gets MicroPython
   made from the blocks. So JavaScript also makes sense for an ESP32: the student writes the program in JavaScript,
   the board still gets MicroPython. `src/codegen/js-text.ts` writes it, `src/codetext/fromjs.ts` reads it back.
4. **Nothing is lost.**
   - A language is editable for a program only when its text reads back into a program with the very same text
     (`canEditAs`). Otherwise the view is read only and says which blocks have no text form yet (for example MQTT
     blocks in Python on an ESP32, My Blocks in both).
   - Top-level blocks the text does not show (a loose block, a My Block definition) are kept as they are; events
     keep their place on the workspace.
   - Code that can't become blocks yet marks its lines with a short message; the blocks stay as they were. Leaving
     the view then asks first (fix, or go back to the last blocks), and the code is kept as a draft in local storage
     so a reload does not lose it.
   - A change from code is one undo step on the blocks.
5. **Text never runs.** Code typed by a student is only ever turned into blocks; what runs is still made by the
   block generators (AGENTS.md security rules).
6. **Editor:** CodeMirror 6 (`@codemirror/*`, `@lezer/*`, MIT License) for colours, line numbers, marked lines and
   good typing on Android tablets, plus a row of keys for `( ) : " = [ ] { }` on touch screens. It loads with the
   code readers the first time a code view opens, so the start of the app stays as fast as before.

## Consequences
- Every palette block of every board reads back into the same code, in both languages (unit tests), and so do the
  example projects.
- New blocks get their Python reading for free once they have a generator; their JavaScript form follows the
  catalog row. A block with a special JavaScript form needs a line in `js-text.ts` and `fromjs.ts`.
- Not yet: My Blocks (functions) as text, MQTT/Bluetooth/web blocks in Python on the ESP boards (they have no
  MicroPython yet), comments in code are not kept when the code becomes blocks.
