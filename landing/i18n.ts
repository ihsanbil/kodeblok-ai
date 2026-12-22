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
  Missions: 'Misi',
  'For classes': 'Untuk kelas',
  'Snap the blocks, then watch your sprite come alive.': 'Susun bloknya, lalu lihat sprite-mu hidup.',
  'The stage, sprites, backdrops, sounds and music are ready to use. Students can draw their own costumes and save their work as a file.':
    'Panggung, sprite, latar, suara, dan musik sudah tersedia. Siswa bisa menggambar kostum sendiri dan menyimpan karyanya sebagai file.',
  'Draw costumes and backdrops': 'Gambar kostum dan latar sendiri',
  'Music, sounds and a pen to draw with': 'Musik, suara, dan pena untuk menggambar',
  'Starter missions that check themselves': 'Misi pemula yang memeriksa hasilnya sendiri',
  'Open EduBlock Game': 'Buka EduBlock Game',
  'when ▶ Run clicked': 'saat ▶ Jalankan diklik',
  'repeat forever': 'ulangi terus',
  move: 'geser',
  steps: 'langkah',
  'if on edge, bounce': 'pantul jika menyentuh tepi',
  'One editor for micro:bit, ESP32, Arduino and more.': 'Satu editor untuk micro:bit, ESP32, Arduino, dan lainnya.',
  'Pick a board and the blocks follow it. Try the program in the on-screen simulator first, then send it to the real board over a USB cable.':
    'Pilih papannya, bloknya ikut menyesuaikan. Coba dulu di simulator di layar, lalu kirim ke papan sungguhan lewat kabel USB.',
  'A simulator you can tilt, shake and press': 'Simulator yang bisa dimiringkan, diguncang, dan ditekan',
  'See the MicroPython made from your blocks': 'Lihat kode MicroPython dari blokmu',
  'Sending to a board needs Chrome or Edge on a laptop': 'Kirim ke papan perlu Chrome atau Edge di laptop',
  'Open EduBlock Hardware': 'Buka EduBlock Hardware',
  forever: 'selamanya',
  'show icon': 'tampilkan ikon',
  'pause (ms)': 'jeda (md)',
  'digital write pin': 'tulis digital pin',
  to: 'ke',
  '11 boards ready in one editor.': '11 papan siap dipakai dalam satu editor.',
  'Choose the board in the editor and the block palette changes to its pins and parts.':
    'Pilih papannya di editor, dan palet blok berganti mengikuti pin dan bagiannya.',
  'Learn through 155 step-by-step missions.': 'Belajar lewat 155 misi bertahap.',
  'Each mission gives small, clear steps and shows when the goal is reached. Missions are grouped by board and kit, so nothing gets mixed up.':
    'Setiap misi memberi langkah kecil yang jelas dan menunjukkan saat tujuannya tercapai. Misi dikelompokkan per papan dan kit, jadi tidak tercampur.',
  'Add robot kits and sensors with one tap.': 'Tambah kit robot dan sensor dengan sekali ketuk.',
  "The kit blocks use the same words as the kit makers' own guides, so the books that come with the kit still fit.":
    'Blok kit memakai kata yang sama dengan panduan dari pembuat kitnya, jadi buku panduan kit tetap bisa dipakai.',
  'Robot kits': 'Kit robot',
  'Parts and sensors': 'Komponen dan sensor',
  Ultrasonic: 'Ultrasonik',
  'Temperature and humidity': 'Suhu dan kelembapan',
  'Made for the classroom.': 'Dibuat untuk kelas.',
  'Students aged 8 to 17': 'Siswa 8 sampai 17 tahun',
  'Start with a simple game and grow into robots. Big buttons, works well on a tablet, in Indonesian or English.':
    'Mulai dari game sederhana sampai robot. Tombolnya besar, nyaman di tablet, dalam Bahasa Indonesia atau Inggris.',
  Teachers: 'Guru',
  'Missions ready for class, per board and per kit. Students save their project as a file you can open again.':
    'Misi siap pakai untuk kelas, per papan dan per kit. Siswa menyimpan proyeknya sebagai file yang bisa dibuka lagi.',
  Schools: 'Sekolah',
  "Runs in the browser with nothing to install. No ads and no trackers, and students' work stays on the device.":
    'Jalan di browser tanpa pasang aplikasi. Tanpa iklan dan tanpa pelacak, dan karya siswa tetap di perangkat.',
  'Ready to make your first project?': 'Siap bikin karya pertama?',
  'Open it right here in the browser. Your work saves by itself.':
    'Buka langsung di browser ini. Karyamu tersimpan sendiri.',
  'Source code': 'Kode sumber',
  'Sprite and backdrop pictures in EduBlock Game are from Kenney (CC0). Board and kit names are used only to say what EduBlock works with.':
    'Gambar sprite dan latar di EduBlock Game dari Kenney (CC0). Nama papan dan kit dipakai hanya untuk menyebut apa yang didukung EduBlock.',
  Sections: 'Bagian halaman',
  'Choose a board': 'Pilih papan',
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
