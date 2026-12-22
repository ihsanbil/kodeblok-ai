/* Project files (.kbk): a ZIP with project.json (format v3, or v4 when components are stored). A ZIP leaves room for later parts of a project, such
   as firmware settings or sensor data, without changing the file type. Old EduBlock files (.sb3 or .kbk with a
   stage and sprites) are recognised so the student gets a clear message. */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { OldProjectError, ProjectError, type ProjectFile } from './format';
import { t } from '../i18n';

export const KBK_EXT = '.kbk';
export const MAX_KBK_BYTES = 20 * 1024 * 1024;
const MAX_ENTRY_BYTES = 10 * 1024 * 1024;

export const packKbk = (p: ProjectFile): Uint8Array =>
  zipSync({ 'project.json': [strToU8(JSON.stringify(p)), { level: 6 }] });

const OLD_MSG = (): string =>
  t('This file was made with the old EduBlock that had a stage and sprites. Open it in EduBlock Game.');

/** Open a project file. Returns the raw (unvalidated) project object; readProject() checks it. */
export function unpackProject(bytes: Uint8Array): unknown {
  if (bytes.length > MAX_KBK_BYTES) throw new ProjectError(t('The file is too big (max 20 MB).'));
  let entries: Record<string, Uint8Array>;
  let old = false;
  try {
    entries = unzipSync(bytes, {
      filter: (f) => {
        if (f.name.startsWith('edublock/') || /^assets\//.test(f.name)) old = true;
        if (f.name !== 'project.json') return false;
        if (f.originalSize > MAX_ENTRY_BYTES) throw new ProjectError(t('The file contents are too big.'));
        return true;
      }
    });
  } catch (e) {
    if (e instanceof ProjectError) throw e;
    throw new ProjectError(t('This is not an EduBlock project file (.kbk).'));
  }
  if (old) throw new OldProjectError(OLD_MSG());
  const pj = entries['project.json'];
  if (!pj) throw new ProjectError(t('This is not an EduBlock project file (.kbk).'));
  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(pj));
  } catch {
    throw new ProjectError(t('The project file is damaged.'));
  }
  if (!raw || typeof raw !== 'object') throw new ProjectError(t('The project file is damaged.'));
  return raw;
}

/** A safe file name from the project name (no characters that file systems forbid). */
export function projectFileName(projectName: string, ext = KBK_EXT): string {
  const BAD = '\\/:*?"<>|';
  const clean = Array.from(projectName, (c) => (c.charCodeAt(0) < 32 || BAD.includes(c) ? ' ' : c)).join('');
  return (clean.replace(/ +/g, ' ').trim().slice(0, 40) || 'project') + ext;
}
