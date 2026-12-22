/* MD5 of bytes, as lowercase hex. Scratch names every asset in a .sb3 file `<md5>.<ext>` (ADR-0006).
   Not used for security. Written from RFC 1321. */
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);

export function md5(bytes: Uint8Array): string {
  const n = bytes.length,
    words = ((n + 8) >>> 6) * 16 + 16,
    m = new Uint32Array(words);
  for (let i = 0; i < n; i++) m[i >>> 2] = (m[i >>> 2] ?? 0) | ((bytes[i] ?? 0) << ((i % 4) * 8));
  m[n >>> 2] = (m[n >>> 2] ?? 0) | (0x80 << ((n % 4) * 8));
  m[words - 2] = (n * 8) >>> 0;
  m[words - 1] = Math.floor(n / 0x20000000);
  let a0 = 0x67452301,
    b0 = 0xefcdab89,
    c0 = 0x98badcfe,
    d0 = 0x10325476;
  for (let o = 0; o < words; o += 16) {
    let a = a0,
      b = b0,
      c = c0,
      d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      if (i < 16) [f, g] = [(b & c) | (~b & d), i];
      else if (i < 32) [f, g] = [(d & b) | (~d & c), (5 * i + 1) % 16];
      else if (i < 48) [f, g] = [b ^ c ^ d, (3 * i + 5) % 16];
      else [f, g] = [c ^ (b | ~d), (7 * i) % 16];
      const sum = (a + f + (K[i] ?? 0) + (m[o + g] ?? 0)) >>> 0,
        s = S[(i >>> 4) * 4 + (i % 4)] ?? 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((sum << s) | (sum >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }
  let hex = '';
  for (const w of [a0, b0, c0, d0])
    for (let i = 0; i < 4; i++) hex += ((w >>> (i * 8)) & 255).toString(16).padStart(2, '0');
  return hex;
}

/** a mono 16-bit PCM WAV file from samples in -1..1 */
export function wav(samples: Float32Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2),
    v = new DataView(out.buffer);
  const str = (at: number, s: string) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); /* PCM */
  v.setUint16(22, 1, true); /* mono */
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x)) * 32767), true));
  return out;
}
