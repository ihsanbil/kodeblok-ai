/* Board profiles: data only (no driver code yet). A board that uses a chip family that already has a driver only
   needs a profile here. Drivers, firmware and board blocks come in later phases (docs/ROADMAP.md, R1–R5).
   Names of boards are only used to say what EduBlock works with (AGENTS.md "Law & trademarks"). */

import type { BoardCap } from '../blocks/catalog';
import { PIN_METADATA_NOTES, PIN_PROFILES, type PinProfile, type PinRole } from './pins';

export type { PinProfile, PinRole } from './pins';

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
  /** pins a program may switch on and off: the child-safe outputs from the pin metadata */
  outPins: readonly string[];
  /** pins for a push button wired to ground, read with the chip's own pull-up resistor */
  buttonPins: readonly string[];
  /** physical pin metadata (R4.4): the source the lists above are derived from */
  pinProfiles: readonly PinProfile[];
  /** variant uncertainty that applies to the whole board profile */
  pinMetadataNote?: string;
  /** the highest value "analog read" gives: 1023 (10-bit) or 4095 (the ESP32's 12-bit ADC) */
  analogMax: number;
  /** the pin of the built-in LED, when the board has a plain one */
  ledPin?: string;
  /** the built-in LED lights when its pin is LOW (common on ESP8266 D4 and ESP32-C3 GPIO8 boards) */
  ledActiveLow?: boolean;
  /** the voltage of its pins: 3.3 or 5 */
  volt: 3.3 | 5;
  /** the main chip, as printed on it */
  chip: string;
  /** a real board of this kind can run the program over a USB cable: 'micropython' = MicroPython raw REPL
      over Web Serial (docs/adr/0010, docs/adr/0013), 'microbit-flash' = WebUSB flash of a MicroPython
      .hex (docs/adr/0012), 'firmata' = live pin control over Web Serial, the program runs in the
      browser (docs/adr/0015) */
  device?: 'micropython' | 'microbit-flash' | 'firmata';
}
/** pins a program may switch on and off */
export const outPinsOf = (b: BoardProfile): readonly string[] => b.outPins;
/** pins for a push button */
export const buttonPinsOf = (b: BoardProfile): readonly string[] => b.buttonPins;
/** the board's general digital pin list */
export const pinsOf = (b: BoardProfile): readonly string[] => b.pins;
export const analogPinsOf = (b: BoardProfile): readonly string[] => b.analogPins;
export const touchPinsOf = (b: BoardProfile): readonly string[] => b.touchPins;
/** exposed pins that can be read digitally, including analog pins that also read digitally */
export const digitalInPinsOf = (b: BoardProfile): readonly string[] =>
  b.pinProfiles.filter((p) => p.exposed && p.roles.includes('digital-in')).map((p) => p.id);
/** exposed pins with an internal pull resistor, for the set-pull block; pull-up pins first, so the
    block's default "up" starts on a pin that has one (ESP8266 D0 is pull-down only) */
export const pullPinsOf = (b: BoardProfile): readonly string[] =>
  b.pinProfiles
    .filter((p) => p.exposed && p.roles.includes('digital-in') && (p.pullUp || p.pullDown))
    .sort((a, c) => Number(c.pullUp ?? false) - Number(a.pullUp ?? false))
    .map((p) => p.id);
/** child-safe PWM pins: PWM-capable and recommended as outputs */
export const pwmPinsOf = (b: BoardProfile): readonly string[] =>
  b.pinProfiles.filter((p) => p.exposed && p.recommendedOutput && p.roles.includes('pwm')).map((p) => p.id);

export type PinChoiceRole = PinRole | 'digital' | 'button' | 'any';
/** palette choices for one role; 'any' keeps the old general pin list for legacy extension manifests */
export function pinsWithRole(b: BoardProfile, role: PinChoiceRole): readonly string[] {
  switch (role) {
    case 'any':
      return b.pins;
    case 'digital':
      return digitalInPinsOf(b).filter((id) => outPinsOf(b).includes(id));
    case 'digital-in':
      return digitalInPinsOf(b);
    case 'digital-out':
      return outPinsOf(b);
    case 'analog-in':
      return analogPinsOf(b);
    case 'pwm':
      return pwmPinsOf(b);
    case 'touch':
      return touchPinsOf(b);
    case 'button':
      return buttonPinsOf(b);
    default:
      return b.pinProfiles.filter((p) => p.exposed && p.roles.includes(role)).map((p) => p.id);
  }
}
/** find a pad by its printed label, an alias (D1 = GPIO5) or its physical identity */
export const pinProfileOf = (b: BoardProfile, name: string): PinProfile | undefined =>
  b.pinProfiles.find((p) => p.id === name || p.physicalId === name || p.aliases.includes(name));
