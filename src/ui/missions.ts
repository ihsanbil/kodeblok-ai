/* Missions: categories (one per board family or topic, never mixed), levels in order, mission cards, a mission's
   steps, and the coach card beside the code that ticks the steps off while the student works. Only the mission
   the student started earns its star, so the stars always come from that mission's own steps. */
import { lang, t } from '../i18n';
import {
  PACKS,
  MISSIONS,
  conditionMet,
  isDone,
  migrateDoneList,
  packForBoard,
  packOf,
  stepDone,
  type LText,
  type Mission,
  type MissionContext,
  type MissionPack
} from '../content/missions';
import { COLORS, ROW_BY_TYPE } from '../blocks/catalog';
import { boardById } from '../hardware/boards';
import { allExtensions, extById, tx } from '../extensions/registry';
import { extBlockType } from '../extensions/manifest';
import { resetStats, run } from '../runtime/engine';
import { app } from '../app/state';
import { activeBlockTypes } from '../editor/workspace';
import { storage } from '../storage/local';
import { $, bindModal, esc, icon, toast } from './dom';
import type { Manifest } from '../extensions/manifest';

/* a new key: progress from the Scratch-style missions doesn't count for these missions */
const KEY_MISSIONS = 'kb4-missions';
const KEY_ACTIVE = 'kb4-mission-active';
export const done = new Set<string>();
let active: Mission | null = null;
/** the started mission was finished in this attempt (a mission done before can be done again) */
let won = false;
let hintShown = false;
export const resetMissionHint = (): void => {
  hintShown = false;
};
const L = (x: LText): string => (lang === 'id' ? x.id : x.en);

/* ---------- block names inside step texts: [mb_showleds] becomes a small block-coloured chip ---------- */
/** blocks that are not rows of the block table: their English text (translated with t) and colour */
const BLOCK_TEXT: Readonly<Record<string, readonly [string, string]>> = {
  mb_onstart: ['on start', 'basic'],
  mb_forever: ['forever', 'basic'],
  mb_showleds: ['show leds', 'basic'],
  mb_showicon: ['show icon %1', 'basic'],
  mb_onbutton: ['on button %1 pressed', 'input'],
  mb_ongesture: ['on shake', 'input'],
  mb_onpin: ['on pin %1 pressed', 'input'],
  mb_onlogo: ['on logo %1', 'input'],
  bd_ontouch: ['on touch pin %1', 'touch'],
  mq_onmsg: ['on MQTT message received', 'mqtt'],
  bt_onrecv: ['on Bluetooth received', 'ble'],
  lp_every: ['every %1 ms', 'loops'],
  lp_while: ['while %1', 'loops'],
  lp_for: ['for %1 from 0 to %2', 'loops'],
  controls_repeat_ext: ['repeat %1 times', 'loops'],
  controls_if: ['if', 'logic'],
  logic_compare: ['compare', 'logic'],
  variables_set: ['set %1 to %2', 'variables'],
  math_change: ['change %1 by %2', 'variables'],
  math_arithmetic: ['math', 'math'],
  my_define: ['Make a Block', 'functions'],
  my_call: ['your block', 'functions']
};
/** the words and colour of a block, for a chip; values fill its gaps in order (%1, %2…), the rest show "…" */
export function blockChip(type: string, values: readonly string[] = []): { text: string; color: string } | null {
  const own = BLOCK_TEXT[type];
  const row = ROW_BY_TYPE[type];
  const msg = own?.[0] ?? row?.[1];
  const cat = own?.[1] ?? row?.[3];
  if (!msg || !cat) return extChip(type, values);
  return { text: fill(t(msg), values), color: COLORS[cat] ?? '#888888' };
}
/** a kit's block (x_zoombit_move): its words in the current language and the kit's colour */
function extChip(type: string, values: readonly string[]): { text: string; color: string } | null {
  for (const m of allExtensions())
    for (const b of m.blocks)
      if (extBlockType(m.id, b.id) === type) return { text: fill(tx(b.text), values), color: m.color };
  return null;
}
function fill(msg: string, values: readonly string[]): string {
  return msg
    .replace(/%(\d)/g, (m, n: string) => values[Number(n) - 1]?.trim() || m)
    .replace(/\s*%\d\s*/g, ' … ')
    .replace(/(\s*…\s*)+$/, ' …')
    .replace(/\s+/g, ' ')
    .trim();
}
/** a step's text as HTML: escaped words, block names as chips ([mb_onbutton:A] fills the block's gap with A) */
function stepHtml(s: string): string {
  return esc(s).replace(/\[([a-z_0-9]+)(?::([^\]]*))?\]/g, (whole, type: string, vals?: string) => {
    /* the text is already escaped; the chip's words are escaped once, so undo the first escape of the values */
    const values = (vals ?? '').split('|').map((v) =>
      v
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
    );
    const c = blockChip(type, vals === undefined ? [] : values);
    return c ? `<b class="bchip" style="--bc:${c.color}">${esc(c.text)}</b>` : whole;
  });
}

