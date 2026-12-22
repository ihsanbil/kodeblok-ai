/* Project files. EduBlock saves .sb3 (ADR-0006): Scratch's project.json and assets, plus the whole EduBlock project
   under edublock/ (project.json in format v2 + assets/<id>.png). Old .kbk files hold the same two at the top level.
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

const b64ToBytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** the files of an EduBlock project inside a ZIP: `<prefix>project.json` + `<prefix>assets/<id>.png` */
export function projectEntries(p: ProjectV2, prefix = ''): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const assets: Record<string, { name: string; type: 'image/png'; file: string }> = {};
  for (const [id, a] of Object.entries(p.assets)) {
    if (!CUSTOM_ID.test(id) || !a.data.startsWith(PNG_PREFIX)) continue;
    const file = `assets/${id}.png`;
    files[prefix + file] = b64ToBytes(a.data.slice(PNG_PREFIX.length));
    assets[id] = { name: a.name, type: 'image/png', file };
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
const WANTED = /^(edublock\/)?(project\.json|assets\/u[a-z0-9]{1,16}\.png)$/;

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
  const assets: Record<string, { name: unknown; type: 'image/png'; data: string }> = {};
  if (obj.assets && typeof obj.assets === 'object') {
    for (const [id, a] of Object.entries(obj.assets as Record<string, unknown>)) {
      const meta = a && typeof a === 'object' ? (a as Record<string, unknown>) : {};
      const data = entries[`${prefix}assets/${id}.png`];
      if (CUSTOM_ID.test(id) && data)
        assets[id] = { name: meta.name, type: 'image/png', data: PNG_PREFIX + bytesToB64(data) };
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
