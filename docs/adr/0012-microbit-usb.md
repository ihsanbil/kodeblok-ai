# ADR-0012: Connect a real micro:bit over WebUSB and flash MicroPython

- Status: Accepted (owner asked for micro:bit connection, 2026-12-21)
- Date: 2026-12-21

## Context

The micro:bit profile was simulator-only: Connect was disabled with a "later update" note, even though
micro:bit is the first board in the roadmap order (R1) and the owner has a real board to test on.
ROADMAP R1.4–R1.7 asked for a MicroPython generator for the micro:bit, a `.hex` build flashed over
WebUSB with a Download .hex fallback, serial output in the Console, and child-friendly connection
errors in English and Indonesian.

## Decision

1. **Official libraries, pinned exactly.** `@microbit/microbit-connection` 1.0.3 and
   `@microbit/microbit-fs` 0.11.0 (which brings `@microbit/microbit-universal-hex` 0.3.1), all MIT.
   The `license` field of microbit-connection's package.json is empty, but its tarball ships an MIT
   `LICENSE.md` and its README declares SPDX MIT. Its peer dependencies (Capacitor, for the Bluetooth
   entry EduBlock does not import) are installed by npm but never bundled; the USB + filesystem code is
   a lazy chunk of about 56 KB minified. Writing our own CMSIS-DAP/WebUSB stack was rejected: it is
   the same size again, with V1/V2 and DAPLink-version quirks the official library already handles.
2. **Vendored official firmware.** The MicroPython hex files are the official releases (V1 1.1.1 from
   bbcmicrobit/micropython, V2 2.1.2 from microbit-foundation/micropython-microbit-v2), both MIT,
   stored in `src/assets/microbit/` with their LICENSE files and credited in Help → About. They are
   fetched lazily as separate assets and precached by the PWA, so flashing also works offline.
   Flashing writes the application flash through DAPLink only; the bootloader/interface chip is never
   overwritten, and drag-and-drop of the universal hex stays a recovery path.
3. **Generator.** `toMicroPython(blocks, 'microbit')` produces MicroPython for the micro:bit blocks
   (display, buttons, gestures, pins, music, radio, serial) in `src/codegen/micropython-microbit.ts`,
   sharing the program assembly with the ESP32 generator. Blocks with no micro:bit meaning (Wi-Fi,
   MQTT, Bluetooth, extensions) become `pass` plus the same honest note as ESP32. Radio messages carry
   an internal `N:`/`S:` prefix so number and text hats stay apart; plain messages from other programs
   are ignored.
4. **Run means flash.** Unlike the ESP32 raw REPL, Run on a connected micro:bit flashes MicroPython
   plus `main.py` (partial flash where possible, with progress), and the program stays on the board.
   Stop sends Ctrl-C over the serial channel; the program runs again after a reset, and the UI says so.
   Download .hex (universal, V1+V2) is always available for micro:bit, including browsers without
   WebUSB. Serial `print()` lines arrive over the same USB connection into the Serial Monitor.
5. **Honest state.** The board profile stays `planned` until the HARDWARE.md §6 checklist passes on the
   owner's real micro:bit (R1.8). Live mode (KSP, sensor streaming, hat events without flashing) and
   Bluetooth remain later work (R4/R6); this ADR is Upload mode plus serial.

## Consequences

- Students can connect a micro:bit in Chrome/Edge, run block programs on it, and see `print()` output,
  with messages that name the next step (charge-only cable, wrong board, busy board, unsupported
  browser) in English and Indonesian.
- The app carries about 1.9 MB of firmware hex assets (lazy, precached). Bundle code grows only in a
  lazy chunk.
- Physical verification is still owed: connect, flash progress, serial after reset, unplug mid-run,
  two tabs, battery run, charge-only cable, EN/ID messages.