/* ---------- pictures: a mission's 5×5 icon, a category's sign ---------- */
function pixels(rows: readonly string[], cls = 'mpix'): string {
  let cells = '';
  rows.forEach((r, y) =>
    [...r].forEach((c, x) => {
      cells += `<rect x="${x * 6 + 1}" y="${y * 6 + 1}" width="4.4" height="4.4" rx="1.2"${c === '#' ? ' class="on"' : ''}/>`;
    })
  );
  return `<svg class="${cls}" viewBox="0 0 31 31" aria-hidden="true">${cells}</svg>`;
}
const CAT_ART: Readonly<Record<string, string>> = {
  microbit: `<rect x="3" y="6" width="26" height="20" rx="5"/><circle cx="9" cy="16" r="2.2"/><circle cx="23" cy="16" r="2.2"/><path d="M13 12h1.5M17.5 12H19M13 16h1.5M17.5 16H19M13 20h6"/>`,
  esp32: `<rect x="8" y="8" width="16" height="16" rx="3"/><path d="M12 4v4M16 4v4M20 4v4M12 24v4M16 24v4M20 24v4M4 12h4M4 16h4M4 20h4M24 12h4M24 16h4M24 20h4"/>`,
  uno: `<rect x="3" y="7" width="26" height="18" rx="3"/><path d="M7 7V4M11 7V4M15 7V4M19 7V4M23 7V4"/><circle cx="11" cy="17" r="3"/><rect x="18" y="14" width="6" height="6" rx="1"/>`,
  iot: `<path d="M5 13a15 15 0 0 1 22 0M9 17a9 9 0 0 1 14 0M13 21a3.5 3.5 0 0 1 6 0"/><circle cx="16" cy="25" r="1.8"/>`,
  zoombit: `<rect x="3" y="9" width="5" height="10" rx="2"/><rect x="24" y="9" width="5" height="10" rx="2"/><rect x="8" y="5" width="16" height="22" rx="6"/><circle cx="12.5" cy="9.5" r="1.6"/><circle cx="19.5" cy="9.5" r="1.6"/><path d="M12 21h8"/>`,
  edubit: `<rect x="10" y="3" width="12" height="26" rx="6"/><circle cx="16" cy="9" r="2.3"/><circle cx="16" cy="16" r="2.3"/><circle cx="16" cy="23" r="2.3"/>`
};
const catArt = (id: string) =>
  `<svg class="mcatart" viewBox="0 0 32 32" aria-hidden="true">${CAT_ART[id] ?? CAT_ART.microbit}</svg>`;

/* ---------- progress ---------- */
/** which steps are ticked: a step with checks when they hold; a step that only tells what to do ticks with the
 *  next step that has checks (or with the whole mission when it is the last) */
