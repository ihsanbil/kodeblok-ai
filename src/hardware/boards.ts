/* Board profiles: data only (no driver code yet). A board that uses a chip family that already has a driver only
   needs a profile here. Drivers, firmware and board blocks come in later phases (docs/ROADMAP.md, R1–R5).
   Names of boards are only used to say what EduBlock works with (AGENTS.md "Law & trademarks"). */

import type { BoardCap } from '../blocks/catalog';

export type BoardFamily = 'microbit' | 'esp' | 'rp2' | 'avr';
export type Transport = 'webusb' | 'webserial' | 'webbluetooth';
/** planned = chosen for EduBlock but not built yet; tested = passed the real-board checklist (HARDWARE.md §6) */
export type BoardStatus = 'planned' | 'tested';

export interface BoardProfile {
  /** stored in project files: never translated, never renamed */
  id: string;
  name: string;
  family: BoardFamily;
  /** the language the program is turned into when it is uploaded */
  upload: 'micropython' | 'cpp';
  transports: readonly Transport[];
  status: BoardStatus;
  /** roadmap phase in which the board gets its driver */
  phase: string;
  /** pin names for the Pins blocks, as printed on the board or its usual pin map */
  pins: readonly string[];
  /** pins that can read an analog value */
  analogPins: readonly string[];
  /** what the board can do beyond pins: its palette is built from this (catalog.ts boardCats) */
  caps: readonly BoardCap[];
  /** pins that sense a finger */
  touchPins: readonly string[];
  /** pins a program may switch on and off (default: every pin). ESP32: only pins that are safe to drive. */
  outPins?: readonly string[];
  /** pins for a push button wired to ground, read with the chip's own pull-up resistor (default: every pin) */
  buttonPins?: readonly string[];
  /** the highest value "analog read" gives: 1023 (10-bit) or 4095 (the ESP32's 12-bit ADC) */
  analogMax: number;
  /** the pin of the built-in LED, when the board has a plain one */
  ledPin?: string;
  /** the voltage of its pins: 3.3 or 5 */
  volt: 3.3 | 5;
  /** the main chip, as printed on it */
  chip: string;
  /** a real board of this kind can run the program over a USB cable, as MicroPython (docs/adr/0010) */
  device?: 'micropython';
}
/** pins a program may switch on and off */
export const outPinsOf = (b: BoardProfile): readonly string[] => b.outPins ?? b.pins;
/** pins for a push button */
export const buttonPinsOf = (b: BoardProfile): readonly string[] => b.buttonPins ?? b.pins;
const range = (prefix: string, nums: number[]) => nums.map((n) => prefix + n);
const MICROBIT_PINS = range('P', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 19, 20]);
const ESP32_PINS = range('GPIO', [2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33]);
/* ADC1 only: ADC2 stops working while WiFi is on */
const ESP32_ADC = range('GPIO', [32, 33, 34, 35]);
const S3_PINS = range('GPIO', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 21, 38, 47, 48]);
const ESP8266_PINS = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'];
const PICO_PINS = range(
  'GP',
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 26, 27, 28]
);
const UNO_PINS = range('D', [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
const C3_PINS = range('GPIO', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 21]);
const MEGA_PINS = range(
  'D',
  Array.from({ length: 52 }, (_, i) => i + 2)
);

export const BOARDS: readonly BoardProfile[] = [
  {
    id: 'microbit',
    volt: 3.3,
    chip: 'nRF52833',
    name: 'micro:bit (V1 / V2)',
    family: 'microbit',
    upload: 'micropython',
    transports: ['webusb', 'webbluetooth'],
    status: 'planned',
    phase: 'R1',
    pins: MICROBIT_PINS,
    analogPins: range('P', [0, 1, 2, 3, 4, 10]),
    caps: [],
    touchPins: [],
    analogMax: 1023
  },
  {
    id: 'esp32',
    volt: 3.3,
    chip: 'ESP32',
    name: 'ESP32 DevKit',
    family: 'esp',
    upload: 'micropython',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R2',
    pins: ESP32_PINS,
    analogPins: ESP32_ADC,
    caps: ['wifi', 'ble', 'touch', 'temp', 'led'],
    touchPins: range('GPIO', [4, 2, 15, 13, 12, 14, 27, 33, 32]),
    /* pins that are safe to drive on a DevKit: no boot-strapping, flash or input-only pins */
    outPins: range('GPIO', [2, 4, 5, 18, 19, 21, 22, 23]),
    /* GPIO0 is the BOOT button on the board itself */
    buttonPins: range('GPIO', [0, 13, 14, 27]),
    analogMax: 4095,
    ledPin: 'GPIO2',
    device: 'micropython'
  },
  {
    id: 'esp32s3',
    volt: 3.3,
    chip: 'ESP32-S3',
    name: 'ESP32-S3 DevKit',
    family: 'esp',
    upload: 'micropython',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R2',
    pins: S3_PINS,
    analogPins: range('GPIO', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    caps: ['wifi', 'ble', 'touch', 'temp', 'led'],
    touchPins: range('GPIO', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]),
    buttonPins: range('GPIO', [0, 4, 5, 6, 7]),
    analogMax: 4095,
    device: 'micropython'
  },
  {
    id: 'esp32c3',
    volt: 3.3,
    chip: 'ESP32-C3',
    name: 'ESP32-C3 SuperMini',
    family: 'esp',
    upload: 'micropython',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R2',
    pins: C3_PINS,
    analogPins: range('GPIO', [0, 1, 2, 3, 4]),
    caps: ['wifi', 'ble', 'temp', 'led'],
    touchPins: [],
    analogMax: 4095,
    /* GPIO9 is the BOOT button on the board itself */
    buttonPins: range('GPIO', [9, 0, 1, 2, 3, 10]),
    device: 'micropython'
  },

  {
    id: 'esp8266',
    volt: 3.3,
    chip: 'ESP8266',
    name: 'ESP8266 NodeMCU',
    family: 'esp',
    upload: 'micropython',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R2',
    pins: ESP8266_PINS,
    analogPins: ['A0'],
    caps: ['wifi', 'led'],
    touchPins: [],
    analogMax: 1023
  },
  {
    id: 'd1mini',
    volt: 3.3,
    chip: 'ESP8266',
    name: 'Wemos D1 mini',
    family: 'esp',
    upload: 'micropython',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R2',
    pins: ESP8266_PINS,
    analogPins: ['A0'],
    caps: ['wifi', 'led'],
    touchPins: [],
    analogMax: 1023
  },

  {
    id: 'pico',
    volt: 3.3,
    chip: 'RP2040',
    name: 'Raspberry Pi Pico',
    family: 'rp2',
    upload: 'micropython',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R5',
    pins: PICO_PINS,
    analogPins: range('GP', [26, 27, 28]),
    caps: ['temp', 'led'],
    touchPins: [],
    analogMax: 1023
  },
  {
    id: 'picow',
    volt: 3.3,
    chip: 'RP2040',
    name: 'Raspberry Pi Pico W',
    family: 'rp2',
    upload: 'micropython',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R5',
    pins: PICO_PINS,
    analogPins: range('GP', [26, 27, 28]),
    caps: ['wifi', 'ble', 'temp', 'led'],
    touchPins: [],
    analogMax: 1023
  },

  {
    id: 'uno',
    volt: 5,
    chip: 'ATmega328P',
    name: 'Arduino Uno',
    family: 'avr',
    upload: 'cpp',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R5',
    pins: UNO_PINS,
    analogPins: range('A', [0, 1, 2, 3, 4, 5]),
    caps: ['led'],
    touchPins: [],
    analogMax: 1023,
    /* the LED marked L is wired to pin 13 */
    ledPin: 'D13'
  },
  {
    id: 'nano',
    volt: 5,
    chip: 'ATmega328P',
    name: 'Arduino Nano',
    family: 'avr',
    upload: 'cpp',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R5',
    pins: UNO_PINS,
    analogPins: range('A', [0, 1, 2, 3, 4, 5, 6, 7]),
    caps: ['led'],
    touchPins: [],
    analogMax: 1023,
    ledPin: 'D13'
  },
  {
    id: 'mega',
    volt: 5,
    chip: 'ATmega2560',
    name: 'Arduino Mega 2560',
    family: 'avr',
    upload: 'cpp',
    transports: ['webserial'],
    status: 'planned',
    phase: 'R5',
    pins: MEGA_PINS,
    analogPins: range(
      'A',
      Array.from({ length: 16 }, (_, i) => i)
    ),
    caps: ['led'],
    touchPins: [],
    analogMax: 1023,
    ledPin: 'D13'
  }
];
export const DEFAULT_BOARD = 'microbit';
export const BOARD_IDS: readonly string[] = BOARDS.map((b) => b.id);
export const boardById = (id: string): BoardProfile => BOARDS.find((b) => b.id === id) ?? (BOARDS[0] as BoardProfile);
