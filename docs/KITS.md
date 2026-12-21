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

Not yet in the kits: EDU:BIT's event blocks ("on IR sensor triggered", "on potentiometer…"); they need event
blocks in extensions (next step).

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
