/* Built-in stage backdrops, drawn with canvas (480x360) */
import { t } from '../i18n';
import { custom, img, onImageLoad } from './sprites';
import { LIB_BACKDROPS } from './library';
type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
export interface Backdrop {
  id: string;
  name: string;
  genre: string;
  draw(c: Ctx): void;
  /** a picture file (Kenney's CC0 packs in public/library) instead of a drawing */
  src?: string;
}

const R = (c: Ctx, col: string, x: number, y: number, w: number, h: number) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const C = (c: Ctx, col: string, x: number, y: number, r: number) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const GR = (c: Ctx, y0: number, y1: number, a: string, b: string) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, y0, 480, y1 - y0); };
const P = (c: Ctx, col: string, pts: Pt[]) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); };
const RNG = (seed: number) => { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };
const cloud = (c: Ctx, x: number, y: number, s: number) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 22 * s, 0, 7); c.arc(x + 24 * s, y + 6 * s, 18 * s, 0, 7); c.arc(x - 24 * s, y + 8 * s, 16 * s, 0, 7); c.fill(); };
const stars = (c: Ctx, n: number, seed: number, h: number) => { const r = RNG(seed); c.fillStyle = '#fff'; for (let i = 0; i < n; i++) { c.globalAlpha = .4 + r() * .6; c.beginPath(); c.arc(r() * 480, r() * h, r() * 1.5 + .3, 0, 7); c.fill(); } c.globalAlpha = 1; };
const tree = (c: Ctx, x: number, y: number, s: number, col: string) => { P(c, '#6B4423', [[x - 3 * s, y], [x + 3 * s, y], [x + 3 * s, y - 16 * s], [x - 3 * s, y - 16 * s]]); P(c, col, [[x - 16 * s, y - 12 * s], [x + 16 * s, y - 12 * s], [x, y - 44 * s]]); P(c, col, [[x - 12 * s, y - 28 * s], [x + 12 * s, y - 28 * s], [x, y - 58 * s]]); };
const trees = (c: Ctx, list: [number, number, number, string][]) => list.forEach((t) => tree(c, t[0], t[1], t[2], t[3]));
const grid = (c: Ctx) => { c.strokeStyle = '#EFE6D3'; c.lineWidth = 1; for (let i = 0; i <= 480; i += 40) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 360); c.stroke(); } for (let j = 0; j <= 360; j += 40) { c.beginPath(); c.moveTo(0, j); c.lineTo(480, j); c.stroke(); } c.strokeStyle = '#DCCFB4'; c.beginPath(); c.moveTo(240, 0); c.lineTo(240, 360); c.moveTo(0, 180); c.lineTo(480, 180); c.stroke(); };
const B: Backdrop[] = [];
const bd = (genre: string, id: string, name: string, draw: (c: Ctx) => void): void => {
  B.push({ id, name, genre, draw });
};

