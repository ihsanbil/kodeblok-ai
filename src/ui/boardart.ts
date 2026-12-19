/* Our own drawings of the boards other than the micro:bit (owner 2026-12-19: "Ya anehnya kamu kok board nya sama di
   project kita"). Each drawing follows the board's real shape and pin layout closely enough that a student finds the
   pins on the real board: an ESP32 DevKit with its 3.3 V GPIO pins and WiFi module, a NodeMCU with D0–D8, a Pico
   with GP0–GP28, an Uno with digital 0–13, analog A0–A5 and its 5 V header. Drawn here from shapes and text; no
   maker's logo, artwork or brand name is copied. A pin a program drives lights up, and so does the built-in LED. */
import type { BoardProfile } from '../hardware/boards';
import { board } from '../runtime/engine';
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
    if (opt.castellated) mk(g, 'circle', { cx: x, cy: o.y, r: 4.6, class: 'hpad' });
    else mk(g, 'rect', { x: x - 4.6, y: o.y - 4.6, width: 9.2, height: 9.2, rx: 1.5, class: 'hpad' });
    mk(g, 'circle', { cx: x, cy: o.y, r: 2.2, class: 'hhole' });
    const ty = o.above ? o.y - 9 : o.y + 9 + font * 0.75;
    if (opt.rotate) {
      const t0 = mk(g, 'text', { x, y: o.y + (o.above ? -8 : 8), class: 'hlbl', 'font-size': font }, label);
      t0.setAttribute('transform', `rotate(-90 ${x} ${o.y + (o.above ? -8 : 8)})`);
      t0.setAttribute('text-anchor', o.above ? 'start' : 'end');
      t0.setAttribute('dominant-baseline', 'central');
    } else mk(g, 'text', { x, y: ty, class: 'hlbl', 'font-size': font, 'text-anchor': 'middle' }, label);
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
function button(svg: Element, x: number, y: number, label: string, under = true): void {
  mk(svg, 'rect', { x: x - 8, y: y - 8, width: 16, height: 16, rx: 2, class: 'btnbody' });
  mk(svg, 'circle', { cx: x, cy: y, r: 4.6, class: 'btntop' });
  mk(svg, 'text', { x, y: under ? y + 17 : y - 11, class: 'silk', 'text-anchor': 'middle' }, label);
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
  button(svg, 340, 128, 'BOOT', false);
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
function pico(): SVGSVGElement {
  const svg = frame('Raspberry Pi Pico', 400, 170);
  mk(svg, 'rect', { x: 10, y: 8, width: 384, height: 154, rx: 6, class: 'pcb pico' });
  mk(svg, 'rect', { x: 2, y: 70, width: 30, height: 30, rx: 3, class: 'usb' });
  button(svg, 70, 60, 'BOOTSEL');
  led(svg, 52, 116, 'LED', 'green', true);
  chip(svg, 176, 54, 62, 62, 'RP2040');
  chip(svg, 110, 74, 26, 22);
  chip(svg, 280, 76, 20, 18);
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

const ART: Record<string, () => SVGSVGElement> = { esp32, esp32s3, esp8266, pico, uno };

/** our drawing of a board other than the micro:bit */
export function drawBoardArt(b: BoardProfile): SVGSVGElement {
  const svg = (ART[b.id] ?? esp32)();
  svg.dataset.board = b.id;
  svg.setAttribute('aria-label', t('{name} simulator', { name: b.name }));
  return svg;
}

/** the drawn board follows the program: its built-in LED, and every pin the program switched on */
export function paintBoardArt(b: BoardProfile): void {
  const on = !!board.pinValues.LED || (!!b.ledPin && !!board.pinValues[b.ledPin]);
  document.getElementById('simBoardLed')?.classList.toggle('on', on);
  for (const g of document.querySelectorAll<SVGGElement>('#simHost .simgeneric .hp.io')) {
    const pin = g.dataset.pin ?? '';
    g.classList.toggle('hi', !!board.pinValues[pin]);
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
