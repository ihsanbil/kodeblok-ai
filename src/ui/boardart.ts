/* Our own drawings of the boards other than the micro:bit (owner 2026-12-19: "Ya anehnya kamu kok board nya sama di
   project kita"). Each drawing follows the board's real shape and pin layout closely enough that a student finds the
   pins on the real board: an ESP32 DevKit with its 3.3 V GPIO pins and WiFi module, a NodeMCU with D0–D8, a Pico
   with GP0–GP28, an Uno with digital 0–13, analog A0–A5 and its 5 V header. Drawn here from shapes and text; no
   maker's logo, artwork or brand name is copied. A pin a program drives lights up, and so does the built-in LED. */
import { pinProfileOf, type BoardProfile, type PinProfile } from '../hardware/boards';
import { board } from '../runtime/engine';
import { ledIsOn, outputIsHigh, peekPinState } from '../hardware/pin-state';
import { t } from '../i18n';

const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;

function mk(parent: Element, tag: string, a: Attrs, text?: string): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  parent.append(e);
  return e;
}

/**
 * a row of header pins with their labels
 * @param id turns a printed label into the pin's name in the blocks, or '' for a power or system pin
 */
const padCounts = new WeakMap<Element, Map<string, number>>();
/** unique physical identity for one drawn pad; repeated GND/3V3 pads get numbered identities */
function physicalId(svg: Element, label: string, pin: string): string {
  if (pin) return pin;
  if (label === 'TX 1' || label === 'TX1') return 'D1';
  if (label === 'RX 0' || label === 'RX0') return 'D0';
  if (['TX', 'RX', 'VP', 'VN', 'SD0', 'SD1', 'SD2', 'SD3', 'CMD', 'CLK'].includes(label)) return label;
  const counts = padCounts.get(svg) ?? new Map<string, number>();
  padCounts.set(svg, counts);
  const n = (counts.get(label) ?? 0) + 1;
  counts.set(label, n);
  return `${label}-${n}`;
}
const NETS: Record<string, string> = {
  GND: 'GND',
  '3V3': '3V3',
  '3.3V': '3V3',
  '5V': '5V',
  VIN: 'VIN',
  VBUS: 'VBUS',
  VSYS: 'VSYS'
};

function header(
  svg: Element,
  o: { x: number; y: number; pitch: number; labels: readonly string[]; id: (l: string) => string; above: boolean },
  opt: { font?: number; rotate?: boolean; castellated?: boolean } = {}
): void {
  const font = opt.font ?? 8;
  o.labels.forEach((label, i) => {
    if (label === '') return;
    const x = o.x + i * o.pitch;
    const pin = o.id(label);
    const g = mk(svg, 'g', { class: pin ? 'hp io' : 'hp pwr' });
    if (pin) g.setAttribute('data-pin', pin);
    g.setAttribute('data-physical-id', physicalId(svg, label, pin));
    g.setAttribute('data-side', o.above ? 'bottom' : 'top');
    if (NETS[label]) g.setAttribute('data-net', NETS[label]);
    if (opt.castellated) mk(g, 'circle', { cx: x, cy: o.y, r: 4.6, class: 'hpad' });
    else mk(g, 'rect', { x: x - 4.6, y: o.y - 4.6, width: 9.2, height: 9.2, rx: 1.5, class: 'hpad' });
    mk(g, 'circle', { cx: x, cy: o.y, r: 2.2, class: 'hhole' });
    const ty = o.above ? o.y - 9 : o.y + 9 + font * 0.75;
    if (opt.rotate) {
      const t0 = mk(g, 'text', { x, y: o.y + (o.above ? -8 : 8), class: 'hlbl', 'font-size': font }, label);
      t0.setAttribute('transform', `rotate(-90 ${x} ${o.y + (o.above ? -8 : 8)})`);
      t0.setAttribute('text-anchor', o.above ? 'start' : 'end');
      t0.setAttribute('dominant-baseline', 'central');
    } else {
      /* a long label shrinks so it stays inside its own pin's width */
      const size = Math.min(font, (o.pitch * 1.7) / Math.max(1, label.length));
      mk(g, 'text', { x, y: ty, class: 'hlbl', 'font-size': +size.toFixed(1), 'text-anchor': 'middle' }, label);
    }
  });
}
const num = (prefix: string) => (l: string) => (/^\d+$/.test(l) ? prefix + l : '');

