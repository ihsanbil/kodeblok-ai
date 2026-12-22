/* On-screen micro:bit simulator: our own drawing of the board (5×5 LEDs, buttons A and B, touch logo, edge pins).
   The blocks drive it through the runtime (src/runtime/engine.ts): the LEDs show the board's screen, and pressing
   the buttons, logo or pins starts the event blocks. Not a copy of any other editor's simulator or artwork. */
import { t } from '../i18n';
import { board, fireEvent, simulatorDigital } from '../runtime/engine';

const NS = 'http://www.w3.org/2000/svg';
/** what the simulator shows and what is pressed (for tests and the board panel) */
export const sim = {
  get leds() {
    return [...shown];
  },
  get buttons() {
    return board.input.buttons;
  },
  get logo() {
    return board.input.logo;
  }
};
const shown = new Array<number>(25).fill(0);
/** both buttons were down at the same time since the last release: the release is "A+B" */
let both = false;

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
function text(x: number, y: number, s: string, cls: string): SVGTextElement {
  const e = el('text', { x, y, class: cls, 'text-anchor': 'middle' });
  e.textContent = s;
  return e;
}

/** show the board's screen: 25 brightness values 0–255, row by row */
export function showLeds(leds: readonly number[]): void {
  for (let i = 0; i < 25; i++) {
    const v = leds[i] ?? 0;
    if (shown[i] === v) continue;
    shown[i] = v;
    const led = document.querySelector<SVGElement>(`#simLeds [data-i="${i}"]`);
    if (!led) continue;
    led.classList.toggle('on', v > 0);
    led.style.opacity = v > 0 ? String(0.35 + (v / 255) * 0.65) : '';
  }
}
/** draw again what the screen shows (after the drawing was rebuilt) */
const redraw = () => {
  const now = [...shown];
  shown.fill(-1);
  showLeds(now);
};

type Part = 'A' | 'B' | 'logo' | 'P0' | 'P1' | 'P2';
function press(name: Part, down: boolean) {
  if (name === 'logo') {
    if (board.input.logo === down) return;
    board.input.logo = down;
    fireEvent('logo', down ? 'pressed' : 'released');
    return;
  }
  if (name === 'A' || name === 'B') {
    const was = !!board.input.buttons[name];
    if (was === down) return;
    board.input.buttons[name] = down;
    if (board.input.buttons.A && board.input.buttons.B) both = true;
    /* a press counts when the button is let go, like on the board */
    if (!down && !board.input.buttons.A && !board.input.buttons.B) {
      fireEvent('button', both ? 'AB' : name);
      both = false;
    }
    return;
  }
  if (!!board.input.pins[name] === down) return;
  simulatorDigital(name, down ? 1 : null);
  if (!down) fireEvent('pin', name);
}
/** the Shake button under the board */
export function shake(): void {
  board.input.accel = { x: 900, y: -700, z: 1500 };
  fireEvent('gesture', 'shake');
  setTimeout(() => (board.input.accel = { x: 0, y: 0, z: -1023 }), 300);
}

function pressable(g: SVGGElement, name: Part, label: string) {
  g.setAttribute('role', 'button');
  g.setAttribute('tabindex', '0');
  g.setAttribute('aria-label', label);
  g.setAttribute('aria-pressed', 'false');
  const set = (down: boolean) => {
    g.classList.toggle('down', down);
    g.setAttribute('aria-pressed', String(down));
    press(name, down);
  };
  g.addEventListener('pointerdown', (e) => {
    g.setPointerCapture(e.pointerId);
    set(true);
  });
  const up = () => set(false);
  g.addEventListener('pointerup', up);
  g.addEventListener('pointercancel', up);
  g.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      set(true);
    }
  });
  g.addEventListener('keyup', (e) => {
    if (e.key === ' ' || e.key === 'Enter') set(false);
  });
}

