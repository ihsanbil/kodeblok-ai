/* Panduan awal (tur) untuk pengguna baru. */
import { storage } from '../storage/local';
import { $ } from './dom';
import { setView } from './controls';

export const KEY_SEEN = 'kb3-seen';
const STEPS = [
  {
    sel: '.blocklyToolbox',
    view: 'code',
    t: 'Palet blok',
    p: 'Semua blok ada di sini, dikelompokkan per warna. Mulai dari Peristiwa, lalu coba Gerak dan Tampilan.'
  },
  {
    sel: '#extBtn',
    view: 'code',
    t: 'Tambah ekstensi',
    p: 'Butuh fitur lain? Tambahkan Musik, AI Teks, Robot Virtual, Skor, Fisika, dan lainnya dari sini.'
  },
  {
    sel: '#codeView',
    view: 'code',
    t: 'Area kode',
    p: 'Seret blok ke sini lalu tempelkan satu per satu di bawah blok kuning. Tiap sprite punya kodenya sendiri.'
  },
  {
    sel: '#flagBtn',
    view: 'stage',
    t: 'Tombol Jalankan',
    p: 'Tekan untuk melihat hasilnya. Blok yang sedang bekerja akan menyala.'
  },
  {
    sel: '#stageWrap',
    view: 'stage',
    t: 'Panggung',
    p: 'Di sinilah sprite beraksi. Saat belum jalan, kamu bisa menyeret sprite untuk mengatur posisi awalnya.'
  },
  {
    sel: '#spritePane',
    view: 'stage',
    t: 'Daftar sprite',
    p: 'Tombol + membuka pustaka sprite berdasarkan genre: hewan, fantasi, makanan, dan banyak lagi.'
  },
  {
    sel: '#stagePane',
    view: 'stage',
    t: 'Panggung & latar',
    p: 'Pilih Panggung untuk memberinya kode dan mengganti latar dari pustaka.'
  }
] as const;
let step = -1;
const small = () => innerWidth <= 900;

export function showStep(i: number): void {
  const spot = $('spot'),
    tip = $('tip');
  const s = STEPS[i];
  if (!s) {
    step = -1;
    spot.style.display = 'none';
    tip.style.display = 'none';
    storage.set(KEY_SEEN, '1');
    setView('code');
    return;
  }
  step = i;
  if (small()) setView(s.view);
  setTimeout(
    () => {
      let el = document.querySelector<HTMLElement>(s.sel);
      if (small() && s.sel === '#flagBtn') el = document.querySelector<HTMLElement>('.mobile-run');
      if (!el || !el.offsetParent) {
        showStep(i + 1);
        return;
      }
      const r = el.getBoundingClientRect();
      Object.assign(spot.style, {
        display: 'block',
        left: r.left - 6 + 'px',
        top: r.top - 6 + 'px',
        width: r.width + 12 + 'px',
        height: r.height + 12 + 'px'
      });
      $('tipT').textContent = s.t;
      $('tipP').textContent = s.p;
      $('tipN').textContent = i + 1 + ' / ' + STEPS.length;
      $('tipNext').textContent = i === STEPS.length - 1 ? 'Selesai' : 'Lanjut';
      tip.style.display = 'block';
      const tw = tip.offsetWidth,
        th = tip.offsetHeight;
      let x = r.right + 16,
        y = r.top + 10;
      if (x + tw > innerWidth - 10) {
        x = Math.max(10, r.left + 12);
        y = r.bottom + 14;
      }
      if (y + th > innerHeight - 10) y = Math.max(10, innerHeight - th - 12);
      if (x + tw > innerWidth - 10) x = innerWidth - tw - 10;
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    },
    small() ? 80 : 0
  );
}
export function initTour(): void {
  $('tipNext').onclick = () => showStep(step + 1);
  $('tipSkip').onclick = () => showStep(99);
  $('helpBtn').onclick = () => showStep(0);
}
export const tourSeen = (): boolean => !!storage.get(KEY_SEEN);