function frame(name: string, w: number, h: number): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('class', 'simboard simgeneric');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('{name} simulator', { name: name }));
  return svg;
}
/** a WiFi module: the metal can with the chip's name, and the antenna trace at its end */
function wifiModule(svg: Element, x: number, y: number, w: number, h: number, chip: string): void {
  mk(svg, 'rect', { x, y, width: w, height: h, rx: 3, class: 'modpcb' });
  const ant = Math.min(42, w * 0.28);
  mk(svg, 'path', {
    d: `M${x + 8} ${y + 10} h${ant - 16} v10 h-${ant - 18} v10 h${ant - 18} v10 h-${ant - 18} v10 h${ant - 18} v${h - 60}`,
    class: 'antenna'
  });
  mk(svg, 'rect', { x: x + ant, y: y + 6, width: w - ant - 6, height: h - 12, rx: 3, class: 'shield' });
  mk(
    svg,
    'text',
    { x: x + ant + (w - ant - 6) / 2, y: y + h / 2 + 5, class: 'chiplbl', 'text-anchor': 'middle' },
    chip
  );
}
function button(svg: Element, x: number, y: number, label: string, under = true): SVGElement {
  const g = mk(svg, 'g', { class: 'boardbtn' });
  mk(g, 'rect', { x: x - 8, y: y - 8, width: 16, height: 16, rx: 2, class: 'btnbody' });
  mk(g, 'circle', { cx: x, cy: y, r: 4.6, class: 'btntop' });
  mk(g, 'text', { x, y: under ? y + 17 : y - 11, class: 'silk', 'text-anchor': 'middle' }, label);
  return g;
}
function led(svg: Element, x: number, y: number, label: string, cls: string, builtIn = false): void {
  const a: Attrs = { x: x - 4.5, y: y - 3, width: 9, height: 6, rx: 1, class: `smd ${cls}` };
  if (builtIn) a.id = 'simBoardLed';
  mk(svg, 'rect', a);
  mk(svg, 'text', { x: x + 8, y: y + 3, class: 'silk' }, label);
}
function chip(svg: Element, x: number, y: number, w: number, h: number, label = ''): void {
  mk(svg, 'rect', { x, y, width: w, height: h, rx: 2, class: 'ic' });
  if (label) mk(svg, 'text', { x: x + w / 2, y: y + h / 2 + 3, class: 'iclbl', 'text-anchor': 'middle' }, label);
}

/* ---------- ESP32 DevKit (30 pins) ---------- */
function esp32(): SVGSVGElement {
  const svg = frame('ESP32 DevKit', 400, 180);
  mk(svg, 'rect', { x: 6, y: 8, width: 372, height: 164, rx: 8, class: 'pcb esp' });
  mk(svg, 'rect', { x: 366, y: 74, width: 30, height: 32, rx: 3, class: 'usb' });
  wifiModule(svg, 12, 46, 186, 88, 'ESP32');
  chip(svg, 222, 74, 34, 32, 'USB');
  chip(svg, 272, 80, 22, 20);
  button(svg, 340, 52, 'EN');
  const boot = button(svg, 340, 128, 'BOOT', false);
  // GPIO0 has no header pad on this drawing; the BOOT button is its anchor.
  boot.setAttribute('class', 'hp io bootpad');
  boot.setAttribute('data-pin', 'GPIO0');
  boot.setAttribute('data-physical-id', 'GPIO0');
  boot.setAttribute('data-side', 'right');
  led(svg, 300, 120, 'ON', 'red power');
  led(svg, 300, 62, 'IO2', 'blue', true);
  const top = ['23', '22', 'TX', 'RX', '21', '19', '18', '5', '17', '16', '4', '2', '15', 'GND', '3V3'];
  const bottom = ['EN', 'VP', 'VN', '34', '35', '32', '33', '25', '26', '27', '14', '12', '13', 'GND', 'VIN'];
  header(svg, { x: 24, y: 20, pitch: 24, labels: top, id: num('GPIO'), above: false });
  header(svg, { x: 24, y: 160, pitch: 24, labels: bottom, id: num('GPIO'), above: true });
  return svg;
}