function stepsTicked(m: Mission, ctx: MissionContext, won: boolean): boolean[] {
  const out = m.steps.map((s) => won || stepDone(s, ctx));
  for (let i = m.steps.length - 1, next = won; i >= 0; i--) {
    if ((m.steps[i]?.check.length ?? 0) === 0) out[i] = next;
    next = out[i] ?? false;
  }
  return out;
}
const packDone = (p: MissionPack) => p.missions.filter((m) => done.has(m.id)).length;
const levelMissions = (p: MissionPack, level: string) => p.missions.filter((m) => m.level === level);
/** the first mission not done yet, in level order */
const nextOf = (p: MissionPack) => p.missions.find((m) => !done.has(m.id));
/** the mission to do after this one: the next one not done yet, after it in order, else from the start */
const nextAfter = (p: MissionPack, m: Mission) => {
  const i = p.missions.indexOf(m);
  return [...p.missions.slice(i + 1), ...p.missions.slice(0, i)].find((x) => !done.has(x.id));
};
const boardOk = (m: Mission) => !!app.proj && m.boards.includes(app.proj.board);
/** the kits whose blocks the mission needs and the project doesn't have yet */
const missingExts = (m: Mission) => m.exts.filter((e) => !(app.proj?.extensions ?? []).includes(e));
const kitNames = (ids: readonly string[]) =>
  ids
    .map((id) => extById(id))
    .filter((x) => !!x)
    .map((x) => tx(x.name))
    .join(' + ');
const projectPack = () => packForBoard(app.proj?.board ?? '', app.proj?.extensions ?? []);

function context(): MissionContext {
  const used = activeBlockTypes();
  const parts = new Set<string>((app.proj?.components ?? []).map((c) => c.type));
  return { stats: run.stats, usesBlock: (b) => used.has(b), hasPart: (p) => parts.has(p) };
}

function badge() {
  const p = projectPack();
  $('mBadge').textContent = p ? `${packDone(p)}/${p.missions.length}` : `${done.size}/${MISSIONS.length}`;
}

function saveDone() {
  storage.set(KEY_MISSIONS, JSON.stringify([...done]));
}

/* ---------- the window: categories, levels, cards, a mission's page ---------- */
let viewPack: MissionPack = PACKS[0] as MissionPack;
let viewLevel = '';
let viewMission: Mission | null = null;

function drawCats() {
  const host = $('mCats');
  host.replaceChildren();
  for (const p of PACKS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mcat';
    b.dataset.pack = p.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(p === viewPack));
    b.style.setProperty('--prog', String(packDone(p) / p.missions.length));
    b.innerHTML = `${catArt(p.id)}<span class="mcatname"></span><span class="mcatnum">${packDone(p)}/${p.missions.length}</span>`;
    (b.querySelector('.mcatname') as HTMLElement).textContent = L(p.title);
    b.onclick = () => {
      viewPack = p;
      viewLevel = (nextOf(p) ?? p.missions[0])?.level ?? '';
      viewMission = null;
      drawWindow();
    };
    host.append(b);
  }
}

function drawLevels() {
  const host = $('mLevels');
  host.replaceChildren();
  viewPack.levels.forEach((l, i) => {
    const ms = levelMissions(viewPack, l.id);
    const n = ms.filter((m) => done.has(m.id)).length;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mlevel' + (n === ms.length && ms.length ? ' full' : '');
    b.dataset.level = l.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(l.id === viewLevel));
    b.innerHTML = `<span class="mlvn">${n === ms.length && ms.length ? icon('check') : i + 1}</span><span class="mlvt"><b></b><small>${n}/${ms.length}</small></span>`;
    (b.querySelector('b') as HTMLElement).textContent = L(l.title);
    b.onclick = () => {
      viewLevel = l.id;
      viewMission = null;
      drawWindow();
    };
    host.append(b);
  });
}

function drawCards() {
  const host = $('mList');
  host.replaceChildren();
  const next = nextOf(viewPack);
  levelMissions(viewPack, viewLevel).forEach((m) => {
    const c = document.createElement('button');
    c.type = 'button';
    const isDoneNow = done.has(m.id);
    const tagged = isDoneNow || m === active || m === next;
    c.className =
      'mcard' +
      (isDoneNow ? ' done' : '') +
      (m === next ? ' next' : '') +
      (m === active ? ' active' : '') +
      (tagged ? ' tagged' : '');
    c.dataset.mission = m.id;
    c.innerHTML =
      `<span class="mcardpic">${pixels(m.icon)}</span>` +
      `<span class="mcardtxt"><b></b><span></span></span>` +
      (isDoneNow
        ? `<span class="mtag ok" aria-label="${esc(t('Done'))}">${icon('star')}</span>`
        : m === active
          ? `<span class="mtag on">${esc(t('In progress'))}</span>`
          : m === next
            ? `<span class="mtag nx">${esc(t('Next'))}</span>`
            : '');
    (c.querySelector('b') as HTMLElement).textContent = L(m.title);
    (c.querySelector('.mcardtxt span') as HTMLElement).textContent = L(m.goal);
    c.onclick = () => {
      viewMission = m;
      drawWindow();
    };
    host.append(c);
  });
}

