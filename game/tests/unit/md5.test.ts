import { describe, expect, it } from 'vitest';
import { strToU8 } from 'fflate';
import { md5, wav } from '../../src/project/md5';

describe('md5 (asset file names in .sb3)', () => {
  it('matches the RFC 1321 test values', () => {
    expect(md5(strToU8(''))).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5(strToU8('abc'))).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5(strToU8('message digest'))).toBe('f96b697d7cb7938d525a2f31aaf161d0');
    expect(md5(strToU8('12345678901234567890123456789012345678901234567890123456789012345678901234567890'))).toBe(
      '57edf4a22be3c955ac49da2e2107b67a'
    );
  });
  it('works across block boundaries (55, 56, 64 bytes)', () => {
    expect(md5(new Uint8Array(55))).toBe('c9ea3314b91c9fd4e38f9432064fd1f2');
    expect(md5(new Uint8Array(56))).toBe('e3c4dd21a9171fd39d208efa09bf7883');
    expect(md5(new Uint8Array(64))).toBe('3b5d3c7d207e37dceeedd301e35e2e58');
  });
});

describe('wav', () => {
  it('writes a 16-bit mono PCM header and clamps samples', () => {
    const w = wav(new Float32Array([0, 1, -1, 2]), 22050);
    const v = new DataView(w.buffer);
    expect(String.fromCharCode(...w.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...w.slice(8, 12))).toBe('WAVE');
    expect(v.getUint32(24, true)).toBe(22050);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(8);
    expect([2, 3, 4, 5].map((i) => v.getInt16(44 + (i - 2) * 2, true))).toEqual([0, 32767, -32767, 32767]);
  });
});
