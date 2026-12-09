/* Keadaan runtime yang dipakai bersama oleh mesin (engine) dan gambar panggung (stage). */
import type { Project, Target } from './model';

export type Face = 'smile' | 'sad' | 'wow' | 'heart' | 'wink' | 'off';
export const rt = {
  proj: null as Project | null,
  /** target yang sedang dipilih di editor (diberi lingkaran putus-putus di panggung) */
  selected: null as Target | null,
  /** program sudah dijalankan dan menunggu peristiwa (tombol, klik, pesan) */
  armed: false,
  score: 0,
  lives: 3,
  hud: false,
  face: 'off' as Face,
  /** klon yang sedang hidup (dibuang saat Berhenti/Jalankan) */
  clones: [] as Target[],
  /** variabel & daftar yang ditampilkan di panggung, urut sesuai waktu ditampilkan */
  monitors: [] as { kind: 'var' | 'list'; name: string }[],
  vars: {} as Record<string, unknown>,
  lists: {} as Record<string, unknown[]>
};
/** semua sprite yang tampil di panggung (asli + klon), urut lapisan dari belakang ke depan */
export const actors = (): Target[] => [...project().sprites, ...rt.clones].sort((a, b) => a.live.z - b.live.z);
export function project(): Project {
  if (!rt.proj) throw new Error('Belum ada proyek');
  return rt.proj;
}
