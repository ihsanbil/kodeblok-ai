import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { cleanBlocks, MAX_CODE } from '../../src/project/validate';
import {
  isOldProject,
  OldProjectError,
  parseProjectText,
  ProjectError,
  readProject,
  toProject,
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

const mq2Led = [
  {
    id: 'mq2-1',
    type: 'mq2',
    label: 'MQ2',
    origin: 'manual',
    terminals: [
      { id: 'ao', role: 'analog-in', physicalId: 'A0' },
      { id: 'vcc', role: 'power', physicalId: 'VIN-1' },
      { id: 'gnd', role: 'ground', physicalId: 'GND-1' }
    ],
    settings: { threshold: 600, doActiveLevel: 'low' },
    position: { column: 1, row: 0 }
  },
  {
    id: 'led-1',
    type: 'led',
    label: 'Red LED',
    origin: 'manual',
    terminals: [
      { id: 'signal', role: 'digital-out', physicalId: 'D1' },
      { id: 'gnd', role: 'ground', physicalId: 'GND-1' }
    ],
    settings: { color: 'red', resistorOhms: 220, activeLow: false },
    position: { column: 1, row: 1 }
  }
];
const v4 = {
  schemaVersion: 4,
  app: 'kodeblok',
  name: 'MQ2 alarm',
  board: 'esp8266',
  extensions: [],
  pristine: false,
  components: mq2Led,
  blocks: { blocks: { languageVersion: 0, blocks: [{ type: 'ev_start', x: 0, y: 0 }] } }
};

describe('project format v4 components', () => {
  it('migrates v3 to an empty component list and still saves v3', () => {
    const { def } = readProject(v3);
    expect(def.components).toEqual([]);
    expect(toProject(def)).toEqual(v3);
  });

  it('round-trips v4 wiring through serialization and .kbk', () => {
    const { def, problems } = readProject(v4);
    expect(problems).toEqual([]);
    expect(def.components).toEqual(mq2Led);
    expect(toProject(def)).toEqual(v4);
    expect(readProject(unpackProject(packKbk(toProject(def)))).def).toEqual(def);
    expect(() => toV3(def)).toThrow(ProjectError);
  });

  it('refuses components in v3 and a v4 file without a components list', () => {
    expect(() => readProject({ ...v3, board: 'esp8266', components: mq2Led })).toThrow(ProjectError);
    const noComponents = { ...v4, components: undefined };
    expect(() => readProject(noComponents)).toThrow(ProjectError);
    expect(readProject({ ...v4, components: [] }).def.components).toEqual([]);
  });

  it('refuses unknown types, pads, roles and dangerous fields', () => {
    const bad = (components: unknown) => () => readProject({ ...v4, components });
    expect(bad([{ ...mq2Led[0], type: 'laser' }])).toThrow(ProjectError);
    expect(bad([{ ...mq2Led[0], terminals: [{ id: 'ao', role: 'analog-in', physicalId: 'A9' }] }])).toThrow(
      ProjectError
    );
    /* GPIO5 is an alias label, not a physicalId: wiring stores the pad identity D1. */
    expect(bad([{ ...mq2Led[1], terminals: [{ id: 'signal', role: 'digital-out', physicalId: 'GPIO5' }] }])).toThrow(
      ProjectError
    );
    expect(bad([{ ...mq2Led[0], terminals: [{ id: 'ao', role: 'digital-out', physicalId: 'A0' }] }])).toThrow(
      ProjectError
    );
    expect(bad([{ ...mq2Led[0], code: 'alert(1)' }])).toThrow(ProjectError);
    expect(bad([{ ...mq2Led[0], settings: { script: 'alert(1)' } }])).toThrow(ProjectError);
    expect(bad([{ ...mq2Led[0], settings: { nested: { x: 1 } } }])).toThrow(ProjectError);
    expect(bad([{ ...mq2Led[0], origin: 'guessed' }])).toThrow(ProjectError);
  });

  it('refuses duplicate ids, duplicate terminals and signal conflicts; power and ground may share', () => {
    expect(() => readProject({ ...v4, components: [mq2Led[0], mq2Led[0]] })).toThrow(ProjectError);
    expect(() =>
      readProject({
        ...v4,
        components: [
          {
            ...mq2Led[1],
            terminals: [
              { id: 'signal', role: 'digital-out', physicalId: 'D1' },
              { id: 'signal', role: 'digital-out', physicalId: 'D2' }
            ]
          }
        ]
      })
    ).toThrow(ProjectError);
    expect(() =>
      readProject({
        ...v4,
        components: [mq2Led[1], { ...mq2Led[1], id: 'led-2', label: 'Second LED' }]
      })
    ).toThrow(ProjectError);
    /* Both components above already share GND-1 in the valid v4 fixture. */
    expect(readProject(v4).def.components).toHaveLength(2);
  });

  it('allows explicitly shared I2C terminals and refuses link cycles', () => {
    const i2c = (id: string) => ({
      id,
      type: 'pir',
      label: id,
      origin: 'suggested',
      terminals: [{ id: 'sda', role: 'i2c-sda', physicalId: 'D2', shared: true }],
      settings: {}
    });
    expect(readProject({ ...v4, components: [i2c('pir-1'), i2c('pir-2')] }).def.components).toHaveLength(2);
    expect(() =>
      readProject({
        ...v4,
        components: [
          { ...mq2Led[0], links: { controlledBy: 'led-1' } },
          { ...mq2Led[1], links: { controlledBy: 'mq2-1' } }
        ]
      })
    ).toThrow(ProjectError);
  });

  it('a v3-only reader would refuse v4 as a newer version, and v5 is refused here', () => {
    /* The old app compared schemaVersion > 3 and threw the newer-version message. */
    const oldReader = (raw: { schemaVersion: number }) => {
      if (raw.schemaVersion > 3) throw new Error('newer version');
    };
    expect(() => oldReader(v4)).toThrow(/newer version/);
    expect(() => readProject({ ...v4, schemaVersion: 5 })).toThrow(/newer version/);
  });
});
