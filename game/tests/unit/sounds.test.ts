/* The Sounds tab's data (ADR-0018): WAV files, effects, and the project's own sounds in project files. */
import { describe, expect, it } from 'vitest';
import {
  applyEffect,
  deletePart,
  keepPart,
  MAX_LEN,
  peaks,
  RATE,
  readWav,
  readWavUri,
  resample,
  wavBytes,
  wavUri
} from '../../src/assets/soundfx';
import { cleanDef, type Catalog } from '../../src/project/validate';
import { readProject, toV2, type BlockCodec } from '../../src/project/format';
import { packKbk, unpackProject } from '../../src/project/kbk';
import { SOUNDS, SND_BY_ID } from '../../src/assets/sounds';
import { whichSound } from '../../src/runtime/engine';
import { mkSprite } from '../../src/runtime/model';

const ramp = (n: number) => Float32Array.from({ length: n }, (_, i) => (i / n) * 0.8 - 0.4);
const near = (a: Float32Array, b: Float32Array) => a.every((x, i) => Math.abs(x - (b[i] ?? 0)) < 1 / 16000);

describe('WAV files', () => {
  it('a sound saved as WAV reads back the same', () => {
    const s = ramp(500);
    const back = readWav(wavBytes(s));
    expect(back?.length).toBe(500);
    expect(near(s, back as Float32Array)).toBe(true);
    expect(readWavUri(wavUri(s))?.length).toBe(500);
  });
  it('a stereo 44.1 kHz file becomes mono at 22.05 kHz', () => {
    const n = 441,
      buf = new ArrayBuffer(44 + n * 4),
      v = new DataView(buf),
      w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF');
    v.setUint32(4, 36 + n * 4, true);
    w(8, 'WAVE');
    w(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 2, true);
    v.setUint32(24, 44100, true);
    v.setUint32(28, 44100 * 4, true);
    v.setUint16(32, 4, true);
    v.setUint16(34, 16, true);
    w(36, 'data');
    v.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) {
      v.setInt16(44 + i * 4, 16384, true);
      v.setInt16(46 + i * 4, 0, true);
    }
    const s = readWav(new Uint8Array(buf));
    expect(s?.length).toBe(Math.floor(n / 2));
    expect(s?.[10]).toBeCloseTo(0.25, 3);
  });
  it('something that is not a WAV file is refused', () => {
    expect(readWav(new Uint8Array(60))).toBeNull();
    expect(readWavUri('data:image/png;base64,AAAA')).toBeNull();
  });
});

describe('sound effects', () => {
  const s = ramp(RATE);
  it('faster makes the sound shorter, slower longer', () => {
    expect(applyEffect(s, 'faster').length).toBe(Math.floor(RATE / 1.25));
    expect(applyEffect(s, 'slower').length).toBe(Math.floor(RATE / 0.75));
  });
  it('louder and softer change the volume, never past full', () => {
    const loud = applyEffect(Float32Array.from([0.4, -0.9]), 'louder');
    expect(loud[0]).toBeCloseTo(0.5);
    expect(loud[1]).toBe(-1);
    expect(applyEffect(Float32Array.from([0.4]), 'softer')[0]).toBeCloseTo(0.3);
  });
  it('reverse, mute and fades', () => {
    const r = applyEffect(s, 'reverse');
    expect(r[0]).toBe(s[s.length - 1]);
    expect(applyEffect(s, 'mute').every((x) => x === 0)).toBe(true);
    const fi = applyEffect(Float32Array.from([1, 1, 1, 1]), 'fadein');
    expect(fi[0]).toBe(0);
    expect(applyEffect(Float32Array.from([1, 1, 1, 1]), 'fadeout')[0]).toBe(1);
  });
  it('echo makes the sound longer, robot keeps its length, both stay in range', () => {
    const e = applyEffect(s, 'echo');
    expect(e.length).toBeGreaterThan(s.length);
    const rb = applyEffect(s, 'robot');
    expect(rb.length).toBe(s.length);
    expect(Math.max(...peaks(e, 10), ...peaks(rb, 10))).toBeLessThanOrEqual(1);
  });
  it('an effect on a chosen part leaves the rest as it was', () => {
    const out = applyEffect(s, 'mute', [100, 200]);
    expect(out[50]).toBe(s[50]);
    expect(out[150]).toBe(0);
    expect(out[300]).toBe(s[300]);
  });
  it('the input is never changed', () => {
    const copy = s.slice();
    applyEffect(s, 'reverse');
    applyEffect(s, 'louder', [0, 50]);
    expect(near(copy, s)).toBe(true);
  });
  it('sounds stop at the longest length', () => {
    expect(applyEffect(new Float32Array(MAX_LEN), 'slower').length).toBe(MAX_LEN);
  });
  it('delete a part, keep a part', () => {
    expect(deletePart(s, [0, 100]).length).toBe(RATE - 100);
    expect(keepPart(s, [100, 300]).length).toBe(200);
    /* a choice of almost nothing changes nothing */
    expect(deletePart(s, [5, 5]).length).toBe(RATE);
  });
  it('resample keeps the sound when the speed does not change', () => {
    expect(resample(s, 1)).not.toBe(s);
    expect(near(resample(s, 1), s)).toBe(true);
  });
});