bd('Plain', 'putih', 'Grid paper', c => { R(c, '#FFFDF8', 0, 0, 480, 360); grid(c); });
bd('Plain', 'krem', 'Plain cream', c => { R(c, '#FFF3E2', 0, 0, 480, 360); });
bd('Plain', 'biru', 'Soft blue', c => { GR(c, 0, 360, '#4C97FF', '#A9D3FF'); });
bd('Plain', 'papan', 'Chalkboard', c => { R(c, '#8A5A34', 0, 0, 480, 360); R(c, '#2F5D50', 14, 14, 452, 332); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(40, 120); c.lineTo(200, 120); c.moveTo(40, 160); c.lineTo(150, 160); c.stroke(); R(c, '#E9E2D0', 40, 330, 60, 10); });
bd('Nature', 'langit', 'Day sky', c => { GR(c, 0, 360, '#8FD3FF', '#EAF7FF'); cloud(c, 90, 70, 1); cloud(c, 300, 50, 1.3); cloud(c, 400, 110, .8); R(c, '#7BC74D', 0, 300, 480, 60); R(c, '#5FAE35', 0, 300, 480, 8); });
bd('Nature', 'padang', 'Meadow', c => { R(c, '#BFE6A0', 0, 0, 480, 360); c.fillStyle = '#A5D883'; for (let i = 0; i < 14; i++) c.fillRect((i * 83) % 480, (i * 57) % 360, 26, 6); R(c, '#8FCB68', 0, 0, 480, 16); });
bd('Nature', 'pantai', 'Beach', c => { GR(c, 0, 150, '#7FD4FF', '#D6F1FF'); C(c, '#FFD84D', 400, 70, 34); R(c, '#3FA9F5', 0, 150, 480, 80); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(i * 64, 175 + (i % 2) * 14); c.quadraticCurveTo(i * 64 + 16, 165, i * 64 + 32, 175 + (i % 2) * 14); c.stroke(); } R(c, '#F4DDA0', 0, 225, 480, 135); });
bd('Nature', 'gunung', 'Mountains', c => { GR(c, 0, 360, '#A8DCFF', '#F2FAFF'); cloud(c, 380, 60, .8); P(c, '#7C8DB5', [[0, 300], [130, 110], [260, 300]]); P(c, '#98A8CC', [[160, 300], [320, 80], [480, 300]]); P(c, '#fff', [[110, 140], [130, 110], [150, 140], [138, 134], [128, 144], [120, 134]]); P(c, '#fff', [[290, 118], [320, 80], [350, 118], [334, 110], [318, 124], [304, 110]]); R(c, '#5FAE35', 0, 296, 480, 64); });
bd('Nature', 'hutan', 'Forest', c => { GR(c, 0, 360, '#CFEFD0', '#7FC48A'); trees(c, [[40, 330, 1.4, '#2E8B57'], [130, 340, 1.8, '#1F7A4B'], [240, 335, 1.5, '#2E8B57'], [340, 345, 2, '#1F7A4B'], [440, 330, 1.4, '#2E8B57']]); R(c, '#3E8E4D', 0, 330, 480, 30); });
bd('Nature', 'salju', 'Snow', c => { GR(c, 0, 360, '#B7D8F5', '#EAF4FF'); const r = RNG(5); c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(r() * 480, r() * 300, 1.5 + r() * 2, 0, 7); c.fill(); } c.beginPath(); c.ellipse(120, 340, 220, 60, 0, 0, 7); c.ellipse(400, 350, 200, 50, 0, 0, 7); c.fill(); tree(c, 60, 300, 1.2, '#3E8E6A'); tree(c, 430, 310, 1.4, '#3E8E6A'); });
bd('Nature', 'gurun', 'Desert', c => { GR(c, 0, 360, '#FFD9A0', '#FFF1D6'); C(c, '#FFB347', 90, 90, 36); c.fillStyle = '#F2C27A'; c.beginPath(); c.ellipse(120, 360, 260, 90, 0, 0, 7); c.fill(); c.fillStyle = '#E8B066'; c.beginPath(); c.ellipse(400, 370, 240, 80, 0, 0, 7); c.fill(); R(c, '#4C9F58', 350, 230, 14, 70); R(c, '#4C9F58', 332, 250, 12, 30); R(c, '#4C9F58', 332, 270, 30, 10); R(c, '#4C9F58', 366, 246, 12, 26); });
bd('Time', 'malam', 'Starry night', c => { GR(c, 0, 360, '#0E1430', '#26355E'); stars(c, 70, 7, 300); C(c, '#FFE9A8', 400, 70, 28); C(c, '#18224A', 412, 62, 26); R(c, '#0B1026', 0, 320, 480, 40); });
bd('Time', 'senja', 'Sunset', c => { GR(c, 0, 360, '#4B3F8F', '#FF9E5E'); C(c, '#FFD27A', 240, 250, 60); R(c, '#2B2250', 0, 270, 480, 90); P(c, '#2B2250', [[0, 270], [60, 230], [120, 270]]); P(c, '#2B2250', [[300, 270], [380, 210], [460, 270]]); stars(c, 30, 11, 140); });
bd('Space', 'angkasa', 'Space', c => { R(c, '#090B1A', 0, 0, 480, 360); stars(c, 90, 3, 360); C(c, '#FF6B3D', 90, 270, 46); C(c, '#E5532A', 75, 258, 12); C(c, '#E5532A', 105, 290, 9); C(c, '#3CCDB3', 400, 80, 24); c.strokeStyle = '#FFC857'; c.lineWidth = 4; c.beginPath(); c.ellipse(400, 80, 40, 10, -.4, 0, 7); c.stroke(); });
bd('Space', 'bulanperm', 'Moon surface', c => { R(c, '#0A0D1E', 0, 0, 480, 360); stars(c, 70, 9, 240); C(c, '#4C97FF', 360, 90, 40); C(c, '#4CCB6A', 350, 80, 14); C(c, '#4CCB6A', 376, 104, 10); c.fillStyle = '#B8BCC8'; c.beginPath(); c.ellipse(240, 400, 360, 130, 0, 0, 7); c.fill(); C(c, '#9AA0B0', 140, 290, 22); C(c, '#9AA0B0', 330, 300, 16); C(c, '#9AA0B0', 250, 280, 10); });
bd('Places', 'kota', 'City', c => { GR(c, 0, 360, '#8FD3FF', '#FFE8CC'); const r = RNG(3); for (let i = 0; i < 9; i++) { const w = 40 + r() * 30, h = 90 + r() * 140, x = i * 55; R(c, i % 2 ? '#5B6B9A' : '#46557F', x, 330 - h, w, h); c.fillStyle = '#FFE08A'; for (let y = 340 - h; y < 320; y += 22) for (let xx = x + 8; xx < x + w - 8; xx += 14) c.fillRect(xx, y, 6, 9); } R(c, '#3A4260', 0, 330, 480, 30); });
bd('Places', 'kamar', 'Bedroom', c => { R(c, '#FFE3C2', 0, 0, 480, 250); R(c, '#C98A55', 0, 250, 480, 110); R(c, '#fff', 300, 50, 110, 100); R(c, '#8FD3FF', 308, 58, 94, 84); c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(355, 58); c.lineTo(355, 142); c.moveTo(308, 100); c.lineTo(402, 100); c.stroke(); R(c, '#FF6B3D', 40, 200, 150, 50); R(c, '#FF9E7A', 40, 180, 150, 26); });
bd('Places', 'kelas', 'Classroom', c => { R(c, '#E8F1DD', 0, 0, 480, 270); R(c, '#C9A06A', 0, 270, 480, 90); R(c, '#2F5D50', 90, 40, 300, 130); c.strokeStyle = '#8A5A34'; c.lineWidth = 8; c.strokeRect(90, 40, 300, 130); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(120, 80); c.lineTo(260, 80); c.moveTo(120, 110); c.lineTo(220, 110); c.stroke(); });
bd('Places', 'laut', 'Under the sea', c => { GR(c, 0, 360, '#3FA9F5', '#0B4F8A'); const r = RNG(2); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(r() * 480, r() * 340, 3 + r() * 7, 0, 7); c.stroke(); } c.strokeStyle = '#2FBF71'; c.lineWidth = 7; c.lineCap = 'round'; ([[60, 360], [110, 360], [380, 360], [430, 360]] as Pt[]).forEach(p => { c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[0] + 14, p[1] - 40, p[0], p[1] - 80); c.stroke(); }); R(c, '#F4DDA0', 0, 335, 480, 25); });
bd('Places', 'jalan', 'Road', c => { GR(c, 0, 220, '#8FD3FF', '#E6F6FF'); cloud(c, 120, 60, 1); cloud(c, 350, 90, .9); R(c, '#7BC74D', 0, 190, 480, 40); R(c, '#4A5068', 0, 230, 480, 130); c.fillStyle = '#FFE08A'; for (let i = 0; i < 6; i++) c.fillRect(i * 90 + 20, 292, 50, 8); });
bd('Sports', 'lapbola', 'Soccer field', c => { for (let i = 0; i < 8; i++) R(c, i % 2 ? '#4CAF50' : '#58BD5B', i * 60, 0, 60, 360); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 4; c.strokeRect(20, 20, 440, 320); c.beginPath(); c.moveTo(240, 20); c.lineTo(240, 340); c.stroke(); c.beginPath(); c.arc(240, 180, 46, 0, 7); c.stroke(); c.strokeRect(20, 110, 70, 140); c.strokeRect(390, 110, 70, 140); });
bd('Sports', 'lapbasket', 'Basketball court', c => { R(c, '#D9A066', 0, 0, 480, 360); c.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 12; i++) c.fillRect(i * 40, 0, 20, 360); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(20, 20, 440, 320); c.beginPath(); c.moveTo(240, 20); c.lineTo(240, 340); c.stroke(); c.beginPath(); c.arc(240, 180, 40, 0, 7); c.stroke(); c.strokeRect(20, 120, 90, 120); c.strokeRect(370, 120, 90, 120); });

