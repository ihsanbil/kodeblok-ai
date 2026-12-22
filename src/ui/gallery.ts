/* "What shall we make?": the example projects as picture cards. It opens from File → Example projects, and once
   after the welcome tour for a student who has not saved a project yet. The pictures are drawn here (our own
   simple art, no images from other editors). */
import { t } from '../i18n';
import { loadExample } from '../app/project';
import { $, bindModal } from './dom';

interface Card {
  id: string;
  title: string;
  board: string;
  about: string;
  /** tile colour */
  bg: string;
  art: string;
}

/* 160 × 100 pictures */
const led = (x: number, y: number, on: boolean) =>
  `<rect x="${x}" y="${y}" width="9" height="9" rx="2" fill="${on ? '#FF4D4D' : '#3A2F2F'}"/>`;
const grid = (rows: string[], ox: number, oy: number) =>
  rows.map((r, j) => [...r].map((c, i) => led(ox + i * 12, oy + j * 12, c === '#')).join('')).join('');
const HEART = ['.#.#.', '#####', '#####', '.###.', '..#..'];
const board = (x: number, y: number, inner: string) =>
  `<rect x="${x}" y="${y}" width="78" height="78" rx="12" fill="#22262E"/>${inner}`;

const CARDS: Card[] = [
  {
    id: 'blank',
    title: 'New project',
    board: 'micro:bit',
    about: 'Start with an empty "on start" and "forever".',
    bg: '#FFF6D1',
    art: `<rect x="50" y="20" width="60" height="60" rx="14" fill="none" stroke="#C9A100" stroke-width="4" stroke-dasharray="8 6"/><path d="M80 36v28M66 50h28" stroke="#C9A100" stroke-width="6" stroke-linecap="round"/>`
  },
  {
    id: 'hello',
    title: 'Hello, World!',
    board: 'micro:bit',
    about: 'Show a heart and a hello on the LED screen.',
    bg: '#FFE3E3',
    art: `${board(26, 11, grid(HEART, 37, 22))}<path d="M112 22h34a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8h-22l-10 9v-9a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8z" fill="#fff" stroke="#E25555" stroke-width="2.5"/><text x="129" y="45" text-anchor="middle" font-size="15" font-weight="800" fill="#E25555" font-family="sans-serif">Hi!</text>`
  },
  {
    id: 'count',
    title: 'Counting with buttons',
    board: 'micro:bit',
    about: 'Press A to count up, B to go back to 0.',
    bg: '#E2EEFF',
    art: `<circle cx="38" cy="62" r="18" fill="#2B6BE0"/><text x="38" y="68" text-anchor="middle" font-size="17" font-weight="800" fill="#fff" font-family="sans-serif">A</text><circle cx="122" cy="62" r="18" fill="#22262E"/><text x="122" y="68" text-anchor="middle" font-size="17" font-weight="800" fill="#fff" font-family="sans-serif">B</text><rect x="58" y="14" width="44" height="52" rx="10" fill="#fff" stroke="#2B6BE0" stroke-width="3"/><text x="80" y="53" text-anchor="middle" font-size="32" font-weight="800" fill="#2B6BE0" font-family="sans-serif">3</text>`
  },
  {
    id: 'dice',
    title: 'Roll a dice',
    board: 'micro:bit',
    about: 'Shake the board to get a number from 1 to 6.',
    bg: '#EDE4FF',
    art: `<g transform="rotate(-12 80 50)"><rect x="50" y="20" width="60" height="60" rx="13" fill="#fff" stroke="#7A4CE0" stroke-width="3.5"/>${[
      [64, 34],
      [96, 34],
      [80, 50],
      [64, 66],
      [96, 66]
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#7A4CE0"/>`)
      .join(
        ''
      )}</g><path d="M22 34q-8 16 0 32M138 34q8 16 0 32" stroke="#7A4CE0" stroke-width="4" fill="none" stroke-linecap="round"/>`
  },
  {
    id: 'tune',
    title: 'A little tune',
    board: 'micro:bit',
    about: 'Press A to play a short song.',
    bg: '#DFF6EA',
    art: `<path d="M30 40h14l18-14v48L44 60H30z" fill="#1E9E5A"/><path d="M72 36q8 14 0 28M80 28q14 22 0 44" stroke="#1E9E5A" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M112 70V26l30-6v42" stroke="#22262E" stroke-width="4" fill="none"/><ellipse cx="106" cy="72" rx="9" ry="7" fill="#22262E"/><ellipse cx="136" cy="64" rx="9" ry="7" fill="#22262E"/>`
  },
  {
    id: 'thermo',
    title: 'Thermometer',
    board: 'micro:bit',
    about: 'Read the temperature and show it.',
    bg: '#FFE9D6',
    art: `<rect x="44" y="12" width="20" height="58" rx="10" fill="#fff" stroke="#E07020" stroke-width="3"/><rect x="50" y="36" width="8" height="36" fill="#E5482B"/><circle cx="54" cy="78" r="14" fill="#E5482B" stroke="#E07020" stroke-width="3"/><text x="112" y="62" text-anchor="middle" font-size="30" font-weight="800" fill="#E07020" font-family="sans-serif">24°</text>`
  },
  {
    id: 'blink',
    title: 'Blinking light',
    board: 'ESP32',
    about: 'Turn the light on the board on and off.',
    bg: '#FFF1B8',
    art: `<rect x="18" y="30" width="104" height="44" rx="6" fill="#22262E"/><rect x="28" y="38" width="44" height="28" rx="3" fill="#C9CED6"/><rect x="122" y="44" width="14" height="16" rx="2" fill="#B8BEC8"/>${Array.from(
      { length: 9 },
      (_, i) =>
        `<rect x="${26 + i * 11}" y="24" width="5" height="6" fill="#D9A400"/><rect x="${26 + i * 11}" y="74" width="5" height="6" fill="#D9A400"/>`
    ).join(
      ''
    )}<circle cx="96" cy="46" r="5" fill="#3D8BFF"/><circle cx="96" cy="46" r="13" fill="#3D8BFF" opacity=".28"/><path d="M96 22v-8M114 30l6-6M78 30l-6-6" stroke="#3D8BFF" stroke-width="3" stroke-linecap="round"/>`
  },
  {
    id: 'mq2led',
    title: 'MQ2 gas sensor and LED',
    board: 'ESP8266',
    about: 'Light an LED when the sensor reads a high value.',
    bg: '#E3F2F5',
    art: `<rect x="22" y="40" width="42" height="34" rx="5" fill="#1F6FA8"/><circle cx="43" cy="40" r="17" fill="#C9CED6" stroke="#8A929E" stroke-width="2"/><path d="M33 34h20M33 40h20M33 46h20" stroke="#8A929E" stroke-width="2"/><path d="M64 64q26 0 50-6" stroke="#22262E" stroke-width="3" fill="none"/><path d="M112 58v-16a10 10 0 0 1 20 0v16z" fill="#FF4D4D"/><rect x="108" y="58" width="28" height="6" rx="2" fill="#B8BEC8"/><path d="M116 64v14M128 64v20" stroke="#8A929E" stroke-width="3"/><circle cx="122" cy="44" r="20" fill="#FF4D4D" opacity=".18"/>`
  }
];

let close: () => void = () => {};

/** open "What shall we make?" */
export function openExamples(): void {
  $('exModal').classList.add('on');
  $('exCards').querySelector<HTMLElement>('button')?.focus();
}

export function initExamples(): void {
  close = bindModal('exModal', 'exClose');
  const host = $('exCards');
  host.replaceChildren(
    ...CARDS.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'excard';
      b.dataset.card = c.id;
      b.innerHTML = `<span class="exart" style="background:${c.bg}"><svg viewBox="0 0 160 100" aria-hidden="true">${c.art}</svg></span><span class="extext"><b></b><small></small><i></i></span>`;
      const put = (sel: string, text: string) => {
        const n = b.querySelector(sel);
        if (n) n.textContent = text;
      };
      put('b', t(c.title));
      put('small', t(c.about));
      put('i', c.board);
      b.onclick = () => {
        close();
        loadExample(c.id);
      };
      return b;
    })
  );
  $('exModal').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}