describe('the project keeps its own sounds', () => {
  const cat: Catalog = {
    isSprite: (id) => id === 'blip',
    isBackdrop: (id) => id === 'putih',
    isSound: (id) => id === 'pop',
    extensions: []
  };
  const fake: BlockCodec = { toJson: (xml) => ({ xml }), toXml: (j) => String((j as { xml?: string }).xml ?? '') };
  const uri = wavUri(ramp(200));
  const raw = {
    name: 'Suara',
    backdrop: 'putih',
    customSnd: {
      ua: { name: 'Rekaman', uri },
      ub: { name: 'Tak dipakai', uri },
      uc: { name: 'Rusak', uri: 'data:audio/wav;base64,!!' }
    },
    stage: { bds: ['putih'], sounds: ['pop'] },
    sprites: [{ name: 'A', home: { costume: 'blip' }, costumes: ['blip'], sounds: ['pop', 'ua', 'uc', 'ux'] }],
    cur: 0
  };
  it('a sound that is broken or missing is left out', () => {
    const d = cleanDef(raw, cat);
    expect(d.sprites[0]?.sounds).toEqual(['pop', 'ua']);
    expect(Object.keys(d.customSnd).sort()).toEqual(['ua', 'ub']);
  });
  it('only used sounds are saved, and they come back from a project file', () => {
    const v2 = toV2(cleanDef(raw, cat), fake);
    expect(Object.keys(v2.assets)).toEqual(['ua']);
    expect(v2.assets.ua?.type).toBe('audio/wav');
    const back = readProject(unpackProject(packKbk(v2)), fake, cat).def;
    expect(back.sprites[0]?.sounds).toEqual(['pop', 'ua']);
    expect(back.customSnd.ua?.uri).toBe(uri);
    expect(back.customSnd.ua?.name).toBe('Rekaman');
  });
});

describe('projects from before the Sounds tab', () => {
  const cat: Catalog = { isSprite: () => true, isBackdrop: () => true, isSound: (id) => id === 'pop', extensions: [] };
  it('get a first sound for every sprite and the stage when they had none at all', () => {
    const d = cleanDef(
      {
        name: 'Lama',
        sprites: [
          { name: 'A', c: 'blip' },
          { name: 'B', c: 'blip' }
        ]
      },
      cat
    );
    expect(d.sprites.map((s) => s.sounds)).toEqual([['pop'], ['pop']]);
    expect(d.stage.sounds).toEqual(['pop']);
  });
  it('keep their sounds as they are when they had some, and new projects are never changed', () => {
    const some = cleanDef(
      {
        name: 'L',
        sprites: [
          { name: 'A', c: 'blip', sounds: ['pop'] },
          { name: 'B', c: 'blip' }
        ]
      },
      cat
    );
    expect(some.sprites.map((s) => s.sounds)).toEqual([['pop'], []]);
    const now = cleanDef({ name: 'N', monitors: [], sprites: [{ name: 'A', c: 'blip' }] }, cat);
    expect(now.sprites[0]?.sounds).toEqual([]);
  });
});

describe('stage checkboxes are saved', () => {
  const cat: Catalog = { isSprite: () => true, isBackdrop: () => true, isSound: () => false, extensions: [] };
  const fake: BlockCodec = { toJson: (xml) => ({ xml }), toXml: (j) => String((j as { xml?: string }).xml ?? '') };
  it('only well-formed monitors are kept, once each, and they survive a project file', () => {
    const d = cleanDef(
      {
        name: 'M',
        sprites: [{ name: 'A', c: 'blip' }],
        monitors: [
          { kind: 'var', name: 'skor' },
          { kind: 'var', name: 'skor' },
          { kind: 'list', name: 'buah' },
          { kind: 'x', name: 'y' },
          'z'
        ]
      },
      cat
    );
    expect(d.monitors).toEqual([
      { kind: 'var', name: 'skor' },
      { kind: 'list', name: 'buah' }
    ]);
    expect(readProject(unpackProject(packKbk(toV2(d, fake))), fake, cat).def.monitors).toEqual(d.monitors);
    expect(cleanDef({ name: 'old', sprites: [{ name: 'A', c: 'blip' }] }, cat).monitors).toEqual([]);
  });
});

describe('built-in sounds and sound menus', () => {
  it('there are many built-in sounds, each with its own id', () => {
    expect(SOUNDS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(SOUNDS.map((s) => s.id)).size).toBe(SOUNDS.length);
    expect(SND_BY_ID.pop).toBeTruthy();
  });
  it('a sound block names a sound by its id, name or number, like Scratch', () => {
    const sp = mkSprite('A', 'blip', 0, 0, { sounds: ['pop', 'koin'] });
    expect(whichSound(sp, 'koin')).toBe('koin');
    expect(whichSound(sp, 'Pop')).toBe('pop');
    expect(whichSound(sp, 2)).toBe('koin');
    expect(whichSound(sp, 3)).toBe('pop');
    expect(whichSound(sp, '')).toBeNull();
  });
});
