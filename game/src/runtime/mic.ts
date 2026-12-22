/* "loudness": how loud the microphone hears it, 0–100. The sound is only measured here, never recorded or sent.
   The browser asks the student first; until it may listen (or when there is no microphone) loudness is -1. */
let analyser: AnalyserNode | null = null;
let audio: AudioContext | null = null;
let stream: MediaStream | null = null;
let asked = false;
let buf: Float32Array<ArrayBuffer> | null = null;

function start(): void {
  if (asked) return;
  asked = true;
  const md = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  if (!md?.getUserMedia) return;
  md.getUserMedia({ audio: true })
    .then((s) => {
      if (!asked) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      const a = (audio = new AudioContext());
      const src = a.createMediaStreamSource(s);
      analyser = a.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
    })
    .catch(() => {
      /* the student said no, or there is no microphone: loudness stays -1 */
    });
}

/** loudness now, 0–100, or -1 when the microphone can't be used */
export function loudness(): number {
  start();
  if (!analyser) return -1;
  buf ??= new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (const v of buf) sum += v * v;
  const rms = Math.sqrt(sum / buf.length);
  /* a quiet room reads close to 0, talking about 20–40, a shout close to 100 */
  return Math.round(Math.min(100, Math.sqrt(rms) * 180));
}

/** stop listening (the program stopped) */
export function stopMic(): void {
  asked = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  void audio?.close();
  audio = null;
  analyser = null;
}