/* ---------- ESP32-S3 DevKit (44 pins, two USB-C ports) ---------- */
function esp32s3(): SVGSVGElement {
  const svg = frame('ESP32-S3', 400, 180);
  mk(svg, 'rect', { x: 6, y: 8, width: 378, height: 164, rx: 8, class: 'pcb s3' });
  mk(svg, 'rect', { x: 368, y: 48, width: 26, height: 22, rx: 8, class: 'usb' });
  mk(svg, 'rect', { x: 368, y: 110, width: 26, height: 22, rx: 8, class: 'usb' });
  mk(svg, 'text', { x: 362, y: 62, class: 'silk', 'text-anchor': 'end' }, 'UART');
  mk(svg, 'text', { x: 362, y: 124, class: 'silk', 'text-anchor': 'end' }, 'USB');
  wifiModule(svg, 12, 44, 176, 92, 'ESP32-S3');
  chip(svg, 214, 76, 30, 28, 'USB');
  button(svg, 280, 56, 'BOOT');
  button(svg, 280, 124, 'RST', false);
  mk(svg, 'rect', { x: 312, y: 84, width: 12, height: 12, rx: 2, class: 'smd rgb', id: 'simBoardLed' });
  mk(svg, 'text', { x: 318, y: 108, class: 'silk', 'text-anchor': 'middle' }, 'RGB');
  const top = [
    '3V3',
    '3V3',
    'RST',
    '4',
    '5',
    '6',
    '7',
    '15',
    '16',
    '17',
    '18',
    '8',
    '3',
    '46',
    '9',
    '10',
    '11',
    '12',
    '13',
    '14',
    '5V',
    'GND'
  ];
  const bottom = [
    'GND',
    'TX',
    'RX',
    '1',
    '2',
    '42',
    '41',
    '40',
    '39',
    '38',
    '37',
    '36',
    '35',
    '0',
    '45',
    '48',
    '47',
    '21',
    '20',
    '19',
    'GND',
    'GND'
  ];
  header(svg, { x: 20, y: 20, pitch: 16.2, labels: top, id: num('GPIO'), above: false }, { font: 7 });
  header(svg, { x: 20, y: 160, pitch: 16.2, labels: bottom, id: num('GPIO'), above: true }, { font: 7 });
  return svg;
}

/* ---------- ESP8266 NodeMCU (30 pins) ---------- */
function esp8266(): SVGSVGElement {
  const svg = frame('ESP8266', 400, 180);
  mk(svg, 'rect', { x: 6, y: 8, width: 372, height: 164, rx: 8, class: 'pcb nodemcu' });
  mk(svg, 'rect', { x: 366, y: 74, width: 30, height: 32, rx: 3, class: 'usb' });
  wifiModule(svg, 12, 48, 158, 84, 'ESP8266');
  led(svg, 186, 62, 'D4', 'blue', true);
  chip(svg, 222, 72, 36, 36, 'USB');
  chip(svg, 276, 80, 22, 20);
  button(svg, 336, 52, 'RST');
  button(svg, 336, 128, 'FLASH', false);
  const top = ['D0', 'D1', 'D2', 'D3', 'D4', '3V3', 'GND', 'D5', 'D6', 'D7', 'D8', 'RX', 'TX', 'GND', '3V3'];
  const bottom = [
    'A0',
    'RSV',
    'RSV',
    'SD3',
    'SD2',
    'SD1',
    'CMD',
    'SD0',
    'CLK',
    'GND',
    '3V3',
    'EN',
    'RST',
    'GND',
    'VIN'
  ];
  const id = (l: string) => (/^(D\d|A0)$/.test(l) ? l : '');
  header(svg, { x: 24, y: 20, pitch: 24, labels: top, id, above: false });
  header(svg, { x: 24, y: 160, pitch: 24, labels: bottom, id, above: true });
  return svg;
}

