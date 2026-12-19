/* Small drawings of hardware parts, our own: one per extension for the gallery, and a working drawing of each
   Cytron kit for the board panel (its lights, wheels, servo arms and colour LEDs follow the program).
   Simple shapes only; not a copy of any maker's artwork or photos. */
const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;
function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, a: Attrs = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  return e;
}
const g = (kids: SVGElement[], a: Attrs = {}) => {
  const e = svgEl('g', a);
  e.append(...kids);
  return e;
};
const R = (x: number, y: number, w: number, h: number, a: Attrs = {}) =>
  svgEl('rect', { x, y, width: w, height: h, ...a });
const C = (cx: number, cy: number, r: number, a: Attrs = {}) => svgEl('circle', { cx, cy, r, ...a });
const P = (d: string, a: Attrs = {}) => svgEl('path', { d, ...a });
const T = (x: number, y: number, s: string, a: Attrs = {}) => {
  const e = svgEl('text', { x, y, 'text-anchor': 'middle', ...a });
  e.textContent = s;
  return e;
};

/** the drawing of one extension in the gallery (48×48) */
export function partIcon(id: string, color: string): SVGSVGElement {
  const s = svgEl('svg', { viewBox: '0 0 48 48', class: 'part', 'aria-hidden': 'true' });
  s.style.setProperty('--part', color);
  const pcb = (x: number, y: number, w: number, h: number) => R(x, y, w, h, { rx: 5, class: 'p-pcb' });
  const parts: Record<string, () => SVGElement[]> = {
    neopixel: () => [
      R(4, 17, 40, 14, { rx: 7, class: 'p-dark' }),
      ...['#FF3B30', '#FFC400', '#2ECC71', '#2E86FF'].map((c, i) => C(11 + i * 8.7, 24, 3.4, { fill: c }))
    ],
    servo: () => [
      R(10, 18, 26, 18, { rx: 3, class: 'p-dark' }),
      C(18, 18, 5, { class: 'p-light' }),
      P('M18 18 L38 9', { class: 'p-arm' })
    ],
    sonar: () => [pcb(4, 14, 40, 22), C(15, 25, 7, { class: 'p-metal' }), C(33, 25, 7, { class: 'p-metal' })],
    dht: () => [
      R(13, 6, 22, 30, { rx: 3, class: 'p-cool' }),
      ...[0, 1, 2, 3].map((i) => R(17, 11 + i * 6, 14, 2.4, { rx: 1, class: 'p-slot' })),
      ...[0, 1, 2].map((i) => R(17 + i * 6, 36, 2, 7, { class: 'p-pin' }))
    ],
    lcd: () => [
      pcb(3, 12, 42, 26),
      R(8, 17, 32, 16, { rx: 2, class: 'p-screen' }),
      R(11, 21, 18, 2.4, { class: 'p-glyph' }),
      R(11, 27, 12, 2.4, { class: 'p-glyph' })
    ],
    oled: () => [
      pcb(10, 8, 28, 32),
      R(13, 13, 22, 18, { rx: 1.5, class: 'p-oled' }),
      R(16, 17, 12, 2, { class: 'p-glow' }),
      R(16, 22, 8, 2, { class: 'p-glow' })
    ],
    motor: () => [
      R(6, 18, 22, 14, { rx: 4, class: 'p-metal' }),
      R(28, 21, 6, 8, { class: 'p-dark' }),
      C(38, 25, 7, { class: 'p-wheel' }),
      C(38, 25, 2.2, { class: 'p-light' })
    ],
    rekabit: () => [
      pcb(4, 8, 40, 32),
      R(16, 14, 16, 9, { rx: 2, class: 'p-dark' }),
      ...[0, 1, 2, 3].map((i) => R(8 + i * 8.5, 28, 6, 7, { rx: 1, class: 'p-header' }))
    ],
    zoombit: () => [
      R(5, 10, 7, 12, { rx: 2, class: 'p-dark' }),
      R(36, 10, 7, 12, { rx: 2, class: 'p-dark' }),
      R(5, 26, 7, 12, { rx: 2, class: 'p-dark' }),
      R(36, 26, 7, 12, { rx: 2, class: 'p-dark' }),
      R(11, 7, 26, 34, { rx: 8, class: 'p-pcb' }),
      C(18, 11, 2.8, { class: 'p-lamp' }),
      C(30, 11, 2.8, { class: 'p-lamp' })
    ],
    edubit: () => [
      pcb(4, 6, 40, 36),
      R(9, 11, 11, 26, { rx: 5, class: 'p-dark' }),
      C(14.5, 16.5, 3, { fill: '#FF3B30' }),
      C(14.5, 24, 3, { fill: '#FFC400' }),
      C(14.5, 31.5, 3, { fill: '#2ECC71' }),
      C(32, 18, 6, { class: 'p-metal' }),
      R(25, 29, 14, 6, { rx: 3, class: 'p-dark' })
    ]
  };
  const kids = (parts[id] ?? (() => [pcb(8, 8, 32, 32), R(17, 17, 14, 14, { rx: 2, class: 'p-dark' })]))();
  s.append(...kids);
  return s;
}

