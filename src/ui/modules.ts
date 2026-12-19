/* Board panel, under the simulator: the simulated parts that are not the micro:bit's own. For a board other than
   the micro:bit: our own simple drawing of a board (name, built-in LED, pins, touch pads, temperature) and its
   simulated network (WiFi, MQTT, Bluetooth). For the project's extensions: their LEDs, lights, motors, servos and
   the sensors a program read, with controls to change the sensor values. Nothing here is a copy of any maker's
   artwork; nothing is sent over a real network. */
import { boardById, buttonPinsOf } from '../hardware/boards';
import { extById, tx } from '../extensions/registry';
import { board, bleDeliver, fireEvent, mqttDeliver } from '../runtime/engine';
import { t } from '../i18n';
import { kitDrawing } from './parts';
import { setPaneAvailable } from './dock';

let host: HTMLElement | null = null;
let boardId = 'microbit';
let extIds: string[] = [];
let shape = '';
let queued = 0;

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** the panel to draw into, and what it shows */
export function setModules(el: HTMLElement, board_: string, exts: readonly string[]): void {
  host = el;
  boardId = board_;
  extIds = [...exts];
  shape = '';
  drawModules();
}
/** the runtime changed something: draw it on the next frame */
export function modulesChanged(): void {
  if (queued) return;
  queued = requestAnimationFrame(() => {
    queued = 0;
    drawModules();
  });
}

/** what the panel is made of; when it changes the panel is built again, otherwise only values change */
function shapeOf(): string {
  const b = boardById(boardId);
  const n = board.net,
    x = board.ext;
  return JSON.stringify([
    b.id,
    extIds,
    !!(n.wifi || n.hotspot),
    !!n.mqtt,
    !!n.ble,
    Object.keys(x.servos),
    Object.keys(x.motors),
    Object.keys(x.lights),
    Object.entries(x.strips).map(([k, s]) => [k, s.colors.length]),
    x.read
  ]);
}

function section(title: string): HTMLElement {
  const s = h('section', 'modcard');
  s.append(h('h3', 'modtitle', title));
  return s;
}
const row = (label: string, key: string) => {
  const r = h('div', 'modrow');
  const v = h('b', 'modval');
  v.dataset.k = key;
  r.append(h('span', 'modlbl', label), v);
  return r;
};

function build(): void {
  if (!host) return;
  const b = boardById(boardId);
  const parts: HTMLElement[] = [];
  const n = board.net;
  if (b.family !== 'microbit') {
    const s = section(b.name);
    s.append(row(t('Pins'), 'pins'));
    if (b.touchPins.length) {
      const pads = h('div', 'modpads');
      for (const p of b.touchPins.slice(0, 6)) {
        const btn = h('button', 'modpad', p);
        btn.type = 'button';
        btn.setAttribute('aria-label', t('Touch pin {name}', { name: p }));
        const set = (down: boolean) => {
          if (!!n.touched[p] === down) return;
          n.touched[p] = down;
          btn.classList.toggle('down', down);
          if (down) fireEvent('touch', p);
        };
        btn.onpointerdown = (e) => {
          btn.setPointerCapture(e.pointerId);
          set(true);
        };
        btn.onpointerup = btn.onpointercancel = () => set(false);
        pads.append(btn);
      }
      s.append(h('p', 'modhint', t('Touch pins')), pads);
    }
    /* push buttons on pins: pressed while the finger is down */
    const btns = h('div', 'modpads');
    for (const p of buttonPinsOf(b).slice(0, 6)) {
      const btn = h('button', 'modpad', p);
      btn.type = 'button';
      btn.dataset.button = p;
      btn.setAttribute('aria-label', t('Button on pin {name}', { name: p }));
      const set = (down: boolean) => {
        board.input.pins[p] = down;
        btn.classList.toggle('down', down);
      };
      btn.onpointerdown = (e) => {
        btn.setPointerCapture(e.pointerId);
        set(true);
      };
      btn.onpointerup = btn.onpointercancel = () => set(false);
      btns.append(btn);
    }
    s.append(h('p', 'modhint', t('Buttons')), btns);
    /* analog sensors: a slider per analog pin, from 0 to the board's highest value */
    for (const p of b.analogPins.slice(0, 4)) {
      const r = h('label', 'modrow modslide');
      const inp = h('input', 'modrange');
      inp.type = 'range';
      inp.min = '0';
      inp.max = String(b.analogMax);
      inp.value = String(board.input.analog[p] ?? 0);
      inp.dataset.analog = p;
      const out = h('b', 'modval', inp.value);
      inp.oninput = () => {
        board.input.analog[p] = Number(inp.value) || 0;
        out.textContent = inp.value;
      };
      inp.setAttribute('aria-label', t('Analog value of pin {name}', { name: p }));
      r.append(h('span', 'modlbl', p), inp, out);
      s.append(r);
    }
    if (b.caps.includes('temp')) {
      const r = h('label', 'modrow');
      const inp = h('input', 'modnum');
      inp.type = 'number';
      inp.value = String(n.temperature);
      inp.oninput = () => (n.temperature = Number(inp.value) || 0);
      r.append(h('span', 'modlbl', t('Board temperature (°C)')), inp);
      s.append(r);
    }
    /* the network rows show once the program uses them */
    if (b.caps.includes('wifi') && (n.wifi || n.hotspot)) s.append(row(t('WiFi'), 'wifi'));
    if (b.caps.includes('wifi') && n.mqtt) s.append(row(t('MQTT'), 'mqtt'));
    if (b.caps.includes('ble') && n.ble) s.append(row(t('Bluetooth'), 'ble'));
    parts.push(s);
    if (n.mqtt) parts.push(sendForm(t('Send an MQTT message to the board'), true));
    if (n.ble) parts.push(sendForm(t('Send text to the board over Bluetooth'), false));
  }
  const X = board.ext;
  for (const id of extIds) {
    const m = extById(id);
    if (!m || !m.boards.includes(b.id)) continue;
    const s = section(tx(m.name));
    s.style.setProperty('--mod', m.color);
    s.dataset.ext = id;
    if (m.kit) s.append(kitDrawing(m.kit, id, tx(m.name)));
    const strip = X.strips[id];
    if (strip && !m.kit) {
      const dots = h('div', 'modstrip');
      dots.dataset.strip = id;
      strip.colors.forEach(() => dots.append(h('span', 'moddot')));
      s.append(dots);
    }
    const own = (o: Record<string, unknown>) =>
      m.kit
        ? []
        : Object.keys(o)
            .filter((k) => k.startsWith(id + ':'))
            .map((k) => [k, k.slice(id.length + 1)] as const);
    for (const [k, name] of own(X.lights)) s.append(row(t('Light {name}', { name }), 'light:' + k));
    for (const [k, name] of own(X.motors)) s.append(row(t('Motor {name}', { name }), 'motor:' + k));
    for (const [k, name] of own(X.servos)) s.append(row(t('Servo {name}', { name }), 'servo:' + k));
    for (const key of X.read.filter((k) => k.startsWith(id + ':'))) s.append(sensorControl(m.id, key));
    if (s.childElementCount < 2) s.append(h('p', 'modhint', t('Use its blocks: what they do shows here.')));
    parts.push(s);
  }
  host.replaceChildren(...parts);
  host.hidden = !parts.length;
  setPaneAvailable('parts', parts.length > 0);
}