/* ---------- Raspberry Pi Pico (40 pins, shown with the USB port on the left) ---------- */
function pico(wireless = false): SVGSVGElement {
  const svg = frame(wireless ? 'Raspberry Pi Pico W' : 'Raspberry Pi Pico', 400, 170);
  mk(svg, 'rect', { x: 10, y: 8, width: 384, height: 154, rx: 6, class: 'pcb pico' });
  mk(svg, 'rect', { x: 2, y: 70, width: 30, height: 30, rx: 3, class: 'usb' });
  button(svg, 70, 60, 'BOOTSEL');
  led(svg, 52, 116, 'LED', 'green', true);
  chip(svg, 176, 54, 62, 62, 'RP2040');
  chip(svg, 110, 74, 26, 22);
  if (wireless) {
    /* the wireless chip under its metal can, and the antenna at the far end */
    mk(svg, 'rect', { x: 268, y: 56, width: 64, height: 58, rx: 3, class: 'shield' });
    mk(svg, 'text', { x: 300, y: 89, class: 'chiplbl small', 'text-anchor': 'middle' }, 'WiFi + BT');
    mk(svg, 'path', { d: 'M352 56 h18 v12 h-18 v12 h18 v12 h-18 v12 h18', class: 'antenna' });
  } else chip(svg, 280, 76, 20, 18);
  const top = [
    'VBUS',
    'VSYS',
    'GND',
    'EN',
    '3V3',
    'REF',
    '28',
    'AG',
    '27',
    '26',
    'RUN',
    '22',
    'GND',
    '21',
    '20',
    '19',
    '18',
    'GND',
    '17',
    '16'
  ];
  const bottom = [
    '0',
    '1',
    'GND',
    '2',
    '3',
    '4',
    '5',
    'GND',
    '6',
    '7',
    '8',
    '9',
    'GND',
    '10',
    '11',
    '12',
    '13',
    'GND',
    '14',
    '15'
  ];
  header(svg, { x: 26, y: 12, pitch: 18.8, labels: top, id: num('GP'), above: false }, { font: 7, castellated: true });
  header(
    svg,
    { x: 26, y: 158, pitch: 18.8, labels: bottom, id: num('GP'), above: true },
    { font: 7, castellated: true }
  );
  return svg;
}

/* ---------- Arduino Uno (5 V; digital 0–13, analog A0–A5) ---------- */
function uno(): SVGSVGElement {
  const svg = frame('Arduino Uno', 400, 300);
  mk(svg, 'path', { d: 'M12 8 H372 L392 28 V292 H12 Z', class: 'pcb uno' });
  mk(svg, 'rect', { x: 0, y: 40, width: 66, height: 62, rx: 3, class: 'usb' });
  mk(svg, 'rect', { x: 0, y: 214, width: 58, height: 48, rx: 4, class: 'jack' });
  mk(svg, 'text', { x: 30, y: 278, class: 'silk', 'text-anchor': 'middle' }, '7–12 V');
  button(svg, 92, 30, 'RESET', false);
  led(svg, 140, 84, 'L (13)', 'amber', true);
  led(svg, 140, 102, 'TX', 'amber');
  led(svg, 140, 116, 'RX', 'amber');
  led(svg, 340, 120, 'ON', 'green power');
  mk(svg, 'ellipse', { cx: 132, cy: 160, rx: 16, ry: 7, class: 'xtal' });
  mk(svg, 'circle', { cx: 92, cy: 190, r: 14, class: 'cap' });
  mk(svg, 'circle', { cx: 92, cy: 140, r: 10, class: 'cap' });
  chip(svg, 190, 168, 172, 34, 'ATmega328P');
  for (let i = 0; i < 14; i++) {
    mk(svg, 'rect', { x: 196 + i * 11.8, y: 163, width: 5, height: 5, class: 'icleg' });
    mk(svg, 'rect', { x: 196 + i * 11.8, y: 202, width: 5, height: 5, class: 'icleg' });
  }
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++)
      mk(svg, 'rect', { x: 368 + r * 10, y: 132 + c * 10, width: 7, height: 7, class: 'hpad' });
  mk(svg, 'text', { x: 246, y: 98, class: 'silk big', 'text-anchor': 'middle' }, 'DIGITAL (PWM ~)');
  mk(svg, 'text', { x: 196, y: 236, class: 'silk big', 'text-anchor': 'middle' }, 'POWER');
  mk(svg, 'text', { x: 314, y: 236, class: 'silk big', 'text-anchor': 'middle' }, 'ANALOG IN');
  const d1 = ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '~11', '~10', '~9', '8'];
  const d2 = ['7', '~6', '~5', '4', '~3', '2', 'TX 1', 'RX 0'];
  const did = (l: string) => {
    const n = l.replace('~', '');
    return /^\d+$/.test(n) && +n >= 2 ? 'D' + n : '';
  };
  header(svg, { x: 120, y: 22, pitch: 14, labels: d1, id: did, above: false }, { rotate: true, font: 8 });
  header(svg, { x: 266, y: 22, pitch: 14, labels: d2, id: did, above: false }, { rotate: true, font: 8 });
  const pw = ['', 'IOREF', 'RESET', '3.3V', '5V', 'GND', 'GND', 'VIN'];
  const an = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  header(svg, { x: 148, y: 280, pitch: 14, labels: pw, id: () => '', above: true }, { rotate: true, font: 8 });
  header(svg, { x: 278, y: 280, pitch: 14, labels: an, id: (l) => l, above: true }, { rotate: true, font: 8 });
  return svg;
}

