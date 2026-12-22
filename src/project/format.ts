/* Project formats v3 and v4: one program (Blockly JSON) for one board, plus stored component
   instances and wiring in v4 (roadmap R4.5, ADR-0011). See docs/ARCHITECTURE.md §7.
   A project with no components still saves as v3, so older apps keep opening it. As soon as
   components are stored the format is v4, and an older app refuses it clearly instead of opening
   it and silently dropping the wiring on the next save.
   Older projects (v1, v2 and .sb3) are from the Scratch-style EduBlock with a stage and sprites. They are not
   converted (owner's decision K2, 2026-12-19): the app keeps a copy and starts a new project. */
import { t } from '../i18n';
import { BOARD_IDS, DEFAULT_BOARD, boardById } from '../hardware/boards';
import { cleanProject, isObj, type CleanResult, type ProjectDef } from './validate';
import { cleanComponents, type ComponentInstance } from './components';
import { addManifest, allExtensions, clearCustomManifests, extById } from '../extensions/registry';

export const SCHEMA_VERSION = 4;
export const MIN_SCHEMA_VERSION = 3;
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

export interface ProjectV4 extends Omit<ProjectV3, 'schemaVersion'> {
  schemaVersion: 4;
  components: ComponentInstance[];
}

export type ProjectFile = ProjectV3 | ProjectV4;

export class ProjectError extends Error {}
/** a project from the Scratch-style EduBlock (v0.2 and older): it has a stage and sprites */
export class OldProjectError extends ProjectError {}

const base = (def: ProjectDef) => ({
  app: 'kodeblok' as const,
  name: def.name,
  board: def.board,
  extensions: [...def.extensions],
  ...(def.customExtensions.length ? { customExtensions: def.customExtensions.map((m) => structuredClone(m)) } : {}),
  pristine: def.pristine,
  blocks: def.blocks
});

/** Serialize for storage/download: v3 while there are no components, v4 once wiring is stored. */
export const toProject = (def: ProjectDef): ProjectFile =>
  def.components.length
    ? { schemaVersion: 4, ...base(def), components: structuredClone(def.components) }
    : { schemaVersion: 3, ...base(def) };

/** Kept for callers that explicitly need the v3 shape; refuses to drop stored wiring. */
export const toV3 = (def: ProjectDef): ProjectV3 => {
  if (def.components.length) throw new ProjectError(t('The project is not valid'));
  return { schemaVersion: 3, ...base(def) };
};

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
      t('This project was made with the old EduBlock that had a stage and sprites. Open it in EduBlock Game.')
    );
  const v = raw.schemaVersion;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < MIN_SCHEMA_VERSION)
    throw new ProjectError(t('Unknown project version'));
  if (v > SCHEMA_VERSION)
    throw new ProjectError(t('This project was made with a newer version of EduBlock. Reload the page to update.'));
  try {
    /* Components are strict: damaged or conflicting wiring refuses the whole project. */
    let components: ComponentInstance[] = [];
    if (v === 3) {
      if (raw.components !== undefined && !(Array.isArray(raw.components) && raw.components.length === 0))
        throw new Error('components require format v4');
    } else {
      if (!Array.isArray(raw.components)) throw new Error('v4 needs a components list');
      if (raw.components.length && (typeof raw.board !== 'string' || !BOARD_IDS.includes(raw.board)))
        throw new Error('components need a known board');
      components = cleanComponents(
        raw.components,
        boardById(typeof raw.board === 'string' ? raw.board : DEFAULT_BOARD)
      );
    }
    /* only this project's own extensions may be known: forget any an earlier project loaded */
    clearCustomManifests();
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
    res.def.components = components;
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