function sensorControl(ext: string, key: string): HTMLElement {
  const m = extById(ext);
  const [, sensor, ...rest] = key.split(':');
  const blk = m?.blocks.find((b) => b.sim.action === 'sensor' && b.sim.sensor === sensor);
  const label = (blk ? tx(blk.text).replace(/%\d/g, rest.join(' ')) : sensor) ?? '';
  const r = h('label', 'modrow');
  const inp = h('input', 'modnum');
  const X = board.ext;
  if (blk?.kind === 'boolean') {
    inp.type = 'checkbox';
    inp.checked = !!(X.sensors[key] ?? blk.sim.value ?? 0);
    inp.onchange = () => (X.sensors[key] = inp.checked ? 1 : 0);
  } else {
    inp.type = 'number';
    inp.value = String(X.sensors[key] ?? blk?.sim.value ?? 0);
    inp.oninput = () => (X.sensors[key] = Number(inp.value) || 0);
  }
  inp.setAttribute('aria-label', label);
  r.append(h('span', 'modlbl', label), inp);
  return r;
}

function sendForm(title: string, mqtt: boolean): HTMLElement {
  const s = section(title);
  const f = h('form', 'modform');
  const topic = h('input', 'modtext');
  topic.placeholder = t('Topic');
  topic.value = board.net.subs[0] ?? '';
  const msg = h('input', 'modtext');
  msg.placeholder = t('Message');
  const send = h('button', 'modsend', t('Send'));
  send.type = 'submit';
  const note = h('p', 'modhint');
  f.onsubmit = (e) => {
    e.preventDefault();
    const ok = mqtt ? mqttDeliver(topic.value.trim(), msg.value) : bleDeliver(msg.value);
    note.textContent = ok
      ? t('Sent.')
      : mqtt
        ? t('The board has not subscribed to this topic.')
        : t('Bluetooth is not started.');
  };
  if (mqtt) f.append(topic);
  f.append(msg, send);
  s.append(f, note);
  return s;
}

