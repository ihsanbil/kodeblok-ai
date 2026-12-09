/* Format proyek v2 (schemaVersion 2) dan migrasi dari format lama (v1, tanpa schemaVersion).
   v1: kode blok berupa teks XML per sprite. v2: kode blok berupa JSON serialisasi Blockly,
   gambar unggahan dikumpulkan di `assets`. Lihat docs/ARCHITECTURE.md §5. */
import { t } from '../i18n';
import { cleanDef, MAX_CODE, type Catalog, type Home, type ProjectDef } from './validate';

export const SCHEMA_VERSION = 2;

/** Pengubah kode blok XML <-> JSON Blockly (butuh Blockly, jadi disuntikkan dari luar). */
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
  stage: { backdrop: string; backdrops: string[]; sounds: string[]; blocks: object | null };
  sprites: TargetV2[];
  assets: Record<string, { name: string; type: 'image/png'; data: string }>;
}

/** Kode yang gagal diubah ke JSON disimpan apa adanya (XML) supaya tidak ada pekerjaan siswa yang hilang. */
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

/** Hanya gambar yang benar-benar dipakai yang ikut disimpan (kuota localStorage terbatas). */
export function toV2(def: ProjectDef, codec: BlockCodec): ProjectV2 {
  const used = new Set(def.sprites.flatMap((s) => s.costumes));
  const assets: ProjectV2['assets'] = {};
  for (const [id, img] of Object.entries(def.custom)) {
    if (used.has(id)) assets[id] = { name: img.name, type: 'image/png', data: img.uri };
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    app: 'kodeblok',
    name: def.name,
    extensions: [...def.ext],
    pristine: def.pristine,
    current: def.cur,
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

/** Ubah v2 ke bentuk lama lalu validasi dengan aturan yang sama (satu pintu validasi). */
function fromV2(d: Obj, codec: BlockCodec, problems: string[]): unknown {
  const st = isObj(d.stage) ? d.stage : {};
  const custom: Obj = {};
  if (isObj(d.assets)) {
    for (const [id, a] of Object.entries(d.assets)) {
      if (isObj(a) && a.type === 'image/png') custom[id] = { name: a.name, uri: a.data };
    }
  }
  return {
    name: d.name,
    backdrop: st.backdrop,
    ext: d.extensions,
    custom,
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
  /** versi format asal (1 = format lama, sudah dimigrasi) */
  from: 1 | 2;
  /** bagian yang tidak bisa dibaca dan dilewati */
  problems: string[];
}

export function readProject(raw: unknown, codec: BlockCodec, cat: Catalog): ReadResult {
  if (!isObj(raw)) throw new ProjectError(t('The project is not valid'));
  const v = raw.schemaVersion;
  if (v === undefined) return { def: cleanDef(raw, cat), from: 1, problems: [] };
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 2) throw new ProjectError(t('Unknown project version'));
  if (v > SCHEMA_VERSION)
    throw new ProjectError(t('This project was made with a newer version of KodeBlok. Reload the page to update.'));
  const problems: string[] = [];
  return { def: cleanDef(fromV2(raw, codec, problems), cat), from: 2, problems };
}

/** Teks JSON -> proyek. Melempar ProjectError dengan pesan yang bisa ditampilkan ke anak. */
export function parseProjectText(text: string, codec: BlockCodec, cat: Catalog): ReadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectError(t('The project text is not valid.'));
  }
  return readProject(raw, codec, cat);
}