/* ---------- ESP32-C3 SuperMini (16 pins, USB-C) ---------- */
function esp32c3(): SVGSVGElement {
  const svg = frame('ESP32-C3 SuperMini', 400, 200);
  mk(svg, 'rect', { x: 50, y: 20, width: 300, height: 160, rx: 10, class: 'pcb esp' });
  mk(svg, 'rect', { x: 36, y: 78, width: 34, height: 44, rx: 10, class: 'usb' });
  chip(svg, 150, 70, 60, 60, 'ESP32-C3');
  /* the ceramic antenna at the far end */
  mk(svg, 'rect', { x: 286, y: 70, width: 26, height: 60, rx: 3, class: 'ceramic' });
  mk(svg, 'text', { x: 299, y: 145, class: 'silk', 'text-anchor': 'middle' }, 'ANT');
  button(svg, 104, 72, 'BOOT', false);
  button(svg, 104, 128, 'RST');
  led(svg, 236, 80, '8', 'blue', true);
  led(svg, 236, 118, 'PWR', 'red power');
  const top = ['5V', 'GND', '3V3', '4', '3', '2', '1', '0'];
  const bottom = ['5', '6', '7', '8', '9', '10', '20', '21'];
  header(svg, { x: 82, y: 34, pitch: 34, labels: top, id: num('GPIO'), above: false }, { font: 10 });
  header(svg, { x: 82, y: 166, pitch: 34, labels: bottom, id: num('GPIO'), above: true }, { font: 10 });
  return svg;
}

/* ---------- Wemos D1 mini (16 pins) ---------- */
function d1mini(): SVGSVGElement {
  const svg = frame('Wemos D1 mini', 400, 230);
  mk(svg, 'rect', { x: 40, y: 12, width: 320, height: 206, rx: 10, class: 'pcb d1' });
  mk(svg, 'rect', { x: 26, y: 92, width: 36, height: 46, rx: 4, class: 'usb' });
  wifiModule(svg, 186, 52, 164, 126, 'ESP8266');
  led(svg, 148, 66, 'D4', 'blue', true);
  chip(svg, 84, 92, 40, 40, 'USB');
  button(svg, 148, 176, 'RESET', false);
  const top = ['TX', 'RX', 'D1', 'D2', 'D3', 'D4', 'GND', '5V'];
  const bottom = ['RST', 'A0', 'D0', 'D5', 'D6', 'D7', 'D8', '3V3'];
  const id = (l: string) => (/^(D\d|A0)$/.test(l) ? l : '');
  header(svg, { x: 76, y: 24, pitch: 36, labels: top, id, above: false }, { font: 10 });
  header(svg, { x: 76, y: 206, pitch: 36, labels: bottom, id, above: true }, { font: 10 });
  return svg;
}

