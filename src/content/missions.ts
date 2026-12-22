/* Missions as data (content/missions/*.json): teachers/content writers can add missions without changing code.
   One file is one mission category (micro:bit, ESP32, Arduino Uno, IoT, ZOOM:BIT, EDU:BIT): its missions never mix with another
   category's (owner 2026-12-22: "kategorikan misal misi esp32, misi microbit, uno, iot dll, jadi jangan dicampur").
   A category has levels in order (Starter → Expert); a mission has a goal, steps and how to check it in the
   simulator. Texts carry both languages. Conditions are declarative; no code from a mission file is ever run. */
import microbit from '../../content/missions/microbit.json';
import esp32 from '../../content/missions/esp32.json';
import uno from '../../content/missions/uno.json';
import iot from '../../content/missions/iot.json';
import zoombit from '../../content/missions/zoombit.json';
import edubit from '../../content/missions/edubit.json';

export const STATS = ['printed', 'shown', 'tones', 'events', 'pinOut', 'sensed', 'sent'] as const;
export type StatName = (typeof STATS)[number];
export type Stats = Record<StatName, number>;

export type Condition =
  { stat: StatName; min: number } | { usesBlock: string } | { anyBlock: string[] } | { part: string };

/** a text in every language of the app */
export interface LText {
  en: string;
  id: string;
}

export interface MissionStep {
  text: LText;
  /** the step counts as done when all of these hold (no check: an instruction only) */
  check: Condition[];
}

export interface Mission {
  id: string;
  level: string;
  /** 5 rows of 5 characters, '#' = lit: the card's picture */
  icon: string[];
  title: LText;
  goal: LText;
  steps: MissionStep[];
  /** how to see in the simulator that it works */
  test: LText;
  /** code of the lesson in the teachers' curriculum sheet */
  ref?: string;
  /** what was changed so the mission fits the simulator (for example the Console instead of the board's memory) */
  adapted?: LText;
  /** boards this mission counts on (default: its category's boards) */
  boards: string[];
  /** extensions (kit blocks) the mission needs: its category's and its own; starting it adds them to the project */
  exts: string[];
  /** every condition of every step */
  all: Condition[];
}

export interface Level {
  id: string;
  title: LText;
}

export interface MissionPack {
  id: string;
  title: LText;
  /** short line under the category name */
  about: LText;
  /** the board a student switches to when starting a mission of this category */
  board: string;
  boards: string[];
  /** extensions every mission of this category needs (a robot kit's blocks) */
  exts: string[];
  levels: Level[];
  missions: Mission[];
}

export interface MissionContext {
  stats: Stats;
  usesBlock(type: string): boolean;
  hasPart(type: string): boolean;
}

export const newStats = (): Stats => Object.fromEntries(STATS.map((s) => [s, 0])) as Stats;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isStat = (v: unknown): v is StatName => typeof v === 'string' && (STATS as readonly string[]).includes(v);
const ID_RE = /^[a-z0-9-]+$/;
const TYPE_RE = /^[a-z_0-9]+$/;

function ltext(v: unknown, what: string): LText {
  if (isObj(v) && typeof v.en === 'string' && typeof v.id === 'string' && v.en.trim() && v.id.trim())
    return { en: v.en, id: v.id };
  throw new Error('Mission text needs "en" and "id": ' + what);
}

function parseCondition(c: unknown): Condition {
  if (isObj(c)) {
    if (isStat(c.stat) && typeof c.min === 'number' && c.min >= 0) return { stat: c.stat, min: c.min };
    if (typeof c.usesBlock === 'string' && TYPE_RE.test(c.usesBlock)) return { usesBlock: c.usesBlock };
    if (
      Array.isArray(c.anyBlock) &&
      c.anyBlock.length &&
      c.anyBlock.every((x) => typeof x === 'string' && TYPE_RE.test(x))
    )
      return { anyBlock: c.anyBlock as string[] };
    if (typeof c.part === 'string' && ID_RE.test(c.part)) return { part: c.part };
  }
  throw new Error('Unknown mission condition: ' + JSON.stringify(c));
}

const strList = (v: unknown, what: string): string[] => {
  if (!Array.isArray(v) || !v.length || !v.every((x) => typeof x === 'string' && ID_RE.test(x)))
    throw new Error('Invalid list: ' + what);
  return v as string[];
};

