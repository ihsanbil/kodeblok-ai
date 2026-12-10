import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as Id from 'blockly/msg/id';
import { cleanDef, usedExtensions, type Catalog } from '../../src/project/validate';
import { parseProjectText, readProject, toV2, ProjectError, type BlockCodec } from '../../src/project/format';
import { blocklyCodec } from '../../src/project/blockly-codec';
import { KBK_EXT, packKbk, projectFileName, unpackProject as unpackKbk } from '../../src/project/kbk';
import { zipSync, strToU8 } from 'fflate';

Blockly.setLocale(Id as unknown as Record<string, string>);

const cat: Catalog = {
  isSprite: (id) => ['blip', 'mimi'].includes(id),
  isBackdrop: (id) => ['putih', 'pantai'].includes(id),
  isSound: (id) => id === 'koin',
  extensions: ['pn', 'sc', 'ai']
};
/* fake codec: enough to test the format without Blockly */
const fake: BlockCodec = { toJson: (xml) => ({ xml }), toXml: (j) => String((j as { xml?: string }).xml ?? '') };
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const v1 = {
  name: 'Tes',
  backdrop: 'pantai',
  ext: ['pn', 'xx'],
  custom: { ua: { name: 'gambar', uri: PNG }, ub: { name: 'tak dipakai', uri: PNG } },
  stage: { xml: '<xml/>', bds: ['pantai'], sounds: ['koin', 'jahat'] },
  sprites: [
    {
      name: 'A',
      xml: '<xml>a</xml>',
      home: { x: 999, y: 0, dir: 90, size: 100, show: true, costume: 'ua' },
      costumes: ['ua'],
      sounds: ['koin']
    }
  ],
  cur: 0
};

describe('project validation', () => {
  it('drops dangerous/unknown data and clamps numbers', () => {
    const d = cleanDef(
      {
        name: 'x',
        custom: { u1: { name: 'a', uri: 'x" onerror="alert(1)' }, '../evil': { uri: PNG } },
        sprites: [{ name: '<img src=x>', c: 'u1', home: { size: 1e9 } }, { name: '<img src=x>' }]
      },
      cat
    );
    expect(d.custom).toEqual({});
    expect(d.sprites[0]?.home.costume).toBe('blip');
    expect(d.sprites[0]?.home.size).toBe(500);
    expect(d.sprites[1]?.name).not.toBe(d.sprites[0]?.name);
    expect(d.backdrop).toBe('putih');
  });
  it('extensions: none by default; a project that uses extension blocks gets them back', () => {
    const pen = '<xml><block type="ev_start"><next><block type="pn_down"></block></next></block></xml>';
    expect(cleanDef({ sprites: [{ name: 'A' }] }, cat).ext).toEqual([]);
    expect(cleanDef({ ext: [], sprites: [{ name: 'A', xml: pen }] }, cat).ext).toEqual(['pn']);
    expect(
      cleanDef({ sprites: [{ name: 'A' }], stage: { xml: '<xml><block type="sc_x"></block></xml>' } }, cat).ext
    ).toEqual(['sc']);
    expect(
      usedExtensions(['<block type="ai_mood">', '<shadow type="pn_x">', '<block type="xx_y">'], ['pn', 'ai'])
    ).toEqual(['pn', 'ai']);
  });
  it('keeps painted backdrops but refuses names that only exist on every object', () => {
    const d = cleanDef(
      {
        backdrop: 'ubd',
        custom: { ubd: { name: 'my room', uri: PNG } },
        stage: { bds: ['ubd', 'toString', 'constructor', 'pantai'] },
        sprites: [{ name: 'A', costumes: ['toString', 'blip'], home: { costume: 'toString' } }]
      },
      cat
    );
    expect(d.backdrop).toBe('ubd');
    expect(d.stage.bds).toEqual(['ubd', 'pantai']);
    expect(d.sprites[0]?.costumes).toEqual(['blip']);
    expect(d.sprites[0]?.home.costume).toBe('blip');
  });
  it('refuses a project without sprites', () => {
    expect(() => cleanDef({ sprites: [] }, cat)).toThrow();
  });
});