function drawDetail(m: Mission) {
  const host = $('mDetail');
  const p = packOf(m);
  const lv = p.levels.find((l) => l.id === m.level);
  const board = boardById(m.boards.includes(app.proj?.board ?? '') ? (app.proj?.board ?? p.board) : p.board);
  const ctx = context();
  host.innerHTML =
    `<button type="button" class="mback" id="mBack"><span aria-hidden="true">‹</span><span></span></button>` +
    `<div class="mdhead"><span class="mdpic">${pixels(m.icon)}</span><div>` +
    `<div class="mdchips"><span class="mchip lv"></span><span class="mchip bd">${catArt(p.id)}<span></span></span></div>` +
    `<h3></h3><p class="mdgoal"></p></div></div>` +
    `<ol class="msteps"></ol>` +
    `<div class="mtest"><span class="mtesti" aria-hidden="true">${icon('play')}</span><div><b></b><span></span></div></div>` +
    (m.adapted ? `<p class="madapt"><b>i</b><span></span></p>` : '') +
    `<div class="mdfoot"><span class="mref"></span><button type="button" class="tbtn run mgo" id="mGo">${icon('star')}<span></span></button></div>`;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => host.querySelector(s) as T;
  q('.mback span:last-child').textContent = t('All missions');
  q('.mchip.lv').textContent = lv ? L(lv.title) : '';
  q('.mchip.bd span').textContent = m.exts.length ? `${board.name} + ${kitNames(m.exts)}` : board.name;
  q('h3').textContent = L(m.title);
  q('.mdgoal').textContent = L(m.goal);
  const ol = q('.msteps');
  const ticked = m === active ? stepsTicked(m, ctx, won) : [];
  m.steps.forEach((s, i) => {
    const li = document.createElement('li');
    if (ticked[i]) li.className = 'ok';
    li.innerHTML = `<span>${stepHtml(L(s.text))}</span>`;
    ol.append(li);
  });
  q('.mtest b').textContent = t('Check it in the simulator');
  q('.mtest div span').textContent = L(m.test);
  if (m.adapted) q('.madapt span').textContent = L(m.adapted);
  q('.mref').textContent = m.ref ?? '';
  q('#mGo span').textContent = done.has(m.id)
    ? t('Do it again')
    : m === active
      ? t('Continue')
      : boardOk(m)
        ? t('Start mission')
        : t('Start on {board}', { board: boardById(p.board).name });
  $('mBack').onclick = () => {
    viewMission = null;
    drawWindow();
  };
  $('mGo').onclick = () => startMission(m);
}

function drawWindow() {
  drawCats();
  const detail = !!viewMission;
  $('mBrowse').hidden = detail;
  $('mDetail').hidden = !detail;
  if (viewMission) drawDetail(viewMission);
  else {
    $('mAbout').textContent = L(viewPack.about);
    drawLevels();
    drawCards();
  }
}

function openWindow() {
  viewPack = (active ? packOf(active) : projectPack()) ?? (PACKS[0] as MissionPack);
  const first = active && packOf(active) === viewPack ? active : (nextOf(viewPack) ?? viewPack.missions[0]);
  viewLevel = first?.level ?? viewPack.levels[0]?.id ?? '';
  viewMission = null;
  drawWindow();
  $('mModal').classList.add('on');
}

/* ---------- starting a mission and the coach card ---------- */
/** switch the project to a board through the board picker (the same checks as choosing it by hand) */
function switchBoard(id: string) {
  const sel = document.getElementById('boardSel') as HTMLSelectElement | null;
  if (!sel || sel.value === id) return;
  sel.value = id;
  sel.dispatchEvent(new Event('change'));
}