/** Validate a mission category; fail loudly so content mistakes are caught in tests, not in class. */
export function parseMissionPack(raw: unknown): MissionPack {
  if (!isObj(raw) || typeof raw.id !== 'string' || !ID_RE.test(raw.id) || !Array.isArray(raw.missions))
    throw new Error('Invalid mission pack');
  const packId = raw.id;
  const boards = strList(raw.boards, packId + ' boards');
  if (typeof raw.board !== 'string' || !boards.includes(raw.board)) throw new Error('Invalid board: ' + packId);
  const packExts = raw.exts === undefined ? [] : strList(raw.exts, packId + ' extensions');
  if (!Array.isArray(raw.levels) || !raw.levels.length) throw new Error('Invalid levels: ' + packId);
  const levels: Level[] = raw.levels.map((l) => {
    if (!isObj(l) || typeof l.id !== 'string' || !ID_RE.test(l.id)) throw new Error('Invalid level: ' + packId);
    return { id: l.id, title: ltext(l.title, 'level ' + l.id) };
  });
  const ids = new Set<string>();
  const missions = raw.missions.map((m): Mission => {
    if (!isObj(m) || typeof m.id !== 'string' || !ID_RE.test(m.id))
      throw new Error('Invalid mission: ' + JSON.stringify(m));
    const id = m.id;
    if (ids.has(id)) throw new Error('Duplicate mission ID: ' + id);
    ids.add(id);
    if (typeof m.level !== 'string' || !levels.some((l) => l.id === m.level)) throw new Error('Unknown level: ' + id);
    if (
      !Array.isArray(m.icon) ||
      m.icon.length !== 5 ||
      !m.icon.every((r) => typeof r === 'string' && /^[.#]{5}$/.test(r))
    )
      throw new Error('The icon must be 5 rows of 5 "." or "#": ' + id);
    if (!Array.isArray(m.steps) || !m.steps.length) throw new Error('A mission needs steps: ' + id);
    const steps = m.steps.map((s, i): MissionStep => {
      if (!isObj(s)) throw new Error(`Invalid step ${i + 1}: ${id}`);
      const check = s.check === undefined ? [] : Array.isArray(s.check) ? s.check.map(parseCondition) : null;
      if (!check) throw new Error(`Invalid check in step ${i + 1}: ${id}`);
      return { text: ltext(s.text, `${id} step ${i + 1}`), check };
    });
    const all = steps.flatMap((s) => s.check);
    if (!all.length) throw new Error('A mission needs at least one check: ' + id);
    const mb = m.boards === undefined ? boards : strList(m.boards, id + ' boards');
    if (!mb.every((b) => boards.includes(b))) throw new Error('A mission board outside its category: ' + id);
    const own = m.exts === undefined ? [] : strList(m.exts, id + ' extensions');
    return {
      id,
      level: m.level,
      icon: m.icon as string[],
      title: ltext(m.title, id + ' title'),
      goal: ltext(m.goal, id + ' goal'),
      steps,
      test: ltext(m.test, id + ' test'),
      ...(typeof m.ref === 'string' ? { ref: m.ref } : {}),
      ...(m.adapted !== undefined ? { adapted: ltext(m.adapted, id + ' adapted') } : {}),
      boards: mb,
      exts: [...new Set([...packExts, ...own])],
      all
    };
  });
  return {
    id: packId,
    title: ltext(raw.title, packId + ' title'),
    about: ltext(raw.about, packId + ' about'),
    board: raw.board,
    boards,
    exts: packExts,
    levels,
    missions
  };
}

export function conditionMet(c: Condition, ctx: MissionContext): boolean {
  if ('stat' in c) return ctx.stats[c.stat] >= c.min;
  if ('usesBlock' in c) return ctx.usesBlock(c.usesBlock);
  if ('anyBlock' in c) return c.anyBlock.some((b) => ctx.usesBlock(b));
  return ctx.hasPart(c.part);
}
export const stepDone = (s: MissionStep, ctx: MissionContext): boolean =>
  s.check.length > 0 && s.check.every((c) => conditionMet(c, ctx));
export const isDone = (m: Mission, ctx: MissionContext): boolean => m.all.every((c) => conditionMet(c, ctx));

/** Old saves (the first 8 missions) map onto the micro:bit missions that teach the same thing. */
const OLD_IDS: Readonly<Record<string, string>> = {
  'tulis-nama': 'mb-name-badge',
  gambar: 'mb-sun',
  tombol: 'mb-intro',
  animasi: 'mb-beating-heart',
  variabel: 'mb-counter',
  musik: 'mb-make-sound'
};
const OLD_ORDER = ['tulis-nama', 'gambar', 'tombol', 'animasi', 'variabel', 'pilihan', 'musik', 'fungsi'];

/** Saved progress: keep IDs that exist, move old IDs and index numbers over. Unknown entries are dropped. */
export function migrateDoneList(raw: unknown, missions: readonly Mission[]): string[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(missions.map((m) => m.id));
  const out = new Set<string>();
  for (const x of raw) {
    const old = typeof x === 'number' ? OLD_ORDER[x] : x;
    if (typeof old !== 'string') continue;
    const id = ids.has(old) ? old : OLD_IDS[old];
    if (id && ids.has(id)) out.add(id);
  }
  return [...out];
}

export const PACKS: MissionPack[] = [microbit, esp32, uno, iot, zoombit, edubit].map(parseMissionPack);
export const MISSIONS: Mission[] = PACKS.flatMap((p) => p.missions);

(() => {
  const seen = new Set<string>();
  for (const m of MISSIONS) {
    if (seen.has(m.id)) throw new Error('Mission ID used in two categories: ' + m.id);
    seen.add(m.id);
  }
})();

/** the category whose missions count on this board (the one that starts on it, else the first that lists it).
 *  A project that uses a kit's blocks belongs to that kit's category. */
export const packForBoard = (board: string, exts: readonly string[] = []): MissionPack | undefined =>
  PACKS.find((p) => p.exts.length && p.boards.includes(board) && p.exts.every((e) => exts.includes(e))) ??
  PACKS.find((p) => p.board === board && !p.exts.length) ??
  PACKS.find((p) => p.boards.includes(board));
export const packOf = (m: Mission): MissionPack => PACKS.find((p) => p.missions.includes(m)) as MissionPack;
