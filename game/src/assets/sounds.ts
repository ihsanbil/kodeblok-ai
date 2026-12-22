/* Built-in sounds, synthesized with WebAudio (no audio files) */
import { t } from '../i18n';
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

export const SOUNDS: readonly SoundAsset[] = SN.filter((s) => s.id !== 'snare' && s.id !== 'hihat');
export const SOUNDS_ALL: readonly SoundAsset[] = SN;
export const SND_BY_ID: Readonly<Record<string, SoundAsset>> = Object.fromEntries(SN.map((s) => [s.id, s]));
export const isSound = (id: string): boolean => Object.hasOwn(SND_BY_ID, id);
/** sound name shown to the user */
export const sndName = (id: string): string => t(SND_BY_ID[id]?.name ?? id);
export const GENRES_SND = ['All', 'Effects', 'Game', 'Animals', 'Music'];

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
  if (!a) return;
  const t0 = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(dest(a, pan));
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
export function noise(dur: number, gain: number, pan = 0): void {
  const a = ac();
  if (!a) return;
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), g = a.createGain();
  g.gain.value = gain;
  s.buffer = buf;
  s.connect(g);
  g.connect(dest(a, pan));
  s.start();
}
/** Play a sound; returns its duration (ms). pitch: 10 = one semitone higher; pan: -100 (left) … 100 (right). */
export function playSound(id: string, vol = 100, pitch = 0, pan = 0): number {
  const s = SND_BY_ID[id];
  if (!s) return 0;
  const v = Math.max(0, Math.min(1, vol / 100));
  const k = Math.pow(2, Math.max(-360, Math.min(360, pitch)) / 120);
  let dur = 0;
  for (const x of s.t ?? []) {
    tone(x[0], x[1] * k, x[2] * k, x[3], x[4] * v, x[5] ?? 0, pan);
    dur = Math.max(dur, (x[5] ?? 0) + x[3]);
  }
  if (s.noise) {
    noise(s.noise, (s.gain ?? 0.4) * v, pan);
    dur = Math.max(dur, s.noise);
  }
  return dur * 1000;
}
