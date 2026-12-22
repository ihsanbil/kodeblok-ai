/* Words on the landing page in English and Indonesian. The language choice is shared with both editors (same
   storage key and the same rule for the first visit), so a student who picks a language keeps it everywhere. */
export type Lang = 'en' | 'id';
export const KEY_LANG = 'kb3-lang';

export const ID: Readonly<Record<string, string>> = {
  'EduBlock – Block coding for games and boards': 'EduBlock – Coding blok untuk game dan papan',
  Language: 'Bahasa',
  'What do you want to make today?': 'Mau bikin apa hari ini?',
  'Snap blocks together to make a game that moves on the screen, or a program that lights up a real board.':
    'Susun blok jadi game yang bergerak di layar, atau program yang menyalakan papan sungguhan.',
  'Opens in the browser on a tablet or laptop. Nothing to install.':
    'Langsung jalan di browser tablet atau laptop. Tanpa pasang aplikasi.',
  'Your work saves by itself on this device.': 'Karyamu tersimpan sendiri di perangkat ini.',
  'After the first visit it also works without internet.': 'Setelah dibuka sekali, tetap jalan tanpa internet.',
  'Choose an editor': 'Pilih editor',
  'when I start': 'ketika aku mulai',
  'Stage and sprites': 'Panggung dan sprite',
  'Animations, stories and games on the screen.': 'Animasi, cerita, dan game di layar.',
  'Boards and robots': 'Papan dan robot',
  'micro:bit, ESP32, Arduino, robot kits and IoT.': 'micro:bit, ESP32, Arduino, kit robot, dan IoT.',
  Continue: 'Lanjutkan',
  Open: 'Buka',
  'Hi!': 'Halo!',
  'EduBlock is made for coding classes for kids and teens.': 'EduBlock dibuat untuk kelas coding anak dan remaja.'
};

/** The language to start in: the one the student chose, else Indonesian on a device set to Indonesian or in an
    Indonesian time zone, else English (the same rule as the editors). */
export function pickLang(stored: string | null, langs: readonly string[], timeZone: string): Lang {
  if (stored === 'id' || stored === 'en') return stored;
  if (langs.some((l) => /^(id|in)(-|$)/i.test(l))) return 'id';
  if (/^Asia\/(Jakarta|Pontianak|Makassar|Jayapura)$/.test(timeZone)) return 'id';
  return 'en';
}

export const tr = (en: string, lang: Lang): string => (lang === 'id' ? (ID[en] ?? en) : en);
