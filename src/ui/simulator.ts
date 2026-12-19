/* On-screen micro:bit simulator: our own drawing of the board (5×5 LEDs, buttons A and B, touch logo, edge pins).
   Phase R0 draws it and lets students press the buttons; the micro:bit blocks that drive it come in phase R1,
   through the same runtime as a real board in Live mode. Not a copy of any other editor's simulator. */
import { t } from '../i18n';

const NS = 'http://www.w3.org/2000/svg';
export const sim = {
  leds: Array.from({ length: 25 }, () => 0),
  buttons: { A: false, B: false },
  logo: false,
  /** called when a button or the logo is pressed or released (the runtime listens from phase R1) */
  onInput: ((): void => {}) as (name: 'A' | 'B' | 'logo', down: boolean) => void
};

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

/** brightness 0–9 of the LED at column x, row y (0–4) */
export function setLed(x: number, y: number, b: number): void {
  if (x < 0 || x > 4 || y < 0 || y > 4) return;
  const i = y * 5 + x;
  sim.leds[i] = Math.max(0, Math.min(9, Math.round(b)));
  const led = document.querySelector<SVGElement>(`#simLeds [data-i="${i}"]`);
  if (led) led.style.opacity = sim.leds[i] ? String(0.25 + (sim.leds[i] as number) * 0.083) : '';
  led?.classList.toggle('on', !!sim.leds[i]);
}
export function clearLeds(): void {
  for (let i = 0; i < 25; i++) setLed(i % 5, Math.floor(i / 5), 0);
}

function pressable(g: SVGGElement, name: 'A' | 'B' | 'logo', label: string) {
  g.setAttribute('role', 'button');
  g.setAttribute('tabindex', '0');
  g.setAttribute('aria-label', label);
  g.setAttribute('aria-pressed', 'false');
  const set = (down: boolean) => {
    if (name === 'logo') sim.logo = down;
    else sim.buttons[name] = down;
    g.classList.toggle('down', down);
    g.setAttribute('aria-pressed', String(down));
    sim.onInput(name, down);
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
  for (const [label, cx] of [
    ['0', 44],
    ['1', 122],
    ['2', 200],
    ['3V', 278],
    ['GND', 356]
  ] as const) {
    pads.append(el('rect', { x: cx - 24, y: 228, width: 48, height: 64, rx: 10, class: 'pad' }));
    pads.append(el('circle', { cx, cy: 250, r: 11, class: 'hole' }));
    pads.append(text(cx, 284, label, 'padlbl'));
  }
  svg.append(pads);
  host.replaceChildren(svg);
}
