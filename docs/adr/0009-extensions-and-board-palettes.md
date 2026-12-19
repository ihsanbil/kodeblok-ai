# ADR-0009: Extensions (data-only manifests) and a palette per board

- Status: accepted (owner, 2026-12-19)
- Owner's words: "Extension maupun plug-in it fitur wajib"; "Zoombit, edubit rekabit dan masih banyak lainnya harus
  wajib ada"; "Ketika saya pilih board esp32 ya otomatis menyesuaikan code codenya"; "Berlaku untuk board lainnya".

## Context
Students use modules (NeoPixel, servo, sensors, screens) and school robot kits on top of a micro:bit or an ESP32.
The micro:bit block editor adds these as extensions. Each board can also do different things: an ESP32 has WiFi,
Bluetooth and touch pins, an Arduino Uno has none of them, and only the micro:bit has the 5×5 screen and radio.

## Decision
1. **Extensions are manifests, data only.** A manifest (`src/extensions/manifest.ts`) gives an id, names in English
   and Indonesian, a colour, the boards it works with, and up to 40 blocks. Each block has words with `%1…`, argument
   types (number, text, pin, colour, dropdown) and what it does in the simulator, picked from a fixed list
   (`SIM_ACTIONS`: print, sensor, pin read/write, servo, NeoPixel strip, motor, drive, light, none). An optional
   MicroPython text per block is stored for uploading in phase R1/R2 and never run in the browser.
2. **No code from an extension ever runs.** Generated code only calls `api.ext(extension, block, values)`; the engine
   looks the block up and does its action. Manifests from a file or an https link go through the same check
   (`parseManifest`); fields that are not data are dropped; size ≤ 64 KB; 10 s time-out; the link's site is shown
   before loading; a loaded extension can't replace a built-in one. A project keeps the checked copy of the
   extensions it brought along (`customExtensions`, at most 10), so it opens anywhere without the link.
3. **Built-in extensions**: NeoPixel, servo, ultrasonic, DHT, I2C LCD, OLED, robot motors, and the Cytron kits
   REKA:BIT, ZOOM:BIT and EDU:BIT. The kits' block words, channels and pins follow Cytron's own MakeCode extensions
   (pxt-rekabit, pxt-zoombit, pxt-edubit; MIT License, credited in Help → About). Kit names are used only to say what
   the blocks are for. Other school kits are listed in `docs/KITS.md` with their licences and priority.
4. **A palette per board.** The micro:bit keeps its own categories (ADR-0008). Every other board's palette is built
   from what it can do (`BoardProfile.caps`: wifi, ble, touch, temp, led): Basic, Input, Pins (GPIO, ADC), PWM
   (duty, frequency, servo, tone), Touch, WiFi, Web, MQTT, Bluetooth, Time, then the shared categories. A new board
   only needs a profile with its pins and caps.
5. **Changing the board never breaks a project.** Blocks the new board can't run are switched off with their own
   disabled reason and a warning ("This block does not work on …"); they are switched on again on a board that can
   run them. The gallery shows only the extensions that work with the project's board.
6. **The network is simulated in the browser.** WiFi, web, MQTT and Bluetooth blocks show what they would do in the
   Console and the board panel; nothing is sent. MQTT has a small in-browser broker: a program gets messages on
   topics it subscribed to, from itself or from the panel. Real connections come with the board drivers (R2/R3) and
   a broker set by the teacher (K3).

## Consequences
- Adding a module or kit is a manifest, not code, so it can't break the app or reach the network.
- Extensions can't do what the fixed actions can't show; new kinds of hardware need a new action in the engine,
  reviewed like any code change.
- Kits are not tested on real hardware until a class has them (owner has a micro:bit and an ESP32).