/** true when two names are the same physical pad, so wiring conflicts cannot hide behind an alias */
export function samePhysicalPin(b: BoardProfile, a: string, c: string): boolean {
  const pa = pinProfileOf(b, a);
  const pc = pinProfileOf(b, c);
  return !!pa && !!pc && pa.physicalId === pc.physicalId;
}
const range = (prefix: string, nums: number[]) => nums.map((n) => prefix + n);

type BoardSeed = Omit<
  BoardProfile,
  'pins' | 'analogPins' | 'touchPins' | 'outPins' | 'buttonPins' | 'pinProfiles' | 'pinMetadataNote'
> & {
  /** presentation order kept from the pre-metadata lists; membership comes from pin metadata */
  touchOrder?: readonly string[];
  buttonOrder?: readonly string[];
};
const BOARD_SEEDS: readonly BoardSeed[] = [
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
    caps: [],
    touchOrder: [],
    analogMax: 1023,
    device: 'microbit-flash'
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
    caps: ['wifi', 'ble', 'touch', 'temp', 'led'],
    touchOrder: range('GPIO', [4, 2, 15, 13, 12, 14, 27, 33, 32]),
    /* pins that are safe to drive on a DevKit: no boot-strapping, flash or input-only pins */
    /* GPIO0 is the BOOT button on the board itself */
    buttonOrder: range('GPIO', [0, 13, 14, 27]),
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
    caps: ['wifi', 'ble', 'touch', 'temp', 'led'],
    touchOrder: range('GPIO', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]),
    buttonOrder: range('GPIO', [0, 4, 5, 6, 7]),
    analogMax: 4095,
    ledPin: 'GPIO48',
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
    caps: ['wifi', 'ble', 'temp', 'led'],
    touchOrder: [],
    analogMax: 4095,
    /* GPIO9 is the BOOT button on the board itself */
    buttonOrder: range('GPIO', [9, 0, 1, 2, 3, 10]),
    ledPin: 'GPIO8',
    ledActiveLow: true,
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
    caps: ['wifi', 'led'],
    touchOrder: [],
    analogMax: 1023,
    ledPin: 'D4',
    ledActiveLow: true,
    device: 'micropython'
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
    caps: ['wifi', 'led'],
    touchOrder: [],
    analogMax: 1023,
    ledPin: 'D4',
    ledActiveLow: true,
    device: 'micropython'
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
    caps: ['temp', 'led'],
    touchOrder: [],
    analogMax: 1023,
    ledPin: 'GP25',
    device: 'micropython'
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
    caps: ['wifi', 'ble', 'temp', 'led'],
    touchOrder: [],
    analogMax: 1023,
    device: 'micropython'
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
    caps: ['led'],
    touchOrder: [],
    analogMax: 1023,
    /* the LED marked L is wired to pin 13 */
    ledPin: 'D13',
    device: 'firmata'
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
    caps: ['led'],
    touchOrder: [],
    analogMax: 1023,
    ledPin: 'D13',
    device: 'firmata'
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
    caps: ['led'],
    touchOrder: [],
    analogMax: 1023,
    ledPin: 'D13',
    device: 'firmata'
  }
];

const ordered = (ids: string[], order?: readonly string[]): string[] =>
  order ? [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b)) : ids;
function deriveBoard(seed: BoardSeed): BoardProfile {
  const pinProfiles = PIN_PROFILES[seed.id] ?? [];
  const ids = (pick: (p: PinProfile) => boolean) => pinProfiles.filter(pick).map((p) => p.id);
  const { touchOrder, buttonOrder, ...rest } = seed;
  return {
    ...rest,
    pinProfiles,
    pinMetadataNote: PIN_METADATA_NOTES[seed.id],
    pins: ids((p) => p.listed),
    // ADC2 pins keep their analog role in metadata but are not offered: they stop working while WiFi is on.
    analogPins: ids((p) => p.exposed && p.roles.includes('analog-in') && !p.adc?.wifiConflict),
    touchPins: ordered(
      ids((p) => p.recommendedTouch === true),
      touchOrder
    ),
    outPins: ids((p) => p.exposed && p.recommendedOutput === true),
    buttonPins: ordered(
      ids((p) => p.exposed && p.recommendedButton === true),
      buttonOrder
    )
  };
}
export const BOARDS: readonly BoardProfile[] = BOARD_SEEDS.map(deriveBoard);

export const DEFAULT_BOARD = 'microbit';
export const BOARD_IDS: readonly string[] = BOARDS.map((b) => b.id);
export const boardById = (id: string): BoardProfile => BOARDS.find((b) => b.id === id) ?? (BOARDS[0] as BoardProfile);
