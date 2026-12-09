/* Simple text AI that works offline (no outside service): feeling, word group, dictionary translation, chat reply.
   Understands English and Indonesian words; answers in the app language. */
import { t } from '../i18n';
const POS =
  'bagus senang suka hebat keren cinta mantap bahagia indah baik asyik seru gembira puas lucu good great love happy nice awesome amazing wonderful fun glad excited cool best beautiful like'.split(
    ' '
  );
const NEG =
  'buruk sedih benci jelek marah bosan kesal takut payah capek lelah gagal sakit bad sad hate angry terrible awful tired boring scared upset worst ugly sick lonely'.split(
    ' '
  );
const NOT = ['tidak', 'bukan', 'nggak', 'gak', 'not', 'no', 'tak', 'belum', 'kurang', 'never', 'dont', 'isnt', 'wasnt'];
const SOFT = ['terlalu', 'begitu', 'sangat', 'amat', 'cukup', 'really', 'very', 'so', 'too'];
/* group name (English, translated on output) -> words in both languages */
const CATS: Record<string, string> = {
  animal:
    'kucing anjing kelinci burung ikan sapi kambing ayam bebek kuda singa harimau gajah katak penguin panda kura cat dog bird fish horse lion tiger elephant frog',
  fruit: 'apel jeruk mangga pisang anggur semangka nanas durian pepaya melon apple orange banana grape mango',
  color: 'merah biru hijau kuning ungu hitam putih oranye coklat pink red blue green yellow purple black white',
  vehicle: 'mobil motor sepeda bus kereta pesawat kapal truk roket car bike train plane ship rocket',
  food: 'nasi roti pizza burger donat kue sate bakso mie rice bread cake noodle',
  numbers: 'satu dua tiga empat lima enam tujuh delapan sembilan sepuluh one two three four five'
};
const DICT: [string, string][] = [
  ['selamat pagi', 'good morning'],
  ['selamat malam', 'good night'],
  ['selamat siang', 'good afternoon'],
  ['terima kasih', 'thank you'],
  ['sampai jumpa', 'see you'],
  ['apa kabar', 'how are you'],
  ['halo', 'hello'],
  ['aku', 'i'],
  ['kamu', 'you'],
  ['saya', 'i'],
  ['suka', 'like'],
  ['makan', 'eat'],
  ['minum', 'drink'],
  ['belajar', 'learn'],
  ['bermain', 'play'],
  ['kucing', 'cat'],
  ['anjing', 'dog'],
  ['buku', 'book'],
  ['rumah', 'house'],
  ['sekolah', 'school'],
  ['teman', 'friend'],
  ['senang', 'happy'],
  ['sedih', 'sad'],
  ['besar', 'big'],
  ['kecil', 'small'],
  ['air', 'water'],
  ['nasi', 'rice'],
  ['apel', 'apple'],
  ['merah', 'red'],
  ['biru', 'blue'],
  ['hijau', 'green'],
  ['satu', 'one'],
  ['dua', 'two'],
  ['tiga', 'three'],
  ['dan', 'and'],
  ['yang', 'that'],
  ['ini', 'this'],
  ['itu', 'that'],
  ['dengan', 'with'],
  ['coding', 'coding'],
  ['robot', 'robot']
];
export const words = (s: unknown): string[] =>
  String(s)
    .toLowerCase()
    .match(/[a-zà-ÿ]+/g) || [];
export type Feeling = 'positive' | 'negative' | 'neutral';
/** feeling of a text, as a fixed English code (use feelingWord() to show it) */
export function feeling(s: unknown): Feeling {
  const w = words(s);
  let sc = 0;
  w.forEach((x, i) => {
    let v = POS.includes(x) ? 1 : NEG.includes(x) ? -1 : 0;
    if (v) {
      let j = i - 1;
      while (j >= 0 && i - j <= 2 && SOFT.includes(w[j] ?? '')) j--;
      if (j >= 0 && NOT.includes(w[j] ?? '')) v = -v;
    }
    sc += v;
  });
  return sc > 0 ? 'positive' : sc < 0 ? 'negative' : 'neutral';
}
/** what the "feeling" block reports: the feeling word in the app language */
export const sentiment = (s: unknown): string => t(feeling(s));
export function category(s: unknown): string {
  const w = words(s);
  for (const k in CATS) {
    if (w.some((x) => (CATS[k] ?? '').split(' ').includes(x))) return t(k);
  }
  return t('other');
}
export function translate(text: unknown, to: string): string {
  let s = ' ' + String(text).toLowerCase() + ' ';
  const pairs = DICT.map((p): [string, string] => (to === 'en' ? p : [p[1], p[0]])).sort(
    (a, b) => b[0].length - a[0].length
  );
  pairs.forEach((p) => {
    s = s.split(' ' + p[0] + ' ').join(' ' + p[1] + ' ');
    s = s.split(' ' + p[0] + ' ').join(' ' + p[1] + ' ');
  });
  return s.trim();
}
export function reply(text: unknown): string {
  const q = String(text).toLowerCase();
  if (/\b(halo|hai|hi|hello)\b/.test(q)) return t('Hello! Nice to meet you.');
  if (/siapa (kamu|namamu)|nama kamu|who are you|your name/.test(q)) return t("I'm Blip, a robot learning to code.");
  if (/apa kabar|how are you/.test(q)) return t("I'm fine! How about you?");
  if (/terima kasih|makasih|thanks|thank you/.test(q)) return t("You're welcome!");
  if (/umur|usia|how old|your age/.test(q)) return t("I'm brand new, I was made today.");
  if (/coding|code|kode|program/.test(q)) return t('Coding is like building a puzzle of instructions. Fun, right?');
  if (/bye|dadah|sampai jumpa|see you/.test(q)) return t('See you later!');
  const s = feeling(q);
  return s === 'positive'
    ? t("Yay, I'm happy to hear that!")
    : s === 'negative'
      ? t("Cheer up, I'm here for you.")
      : t('Hmm, tell me more.');
}
