import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { cleanBlocks, MAX_CODE } from '../../src/project/validate';
import {
  isOldProject,
  OldProjectError,
  parseProjectText,
  ProjectError,
  readProject,
  toV3
} from '../../src/project/format';
import { KBK_EXT, packKbk, projectFileName, unpackProject } from '../../src/project/kbk';

const v3 = {
  schemaVersion: 3,
  app: 'kodeblok',
  name: 'Lampu',
  board: 'esp32',
  extensions: [],
  pristine: false,
  blocks: { blocks: { languageVersion: 0, blocks: [{ type: 'ev_start', x: 0, y: 0 }] } }
};
const v2 = { schemaVersion: 2, app: 'kodeblok', name: 'Lama', stage: {}, sprites: [{ name: 'Blip' }], assets: {} };
const v1 = { name: 'Lebih lama', sprites: [{ name: 'A', xml: '<xml/>' }] };

describe('project format v3', () => {
  it('reads a v3 project and writes it back the same', () => {
    const { def, problems } = readProject(v3);
    expect(problems).toEqual([]);
    expect(def).toMatchObject({ name: 'Lampu', board: 'esp32', pristine: false, extensions: [] });
    expect(toV3(def)).toEqual(v3);
  });
  it('drops unknown data: unknown boards, extensions and keys inside the code', () => {
    const { def } = readProject({
      ...v3,
      name: 'x'.repeat(99),
      board: '<script>',
      extensions: ['pn', 42],
      blocks: { blocks: {}, evil: 'alert(1)' }
    });
    expect(def.name).toHaveLength(40);
    expect(def.board).toBe('microbit');
    expect(def.extensions).toEqual([]);
    expect(def.blocks).toEqual({ blocks: {} });
  });
  it('code that is too big or not an object is skipped and reported', () => {
    expect(cleanBlocks('x')).toEqual({ blocks: null, problem: true });
    expect(cleanBlocks({ blocks: 'x'.repeat(MAX_CODE + 1) })).toEqual({ blocks: null, problem: true });
    const r = readProject({ ...v3, blocks: [1, 2] });
    expect(r.def.blocks).toBeNull();
    expect(r.problems).toEqual(['code']);
  });
  it('recognises projects from the old Scratch-style EduBlock (v1, v2) and refuses them clearly', () => {
    expect(isOldProject(v2)).toBe(true);
    expect(isOldProject(v1)).toBe(true);
    expect(isOldProject(v3)).toBe(false);
    expect(() => readProject(v2)).toThrow(OldProjectError);
    expect(() => readProject(v1)).toThrow(OldProjectError);
  });
  it('refuses a Scratch project, a newer version and broken text with a clear message', () => {
    expect(() => readProject({ targets: [] })).toThrow(/Scratch project/);
    expect(() => readProject({ ...v3, schemaVersion: 9 })).toThrow(/newer version/);
    expect(() => readProject({ schemaVersion: 1 })).toThrow(ProjectError);
    expect(() => parseProjectText('{nope')).toThrow(ProjectError);
    expect(() => readProject(null)).toThrow(ProjectError);
  });
});

describe('.kbk files', () => {
  it('save then open gives the same project', () => {
    const p = toV3(readProject(v3).def);
    expect(readProject(unpackProject(packKbk(p))).def).toEqual(readProject(v3).def);
  });
  it('refuses a file that is not a project, and old EduBlock files', () => {
    expect(() => unpackProject(strToU8('not a zip'))).toThrow(ProjectError);
    expect(() => unpackProject(zipSync({ 'x.txt': strToU8('x') }))).toThrow(ProjectError);
    const oldSb3 = zipSync({ 'project.json': strToU8('{"targets":[]}'), 'edublock/project.json': strToU8('{}') });
    expect(() => unpackProject(oldSb3)).toThrow(OldProjectError);
    const oldKbk = zipSync({ 'project.json': strToU8(JSON.stringify(v2)), 'assets/u1.png': new Uint8Array(4) });
    expect(() => unpackProject(oldKbk)).toThrow(OldProjectError);
  });
  it('refuses contents that are too big (zip bomb)', () => {
    const big = zipSync({ 'project.json': new Uint8Array(11 * 1024 * 1024) });
    expect(() => unpackProject(big)).toThrow(/too big/);
  });
  it('safe file names', () => {
    expect(projectFileName('a/b:c*?')).toBe('a b c' + KBK_EXT);
    expect(projectFileName('   ')).toBe('project' + KBK_EXT);
    expect(projectFileName('x'.repeat(99), '.json')).toBe('x'.repeat(40) + '.json');
  });
});