function values(): void {
  if (!host) return;
  const n = board.net,
    X = board.ext;
  const set = (k: string, v: string) => {
    const e = host?.querySelector<HTMLElement>(`[data-k="${CSS.escape(k)}"]`);
    if (e && e.textContent !== v) e.textContent = v;
  };
  const pins = Object.entries(board.pinValues)
    .filter(([k]) => k !== 'LED')
    .slice(0, 8)
    .map(([k, v]) => `${k}=${v}`)
    .join('  ');
  set('pins', pins || '–');
  set(
    'wifi',
    n.wifi
      ? t('connected to {name}', { name: n.ssid })
      : n.hotspot
        ? t('hotspot {name}', { name: n.hotspot })
        : t('off')
  );
  set('mqtt', n.mqtt ? `${n.mqtt} · ${n.subs.join(', ') || '–'}` : t('off'));
  set('ble', n.ble ? n.ble + (n.bleConnected ? ' · ' + t('connected') : '') : t('off'));
  for (const [k, v] of Object.entries(X.lights)) set('light:' + k, v ? t('on') : t('off'));
  for (const [k, v] of Object.entries(X.motors)) set('motor:' + k, String(v));
  for (const [k, v] of Object.entries(X.servos)) set('servo:' + k, `${v}°`);
  /* the kits' drawings */
  host
    .querySelectorAll<SVGElement>('[data-light]')
    .forEach((e) => e.classList.toggle('on', !!X.lights[e.dataset.light ?? '']));
  host.querySelectorAll<SVGElement>('[data-wheel],[data-motor]').forEach((e) => {
    const v = X.motors[e.dataset.wheel ?? e.dataset.motor ?? ''] ?? 0;
    e.classList.toggle('fwd', v > 0);
    e.classList.toggle('back', v < 0);
    e.style.setProperty('--spd', `${Math.max(0.15, 1.2 - Math.abs(v) / 255)}s`);
  });
  host.querySelectorAll<SVGElement>('[data-servo]').forEach((e) => {
    const a = X.servos[e.dataset.servo ?? ''];
    e.classList.toggle('off', a === undefined);
    e.style.transform = `rotate(${(a ?? 90) - 90}deg)`;
  });
  host.querySelectorAll<SVGElement>('[data-pix]').forEach((e) => {
    const [ext, i] = (e.dataset.pix ?? '').split(':');
    const st = X.strips[ext ?? ''];
    const c = st?.colors[Number(i)] ?? '#000000';
    e.style.fill = c === '#000000' ? '' : c;
    e.classList.toggle('lit', c !== '#000000');
  });
  host.querySelectorAll<SVGElement>('[data-motors]').forEach((e) => {
    const ext = e.dataset.motors ?? '';
    const v = (ch: string) => X.motors[`${ext}:${ch}`] ?? 0;
    e.textContent = `${v('M1')}  ${v('M2')}`;
  });
  for (const [id, s] of Object.entries(X.strips)) {
    const dots = host.querySelectorAll<HTMLElement>(`[data-strip="${CSS.escape(id)}"] .moddot`);
    dots.forEach((d, i) => {
      const c = s.colors[i] ?? '#000000';
      d.style.background = c === '#000000' ? '' : c;
      d.style.opacity = c === '#000000' ? '' : String(0.35 + (s.brightness / 255) * 0.65);
    });
  }
}

export function drawModules(): void {
  if (!host) return;
  const now = shapeOf();
  if (now !== shape) {
    shape = now;
    build();
  }
  values();
}

/** our own drawing of a board other than the micro:bit: a board, its chip, its name and its built-in LED */
export function drawGenericBoard(el: HTMLElement): void {
  const b = boardById(boardId);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 400 170');
  svg.setAttribute('class', 'simboard simgeneric');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('{name} simulator', { name: b.name }));
  const add = (tag: string, a: Record<string, string | number>, text?: string) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
    if (text) e.textContent = text;
    svg.append(e);
    return e;
  };
  add('rect', { x: 6, y: 6, width: 388, height: 158, rx: 14, class: 'gpcb' });
  for (let i = 0; i < 19; i++) {
    add('circle', { cx: 26 + i * 19.5, cy: 22, r: 4.5, class: 'ghole' });
    add('circle', { cx: 26 + i * 19.5, cy: 148, r: 4.5, class: 'ghole' });
  }
  add('rect', { x: 150, y: 48, width: 100, height: 74, rx: 6, class: 'gchip' });
  add(
    'text',
    { x: 200, y: 92, class: 'gname', 'text-anchor': 'middle' },
    b.name.split(' (')[0]?.split(' /')[0] ?? b.name
  );
  add('rect', { x: 40, y: 64, width: 46, height: 38, rx: 6, class: 'gusb' });
  add('circle', { cx: 320, cy: 70, r: 9, class: 'gled', id: 'simBoardLed' });
  add('text', { x: 320, y: 98, class: 'gsmall', 'text-anchor': 'middle' }, 'LED');
  el.replaceChildren(svg);
  boardLed();
}
/** the drawn board's built-in LED follows the program */
export function boardLed(): void {
  document.getElementById('simBoardLed')?.classList.toggle('on', !!board.pinValues.LED);
}
