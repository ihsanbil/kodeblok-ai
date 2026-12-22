/* Project files. EduBlock saves .sb3 (ADR-0006): Scratch's project.json and assets, plus the whole EduBlock project
   under edublock/ (project.json in format v2 + assets/<id>.png and <id>.wav). Old .kbk files hold the same two at the top level.
   Images are stored as binary files (smaller than base64 inside JSON). */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { CUSTOM_ID } from './validate';
import { ProjectError, type ProjectV2 } from './format';
import { t } from '../i18n';

export const KBK_EXT = '.kbk';
export const SB3_EXT = '.sb3';
export const SB3_MIME = 'application/x.scratch.sb3';
export const MAX_KBK_BYTES = 20 * 1024 * 1024;
const MAX_ENTRY_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;
const PNG_PREFIX = 'data:image/png;base64,';
const WAV_PREFIX = 'data:audio/wav;base64,';
/** the two kinds of asset a project file holds */
const KINDS = [
  { type: 'image/png', ext: 'png', prefix: PNG_PREFIX },
  { type: 'audio/wav', ext: 'wav', prefix: WAV_PREFIX }
] as const;

const b64ToBytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** the files of an EduBlock project inside a ZIP: `<prefix>project.json` + `<prefix>assets/<id>.png|wav` */
export function projectEntries(p: ProjectV2, prefix = ''): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const assets: Record<string, { name: string; type: string; file: string }> = {};
  for (const [id, a] of Object.entries(p.assets)) {
    const k = KINDS.find((x) => x.type === a.type && a.data.startsWith(x.prefix));
    if (!CUSTOM_ID.test(id) || !k) continue;
    const file = `assets/${id}.${k.ext}`;
    files[prefix + file] = b64ToBytes(a.data.slice(k.prefix.length));
    assets[id] = { name: a.name, type: k.type, file };
  }
  files[prefix + 'project.json'] = strToU8(JSON.stringify({ ...p, assets }));
  return files;
}
/** PNGs and WAVs are already compressed or don't shrink much: store them as they are */
export const zipFiles = (files: Record<string, Uint8Array>): Uint8Array =>
  zipSync(
    Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [v, { level: /\.(png|wav)$/.test(k) ? 0 : 6 }]]))
  );

export const packKbk = (p: ProjectV2): Uint8Array => zipFiles(projectEntries(p));

const EDU = 'edublock/';
/** the files read from a project ZIP; everything else (e.g. Scratch's own costumes) is skipped */
const WANTED = /^(edublock\/)?(project\.json|assets\/u[a-z0-9]{1,16}\.(png|wav))$/;

/** Open a project file: a .sb3 saved by EduBlock (ADR-0006) or an old .kbk.
    Returns the raw (unvalidated) project object with images as data URIs. */
export function unpackProject(bytes: Uint8Array): unknown {
  if (bytes.length > MAX_KBK_BYTES) throw new ProjectError(t('The file is too big (max 20 MB).'));
  let total = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (f) => {
        if (!WANTED.test(f.name)) return false;
        total += f.originalSize;
        if (f.originalSize > MAX_ENTRY_BYTES || total > MAX_TOTAL_BYTES)
          throw new ProjectError(t('The file contents are too big.'));
        return true;
      }
    });
  } catch (e) {
    if (e instanceof ProjectError) throw e;
    throw new ProjectError(t('This is not an EduBlock project file (.sb3).'));
  }
  const prefix = entries[EDU + 'project.json'] ? EDU : '';
  const pj = entries[prefix + 'project.json'];
  if (!pj) throw new ProjectError(t('This is not an EduBlock project file (.sb3).'));
  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(pj));
  } catch {
    throw new ProjectError(t('The project file is damaged.'));
  }
  if (!raw || typeof raw !== 'object') throw new ProjectError(t('The project file is damaged.'));
  const obj = raw as Record<string, unknown>;
  /* a .sb3 made in Scratch has only Scratch's project.json (with "targets") */
  if (!prefix && Array.isArray(obj.targets))
    throw new ProjectError(
      t('This Scratch project was not made in EduBlock. Opening Scratch projects is coming soon.')
    );
  const assets: Record<string, { name: unknown; type: string; data: string }> = {};
  if (obj.assets && typeof obj.assets === 'object') {
    for (const [id, a] of Object.entries(obj.assets as Record<string, unknown>)) {
      const meta = a && typeof a === 'object' ? (a as Record<string, unknown>) : {};
      /* old files have no type: they only held pictures */
      const k = KINDS.find((x) => x.type === (meta.type ?? 'image/png'));
      const data = k && entries[`${prefix}assets/${id}.${k.ext}`];
      if (CUSTOM_ID.test(id) && k && data)
        assets[id] = { name: meta.name, type: k.type, data: k.prefix + bytesToB64(data) };
    }
  }
  return { ...obj, assets };
}

/** A safe file name from the project name (no characters that file systems forbid). */
export function projectFileName(projectName: string, ext = SB3_EXT): string {
  const BAD = '\\/:*?"<>|';
  const clean = Array.from(projectName, (c) => (c.charCodeAt(0) < 32 || BAD.includes(c) ? ' ' : c)).join('');
  return (clean.replace(/ +/g, ' ').trim().slice(0, 40) || 'project') + ext;
}
