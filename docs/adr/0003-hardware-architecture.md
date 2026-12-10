# ADR-0003: Board drivers + transports + protocol; MicroPython first

- Status: Accepted (approved by the product owner 2026-12-09)
- Date: 2026-12-09

## Context
The product owner wants many boards and robot kits, with Live and Upload modes. Without an architecture that separates
these concerns, every new board would touch the editor, runtime and UI.

## Decision
1. Separate three layers: **Transport** (WebUSB/Web Serial/Web Bluetooth), **BoardDriver** (connection, firmware,
   upload) and **HardwareExtension** (blocks + generators). Robot kits = extensions on top of a board driver.
2. Live mode uses **KSP**, our own simple text protocol, for boards running KodeBlok's MicroPython firmware; Arduino
   uses standard **Firmata**.
3. Upload mode prefers **MicroPython** (micro:bit, ESP32, Pico) because it needs no server-side compilation. C++ only
   for AVR Arduino, through a compile server.
4. In Live mode, sensors are read from a subscription cache, not a request per block.
5. Every driver has tests with `MockTransport`; a new board is shown to students only after passing the HARDWARE.md §6
   checklist.

## Rejected options
- One compact binary protocol for every board: faster, but hard to debug and a poor fit for Arduino, which already has
  Firmata.
- Running every program on the board (Upload only): loses the board ↔ sprite interaction that is the main attraction.

## Consequences
- Each MicroPython board needs versioned KodeBlok firmware, plus a firmware update flow.
- micro:bit Bluetooth needs different firmware (micro:bit MicroPython doesn't support BLE) — Phase 2 spike.
- The Arduino compile server adds cost & security risk; postponed to Phase 4.
