import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as Id from 'blockly/msg/id';
import { cleanDef, type Catalog } from '../../src/project/validate';
import { parseProjectText, readProject, toV2, ProjectError, type BlockCodec } from '../../src/project/format';
import { blocklyCodec } from '../../src/project/blockly-codec';
import { kbkFileName, packKbk, unpackKbk } from '../../src/project/kbk';
import { zipSync, strToU8 } from 'fflate';

Blockly.setLocale(Id as unknown as Record<string, string>);

const cat: Catalog = {
  isSprite: (id) => ['blip', 'mimi'].includes(id),
  isBackdrop: (id) => ['putih', 'pantai'].includes(id),
  isSound: (id) => id === 'koin',
  extensions: ['pn', 'sc', 'ai']
};
/* codec palsu: cukup untuk menguji format tanpa Blockly */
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

describe('validasi proyek', () => {
  it('membuang data berbahaya/tak dikenal dan membatasi angka', () => {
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
  it('menolak proyek tanpa sprite', () => {
    expect(() => cleanDef({ sprites: [] }, cat)).toThrow();
  });
});

describe('format v2 & migrasi', () => {
  it('v1 dibaca sebagai format lama', () => {
    const r = readProject(v1, fake, cat);
    expect(r.from).toBe(1);
    expect(r.def.ext).toEqual(['pn']);
    expect(r.def.stage.sounds).toEqual(['koin']);
    expect(r.def.sprites[0]?.home.x).toBe(240);
  });
  it('v1 -> v2 -> dibaca lagi tanpa kehilangan isi; gambar tak terpakai tidak disimpan', () => {
    const def = readProject(v1, fake, cat).def;
    const v2 = toV2(def, fake);
    expect(v2.schemaVersion).toBe(2);
    expect(Object.keys(v2.assets)).toEqual(['ua']);
    const back = readProject(JSON.parse(JSON.stringify(v2)), fake, cat);
    expect(back.from).toBe(2);
    expect(back.def).toEqual({ ...def, custom: { ua: def.custom.ua } });
  });
  it('menolak versi yang lebih baru dengan pesan jelas', () => {
    expect(() => readProject({ schemaVersion: 3, sprites: [{}] }, fake, cat)).toThrow(/newer version/);
    expect(() => parseProjectText('{rusak', fake, cat)).toThrow(ProjectError);
  });
  it('kode yang tidak bisa dibaca dilewati dan dilaporkan', () => {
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
  it('kode yang gagal diubah ke JSON disimpan apa adanya', () => {
    const bad: BlockCodec = {
      ...fake,
      toJson: () => {
        throw new Error('x');
      }
    };
    const def = readProject(v1, fake, cat).def;
    expect(readProject(toV2(def, bad), bad, cat).def.sprites[0]?.xml).toBe('<xml>a</xml>');
  });
  it('codec Blockly: XML -> JSON -> XML mempertahankan blok dan semua variabel', () => {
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

describe('berkas .kbk', () => {
  const v2 = toV2(readProject(v1, fake, cat).def, fake);
  it('simpan lalu buka menghasilkan proyek yang sama, gambar jadi berkas terpisah', () => {
    const bytes = packKbk(v2);
    expect(String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0)).toBe('PK');
    expect(unpackKbk(bytes)).toEqual(JSON.parse(JSON.stringify(v2)));
  });
  it('menolak berkas yang bukan proyek', () => {
    expect(() => unpackKbk(strToU8('halo'))).toThrow(/not a KodeBlok project file/);
    expect(() => unpackKbk(zipSync({ 'lain.txt': strToU8('x') }))).toThrow(/not a KodeBlok project file/);
    expect(() => unpackKbk(zipSync({ 'project.json': strToU8('{rusak') }))).toThrow(/damaged/);
  });
  it('menolak isi yang terlalu besar (bom zip)', () => {
    const big = zipSync({ 'project.json': new Uint8Array(11 * 1024 * 1024) });
    expect(() => unpackKbk(big)).toThrow(/too big/);
  });
  it('nama berkas aman', () => {
    expect(kbkFileName('Proyek: berkas/1')).toBe('Proyek berkas 1.kbk');
    expect(kbkFileName('  ')).toBe('project.kbk');
  });
});
