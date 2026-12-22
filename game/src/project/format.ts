/* Project format v2 (schemaVersion 2) and migration from the old format (v1, no schemaVersion).
   v1: block code is XML text per sprite. v2: block code is Blockly's JSON serialization,
   uploaded images and the project's own sounds (WAV) are collected in `assets`. See docs/ARCHITECTURE.md §7. */
import { t } from '../i18n';
import { cleanDef, MAX_CODE, type Catalog, type Home, type ProjectDef } from './validate';

export const SCHEMA_VERSION = 2;

/** Block code converter XML <-> Blockly JSON (needs Blockly, so it is injected from outside). */
export interface BlockCodec {
  toJson(xml: string): object | null;
  toXml(json: object): string;
}

export interface TargetV2 {
  name: string;
  costumes: string[];
  sounds: string[];
  home: Home;
  blocks: object | null;
}

export interface ProjectV2 {
  schemaVersion: 2;
  app: 'kodeblok';
  name: string;
  extensions: string[];
  pristine: boolean;
  current: number;
  /** variables and lists shown on the stage (optional: older files have none) */
  monitors?: { kind: 'var' | 'list'; name: string }[];
  stage: { backdrop: string; backdrops: string[]; sounds: string[]; blocks: object | null };
  sprites: TargetV2[];
  assets: Record<string, { name: string; type: 'image/png' | 'audio/wav'; data: string }>;
}

/** Code that fails to convert to JSON is stored as-is (XML) so no student work is lost. */
function safeJson(xml: string, codec: BlockCodec): object | null {
  if (!xml) return null;
  try {
    return codec.toJson(xml);
  } catch {
    return { legacyXml: xml };
  }
}

export class ProjectError extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Only images that are actually used get saved (the localStorage quota is limited). */
export function toV2(def: ProjectDef, codec: BlockCodec): ProjectV2 {
  const used = new Set([...def.sprites.flatMap((s) => s.costumes), ...def.stage.bds]);
  const heard = new Set([...def.sprites.flatMap((s) => s.sounds), ...def.stage.sounds]);
  const assets: ProjectV2['assets'] = {};
  for (const [id, img] of Object.entries(def.custom)) {
    if (used.has(id)) assets[id] = { name: img.name, type: 'image/png', data: img.uri };
  }
  for (const [id, snd] of Object.entries(def.customSnd ?? {})) {
    if (heard.has(id)) assets[id] = { name: snd.name, type: 'audio/wav', data: snd.uri };
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    app: 'kodeblok',
    name: def.name,
    extensions: [...def.ext],
    pristine: def.pristine,
    current: def.cur,
    monitors: def.monitors.map((m) => ({ ...m })),
    stage: {
      backdrop: def.backdrop,
      backdrops: [...def.stage.bds],
      sounds: [...def.stage.sounds],
      blocks: safeJson(def.stage.xml, codec)
    },
    sprites: def.sprites.map((s) => ({
      name: s.name,
      costumes: [...s.costumes],
      sounds: [...s.sounds],
      home: { ...s.home },
      blocks: safeJson(s.xml, codec)
    })),
    assets
  };
}

function blocksToXml(b: unknown, codec: BlockCodec, problems: string[]): string {
  if (b === null || b === undefined) return '';
  if (!isObj(b)) {
    problems.push('code');
    return '';
  }
  if (JSON.stringify(b).length > MAX_CODE) {
    problems.push('code too large');
    return '';
  }
  if (typeof b.legacyXml === 'string') return b.legacyXml;
  try {
    return codec.toXml(b);
  } catch {
    problems.push('code');
    return '';
  }
}

/** Convert v2 to the old shape, then validate with the same rules (one validation entry point). */
function fromV2(d: Obj, codec: BlockCodec, problems: string[]): unknown {
  const st = isObj(d.stage) ? d.stage : {};
  const custom: Obj = {},
    customSnd: Obj = {};
  if (isObj(d.assets)) {
    for (const [id, a] of Object.entries(d.assets)) {
      if (isObj(a) && a.type === 'image/png') custom[id] = { name: a.name, uri: a.data };
      if (isObj(a) && a.type === 'audio/wav') customSnd[id] = { name: a.name, uri: a.data };
    }
  }
  return {
    name: d.name,
    backdrop: st.backdrop,
    ext: d.extensions,
    custom,
    customSnd,
    monitors: d.monitors,
    pristine: d.pristine,
    cur: d.current,
    stage: { bds: st.backdrops, sounds: st.sounds, xml: blocksToXml(st.blocks, codec, problems) },
    sprites: Array.isArray(d.sprites)
      ? d.sprites.map((s) => {
          const t = isObj(s) ? s : {};
          return {
            name: t.name,
            costumes: t.costumes,
            sounds: t.sounds,
            home: t.home,
            xml: blocksToXml(t.blocks, codec, problems)
          };
        })
      : d.sprites
  };
}

export interface ReadResult {
  def: ProjectDef;
  /** the original format version (1 = old format, already migrated) */
  from: 1 | 2;
  /** parts that couldn't be read and were skipped */
  problems: string[];
}

export function readProject(raw: unknown, codec: BlockCodec, cat: Catalog): ReadResult {
  if (!isObj(raw)) throw new ProjectError(t('The project is not valid'));
  const v = raw.schemaVersion;
  if (v === undefined) return { def: cleanDef(raw, cat), from: 1, problems: [] };
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 2) throw new ProjectError(t('Unknown project version'));
  if (v > SCHEMA_VERSION)
    throw new ProjectError(t('This project was made with a newer version of EduBlock. Reload the page to update.'));
  const problems: string[] = [];
  return { def: cleanDef(fromV2(raw, codec, problems), cat), from: 2, problems };
}

/** JSON text -> project. Throws ProjectError with a message that can be shown to a child. */
export function parseProjectText(text: string, codec: BlockCodec, cat: Catalog): ReadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectError(t('The project text is not valid.'));
  }
  return readProject(raw, codec, cat);
}
