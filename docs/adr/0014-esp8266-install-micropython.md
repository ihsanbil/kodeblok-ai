# ADR-0014: Install MicroPython on ESP8266 from the browser, backup first

- Status: Accepted (owner approved installing MicroPython on their ESP8266, erasing its old program,
  with a flash backup first, 2026-12-21)
- Date: 2026-12-21

## Context

The owner's ESP8266 NodeMCU connected over serial but ran an old Arduino water-pump program
(`Raw: 13 | Level air: 2% | Pompa: OFF | Fault: YA`): Connect said "Board connected" because the
port opened, and Run was silently ignored. Two gaps: Connect never checked that the board speaks
MicroPython, and EduBlock could not install MicroPython (ADR-0013 decision 3 left that to a teacher
with Thonny/esptool; ROADMAP R2.1 held the browser installer).

## Decision

1. **Honest Connect.** After the port opens, `EspLink.handshake()` asks for the MicroPython raw
   REPL (Ctrl-C Ctrl-C, Ctrl-A, wait for the prompt, Ctrl-B). A board that answers is connected. A
   board that only prints, or stays silent, is `needs-firmware`: the port stays open, its serial
   text keeps reaching the Serial Monitor, the chip says "Board needs MicroPython", Run is refused
   with a message that names the next step, and the Install button is offered. This supersedes the
   no-probe part of ADR-0013; a running `main.py` is interrupted by the probe, which is the same
   thing Run already did.
2. **Installer for ESP8266 only.** "Install MicroPython" shows for ESP8266 NodeMCU and Wemos D1
   mini only. ESP32-family firmware per chip is not bundled yet, so those boards do not get the
   button rather than a guessed image.
3. **esptool-js, pinned.** `esptool-js@0.7.1` (Espressif, Apache-2.0; its stub is MIT/Apache-2.0,
   `pako` MIT/Zlib, `atob-lite` MIT) is loaded lazily behind a small `EspLoaderLike` interface in
   `src/hardware/esp-flash.ts`, so the flow is unit-tested with a fake loader and the first bundle
   does not grow. ROM baud 115200, stub baud 460800.
4. **Official firmware, self-hosted and pinned.** MicroPython v1.29.0
   `ESP8266_GENERIC-20260824-v1.29.0.bin` (643,424 bytes, SHA-256
   `94bfdf94a6c48ac5dfe79203577baad61a58c2525cc39a010b934a6666d4c551`, MIT, license file beside it
   in `src/assets/esp8266/`, credited in Help → About). Size, magic byte and hash are checked
   before anything is erased. Written at `0x0` with flash mode `dio`, frequency `40m`, and the
   detected flash size (never guessed).
5. **Backup before erase is the safety rule.** The order is fixed and tested: pick the port, check
   the chip really is an ESP8266 with at least 2 MB flash (another chip is refused before anything
   is read or erased), load and check the firmware, read the whole flash, hand it to the student
   as a downloaded `esp8266-backup-<date>.bin` file, and only then erase, write, reset, and verify
   the board answers the MicroPython REPL. If the backup cannot be read or saved, nothing is
   erased. A confirmation modal says this in child-friendly words before the port picker opens.
6. **Failure is recoverable.** The ESP8266 ROM bootloader cannot be overwritten, so a flash that
   fails halfway leaves a board that can simply be installed again; the error messages say so and
   name the next step (cable, RST button, close the other app) in English and Indonesian.

## Consequences

- A board with an old Arduino program can be turned into a MicroPython board inside EduBlock, with
  its old flash kept as a file the teacher can restore with esptool.
- Reading a full 4 MB backup takes a while even at 460800 baud; the progress bar shows the stage
  (backup, erasing, writing, checking) so the wait is explained.
- Not yet tested on a real board: the HARDWARE.md §6 checklist for the installer (backup download,
  erase, flash, REPL answer, Run the test program) is owed on the owner's ESP8266, and the board
  profiles stay `planned` until it passes.