/* ---------- Arduino Nano (30 pins, shown with the USB port on the left) ---------- */
function nano(): SVGSVGElement {
  const svg = frame('Arduino Nano', 400, 170);
  mk(svg, 'rect', { x: 14, y: 8, width: 378, height: 154, rx: 4, class: 'pcb uno' });
  mk(svg, 'rect', { x: 2, y: 62, width: 40, height: 46, rx: 3, class: 'usb' });
  mk(svg, 'rect', { x: 180, y: 58, width: 54, height: 54, rx: 3, class: 'ic', transform: 'rotate(45 207 85)' });
  mk(svg, 'text', { x: 207, y: 88, class: 'iclbl', 'text-anchor': 'middle' }, 'ATmega328P');
  chip(svg, 74, 70, 34, 30, 'USB');
  button(svg, 140, 85, 'RESET');
  led(svg, 270, 60, 'L', 'amber', true);
  led(svg, 270, 76, 'TX', 'amber');
  led(svg, 270, 92, 'RX', 'amber');
  led(svg, 270, 108, 'PWR', 'green power');
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++)
      mk(svg, 'rect', { x: 348 + r * 12, y: 66 + c * 12, width: 8, height: 8, class: 'hpad' });
  const top = ['13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND', 'VIN'];
  const bottom = ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', 'GND', 'RST', 'RX0', 'TX1'];
  const id = (l: string) => (/^A\d$/.test(l) ? l : /^\d+$/.test(l) && +l >= 2 ? 'D' + l : '');
  header(svg, { x: 48, y: 20, pitch: 23, labels: top, id, above: false });
  header(svg, { x: 48, y: 150, pitch: 23, labels: bottom, id, above: true });
  return svg;
}

/* ---------- Arduino Mega 2560 (5 V; digital 0–53, analog A0–A15) ---------- */
function mega(): SVGSVGElement {
  const svg = frame('Arduino Mega 2560', 600, 300);
  mk(svg, 'path', { d: 'M12 8 H560 L590 38 V262 L560 292 H12 Z', class: 'pcb uno' });
  mk(svg, 'rect', { x: 0, y: 40, width: 66, height: 62, rx: 3, class: 'usb' });
  mk(svg, 'rect', { x: 0, y: 214, width: 58, height: 48, rx: 4, class: 'jack' });
  button(svg, 92, 30, 'RESET', false);
  led(svg, 150, 84, 'L (13)', 'amber', true);
  led(svg, 150, 102, 'TX', 'amber');
  led(svg, 150, 116, 'RX', 'amber');
  led(svg, 150, 132, 'ON', 'green power');
  mk(svg, 'ellipse', { cx: 132, cy: 170, rx: 16, ry: 7, class: 'xtal' });
  mk(svg, 'rect', { x: 250, y: 125, width: 64, height: 64, rx: 3, class: 'ic', transform: 'rotate(45 282 157)' });
  mk(svg, 'text', { x: 282, y: 160, class: 'iclbl', 'text-anchor': 'middle' }, 'ATmega2560');
  mk(svg, 'text', { x: 250, y: 98, class: 'silk big', 'text-anchor': 'middle' }, 'DIGITAL (PWM ~)');
  mk(svg, 'text', { x: 186, y: 236, class: 'silk big', 'text-anchor': 'middle' }, 'POWER');
  mk(svg, 'text', { x: 370, y: 236, class: 'silk big', 'text-anchor': 'middle' }, 'ANALOG IN');
  const did = (l: string) => {
    const n = l.replace('~', '');
    return /^\d+$/.test(n) && +n >= 2 ? 'D' + n : '';
  };
  const rot = { rotate: true, font: 7 };
  const d1 = ['SCL', 'SDA', 'AREF', 'GND', '~13', '~12', '~11', '~10', '~9', '~8'];
  header(svg, { x: 106, y: 22, pitch: 12, labels: d1, id: did, above: false }, rot);
  header(
    svg,
    { x: 236, y: 22, pitch: 12, labels: ['~7', '~6', '~5', '~4', '~3', '~2', 'TX 1', 'RX 0'], id: did, above: false },
    rot
  );
  header(
    svg,
    { x: 342, y: 22, pitch: 12, labels: ['14', '15', '16', '17', '18', '19', '20', '21'], id: did, above: false },
    rot
  );
  /* the double header along the far end: 22–53 */
  const even = Array.from({ length: 16 }, (_, i) => String(22 + i * 2));
  const odd = Array.from({ length: 16 }, (_, i) => String(23 + i * 2));
  for (let i = 0; i < 16; i++) {
    const y = 62 + i * 12;
    for (const [col, l] of [
      [560, even[i]],
      [574, odd[i]]
    ] as const) {
      const g = mk(svg, 'g', {
        class: 'hp io',
        'data-pin': 'D' + l,
        'data-physical-id': 'D' + l,
        'data-side': 'right'
      });
      mk(g, 'rect', { x: col - 4.6, y: y - 4.6, width: 9.2, height: 9.2, rx: 1.5, class: 'hpad' });
      mk(g, 'circle', { cx: col, cy: y, r: 2.2, class: 'hhole' });
    }
    mk(
      svg,
      'text',
      { x: 551, y: y + 2.5, class: 'hlbl', 'font-size': 7, 'text-anchor': 'end' },
      `${even[i]}·${odd[i]}`
    );
  }
  mk(
    svg,
    'text',
    { x: 512, y: 150, class: 'silk big', 'text-anchor': 'middle', transform: 'rotate(-90 512 150)' },
    '22–53'
  );
  header(
    svg,
    {
      x: 142,
      y: 280,
      pitch: 12,
      labels: ['', 'IOREF', 'RESET', '3.3V', '5V', 'GND', 'GND', 'VIN'],
      id: () => '',
      above: true
    },
    rot
  );
  const an = Array.from({ length: 16 }, (_, i) => 'A' + i);
  header(svg, { x: 274, y: 280, pitch: 12, labels: an.slice(0, 8), id: (l) => l, above: true }, rot);
  header(svg, { x: 378, y: 280, pitch: 12, labels: an.slice(8), id: (l) => l, above: true }, rot);
  return svg;
}

