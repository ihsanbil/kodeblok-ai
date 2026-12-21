# ADR-0014: Install MicroPython on ESP8266 and ESP32 family from the browser, backup first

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
2. **Installer per chip, never a guessed image.** "Install MicroPython" first shipped for ESP8266
   NodeMCU and Wemos D1 mini only; decision 8 extends it to ESP32, ESP32-S3 and ESP32-C3, each with
   its own bundled official firmware. Boards without a bundled image do not get the button.
3. **esptool-js, pinned.** `esptool-js@0.7.1` (Espressif, Apache-2.0; its stub is MIT/Apache-2.0,
   `pako` MIT/Zlib, `atob-lite` MIT) is loaded lazily behind a small `EspLoaderLike` interface in
   `src/hardware/esp-flash.ts`, so the flow is unit-tested with a fake loader and the first bundle
   does not grow. ROM baud 115200 and the baud rate is never raised: on the owner's NodeMCU V3 raising it lost the
   flash chip (Flash ID: 0 at 460800 and 230400).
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
6. **ROM bootloader fallback (added 2026-12-21, after the owner's board).** The owner's NodeMCU V3
   (ESP-12E) ran the stub but reported `Flash ID: 0` and no flash size at every baud rate, and the
   stub backup read failed, while its old program still ran from that flash; nothing was erased.
   Root cause found in esptool-js 0.7.1: the ESP8266 chip definition sets `SPI_MOSI_DLEN_OFFS` /
   `SPI_MISO_DLEN_OFFS` to 0, but `runSpiflashCommand` tests `!= null`, so the JEDEC read takes the
   ESP32 branch and returns 0 bits. The adapter nulls those offsets after `detectChip()` (the
   ESP8266 branch), spelling out `loader.main()` steps so the fix lands before the flash ID read.
   If the stub still cannot see the flash chip, or the stub backup read fails, the installer resets
   into the ROM bootloader without the stub (`detectChip()` only, `FLASH_BEGIN(0,0)` to enable SPI
   flash, flash detection there) and finishes there: the backup is read through the SPI flash
   registers (READ 0x03, 64 bytes per transaction, slow and logged as such) because the ESP8266 ROM
   has no read-flash command and the stub `READ_FLASH`/`ERASE_FLASH` commands do not exist in ROM;
   erase is `FLASH_BEGIN` over the whole flash with the documented ESP8266 ROM erase-size
   workaround; the write is uncompressed 1 KB blocks (compressed download and MD5 are not
   supported by the ESP8266 ROM), verified by the REPL check after reset. The backup-first order
   and content check are unchanged in both modes; if the ROM also fails, nothing is erased.
   Follow-up on the owner's board (2026-12-21): with the SPI offsets fixed, Flash ID and the 4 MB
   size were detected, but the whole-flash backup read still failed through both the stub and the
   ROM, with no exception detail in the log; nothing was erased. The backup is now read in 256 KB
   chunks with three attempts per chunk in both modes (one 4 MB `readFlash` call makes esptool-js
   copy the growing buffer for every 4 KB packet, stalling the acknowledgement until the stub
   gives up), each ROM SPI transaction is retried, and backup failures log the exception message
   and chunk address to the Serial Monitor. A chunk that still fails stops before erase. Not yet
   tested on a real board.
8. **ESP32 family (added 2026-12-21, owner's DevKit).** The owner's ESP32 DevKit connected over
   serial but did not answer the REPL, and EduBlock could only tell him to check MicroPython was on
   it. The installer now also covers ESP32 DevKit, ESP32-S3 DevKit and ESP32-C3 SuperMini with the
   same backup-first order: the detected chip must match the chosen board (another chip is refused
   before anything is read or erased), the whole flash is read through the stub and downloaded as
   `esp32-backup-<date>.bin` (likewise `esp32s3-` / `esp32c3-`) with the same content check (image
   magic at 0x0, or at 0x1000 on the classic ESP32, and not uniform), and only then erase, write,
   reset and REPL-check. Firmware is the official MicroPython v1.29.0 stable generic build per chip
   from micropython.org, self-hosted in `src/assets/esp32/` with its MIT license, size and SHA-256
   pinned in `src/hardware/esp-flash.ts` and checked before erase: `ESP32_GENERIC` (1,790,544
   bytes) written at **0x1000**, `ESP32_GENERIC_S3` (1,783,296 bytes) and `ESP32_GENERIC_C3`
   (1,754,736 bytes) written at **0x0**, offsets from the MicroPython download pages. The ROM
   fallback of decision 6 stays ESP8266-only; the ESP32 family stub reads flash normally, and a
   failed backup there stops before erase. Not yet tested on a real board: the §6 checklist is owed
   on the owner's DevKit.
9. **Failure is recoverable.** The ESP8266 ROM bootloader cannot be overwritten, so a flash that
   fails halfway leaves a board that can simply be installed again; the error messages say so and
   name the next step (cable, RST button, close the other app) in English and Indonesian.

## Consequences

- A board with an old Arduino program can be turned into a MicroPython board inside EduBlock, with
  its old flash kept as a file the teacher can restore with esptool.
- Reading a full 4 MB backup takes a while even at 460800 baud; the progress bar shows the stage
  (backup, erasing, writing, checking) so the wait is explained.
- Not yet tested on a real board: the HARDWARE.md §6 checklist for the installer (backup download,
  erase, flash, REPL answer, Run the test program) is owed on the owner's ESP8266 and ESP32 DevKit,
  and the board profiles stay `planned` until it passes.