export const GENRES_BD = ['All', 'Plain', 'Nature', 'Time', 'Space', 'Places', 'Sports'];
/* picture backdrops: drawn once loaded (the stage redraws when a picture arrives) */
const PICS = new Map<string, HTMLImageElement>();
function pic(src: string): HTMLImageElement {
  let im = PICS.get(src);
  if (!im) {
    im = new Image();
    im.onload = () => onImageLoad();
    im.src = src;
    PICS.set(src, im);
  }
  return im;
}
const picReady = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;
const LIB_URL = (import.meta.env.BASE_URL || '/') + 'library/backdrops/';
for (const l of LIB_BACKDROPS) {
  const src = LIB_URL + l.id + '.png';
  B.push({
    ...l,
    src,
    draw: (c) => {
      const im = pic(src);
      if (picReady(im)) c.drawImage(im, 0, 0, 480, 360);
      else R(c, '#CFEFFF', 0, 0, 480, 360);
    }
  });
}
export const BACKDROPS: readonly Backdrop[] = B;
export const BD_BY_ID: Readonly<Record<string, Backdrop>> = Object.fromEntries(B.map((b) => [b.id, b]));
export const isBackdrop = (id: string): boolean => Object.hasOwn(BD_BY_ID, id);
export const DEFAULT_BD = 'putih';
/** backdrops the user painted or uploaded live in `custom` (PNG, drawn stretched to the stage's 480x360) */
export const isCustomBd = (id: string): boolean => !isBackdrop(id) && Object.hasOwn(custom, id);
const customBd = (id: string): Backdrop => ({
  id,
  name: custom[id]?.name ?? id,
  genre: '',
  draw: (c) => {
    R(c, '#FFFFFF', 0, 0, 480, 360);
    const im = img(id);
    if (im.complete && im.naturalWidth) c.drawImage(im, 0, 0, 480, 360);
  }
});
/** an unknown id (e.g. from an imported project) falls back to the default backdrop instead of crashing */
export const backdrop = (id: string): Backdrop =>
  BD_BY_ID[id] ?? (isCustomBd(id) ? customBd(id) : (BD_BY_ID[DEFAULT_BD] as Backdrop));
