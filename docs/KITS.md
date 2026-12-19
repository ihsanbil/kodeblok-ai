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