const ART: Record<string, () => SVGSVGElement> = {
  esp32,
  esp32s3,
  esp32c3,
  esp8266,
  d1mini,
  pico: () => pico(),
  picow: () => pico(true),
  uno,
  nano,
  mega
};

/** our drawing of a board other than the micro:bit */
export function drawBoardArt(b: BoardProfile): SVGSVGElement {
  const draw = ART[b.id];
  if (!draw) throw new Error(`no board drawing for ${b.id}`);
  const svg = draw();
  svg.dataset.board = b.id;
  svg.setAttribute('aria-label', t('{name} simulator', { name: b.name }));
  return svg;
}

/** the drawn board follows the program: its built-in LED, and every pin the program switched on */
export function paintBoardArt(b: BoardProfile): void {
  /* The built-in LED follows its pad's program output; stale output after Stop does not stay lit. */
  const led = peekPinState(board.pinStates, b, b.ledPin ?? 'LED');
  document.getElementById('simBoardLed')?.classList.toggle('on', ledIsOn(led, b.ledActiveLow));
  for (const g of document.querySelectorAll<SVGGElement>('#simHost .simgeneric [data-physical-id]')) {
    const physicalId = g.dataset.physicalId ?? '';
    const profile = pinProfileOf(b, physicalId);
    /* Alias pads on one net (Uno SDA/A4, ESP32 VP/GPIO36) light together. */
    const names = [physicalId, profile?.id ?? '', ...(profile?.aliases ?? [])].filter(Boolean);
    g.classList.toggle(
      'hi',
      names.some((name) => outputIsHigh(peekPinState(board.pinStates, b, name)))
    );
  }
}

/** a line under the board's name: its logic voltage, chip and what it can do */
export function boardFacts(b: BoardProfile): string[] {
  const facts = [b.volt === 5 ? t('5 V pins') : t('3.3 V pins'), b.chip];
  if (b.caps.includes('wifi')) facts.push('WiFi');
  if (b.caps.includes('ble') || b.family === 'microbit') facts.push('Bluetooth');
  facts.push(b.upload === 'micropython' ? 'MicroPython' : t('C++ (compiled)'));
  return facts;
}

export interface BoardAnchor {
  physicalId: string;
  pin: string;
  side: string;
  x: number;
  y: number;
  profile?: PinProfile;
}
/** every drawn pad with its viewBox anchor, joined to the pin metadata by physical identity */
export function boardAnchors(b: BoardProfile): BoardAnchor[] {
  const svg = drawBoardArt(b);
  return [...svg.querySelectorAll<SVGGElement>('[data-physical-id]')].map((g) => {
    const hole = g.querySelector('.hhole, .btntop');
    const physicalId = g.dataset.physicalId ?? '';
    return {
      physicalId,
      pin: g.dataset.pin ?? '',
      side: g.dataset.side ?? '',
      x: +(+(hole?.getAttribute('cx') ?? 0)).toFixed(2),
      y: +(+(hole?.getAttribute('cy') ?? 0)).toFixed(2),
      profile: pinProfileOf(b, physicalId)
    };
  });
}