describe('format v2 & migration', () => {
  it('v1 is read as the old format', () => {
    const r = readProject(v1, fake, cat);
    expect(r.from).toBe(1);
    expect(r.def.ext).toEqual(['pn']);
    expect(r.def.stage.sounds).toEqual(['koin']);
    expect(r.def.sprites[0]?.home.x).toBe(240);
  });
  it('v1 -> v2 -> read again without losing anything; unused images are not saved', () => {
    const def = readProject(v1, fake, cat).def;
    const v2 = toV2(def, fake);
    expect(v2.schemaVersion).toBe(2);
    expect(Object.keys(v2.assets)).toEqual(['ua']);
    const back = readProject(JSON.parse(JSON.stringify(v2)), fake, cat);
    expect(back.from).toBe(2);
    expect(back.def).toEqual({ ...def, custom: { ua: def.custom.ua } });
  });
  it('refuses a newer version with a clear message', () => {
    expect(() => readProject({ schemaVersion: 3, sprites: [{}] }, fake, cat)).toThrow(/newer version/);
    expect(() => parseProjectText('{rusak', fake, cat)).toThrow(ProjectError);
  });
  it('unreadable code is skipped and reported', () => {
    const bad: BlockCodec = {
      ...fake,
      toXml: () => {
        throw new Error('blok tak dikenal');
      }
    };
    const r = readProject({ schemaVersion: 2, sprites: [{ name: 'A', blocks: { blocks: {} } }] }, bad, cat);
    expect(r.def.sprites[0]?.xml).toBe('');
    expect(r.problems.length).toBe(1);
  });
  it('code that fails to convert to JSON is kept as-is', () => {
    const bad: BlockCodec = {
      ...fake,
      toJson: () => {
        throw new Error('x');
      }
    };
    const def = readProject(v1, fake, cat).def;
    expect(readProject(toV2(def, bad), bad, cat).def.sprites[0]?.xml).toBe('<xml>a</xml>');
  });
  it('Blockly codec: XML -> JSON -> XML keeps the blocks and every variable', () => {
    const xml =
      '<xml xmlns="https://developers.google.com/blockly/xml"><variables><variable id="v1">poin</variable><variable id="v2">tidakdipakai</variable></variables>' +
      '<block type="controls_repeat_ext" x="10" y="10"><value name="TIMES"><block type="math_number"><field name="NUM">4</field></block></value></block></xml>';
    const json = blocklyCodec.toJson(xml);
    const back = blocklyCodec.toXml(json as object);
    expect(back).toContain('controls_repeat_ext');
    expect(back).toContain('>4<');
    expect(back).toContain('poin');
    expect(back).toContain('tidakdipakai');
  });
});

describe('.kbk files', () => {
  const v2 = toV2(readProject(v1, fake, cat).def, fake);
  it('save then open gives the same project, images become separate files', () => {
    const bytes = packKbk(v2);
    expect(String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0)).toBe('PK');
    expect(unpackKbk(bytes)).toEqual(JSON.parse(JSON.stringify(v2)));
  });
  it('a painted backdrop survives saving and opening the file', () => {
    const withBd = { ...v1, backdrop: 'ub', stage: { ...v1.stage, bds: ['pantai', 'ub'] } };
    const saved = toV2(readProject(withBd, fake, cat).def, fake);
    const back = readProject(unpackKbk(packKbk(saved)), fake, cat).def;
    expect(back.backdrop).toBe('ub');
    expect(back.stage.bds).toEqual(['pantai', 'ub']);
    expect(back.custom.ub?.uri).toBe(PNG);
  });
  it('refuses a file that is not a project', () => {
    expect(() => unpackKbk(strToU8('halo'))).toThrow(/not an EduBlock project file/);
    expect(() => unpackKbk(zipSync({ 'lain.txt': strToU8('x') }))).toThrow(/not an EduBlock project file/);
    expect(() => unpackKbk(zipSync({ 'project.json': strToU8('{rusak') }))).toThrow(/damaged/);
  });
  it('refuses contents that are too big (zip bomb)', () => {
    const big = zipSync({ 'project.json': new Uint8Array(11 * 1024 * 1024) });
    expect(() => unpackKbk(big)).toThrow(/too big/);
  });
  it('safe file names', () => {
    expect(projectFileName('Proyek: berkas/1', KBK_EXT)).toBe('Proyek berkas 1.kbk');
    expect(projectFileName('  ', KBK_EXT)).toBe('project.kbk');
  });
});