export function startMission(m: Mission): void {
  active = m;
  won = false;
  storage.set(KEY_ACTIVE, m.id);
  /* only what happens from now on counts for the mission's run steps */
  resetStats();
  $('mModal').classList.remove('on');
  coachOpen = true;
  const show = () => {
    drawCoach();
    badge();
  };
  if (boardOk(m)) {
    addKits(m);
    show();
    return;
  }
  /* a mission for another board starts in a new project on that board: the open project is not moved to a board it
     was not made for (its blocks would turn grey). The toast's Undo brings the old project back. */
  const kits = m.exts.map((id) => extById(id)).filter((x): x is Manifest => !!x);
  const note = [
    t('A new project for this mission is open. Undo brings back the one you had.'),
    ...(kits.length
      ? [t('The {name} blocks are in the palette now.', { name: kits.map((x) => tx(x.name)).join(' + ') })]
      : [])
  ].join(' ');
  void newProjectOn(packOf(m).board, L(m.title), note).then(() => {
    useExtensions(m.exts);
    show();
  });
}

/** adds extensions to the project (the gallery's, given by initMissions so this module stays free of the UI
 *  around it) */
let useExtensions: (ids: readonly string[]) => Manifest[] = () => [];
/** opens a new empty project on a board (given by initMissions, like useExtensions) */
let newProjectOn: (board: string, name: string, note: string) => Promise<void> = () => Promise.resolve();
/** the mission's kit blocks go into the palette, so the student finds them where the steps say */
function addKits(m: Mission) {
  const added = useExtensions(m.exts);
  if (added.length)
    toast(t('The {name} blocks are in the palette now.', { name: added.map((x) => tx(x.name)).join(' + ') }));
}

let coachOpen = true;
let ticker: ReturnType<typeof setInterval> | undefined;

function drawCoach() {
  const host = $('mCoach');
  if (!active) {
    host.hidden = true;
    if (ticker) clearInterval(ticker);
    ticker = undefined;
    return;
  }
  const m = active;
  const ctx = context();
  const finished = won;
  const ok = stepsTicked(m, ctx, finished);
  const n = ok.filter(Boolean).length;
  host.hidden = false;
  host.classList.toggle('min', !coachOpen);
  host.classList.toggle('win', finished);
  host.style.setProperty('--prog', String(n / Math.max(1, ok.length)));
  const head =
    `<div class="mchead"><span class="mcpic">${pixels(m.icon)}</span>` +
    `<button type="button" class="mctitle" id="mcToggle" aria-expanded="${coachOpen}"><small></small><b></b></button>` +
    `<span class="mcnum">${finished ? icon('star') : `${n}/${ok.length}`}</span>` +
    `<button type="button" class="ibtn mcx" id="mcClose" aria-label="${esc(t('Stop this mission'))}" title="${esc(t('Stop this mission'))}">${icon('x')}</button></div>`;
  let body = '';
  if (coachOpen) {
    const items = m.steps
      .map(
        (s, i) =>
          `<li class="${ok[i] ? 'ok' : ''}"><i aria-hidden="true">${ok[i] ? icon('check') : i + 1}</i><span>${stepHtml(L(s.text))}</span></li>`
      )
      .join('');
    const wrong = !boardOk(m)
      ? `<p class="mcwarn"><span></span><button type="button" class="tbtn" id="mcBoard"></button></p>`
      : missingExts(m).length
        ? `<p class="mcwarn"><span></span><button type="button" class="tbtn" id="mcKit"></button></p>`
        : '';
    const foot = finished
      ? `<div class="mcwin"><b></b><button type="button" class="tbtn run" id="mcNext">${icon('play')}<span></span></button></div>`
      : `<p class="mctest"><span aria-hidden="true">${icon('play')}</span><span></span></p>`;
    body = `<ol class="mcsteps">${items}</ol>${wrong}${foot}<button type="button" class="mcall" id="mcAll"></button>`;
  }
  host.innerHTML = head + body;
  const q = (s: string) => host.querySelector(s) as HTMLElement;
  const p = packOf(m);
  const lv = p.levels.find((l) => l.id === m.level);
  q('.mctitle small').textContent = lv ? `${L(p.title)} · ${L(lv.title)}` : L(p.title);
  q('.mctitle b').textContent = L(m.title);
  $('mcToggle').onclick = () => {
    coachOpen = !coachOpen;
    drawCoach();
  };
  $('mcClose').onclick = () => {
    active = null;
    storage.set(KEY_ACTIVE, '');
    drawCoach();
  };
  if (!coachOpen) return;
  q('.mcall').textContent = t('All missions');
  $('mcAll').onclick = openWindow;
  if (!boardOk(m)) {
    q('.mcwarn span').textContent = t('This mission is for {board}.', { board: boardById(p.board).name });
    q('#mcBoard').textContent = t('Use {board}', { board: boardById(p.board).name });
    $('mcBoard').onclick = () => switchBoard(p.board);
  } else if (missingExts(m).length) {
    const name = kitNames(missingExts(m));
    q('.mcwarn span').textContent = t('This mission uses the {name} blocks.', { name });
    q('#mcKit').textContent = t('Add {name}', { name });
    $('mcKit').onclick = () => {
      addKits(m);
      drawCoach();
    };
  }
  if (finished) {
    q('.mcwin b').textContent = t('Mission complete!');
    const nx = nextAfter(p, m);
    const btn = $('mcNext');
    if (nx) {
      q('#mcNext span').textContent = t('Next: {title}', { title: L(nx.title) });
      btn.onclick = () => startMission(nx);
    } else btn.hidden = true;
  } else q('.mctest span:last-child').textContent = L(m.test);
  /* while the coach shows, look again now and then: sensors and loops change the counts without other events */
  ticker ??= setInterval(tick, 700);
}

