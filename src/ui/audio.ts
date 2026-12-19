/* The micro:bit's speaker in the browser: one square-wave tone at a time (WebAudio). */
let ctx: AudioContext | null = null;
let osc: OscillatorNode | null = null;
let gain: GainNode | null = null;
let muted = false;
/** the sound button under the simulator */
export const setMuted = (m: boolean): void => {
  muted = m;
  if (m) tone(0);
};
export const isMuted = (): boolean => muted;

/** play a tone in Hz; 0 = silence. Browsers only allow sound after the user clicked something (Run does). */
export function tone(hz: number): void {
  try {
    if (!hz || muted) {
      gain?.gain.setTargetAtTime(0, ctx?.currentTime ?? 0, 0.01);
      return;
    }
    const AC =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (!osc || !gain) {
      osc = ctx.createOscillator();
      gain = ctx.createGain();
      osc.type = 'square';
      gain.gain.value = 0;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
    }
    osc.frequency.setValueAtTime(hz, ctx.currentTime);
    gain.gain.setTargetAtTime(0.06, ctx.currentTime, 0.005);
  } catch {
    /* no sound on this device: the program keeps running */
  }
}
