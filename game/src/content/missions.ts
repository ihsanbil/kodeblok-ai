/* Missions as data (content/missions/*.json): teachers/content writers can add missions without changing code.
   Conditions are declarative; no code from a mission file is ever run. */
import basics from '../../content/missions/basics.json';

export const STATS = ['said', 'moved', 'lines', 'face', 'asked', 'msgs', 'team', 'notes', 'score', 'sounds'] as const;
export type StatName = (typeof STATS)[number];
export type Stats = Record<StatName, number>;

export type Condition = { stat: StatName; min: number } | { usesBlock: string } | { spritesMin: number };

export interface Mission {
  id: string;
  title: string;
  desc: string;
  all: Condition[];
}

export interface MissionContext {
  stats: Stats;
  usesBlock(type: string): boolean;
  spriteCount: number;
}

export const newStats = (): Stats => Object.fromEntries(STATS.map((s) => [s, 0])) as Stats;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isStat = (v: unknown): v is StatName => typeof v === 'string' && (STATS as readonly string[]).includes(v);

function parseCondition(c: unknown): Condition {
  if (isObj(c)) {
    if (isStat(c.stat) && typeof c.min === 'number') return { stat: c.stat, min: c.min };
    if (typeof c.usesBlock === 'string' && /^[a-z_]+$/.test(c.usesBlock)) return { usesBlock: c.usesBlock };
    if (typeof c.spritesMin === 'number') return { spritesMin: c.spritesMin };
  }
  throw new Error('Unknown mission condition: ' + JSON.stringify(c));
}

/** Validate a mission pack; fail loudly so content mistakes are caught in tests, not in class. */
export function parseMissionPack(raw: unknown): Mission[] {
  if (!isObj(raw) || !Array.isArray(raw.missions)) throw new Error('Invalid mission pack');
  const ids = new Set<string>();
  return raw.missions.map((m): Mission => {
    if (
      !isObj(m) ||
      typeof m.id !== 'string' ||
      typeof m.title !== 'string' ||
      typeof m.desc !== 'string' ||
      !Array.isArray(m.all) ||
      !m.all.length
    )
      throw new Error('Invalid mission: ' + JSON.stringify(m));
    if (ids.has(m.id)) throw new Error('Duplicate mission ID: ' + m.id);
    ids.add(m.id);
    return { id: m.id, title: m.title, desc: m.desc, all: m.all.map(parseCondition) };
  });
}

export function isDone(m: Mission, ctx: MissionContext): boolean {
  return m.all.every((c) => {
    if ('stat' in c) return ctx.stats[c.stat] >= c.min;
    if ('usesBlock' in c) return ctx.usesBlock(c.usesBlock);
    return ctx.spriteCount >= c.spritesMin;
  });
}

/** Old saves hold mission index numbers (0..7); convert them to IDs. Unknown entries are dropped. */
/** the mission order of the first version, which saved finished missions by their place in this list */
const FIRST_ORDER = [
  'halo-dunia',
  'jalan-jalan',
  'persegi',
  'robot-ramah',
  'detektif-perasaan',
  'kerja-tim',
  'musisi-cilik',
  'pemain-game'
];
export function migrateDoneList(raw: unknown, missions: Mission[]): string[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(missions.map((m) => m.id));
  const out = new Set<string>();
  for (const x of raw) {
    const old = typeof x === 'number' ? FIRST_ORDER[x] : undefined;
    if (old && ids.has(old)) out.add(old);
    else if (typeof x === 'string' && ids.has(x)) out.add(x);
  }
  return [...out];
}

export const MISSIONS: Mission[] = parseMissionPack(basics);
