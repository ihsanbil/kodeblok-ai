/* Berkas proyek .kbk: ZIP berisi project.json (format v2) + assets/<id>.png.
   Gambar disimpan sebagai berkas biner (lebih kecil daripada base64 di dalam JSON). */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { CUSTOM_ID } from './validate';
import { ProjectError, type ProjectV2 } from './format';
import { t } from '../i18n';

export const KBK_EXT = '.kbk';
export const KBK_MIME = 'application/x-kodeblok';
export const MAX_KBK_BYTES = 20 * 1024 * 1024;
const MAX_ENTRY_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;
const PNG_PREFIX = 'data:image/png;base64,';
const ASSET_PATH = /^assets\/(u[a-z0-9]{1,16})\.png$/;

const b64ToBytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function packKbk(p: ProjectV2): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const assets: Record<string, { name: string; type: 'image/png'; file: string }> = {};
  for (const [id, a] of Object.entries(p.assets)) {
    if (!CUSTOM_ID.test(id) || !a.data.startsWith(PNG_PREFIX)) continue;
    const file = `assets/${id}.png`;
    files[file] = b64ToBytes(a.data.slice(PNG_PREFIX.length));
    assets[id] = { name: a.name, type: 'image/png', file };
  }
  files['project.json'] = strToU8(JSON.stringify({ ...p, assets }));
  /* PNG sudah terkompresi: simpan tanpa kompresi ulang */
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [v, { level: k.endsWith('.png') ? 0 : 6 }]]))
  );
}

/** Kembalikan objek proyek mentah (belum divalidasi) dengan gambar sebagai data URI. */
export function unpackKbk(bytes: Uint8Array): unknown {
  if (bytes.length > MAX_KBK_BYTES) throw new ProjectError(t('The file is too big (max 20 MB).'));
  let total = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (f) => {
        if (f.name !== 'project.json' && !ASSET_PATH.test(f.name)) return false;
        total += f.originalSize;
        if (f.originalSize > MAX_ENTRY_BYTES || total > MAX_TOTAL_BYTES)
          throw new ProjectError(t('The file contents are too big.'));
        return true;
      }
    });
  } catch (e) {
    if (e instanceof ProjectError) throw e;
    throw new ProjectError(t('This is not a KodeBlok project file (.kbk).'));
  }
  const pj = entries['project.json'];
  if (!pj) throw new ProjectError(t('This is not a KodeBlok project file (.kbk).'));
  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(pj));
  } catch {
    throw new ProjectError(t('The project file is damaged.'));
  }
  if (!raw || typeof raw !== 'object') throw new ProjectError(t('The project file is damaged.'));
  const obj = raw as Record<string, unknown>;
  const assets: Record<string, { name: unknown; type: 'image/png'; data: string }> = {};
  if (obj.assets && typeof obj.assets === 'object') {
    for (const [id, a] of Object.entries(obj.assets as Record<string, unknown>)) {
      const meta = a && typeof a === 'object' ? (a as Record<string, unknown>) : {};
      const data = entries[`assets/${id}.png`];
      if (CUSTOM_ID.test(id) && data)
        assets[id] = { name: meta.name, type: 'image/png', data: PNG_PREFIX + bytesToB64(data) };
    }
  }
  return { ...obj, assets };
}

/** Nama berkas aman dari nama proyek (tanpa karakter yang dilarang sistem berkas). */
export function kbkFileName(projectName: string): string {
  const BAD = '\\/:*?"<>|';
  const clean = Array.from(projectName, (c) => (c.charCodeAt(0) < 32 || BAD.includes(c) ? ' ' : c)).join('');
  return (clean.replace(/ +/g, ' ').trim().slice(0, 40) || 'project') + KBK_EXT;
}
