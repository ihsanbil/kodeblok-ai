/* AI teks sederhana yang berjalan offline (tanpa layanan luar): perasaan, kategori, terjemahan kamus, balasan. */
const POS =
  'bagus senang suka hebat keren cinta mantap bahagia indah baik asyik seru gembira puas lucu good great love happy nice awesome amazing wonderful fun'.split(
    ' '
  );
const NEG =
  'buruk sedih benci jelek marah bosan kesal takut payah capek lelah gagal sakit bad sad hate angry terrible awful tired boring scared'.split(
    ' '
  );
const NOT = ['tidak', 'bukan', 'nggak', 'gak', 'not', 'no', 'tak', 'belum', 'kurang'];
const SOFT = ['terlalu', 'begitu', 'sangat', 'amat', 'cukup', 'really', 'very', 'so', 'too'];
const CATS: Record<string, string> = {
  hewan:
    'kucing anjing kelinci burung ikan sapi kambing ayam bebek kuda singa harimau gajah katak penguin panda kura cat dog bird fish horse lion tiger elephant frog',
  buah: 'apel jeruk mangga pisang anggur semangka nanas durian pepaya melon apple orange banana grape mango',
  warna: 'merah biru hijau kuning ungu hitam putih oranye coklat pink red blue green yellow purple black white',
  kendaraan: 'mobil motor sepeda bus kereta pesawat kapal truk roket car bike train plane ship rocket',
  makanan: 'nasi roti pizza burger donat kue sate bakso mie rice bread cake noodle',
  angka: 'satu dua tiga empat lima enam tujuh delapan sembilan sepuluh one two three four five'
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
export const words = (t: unknown): string[] =>
  String(t)
    .toLowerCase()
    .match(/[a-zà-ÿ]+/g) || [];
export function sentiment(t: unknown): 'positif' | 'negatif' | 'netral' {
  const w = words(t);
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
  return sc > 0 ? 'positif' : sc < 0 ? 'negatif' : 'netral';
}
export function category(t: unknown): string {
  const w = words(t);
  for (const k in CATS) {
    if (w.some((x) => (CATS[k] ?? '').split(' ').includes(x))) return k;
  }
  return 'lainnya';
}
export function translate(t: unknown, to: string): string {
  let s = ' ' + String(t).toLowerCase() + ' ';
  const pairs = DICT.map((p): [string, string] => (to === 'en' ? p : [p[1], p[0]])).sort(
    (a, b) => b[0].length - a[0].length
  );
  pairs.forEach((p) => {
    s = s.split(' ' + p[0] + ' ').join(' ' + p[1] + ' ');
    s = s.split(' ' + p[0] + ' ').join(' ' + p[1] + ' ');
  });
  return s.trim();
}
export function reply(t: unknown): string {
  const q = String(t).toLowerCase();
  if (/\b(halo|hai|hi|hello)\b/.test(q)) return 'Halo! Senang bertemu denganmu.';
  if (/siapa (kamu|namamu)|nama kamu/.test(q)) return 'Aku Blip, robot belajar coding.';
  if (/apa kabar|how are you/.test(q)) return 'Aku baik! Kamu bagaimana?';
  if (/terima kasih|makasih|thanks/.test(q)) return 'Sama-sama!';
  if (/umur|usia/.test(q)) return 'Aku masih baru, baru dibuat hari ini.';
  if (/coding|kode|program/.test(q)) return 'Coding itu seperti menyusun puzzle perintah. Seru, kan?';
  if (/bye|dadah|sampai jumpa/.test(q)) return 'Sampai jumpa lagi!';
  const s = sentiment(q);
  return s === 'positif'
    ? 'Wah, ikut senang mendengarnya!'
    : s === 'negatif'
      ? 'Semangat ya, aku di sini.'
      : 'Hmm, ceritakan lebih banyak dong.';
}
