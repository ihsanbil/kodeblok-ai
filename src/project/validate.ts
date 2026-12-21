/* Validation of projects from imports, files or localStorage.
   Anyone can write project text, so all of its contents are treated as untrusted input. */
import { t } from '../i18n';
import type { ComponentInstance } from './components';

/** The project in the editor's memory. */
export interface ProjectDef {
  name: string;
  /** board profile id (src/hardware/boards.ts) */
  board: string;
  /** an unchanged example: missions don't count */
  pristine: boolean;
  /** block extensions (sensor modules, kits) the project uses, by id */
  extensions: string[];
  /** extensions the project brought along (loaded from a file or a link): checked manifests, data only */
  customExtensions: object[];
  /** stored component instances and wiring (format v4); empty for migrated v3 projects */
  components: ComponentInstance[];
  /** the program: Blockly's JSON serialization, or null when empty */
  blocks: object | null;
}

export const MAX_CODE = 2_000_000;
export const MAX_NAME = 40;
export const MAX_EXTENSIONS = 20;

type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, n: number, dflt: string): string => (typeof v === 'string' ? v : dflt).slice(0, n);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Blockly JSON: an object with only "blocks" / "variables" (and Blockly's own keys), not too big. */
export function cleanBlocks(b: unknown): { blocks: object | null; problem: boolean } {
  if (b === null || b === undefined) return { blocks: null, problem: false };
  if (!isObj(b)) return { blocks: null, problem: true };
  let size: number;
  try {
    size = JSON.stringify(b).length;
  } catch {
    return { blocks: null, problem: true };
  }
  if (size > MAX_CODE) return { blocks: null, problem: true };
  const out: Obj = {};
  for (const k of ['blocks', 'variables']) if (k in b) out[k] = b[k];
  return { blocks: Object.keys(out).length ? out : null, problem: false };
}

export interface CleanResult {
  def: ProjectDef;
  /** parts that couldn't be read and were skipped */
  problems: string[];
}

export function cleanProject(
  d: unknown,
  boards: readonly string[],
  extensions: readonly string[],
  defaultBoard: string
): CleanResult {
  if (!isObj(d)) throw new Error(t('The project is not valid'));
  const problems: string[] = [];
  const code = cleanBlocks(d.blocks);
  if (code.problem) problems.push('code');
  const board = typeof d.board === 'string' && boards.includes(d.board) ? d.board : defaultBoard;
  return {
    def: {
      name: str(d.name, MAX_NAME, '').trim() || t('Untitled project'),
      board,
      pristine: d.pristine === true,
      extensions: [...new Set(strings(d.extensions).filter((e) => extensions.includes(e)))].slice(0, MAX_EXTENSIONS),
      customExtensions: [],
      components: [],
      blocks: code.blocks
    },
    problems
  };
}