/** changes whenever the picture to draw changes (a custom picture was repainted or has just loaded) */
export function bdKey(id: string): string {
  const src = BD_BY_ID[id]?.src;
  if (src) return `${id}:${picReady(pic(src)) ? 1 : 0}`;
  if (!isCustomBd(id)) return backdrop(id).id;
  const uri = custom[id]?.uri ?? '',
    im = img(id);
  return `${id}:${uri.length}:${uri.slice(-24)}:${im.complete && im.naturalWidth ? 1 : 0}`;
}
export const bdName = (id: string): string => (isCustomBd(id) ? (custom[id]?.name ?? id) : t(BD_BY_ID[id]?.name ?? id));

const thumbs = new Map<string, string>();
/** a picture of a backdrop: 120x90 for tiles, or full stage size (480x360) */
export function bdThumb(id: string, full = false): string {
  if (isCustomBd(id)) return custom[id]?.uri ?? '';
  const b = backdrop(id);
  if (b.src) return b.src;
  const key = b.id + (full ? ':full' : '');
  const hit = thumbs.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = 480;
  cv.height = 360;
  const c = cv.getContext('2d');
  if (c) b.draw(c);
  const t = document.createElement('canvas');
  t.width = full ? 480 : 120;
  t.height = full ? 360 : 90;
  t.getContext('2d')?.drawImage(cv, 0, 0, t.width, t.height);
  const uri = t.toDataURL('image/png');
  thumbs.set(key, uri);
  return uri;
}
