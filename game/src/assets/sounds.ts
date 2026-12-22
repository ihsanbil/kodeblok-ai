/* Built-in sounds, synthesized with WebAudio (no audio files), and the project's own recorded or uploaded sounds */
import { t } from '../i18n';
import { RATE, readWavUri, wavUri } from './soundfx';
type Tone = [OscillatorType, number, number, number, number, number?];
export interface SoundAsset {
  id: string;
  name: string;
  genre: string;
  t?: Tone[];
  noise?: number;
  gain?: number;
}
const SN: SoundAsset[] = [];
const sn = (genre: string, id: string, name: string, o: { t?: Tone[]; noise?: number; gain?: number }): void => {
  SN.push({ id, name, genre, ...o });
};
sn('Effects', 'pop', 'Pop', { t: [['sine', 700, 180, .12, .4]] });
sn('Effects', 'ding', 'Ding', { t: [['sine', 1320, 1320, .55, .3], ['sine', 1980, 1980, .4, .12]] });
sn('Effects', 'sirene', 'Siren', { t: [['sine', 500, 900, .4, .22], ['sine', 900, 500, .4, .22, .4]] });
sn('Effects', 'ledakan', 'Explosion', { noise: .6, gain: .5 });
sn('Game', 'koin', 'Coin', { t: [['square', 988, 988, .07, .14], ['square', 1319, 1319, .3, .14, .07]] });
sn('Game', 'laser', 'Laser', { t: [['sawtooth', 1500, 200, .25, .14]] });
sn('Game', 'naik', 'Level up', { t: [['square', 392, 392, .1, .12], ['square', 523, 523, .1, .12, .1], ['square', 659, 659, .1, .12, .2], ['square', 784, 784, .3, .12, .3]] });
sn('Game', 'kalah', 'Game over', { t: [['sawtooth', 440, 110, .7, .16]] });
sn('Animals', 'kicau', 'Bird tweet', { t: [['sine', 2200, 3000, .08, .14], ['sine', 3000, 2400, .08, .14, .12], ['sine', 2400, 3200, .1, .14, .26]] });
sn('Animals', 'meong', 'Meow', { t: [['triangle', 500, 800, .15, .24], ['triangle', 800, 450, .35, .24, .15]] });
sn('Animals', 'kodok', 'Frog', { t: [['square', 120, 90, .12, .18], ['square', 130, 95, .12, .18, .18]] });
sn('Music', 'drum', 'Drum', { t: [['sine', 150, 40, .28, .6]] });
sn('Music', 'tepuk', 'Clap', { noise: .12, gain: .4 });
sn('Music', 'snare', 'Snare', { noise: .18, gain: .35, t: [['triangle', 220, 120, .1, .3]] });
sn('Music', 'hihat', 'Hi-hat', { noise: .05, gain: .22 });

sn('Effects', 'bip', 'Beep', { t: [['square', 880, 880, .12, .12]] });
sn('Effects', 'klik', 'Click', { t: [['square', 1800, 1200, .03, .2]] });
sn('Effects', 'boing', 'Boing', { t: [['sine', 180, 620, .18, .35], ['sine', 620, 260, .3, .3, .18]] });
sn('Effects', 'wus', 'Whoosh', { noise: .45, gain: .25 });
sn('Effects', 'lonceng', 'Bell', { t: [['sine', 1046, 1046, 1.2, .3], ['sine', 2093, 2093, .8, .1], ['sine', 3136, 3136, .5, .05]] });
sn('Effects', 'ajaib', 'Magic', { t: [['sine', 784, 784, .15, .2], ['sine', 988, 988, .15, .2, .1], ['sine', 1175, 1175, .15, .2, .2], ['sine', 1568, 1568, .5, .2, .3]] });
sn('Game', 'lompat', 'Jump', { t: [['square', 300, 820, .18, .14]] });
sn('Game', 'tembak', 'Zap', { t: [['sawtooth', 1200, 90, .16, .16]] });
sn('Game', 'kekuatan', 'Power up', { t: [['triangle', 220, 1320, .55, .25]] });
sn('Game', 'berhasil', 'Win', { t: [['square', 523, 523, .12, .12], ['square', 659, 659, .12, .12, .12], ['square', 784, 784, .12, .12, .24], ['square', 1047, 1047, .45, .12, .36]] });
sn('Game', 'salah', 'Wrong', { t: [['square', 196, 196, .16, .14], ['square', 147, 147, .3, .14, .18]] });
sn('Game', 'tangkap', 'Pick up', { t: [['sine', 660, 1320, .1, .25], ['sine', 1320, 1320, .12, .2, .1]] });
sn('Animals', 'guk', 'Woof', { t: [['sawtooth', 320, 170, .14, .2], ['sawtooth', 300, 160, .16, .2, .22]] });
sn('Animals', 'kwek', 'Quack', { t: [['sawtooth', 640, 420, .13, .18], ['sawtooth', 620, 400, .15, .18, .18]] });
sn('Animals', 'jangkrik', 'Cricket', { t: [['sine', 4200, 4200, .04, .1], ['sine', 4200, 4200, .04, .1, .08], ['sine', 4200, 4200, .04, .1, .16], ['sine', 4200, 4200, .04, .1, .4], ['sine', 4200, 4200, .04, .1, .48], ['sine', 4200, 4200, .04, .1, .56]] });
sn('Animals', 'lebah', 'Bee', { t: [['sawtooth', 220, 240, .8, .08], ['sawtooth', 226, 214, .8, .05]] });
sn('Music', 'tendang', 'Kick', { t: [['sine', 120, 45, .35, .7]] });
sn('Music', 'tom', 'Tom', { t: [['sine', 220, 110, .3, .5]] });
sn('Music', 'simbal', 'Cymbal', { noise: .9, gain: .2 });
sn('Music', 'xilofon', 'Xylophone', { t: [['triangle', 1047, 1047, .45, .35], ['sine', 4186, 4186, .1, .06]] });
sn('Music', 'gitar', 'Guitar', { t: [['sawtooth', 196, 196, .9, .12], ['triangle', 392, 392, .6, .1]] });
sn('Music', 'piano', 'Piano', { t: [['triangle', 523, 523, .9, .3], ['sine', 1046, 1046, .5, .08]] });