/** a kit as it is in the simulator: lights, wheels, servo arms and colour LEDs follow the program */
export function kitDrawing(kit: string, ext: string, name: string): SVGSVGElement {
  const s = svgEl('svg', { viewBox: '0 0 240 150', class: 'kitdraw', role: 'img', 'aria-label': name });
  const pix = (n: number, x: number, y: number, gap: number) =>
    Array.from({ length: n }, (_, i) => C(x + i * gap, y, 6, { class: 'k-pix', 'data-pix': `${ext}:${i}` }));
  const lamp = (cx: number, cy: number, ch: string, cls = 'k-lamp') =>
    C(cx, cy, 8, { class: cls, 'data-light': `${ext}:${ch}` });
  const wheel = (x: number, y: number, ch: string) =>
    g([
      R(x, y, 26, 52, { rx: 6, class: 'k-tyre' }),
      R(x + 3, y + 3, 20, 46, { rx: 4, class: 'k-tread', 'data-wheel': `${ext}:${ch}` })
    ]);
  if (kit === 'zoombit') {
    s.append(
      wheel(26, 20, 'left'),
      wheel(188, 20, 'right'),
      R(52, 8, 136, 128, { rx: 34, class: 'k-body' }),
      lamp(88, 22, 'left', 'k-head'),
      lamp(152, 22, 'right', 'k-head'),
      R(96, 54, 48, 38, { rx: 6, class: 'k-bit' }),
      ...pix(2, 104, 114, 32),
      T(120, 78, 'micro:bit', { class: 'k-label' })
    );
  } else if (kit === 'edubit') {
    s.append(
      R(6, 6, 228, 138, { rx: 14, class: 'k-pcb' }),
      R(22, 22, 34, 96, { rx: 14, class: 'k-housing' }),
      lamp(39, 42, 'red', 'k-red'),
      lamp(39, 70, 'yellow', 'k-yellow'),
      lamp(39, 98, 'green', 'k-green'),
      R(84, 34, 72, 50, { rx: 6, class: 'k-bit' }),
      T(120, 64, 'micro:bit', { class: 'k-label' }),
      ...pix(4, 99, 110, 14),
      C(194, 50, 18, { class: 'k-knob' }),
      P('M194 50 L194 36', { class: 'k-needle' }),
      T(194, 92, 'M1  M2', { class: 'k-small' }),
      T(194, 110, '', { class: 'k-small', 'data-motors': ext })
    );
  } else {
    /* REKA:BIT and any other kit board */
    s.append(
      R(6, 6, 228, 138, { rx: 14, class: 'k-pcb' }),
      R(78, 26, 84, 54, { rx: 6, class: 'k-bit' }),
      T(120, 58, 'micro:bit', { class: 'k-label' })
    );
    ['S1', 'S2', 'S3', 'S4'].forEach((sv, i) => {
      const x = 34 + i * 58;
      s.append(
        R(x - 12, 98, 24, 30, { rx: 3, class: 'k-servo' }),
        g([P(`M${x} 104 L${x} 86`, { class: 'k-arm' })], {
          'data-servo': `${ext}:${sv}`,
          style: `transform-origin:${x}px 104px`
        }),
        T(x, 142, sv, { class: 'k-small' })
      );
    });
    s.append(...pix(2, 30, 30, 20), T(200, 34, 'M1', { class: 'k-small' }), T(200, 54, 'M2', { class: 'k-small' }));
    s.append(
      C(220, 30, 5, { class: 'k-dot', 'data-motor': `${ext}:M1` }),
      C(220, 50, 5, { class: 'k-dot', 'data-motor': `${ext}:M2` })
    );
  }
  return s;
}