let lastKey = '';
function tick() {
  if (!active) return;
  const ctx = context();
  const key = active.all.map((c) => (conditionMet(c, ctx) ? 1 : 0)).join('') + (app.proj?.board ?? '');
  if (key !== lastKey) {
    lastKey = key;
    evalMissions();
  }
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#FFC400', '#FFE680', '#2FBF71', '#4C97FF', '#FF8C1A', '#FFFFFF'];
  for (let i = 0; i < 46; i++) {
    const e = document.createElement('i');
    e.className = 'cf';
    e.style.left = Math.random() * 100 + 'vw';
    e.style.background = cols[i % 6] ?? '#FFC400';
    document.body.appendChild(e);
    e.animate(
      [
        { transform: 'translateY(0) rotate(0)', opacity: 1 },
        {
          transform: `translate(${(Math.random() - 0.5) * 160}px,${innerHeight + 30}px) rotate(${Math.random() * 720}deg)`,
          opacity: 0.9
        }
      ],
      { duration: 1400 + Math.random() * 1200, delay: Math.random() * 300, easing: 'cubic-bezier(.2,.7,.4,1)' }
    ).onfinish = () => e.remove();
  }
}

/** look at the started mission: tick its steps, give the star when every step holds */
export function evalMissions(): void {
  const p = app.proj;
  badge();
  if (!p || !active) {
    drawCoach();
    return;
  }
  const m = active;
  if (!won && boardOk(m) && isDone(m, context())) {
    /* unchanged example projects don't count: stars must come from the student's own code */
    if (p.pristine) {
      if (!hintShown) {
        hintShown = true;
        toast(t('This is still the example code. Change it or add your own code so missions count ★'));
      }
    } else {
      won = true;
      done.add(m.id);
      saveDone();
      toast('★ ' + t('Mission complete: {title}', { title: L(m.title) }));
      confetti();
      coachOpen = true;
      badge();
    }
  }
  drawCoach();
  if ($('mModal').classList.contains('on')) drawWindow();
}

/** the code changed: tick off the steps that only need blocks */
export const missionCodeChanged = (): void => {
  if (active) evalMissions();
};

export function initMissions(
  addExtensions: (ids: readonly string[]) => Manifest[],
  newProject: (board: string, name: string, note: string) => Promise<void>
): void {
  useExtensions = addExtensions;
  newProjectOn = newProject;
  try {
    migrateDoneList(JSON.parse(storage.get(KEY_MISSIONS) || '[]'), MISSIONS).forEach((i) => done.add(i));
  } catch {
    /* broken data: start from empty */
  }
  const saved = storage.get(KEY_ACTIVE);
  active = MISSIONS.find((m) => m.id === saved) ?? null;
  $('missionBtn').onclick = openWindow;
  bindModal('mModal', 'mClose');
}

/* for tests */
export const missionTest = {
  start: (id: string): void => {
    const m = MISSIONS.find((x) => x.id === id);
    if (m) startMission(m);
  },
  get active() {
    return active?.id ?? null;
  }
};
