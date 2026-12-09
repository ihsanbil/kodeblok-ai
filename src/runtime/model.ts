/* Model proyek di memori: target (sprite/panggung) dengan posisi awal (home) dan keadaan saat berjalan (live). */
import type { Home } from '../project/validate';

export type { Home };
export interface Live extends Home {
  say: string;
  think: boolean;
  pen: boolean;
  pc: string;
  ps: number;
  ghost: number;
  vx: number;
  vy: number;
  floor: number;
  /** efek gambar: warna (0–200 = satu putaran) dan kecerahan (-100–100) */
  color: number;
  bright: number;
  rot: 'all' | 'lr' | 'none';
  /** urutan lapisan (lebih besar = lebih depan) */
  z: number;
}
export interface Target {
  id: string;
  name: string;
  isStage: boolean;
  /** kode blok (XML Blockly) */
  xml: string;
  home: Home;
  live: Live;
  costumes: string[];
  sounds: string[];
  /** diisi untuk klon: sprite asalnya */
  cloneOf?: Target;
}
export interface Stage extends Target {
  isStage: true;
  bds: string[];
}
export interface Project {
  /** latar yang sedang tampil (bisa diubah skrip) */
  backdrop: string;
  /** latar pilihan pengguna; dipulihkan setiap kali Jalankan */
  bdHome: string;
  ext: string[];
  /** contoh yang belum diubah: misi tidak dihitung */
  pristine: boolean;
  stage: Stage;
  sprites: Target[];
}

export const MAX_SPRITES = 12;
let zTop = 0;
export const nextZ = (): number => ++zTop;
export const minZ = (): number => -++zTop;
const liveOf = (h: Home): Live => ({
  ...h,
  say: '',
  think: false,
  pen: false,
  pc: '#FF6B3D',
  ps: 3,
  ghost: 0,
  vx: 0,
  vy: 0,
  floor: -120,
  color: 0,
  bright: 0,
  rot: 'all',
  z: ++zTop
});
export function resetLive(t: Target): void {
  t.live = liveOf(t.home);
}

let uid = 0;
export const resetIds = (): void => {
  uid = 0;
};
export function mkSprite(
  name: string,
  costume: string,
  x: number,
  y: number,
  extra: Partial<Pick<Target, 'xml' | 'costumes' | 'sounds'>> = {}
): Target {
  const home: Home = { x, y, dir: 90, size: 100, show: true, costume };
  return {
    id: 's' + ++uid,
    name,
    isStage: false,
    xml: '',
    home,
    live: liveOf(home),
    costumes: [costume],
    sounds: [],
    ...extra
  };
}
export function mkStage(bds: string[], xml = '', sounds: string[] = []): Stage {
  const home: Home = { x: 0, y: 0, dir: 90, size: 100, show: false, costume: '' };
  return {
    id: 'stage',
    isStage: true,
    name: 'Panggung',
    xml,
    bds: bds.length ? bds : ['putih'],
    sounds,
    home,
    live: liveOf(home),
    costumes: []
  };
}
export const targets = (p: Project): Target[] => [p.stage as Target].concat(p.sprites);