/** draw the micro:bit simulator into `host` */
export function drawMicrobit(host: HTMLElement): void {
  const svg = el('svg', { viewBox: '0 0 400 300', class: 'simboard', role: 'group' });
  svg.setAttribute('aria-label', t('micro:bit simulator'));
  svg.append(el('rect', { x: 4, y: 4, width: 392, height: 292, rx: 26, class: 'pcb' }));
  /* touch logo */
  const logo = el('g', { class: 'simlogo' });
  logo.append(el('rect', { x: 168, y: 26, width: 64, height: 30, rx: 15, class: 'logoring' }));
  logo.append(
    el('circle', { cx: 186, cy: 41, r: 4, class: 'logodot' }),
    el('circle', { cx: 214, cy: 41, r: 4, class: 'logodot' })
  );
  pressable(logo, 'logo', t('Touch logo'));
  svg.append(logo);
  /* 5×5 LEDs */
  const leds = el('g', { id: 'simLeds' });
  for (let i = 0; i < 25; i++) {
    const x = 128 + (i % 5) * 36,
      y = 76 + Math.floor(i / 5) * 30;
    leds.append(el('rect', { x: x - 5, y: y - 9, width: 10, height: 18, rx: 3, class: 'led', 'data-i': i }));
  }
  svg.append(leds);
  /* buttons A and B */
  for (const [name, cx] of [
    ['A', 52],
    ['B', 348]
  ] as const) {
    const g = el('g', { class: 'simbtn' });
    g.append(el('rect', { x: cx - 24, y: 112, width: 48, height: 48, rx: 8, class: 'btnbase' }));
    g.append(el('circle', { cx, cy: 136, r: 14, class: 'btncap' }));
    g.append(text(cx, 186, name, 'btnlbl'));
    pressable(g, name, t('Button {name}', { name }));
    svg.append(g);
  }
  /* edge connector: the three big pins and the power pins, with small strips between */
  const pads = el('g', { class: 'pads', 'aria-hidden': 'true' });
  for (let x = 18; x < 384; x += 9) pads.append(el('rect', { x, y: 262, width: 4, height: 30, class: 'strip' }));
  svg.append(pads);
  for (const [label, cx] of [
    ['0', 44],
    ['1', 122],
    ['2', 200],
    ['3V', 278],
    ['GND', 356]
  ] as const) {
    const g = el('g', { class: 'simpad' });
    const physicalId = label === '3V' ? '3V-1' : label === 'GND' ? 'GND-1' : `P${label}`;
    g.setAttribute('data-physical-id', physicalId);
    g.setAttribute('data-side', 'bottom');
    if (label === '0' || label === '1' || label === '2') g.setAttribute('data-pin', `P${label}`);
    else g.setAttribute('data-net', label === '3V' ? '3V3' : 'GND');
    g.append(el('rect', { x: cx - 24, y: 228, width: 48, height: 64, rx: 10, class: 'pad' }));
    g.append(el('circle', { cx, cy: 250, r: 11, class: 'hole' }));
    g.append(text(cx, 284, label, 'padlbl'));
    /* pins 0, 1 and 2 can be touched, like on the board */
    if (label === '0' || label === '1' || label === '2') pressable(g, `P${label}`, t('Pin {name}', { name: label }));
    else g.setAttribute('aria-hidden', 'true');
    svg.append(g);
  }
  host.replaceChildren(svg);
  document.getElementById('simSense')?.replaceChildren(sensorControls());
  redraw();
}

/* ---------- the board's sensors: light, temperature and compass sliders, and the Shake button ---------- */
const SENSOR_ART: Readonly<Record<string, string>> = {
  light:
    '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  temperature: '<path d="M10 4.5a2 2 0 0 1 4 0v9.3a4.2 4.2 0 1 1-4 0z"/><path d="M12 9v7"/>',
  compass:
    '<circle cx="12" cy="12" r="9"/><path d="M12 5.5l2.6 6.5H9.4z" class="fillp"/><path d="M12 18.5L9.4 12h5.2z"/>',
  shake:
    '<rect x="7.5" y="3.5" width="9" height="17" rx="2.2"/><path d="M3.5 8.5v7M20.5 8.5v7M1.5 10.5v3M22.5 10.5v3"/>'
};
const sensorIcon = (k: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SENSOR_ART[k] ?? ''}</svg>`;

interface Sensor {
  key: 'light' | 'temperature' | 'compass';
  label: string;
  min: number;
  max: number;
  unit: string;
}
function sensorControls(): HTMLElement {
  const box = document.createElement('div');
  box.className = 'simsense';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', t('Sensors'));
  const sensors: Sensor[] = [
    { key: 'light', label: t('Light level'), min: 0, max: 255, unit: '' },
    { key: 'temperature', label: t('Temperature'), min: -10, max: 50, unit: '°C' },
    { key: 'compass', label: t('Compass heading'), min: 0, max: 359, unit: '°' }
  ];
  /* one row of small tiles; a tile opens its slider under the row, so the panel below keeps its room */
  const row = document.createElement('div');
  row.className = 'senserow';
  const bar = document.createElement('div');
  bar.className = 'sensebar';
  bar.hidden = true;
  const input = document.createElement('input');
  input.type = 'range';
  const name = document.createElement('span');
  name.className = 'sensename';
  bar.append(name, input);
  let open: Sensor | null = null;
  const tiles = new Map<string, HTMLButtonElement>();
  const value = (s: Sensor) => String(board.input[s.key]) + s.unit;
  for (const s of sensors) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sense';
    b.dataset.sensor = s.key;
    b.title = s.label;
    b.setAttribute('aria-label', s.label);
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = sensorIcon(s.key) + '<output></output>';
    (b.querySelector('output') as HTMLElement).textContent = value(s);
    b.onclick = () => {
      open = open === s ? null : s;
      for (const [k, tile] of tiles) tile.setAttribute('aria-expanded', String(open?.key === k));
      bar.hidden = !open;
      if (!open) return;
      bar.dataset.sensor = s.key;
      name.textContent = s.label;
      input.min = String(s.min);
      input.max = String(s.max);
      input.value = String(board.input[s.key]);
      input.setAttribute('aria-label', s.label);
      input.focus();
    };
    tiles.set(s.key, b);
    row.append(b);
  }
  input.oninput = () => {
    if (!open) return;
    board.input[open.key] = Number(input.value);
    const out = tiles.get(open.key)?.querySelector('output');
    if (out) out.textContent = value(open);
  };
  const shakeBtn = document.createElement('button');
  shakeBtn.type = 'button';
  shakeBtn.className = 'simshake';
  shakeBtn.innerHTML = sensorIcon('shake') + '<span></span>';
  (shakeBtn.querySelector('span') as HTMLElement).textContent = t('Shake');
  shakeBtn.onclick = shake;
  row.append(shakeBtn);
  box.append(row, bar);
  return box;
}
