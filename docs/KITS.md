# Kits and modules: what EduBlock supports

Owner, 2026-12-19: "Zoombit, edubit rekabit dan masih banyak lainnya harus wajib ada". Extensions are data-only
manifests (ADR-0009). A kit's blocks follow its maker's MakeCode extension where its licence allows it (all below are
MIT; checked 2026-12-19 in each repository's LICENSE file). Kit names only say what the blocks are for.

"Tested" means tried on the real kit. The owner has a micro:bit and an ESP32, and none of these kits yet, so every kit
is **not tested on real hardware**; the blocks work in the simulator.

## Built in now

| Extension | Boards | Source of block words and pins | Licence | Real-kit test |
| --- | --- | --- | --- | --- |
| REKA:BIT (Cytron) | micro:bit | CytronTechnologies/pxt-rekabit | MIT | not tested (no kit) |
| ZOOM:BIT (Cytron) | micro:bit | CytronTechnologies/pxt-zoombit | MIT | not tested (no kit) |
| EDU:BIT (Cytron) | micro:bit | CytronTechnologies/pxt-edubit | MIT | not tested (no kit) |
| NeoPixel | micro:bit, ESP32, ESP8266, Pico | our own | — | ESP32 and micro:bit possible with a strip |
| Servo, ultrasonic, DHT, LCD, OLED, robot motors | per extension | our own | — | needs the module |

On a real micro:bit (MicroPython, `src/codegen/micropython-cytron.ts`): **every REKA:BIT, ZOOM:BIT and EDU:BIT block**,
with the registers, pins and numbers of Cytron's own extensions (pxt-rekabit, pxt-zoombit, pxt-edubit):

| Part | On the board |
| --- | --- |
| Driver chip | I2C 0x08; servos S1–S4 = registers 1–4 (pulse `position * 20 / 18 + 50`, 0 = off); M1 = 5/6, M2 = 7/8 (A forward, B backward, both 0 = brake); power 13, low battery 14, input voltage 12 (÷ 10). Motors brake and servos switch off when the program starts |
| Colour LEDs | NeoPixel strip of 2 on P8 in RGB order (red and green swapped for MicroPython's neopixel); brightness 0–255, starts at 25 |
| ZOOM:BIT | left motor M1, right M2; headlights P13/P15; Maker Line analog on P1 (Cytron's ranges); ultrasonic trig P2, echo P12, 255 cm with no echo, one reading per 200 ms |
| EDU:BIT | its own register map on the same I2C 0x08: servos S1–S3 = 1–3, M1 = 4/5, M2 = 6/7, input voltage 11, power 12, low battery 13; traffic light P14/P15/P16; sound P1 and potentiometer P2 (analog); IR P8 (1 = triggered); 4 colour LEDs on P13, rainbow red, yellow, green, indigo |

When the robot's power switch is off the chip does not answer: the micro:bit scrolls "Turn on the robot power" once
instead of stopping with an error. One change from Cytron: "line position" reports 0 (the middle) when no sensor or
every sensor sees the line, as their comment says, where their code returns 512, outside the -100 to 100 range.
Not done from Cytron's extension: the background check that restarts the micro:bit when the power switch is turned
off and on again.

The Ultrasonic extension's distance block also runs on real boards (micro:bit, ESP32/ESP8266, Pico; trig and echo may
be one pin on a micro:bit). Distance blocks report the far end, never 0, when nothing is in front (HARDWARE.md §5).
**Not yet tested on a real kit.**

The other built-in extensions on real boards (`src/codegen/micropython-drivers.ts`, drivers written for EduBlock from
the chips' datasheets):

| Extension | micro:bit | ESP32/ESP8266/Pico |
| --- | --- | --- |
| NeoPixel | ✅ (the "NeoPixel at pin" block starts the strip) | ✅ |
| Servo | ✅ 0.5–2.5 ms pulse; stop = no pulse | ✅ same |
| Ultrasonic | ✅ | ✅ (separate trig and echo pins) |
| DHT | — (not offered) | ✅ DHT11, at most one reading per second |
| LCD 16×2 | ✅ I2C backpack PCF8574 at 0x27 or 0x3F | ✅ on the board's own SDA/SCL pins |
| OLED | ⬜ stand-in: the micro:bit's MicroPython has no framebuf | ✅ SSD1306 128×64 at 0x3C |
| Robot motors | ✅ new block "motor pins: left … right …" for a two-pin driver (L9110S, DRV8833, L298N with ENA/ENB jumpers): one PWM pin per direction; speed −100 to 100 % | ✅ same, PWM at 1 kHz |

A screen that does not answer says "Check the screen cable" once (on the micro:bit's display, or in the Console)
instead of stopping the program; a motor block before the pins block says "Add the motor pins block first" once. A
block with several pins starts with different pins in the palette. DHT22 is not read yet (its data format differs). Arduino boards (C++) are not
covered. Not yet tested on real modules.

Not yet in the kits: EDU:BIT's event blocks ("on IR sensor triggered", "on potentiometer…"); they need event
blocks in extensions (next step).

## Kit missions (owner 2026-12-22: "Buat misi Zoombit Edubit")

`content/missions/zoombit.json` (41 missions) and `content/missions/edubit.json` (26 missions) are their own mission
categories, written in our own words from the lesson list of the teachers' curriculum sheet ("Materi Zoombit 2023",
"Materi Zoombit", "Materi Edubit 2024"); the sheet's project links were only read as ideas. A category lists the
extensions it needs (`exts`), a mission may add more (the gate and lift missions add REKA:BIT for the servo).
Starting a mission adds them to the project, so the steps' blocks are in the palette.

The "Materi Edubit 2024" tab repeats the ZOOM:BIT lesson titles, so each lesson was fitted to what EDU:BIT has
(traffic light, sound sensor, potentiometer, IR sensor, motors, servos, colour LEDs); the mission says so in its
"adapted" note where a part is replaced.

Lessons left out, and why:

| Kit | Lesson (sheet code) | Why |
| --- | --- | --- |
| ZOOM:BIT | Moving With Clap (RZ-STR-STEAM-011) | needs the micro:bit microphone, which has no block yet |
| ZOOM:BIT | Wall Followers 2 Sensor (RZ-INT-STEAM-006) | needs a second distance sensor |
| ZOOM:BIT | Roger, Roger (RZ-ADV-STEAM-002), Remote Auto and change modes (RZ-ADV-STEAM-005), Remote Audio (RZ-ADV-STEAM-006), remote skip car (RZ-ADV-STEAM-012) | need a second micro:bit as a radio remote; the button versions are "Two modes with buttons" and "Drive it or let it drive" |
| ZOOM:BIT | Alarm Clock, Weather, Time Machine, Remote bluetooth (older "Materi Zoombit" tab) | micro:bit lessons without the car, or a phone app over Bluetooth |
| EDU:BIT | Maze solving, Line follower simple and smooth, Car Following, Stay on Track, Wall follower, Wall Followers 2 Sensor, Human Following, Fall arrest, Line following Obstacle | need line or distance sensors that EDU:BIT does not have |
| EDU:BIT | Roger roger, Remote Bluetooth Auto, Remote Auto and change modes, Remote Audio, Remote bluetooth and obstacle avoidance random | need a radio or Bluetooth remote |

Rows of the sheet without a title (RZ-BEG-STEAM-012 and RZ-INT-STEAM-002 for ZOOM:BIT, RZ-INT-STEAM-012 and
RZ-ADV-STEAM-004 for EDU:BIT) have no mission. No kit mission has been tried on a real kit.

## Guided component catalog (ADR-0011, implemented in the simulator, R4.6)

The owner accepted guided components and wiring on 2026-12-21, and the MVP catalog below is implemented in the
simulator (roadmap R4.6): Components/Komponen panel with gallery and cards, pin picker, labelled wires on the bench,
electrical validation and a printable wiring checklist, with manual origin on every instance. It is separate from
the extensions above: an extension is a data-only block category, while a component is a stored device instance
with terminals, wiring, settings and status. Existing servo, NeoPixel, ultrasonic, DHT, LCD, OLED, robot-motor and
kit extensions are planned to map onto the same component cards in R6.1, without giving extensions a way to run code
and without breaking old projects. There is no board detection and no ESP8266 upload yet.

| Component | Simulator role | Hardware test status |
| --- | --- | --- |
| External LED | Digital/PWM output with a series resistor always drawn | not tested as a component; needs the class LED and resistor |
| Relay | Control signal, active level and contact state shown separately; teacher warning | not tested; needs the exact relay module |
| Low-voltage lamp | Load switched through the relay contact; not a mains lamp | not tested; needs the low-voltage lamp and relay module |
| Active buzzer | Fixed-tone output, polarity and current checked | not tested; needs the exact buzzer module |
| Passive buzzer | PWM/tone output with frequency shown | not tested; needs the exact buzzer |
| Button | Press, hold and lock-on simulator input; pull-up/pull-down explicit | not tested as a component |
| Potentiometer | Analog slider plus numeric value | not tested as a component |
| LDR | Dark-to-light analog control with divider resistor drawn | not tested; needs the class LDR and fixed resistor |
| MQ2 | Analog AO control, optional DO, raw value only, voltage and warm-up warnings | not tested; needs the exact MQ2 module and teacher voltage check |
| PIR | Motion/no-motion switch with settling-time note | not tested; needs the exact PIR module |

A project is limited to 12 component instances in the MVP. The first simulator proof is the `mq2led` starter:
ESP8266 with MQ2 on A0 + LED on D1; that does not claim ESP8266 upload or detection. The first real-board proof is
ESP32. Every component above stays "not yet tested on a real board" until the exact module is tried and the
HARDWARE.md §6 checklist is recorded.

## Next, by priority (used in schools in Indonesia and the region)

| # | Kit | Maker's extension | Licence | Note |
| --- | --- | --- | --- | --- |
| 1 | MOTION:BIT, Maker Line | CytronTechnologies/pxt-motionbit, pxt-maker-line | MIT | same maker as above |
| 2 | Maqueen / Maqueen Plus (DFRobot) | DFRobot/pxt-maqueen, pxt-DFRobot_MaqueenPlus_v20 | MIT | very common robot car |
| 3 | Cutebot / Cutebot Pro (Elecfreaks) | elecfreaks/pxt-cutebot, pxt-cutebot-pro | MIT | common robot car |
| 4 | Nezha, Planet X sensors (Elecfreaks) | elecfreaks/pxt-nezha, pxt-PlanetX | MIT | LEGO-compatible kit and sensors |
| 5 | Robotbit, Powerbrick (Kittenbot) | KittenBot/pxt-robotbit, pxt-powerbrick | MIT | common in Asia |
| 6 | TPBot (Elecfreaks) | elecfreaks/pxt-tpbot | MIT | |
| 7 | Kitronik motor driver, :MOVE mini | KitronikLtd/pxt-kitronik-motor-driver, pxt-kitronik-move-motor | MIT | |
| 8 | BitBot (4tronix) | 4tronix/BitBot | MIT | |
| 9 | Keyestudio and Yahboom kits | to be checked | unknown | check each repository's licence first |

Each new kit: read the maker's extension, write a manifest with our own definitions, add a line to Help → About,
test in the simulator, and mark it "not tested" until someone tries it on the real kit.
