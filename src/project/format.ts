/* Project format v3 (schemaVersion 3): one program (Blockly JSON) for one board. See docs/ARCHITECTURE.md §7.
   Older projects (v1, v2 and .sb3) are from the Scratch-style EduBlock with a stage and sprites. They are not
   converted (owner's decision K2, 2026-12-19): the app keeps a copy and starts a new project. */
import { t } from '../i18n';
import { BOARD_IDS, DEFAULT_BOARD } from '../hardware/boards';
import { cleanProject, isObj, type CleanResult, type ProjectDef } from './validate';
import { addManifest, allExtensions, extById } from '../extensions/registry';

export const SCHEMA_VERSION = 3;
/** a project brings at most this many extensions of its own (loaded from a file or a link) */
export const MAX_CUSTOM = 10;

export interface ProjectV3 {
  schemaVersion: 3;
  app: 'kodeblok';
  name: string;
  board: string;
  extensions: string[];
  customExtensions?: object[];
  pristine: boolean;
  blocks: object | null;
}

export class ProjectError extends Error {}
/** a project from the Scratch-style EduBlock (v0.2 and older): it has a stage and sprites */
export class OldProjectError extends ProjectError {}

export const toV3 = (def: ProjectDef): ProjectV3 => ({
  schemaVersion: SCHEMA_VERSION,
  app: 'kodeblok',
  name: def.name,
  board: def.board,
  extensions: [...def.extensions],
  ...(def.customExtensions.length ? { customExtensions: def.customExtensions.map((m) => structuredClone(m)) } : {}),
  pristine: def.pristine,
  blocks: def.blocks
});

/** v1 (no schemaVersion, with sprites), v2 (schemaVersion 2) or Scratch's own project.json (targets) */
export function isOldProject(raw: unknown): boolean {
  if (!isObj(raw)) return false;
  const v = raw.schemaVersion;
  if (v === 2 || Array.isArray(raw.targets)) return true;
  return v === undefined && (Array.isArray(raw.sprites) || isObj(raw.stage));
}

/** Read a project object. Throws ProjectError with a message that can be shown to a child. */
export function readProject(raw: unknown): CleanResult {
  if (!isObj(raw)) throw new ProjectError(t('The project is not valid'));
  if (Array.isArray(raw.targets))
    throw new ProjectError(t('This is a Scratch project. EduBlock programs boards now, so it cannot open it.'));
  if (isOldProject(raw))
    throw new OldProjectError(
      t('This project was made with the old EduBlock that had a stage and sprites. It cannot be opened here.')
    );
  const v = raw.schemaVersion;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < SCHEMA_VERSION)
    throw new ProjectError(t('Unknown project version'));
  if (v > SCHEMA_VERSION)
    throw new ProjectError(t('This project was made with a newer version of EduBlock. Reload the page to update.'));
  try {
    /* the project's own extensions: each is checked like any manifest; a bad one is skipped */
    const custom: object[] = [];
    const problems: string[] = [];
    for (const m of Array.isArray(raw.customExtensions) ? raw.customExtensions.slice(0, MAX_CUSTOM) : []) {
      try {
        const ok = addManifest(m);
        custom.push(ok);
      } catch {
        problems.push('extension');
      }
    }
    const res = cleanProject(
      raw,
      BOARD_IDS,
      allExtensions().map((m) => m.id),
      DEFAULT_BOARD
    );
    res.def.customExtensions = custom.filter((m) => !extById((m as { id: string }).id)?.builtin);
    res.problems.push(...problems);
    return res;
  } catch {
    throw new ProjectError(t('The project is not valid'));
  }
}

/** JSON text -> project. */
export function parseProjectText(text: string): CleanResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectError(t('The project text is not valid.'));
  }
  return readProject(raw);
}
