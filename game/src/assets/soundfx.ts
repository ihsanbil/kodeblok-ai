/* Sound data without WebAudio: WAV files and the sound editor's effects (ADR-0018).
   A sound is mono samples (-1 … 1) at RATE. Every effect returns new samples and never changes its input. */

export const RATE = 22050;
/** the longest sound a sprite can keep (seconds): recordings, uploads and effects stop here */
export const MAX_SEC = 10;
export const MAX_LEN = RATE * MAX_SEC;
export const WAV_PREFIX = 'data:audio/wav;base64,';

const clip = (v: number) => (v > 1 ? 1 : v < -1 ? -1 : v);

/** samples -> a 16-bit mono WAV file */
export function wavBytes(s: Float32Array, rate = RATE): Uint8Array {
  const n = s.length,
    buf = new ArrayBuffer(44 + n * 2),
    v = new DataView(buf);
  const w = (o: number, t: string) => {
    for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(clip(s[i] ?? 0) * 32767), true);
  return new Uint8Array(buf);
}

function b64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export const wavUri = (s: Float32Array): string => WAV_PREFIX + b64(wavBytes(s));

/** a PCM WAV file (8/16-bit, mono or stereo, any rate) -> mono samples at RATE; null if it isn't one */
export function readWav(bytes: Uint8Array): Float32Array | null {
  if (bytes.length < 44) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let o = 12,
    fmt: { ch: number; rate: number; bits: number } | null = null;
  while (o + 8 <= bytes.length) {
    const id = tag(o),
      size = v.getUint32(o + 4, true),
      body = o + 8;
    if (id === 'fmt ' && size >= 16) {
      if (v.getUint16(body, true) !== 1) return null;
      fmt = { ch: v.getUint16(body + 2, true), rate: v.getUint32(body + 4, true), bits: v.getUint16(body + 14, true) };
    } else if (id === 'data' && fmt) {
      const { ch, rate, bits } = fmt;
      if (!ch || !rate || (bits !== 8 && bits !== 16)) return null;
      const step = (bits / 8) * ch,
        frames = Math.floor(Math.min(size, bytes.length - body) / step),
        out = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < ch; c++) {
          const p = body + i * step + (c * bits) / 8;
          sum += bits === 16 ? v.getInt16(p, true) / 32768 : (v.getUint8(p) - 128) / 128;
        }
        out[i] = sum / ch;
      }
      return resample(out, rate / RATE);
    }
    o = body + size + (size & 1);
  }
  return null;
}
export function readWavUri(uri: string): Float32Array | null {
  if (!uri.startsWith(WAV_PREFIX)) return null;
  try {
    return readWav(Uint8Array.from(atob(uri.slice(WAV_PREFIX.length)), (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** play `s` `k` times as fast (k > 1: shorter and higher), by linear interpolation */
export function resample(s: Float32Array, k: number): Float32Array {
  if (k === 1 || !s.length) return s.slice();
  const n = Math.max(1, Math.floor(s.length / k)),
    out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * k,
      a = Math.floor(p),
      f = p - a;
    out[i] = (s[a] ?? 0) * (1 - f) + (s[Math.min(a + 1, s.length - 1)] ?? 0) * f;
  }
  return out;
}

export const cap = (s: Float32Array): Float32Array => (s.length > MAX_LEN ? s.slice(0, MAX_LEN) : s);

const gain = (s: Float32Array, k: number) => s.map((x) => clip(x * k));
function fade(s: Float32Array, inward: boolean): Float32Array {
  const n = s.length;
  return s.map((x, i) => x * (inward ? i / n : (n - i) / n));
}
/** a repeating echo a quarter of a second apart; the sound gets longer so the echo can fade out */
function echo(s: Float32Array): Float32Array {
  const d = Math.round(RATE * 0.25),
    out = new Float32Array(Math.min(MAX_LEN, s.length + d * 3));
  for (let i = 0; i < out.length; i++) out[i] = (s[i] ?? 0) + (i >= d ? (out[i - d] ?? 0) * 0.45 : 0);
  return normal(out);
}
/** a metal "robot" voice: the sound mixed with itself 1/120 s later, again and again */
function robot(s: Float32Array): Float32Array {
  const d = Math.round(RATE / 120),
    out = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = (s[i] ?? 0) + (i >= d ? (out[i - d] ?? 0) * 0.85 : 0);
  return normal(out);
}
/** scale down only when the loudest sample is past full volume */
function normal(s: Float32Array): Float32Array {
  let m = 0;
  for (const x of s) m = Math.max(m, Math.abs(x));
  return m > 1 ? s.map((x) => x / m) : s;
}

export const EFFECTS = ['faster', 'slower', 'echo', 'robot', 'louder', 'softer', 'reverse', 'fadein', 'fadeout', 'mute'] as const;
export type Effect = (typeof EFFECTS)[number];
const FX: Record<Effect, (s: Float32Array) => Float32Array> = {
  faster: (s) => resample(s, 1.25),
  slower: (s) => resample(s, 0.75),
  echo,
  robot,
  louder: (s) => gain(s, 1.25),
  softer: (s) => gain(s, 0.75),
  reverse: (s) => s.slice().reverse(),
  fadein: (s) => fade(s, true),
  fadeout: (s) => fade(s, false),
  mute: (s) => new Float32Array(s.length)
};

/** a part of a sound, as sample positions [from, to) */
export type Range = readonly [number, number];
const part = (s: Float32Array, r: Range | null): Range => {
  if (!r) return [0, s.length];
  const a = Math.max(0, Math.min(s.length, Math.round(Math.min(r[0], r[1])))),
    b = Math.max(a, Math.min(s.length, Math.round(Math.max(r[0], r[1]))));
  return b - a < 2 ? [0, s.length] : [a, b];
};
function join(...p: Float32Array[]): Float32Array {
  const out = new Float32Array(p.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of p) {
    out.set(x, o);
    o += x.length;
  }
  return out;
}
/** an effect on the whole sound, or only on the chosen part of it (like Scratch) */
export function applyEffect(s: Float32Array, fx: Effect, r: Range | null = null): Float32Array {
  const [a, b] = part(s, r);
  return cap(join(s.subarray(0, a), FX[fx](s.slice(a, b)), s.subarray(b)));
}
/** take the chosen part out of the sound (at least a little sound always stays) */
export function deletePart(s: Float32Array, r: Range): Float32Array {
  const [a, b] = part(s, r);
  if (a === 0 && b === s.length) return s.slice();
  return join(s.subarray(0, a), s.subarray(b));
}
/** keep only the chosen part */
export function keepPart(s: Float32Array, r: Range): Float32Array {
  const [a, b] = part(s, r);
  return s.slice(a, b);
}

/** the loudness of `bars` slices of the sound (0 … 1), for drawing its wave */
export function peaks(s: Float32Array, bars: number): number[] {
  const out: number[] = [],
    step = s.length / bars;
  for (let i = 0; i < bars; i++) {
    let m = 0;
    for (let j = Math.floor(i * step); j < Math.floor((i + 1) * step); j++) m = Math.max(m, Math.abs(s[j] ?? 0));
    out.push(m);
  }
  return out;
}
/** seconds, as the tiles show them ("0.42") */
export const secs = (n: number): string => (n / RATE).toFixed(2);