export const SOUNDS: readonly SoundAsset[] = SN.filter((s) => s.id !== 'snare' && s.id !== 'hihat');
export const SOUNDS_ALL: readonly SoundAsset[] = SN;
export const SND_BY_ID: Readonly<Record<string, SoundAsset>> = Object.fromEntries(SN.map((s) => [s.id, s]));
/** a built-in sound (recorded, uploaded and edited sounds are the project's own: customSnd) */
export const isSound = (id: string): boolean => Object.hasOwn(SND_BY_ID, id);

/* ---------- the project's own sounds: recorded, uploaded or edited, kept as WAV data URIs ---------- */
export interface CustomSound {
  name: string;
  uri: string;
}
export const customSnd: Record<string, CustomSound> = {};
/** decoded samples of the project's own sounds, so they are read once */
const samples = new Map<string, { uri: string; s: Float32Array }>();
export function setCustomSnd(next: Record<string, CustomSound>): void {
  for (const k of Object.keys(customSnd)) Reflect.deleteProperty(customSnd, k);
  Object.assign(customSnd, next);
}
export const isOwnSound = (id: string): boolean => Object.hasOwn(customSnd, id);
/** sound name shown to the user */
export const sndName = (id: string): string => customSnd[id]?.name ?? t(SND_BY_ID[id]?.name ?? id);
/** the samples of one of the project's own sounds */
export function ownSamples(id: string): Float32Array | null {
  const c = customSnd[id];
  if (!c) return null;
  const k = samples.get(id);
  if (k?.uri === c.uri) return k.s;
  const s = readWavUri(c.uri);
  if (s) samples.set(id, { uri: c.uri, s });
  return s;
}
/** keep new samples for sound `id` (the WAV is written once, here) */
export function setOwnSound(id: string, name: string, s: Float32Array): void {
  const uri = wavUri(s);
  customSnd[id] = { name: name.slice(0, 20), uri };
  samples.set(id, { uri, s });
}

/** draw a built-in sound into samples (for its wave and for editing it) */
export async function renderBuiltin(id: string): Promise<Float32Array | null> {
  const s = SND_BY_ID[id],
    W = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext };
  if (!s || !W.OfflineAudioContext) return null;
  const len = Math.max(0.05, ...(s.t ?? []).map((x) => (x[5] ?? 0) + x[3] + 0.03), (s.noise ?? 0) + 0.02);
  try {
    const o = new W.OfflineAudioContext(1, Math.ceil(len * RATE), RATE);
    synth(o, o.destination, s, 0, 1, 1);
    return (await o.startRendering()).getChannelData(0).slice();
  } catch {
    return null;
  }
}
/** samples of any sound: drawn for a built-in one, read for the project's own */
export const soundSamples = async (id: string): Promise<Float32Array | null> =>
  ownSamples(id) ?? (await renderBuiltin(id));
export const GENRES_SND = ['All', 'Effects', 'Game', 'Animals', 'Music'];
/** the sound a new sprite and the stage start with (Scratch gives every sprite a sound) */
export const FIRST_SOUND = 'pop';

let audio: AudioContext | null = null;
let master: GainNode | null = null;
/** every sound goes through one node, so "stop all sounds" only has to disconnect it */
function out(a: AudioContext): AudioNode {
  if (!master) {
    master = a.createGain();
    master.connect(a.destination);
  }
  return master;
}
export function stopAllSounds(): void {
  master?.disconnect();
  master = null;
}
/** The AudioContext is created on first use (browsers require a user action first). */
export function ac(): AudioContext | null {
  try {
    const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctor = W.AudioContext ?? W.webkitAudioContext;
    if (!audio && Ctor) audio = new Ctor();
    if (audio?.state === 'suspended') void audio.resume();
  } catch {
    /* audio not available: the project still runs, without sound */
  }
  return audio;
}
/** a sound's way to the speakers, turned left/right by pan (-100 … 100) */
function dest(a: AudioContext, pan: number): AudioNode {
  if (!pan || typeof a.createStereoPanner !== 'function') return out(a);
  const p = a.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan / 100));
  p.connect(out(a));
  return p;
}
export function tone(
  type: OscillatorType,
  f0: number,
  f1: number,
  dur: number,
  gain: number,
  delay = 0,
  pan = 0
): void {
  const a = ac();
  if (a) toneAt(a, dest(a, pan), type, f0, f1, dur, gain, a.currentTime + delay);
}
function toneAt(
  a: BaseAudioContext,
  to: AudioNode,
  type: OscillatorType,
  f0: number,
  f1: number,
  dur: number,
  gain: number,
  t0: number
): void {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(to);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
function noiseAt(a: BaseAudioContext, to: AudioNode, dur: number, gain: number, t0: number): void {
  const n = Math.max(1, Math.floor(a.sampleRate * dur)), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), g = a.createGain();
  g.gain.value = gain;
  s.buffer = buf;
  s.connect(g);
  g.connect(to);
  s.start(t0);
}
/** a built-in sound's tones and noise; k: speed (pitch), v: volume 0 … 1. Returns its length in seconds. */
function synth(a: BaseAudioContext, to: AudioNode, s: SoundAsset, t0: number, k: number, v: number): number {
  let dur = 0;
  for (const x of s.t ?? []) {
    toneAt(a, to, x[0], x[1] * k, x[2] * k, x[3], x[4] * v, t0 + (x[5] ?? 0));
    dur = Math.max(dur, (x[5] ?? 0) + x[3]);
  }
  if (s.noise) {
    noiseAt(a, to, s.noise, (s.gain ?? 0.4) * v, t0);
    dur = Math.max(dur, s.noise);
  }
  return dur;
}
/** play samples (the project's own sounds); returns their length in ms at speed k */
function playSamples(a: AudioContext, s: Float32Array, v: number, k: number, pan: number): number {
  if (!s.length) return 0;
  const buf = a.createBuffer(1, s.length, RATE);
  buf.getChannelData(0).set(s);
  const src = a.createBufferSource(), g = a.createGain();
  src.buffer = buf;
  src.playbackRate.value = k;
  g.gain.value = v;
  src.connect(g);
  g.connect(dest(a, pan));
  src.start();
  return (s.length / RATE / k) * 1000;
}
/** play the samples being edited (the sound editor); returns a function that stops them */
export function previewSamples(s: Float32Array, onEnd: () => void): () => void {
  const a = ac();
  if (!a || !s.length) {
    onEnd();
    return () => {};
  }
  const buf = a.createBuffer(1, s.length, RATE);
  buf.getChannelData(0).set(s);
  const src = a.createBufferSource();
  src.buffer = buf;
  src.connect(out(a));
  src.onended = onEnd;
  src.start();
  return () => {
    src.onended = null;
    try {
      src.stop();
    } catch {
      /* already stopped */
    }
  };
}
/** Play a sound; returns its duration (ms). pitch: 10 = one semitone higher; pan: -100 (left) … 100 (right). */
export function playSound(id: string, vol = 100, pitch = 0, pan = 0): number {
  const v = Math.max(0, Math.min(1, vol / 100));
  const k = Math.pow(2, Math.max(-360, Math.min(360, pitch)) / 120);
  const own = ownSamples(id);
  if (own) {
    const a = ac();
    return a ? playSamples(a, own, v, k, pan) : (own.length / RATE / k) * 1000;
  }
  const s = SND_BY_ID[id];
  if (!s) return 0;
  const a = ac();
  if (!a) return 0;
  return synth(a, dest(a, pan), s, a.currentTime, k, v) * 1000;
}
