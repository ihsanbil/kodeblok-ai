/* Draws the stage (480x360): backdrop, pen trails, sprites, speech bubbles, score HUD and the robot's LED face. */
import { t } from '../i18n';
import { backdrop, bdKey } from '../assets/backdrops';
import { img } from '../assets/sprites';
import type { Target } from './model';
import { actors, project, rt, type Face } from './state';

export const W = 480,
  H = 360;
const FACES: Record<Face, string[]> = {
  smile: ['00000000', '01100110', '01100110', '00000000', '10000001', '01000010', '00111100', '00000000'],
  sad: ['00000000', '01100110', '01100110', '00000000', '00111100', '01000010', '10000001', '00000000'],
  wow: ['00000000', '01100110', '01100110', '00000000', '00011000', '00100100', '00100100', '00011000'],
  heart: ['01100110', '11111111', '11111111', '11111111', '01111110', '00111100', '00011000', '00000000'],
  wink: ['00000000', '00000110', '01100110', '00000000', '10000001', '01000010', '00111100', '00000000'],
  off: ['00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000']
};
export const isFace = (f: string): f is Face => f in FACES;

const ctx2d = (c: HTMLCanvasElement): CanvasRenderingContext2D => {
  const x = c.getContext('2d');
  if (!x) throw new Error('Canvas is not supported');
  return x;
};
const offscreen = () => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return c;
};
/* the backdrop and pen layers are read back by "touching color?", so they live in memory, not on the GPU */
const readable = (c: HTMLCanvasElement): CanvasRenderingContext2D => {
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) throw new Error('Canvas is not supported');
  return x;
};
const penCanvas = offscreen();
/** pen canvas: lines, stamps, shapes and text drawn by scripts */
export const pen = readable(penCanvas);
const bgCanvas = offscreen();
readable(bgCanvas);
let bgKey = '';
let cx: CanvasRenderingContext2D | null = null;
let mx: CanvasRenderingContext2D | null = null;

export function initStage(stage: HTMLCanvasElement, matrix: HTMLCanvasElement): void {
  cx = ctx2d(stage);
  mx = ctx2d(matrix);
}

/* dirty(): a sprite changed visually -> scripts wait for the next frame (so animation is visible).
   redraw(): just redraw (score HUD); scripts don't need to slow down. */
let raf = 0;
export let yieldReq = false;
export const redraw = (): void => {
  if (!raf) raf = requestAnimationFrame(render);
};
export const dirty = (): void => {
  yieldReq = true;
  redraw();
};
/** the backdrop needs redrawing (e.g. theme change) */
export const invalidateBackdrop = (): void => {
  bgKey = '';
};
export const clearPen = (): void => pen.clearRect(0, 0, W, H);

function drawFace(m: CanvasRenderingContext2D) {
  m.fillStyle = '#111827';
  m.fillRect(0, 0, 96, 96);
  const rows = FACES[rt.face];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      m.beginPath();
      m.arc(6.5 + c * 11.8, 6.5 + r * 11.8, 4.3, 0, 7);
      m.fillStyle = rows[r]?.[c] === '1' ? '#4DE1FF' : '#232C45';
      m.fill();
    }
}
function bubble(c: CanvasRenderingContext2D, t: string, x: number, y: number, r: number, think: boolean) {
  c.font = '700 14px "DM Sans",system-ui,sans-serif';
  const w = Math.min(280, c.measureText(t).width) + 22,
    h = 30;
  const bx = Math.max(4, Math.min(476 - w, x - w / 2)),
    by = Math.max(4, y - r - h - 14);
  c.fillStyle = '#fff';
  c.strokeStyle = '#1B2540';
  c.lineWidth = 2.5;
  c.setLineDash(think ? [6, 4] : []);
  c.beginPath();
  c.roundRect(bx, by, w, h, 13);
  c.fill();
  c.stroke();
  c.setLineDash([]);
  if (think) {
    for (const [px, py, pr] of [
      [x - 4, by + h + 7, 5],
      [x - 10, by + h + 17, 3]
    ] as const) {
      c.beginPath();
      c.arc(px, py, pr, 0, 7);
      c.fill();
      c.stroke();
    }
  } else {
    c.beginPath();
    c.moveTo(x - 7, by + h - 1);
    c.lineTo(x - 2, by + h + 11);
    c.lineTo(x + 8, by + h - 1);
    c.fill();
    c.stroke();
    c.fillStyle = '#fff';
    c.fillRect(x - 6, by + h - 3, 13, 4);
  }
  c.fillStyle = '#1B2540';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillText(t, bx + 11, by + h / 2 + 1, w - 18);
}

function render() {
  raf = 0;
  yieldReq = false;
  const c = cx;
  if (!c || !rt.proj) return;
  const p = project();
  const key = bdKey(p.backdrop);
  if (bgKey !== key) {
    const bd = backdrop(p.backdrop);
    const b = ctx2d(bgCanvas);
    b.clearRect(0, 0, W, H);
    bd.draw(b);
    bgKey = key;
  }
  c.drawImage(bgCanvas, 0, 0);
  c.drawImage(penCanvas, 0, 0);
  const bubbles: [string, number, number, number, boolean][] = [];
  for (const sp of actors()) {
    const L = sp.live;
    if (!L.show) continue;
    const im = img(L.costume);
    if (!im.complete || !im.naturalWidth) continue;
    const sz = (80 * L.size) / 100,
      X = 240 + L.x,
      Y = 180 - L.y;
    c.globalAlpha = Math.max(0, 1 - L.ghost / 100);
    c.fillStyle = 'rgba(20,30,60,.14)';
    c.beginPath();
    c.ellipse(X, Y + sz * 0.46, sz * 0.32, sz * 0.07, 0, 0, 7);
    c.fill();
    c.save();
    c.translate(X, Y);
    if (L.rot === 'all') c.rotate(((L.dir - 90) * Math.PI) / 180);
    else if (L.rot === 'lr' && ((L.dir % 360) + 360) % 360 > 180) c.scale(-1, 1);
    if (L.color || L.bright)
      c.filter = `hue-rotate(${(L.color % 200) * 1.8}deg) brightness(${Math.max(0, 100 + L.bright)}%)`;
    c.drawImage(im, -sz / 2, -sz / 2, sz, sz);
    c.restore();
    c.globalAlpha = 1;
    if (sp === rt.selected && !rt.armed) {
      c.save();
      c.strokeStyle = '#FF6B3D';
      c.lineWidth = 2;
      c.setLineDash([5, 4]);
      c.beginPath();
      c.arc(X, Y, sz / 2 + 4, 0, 7);
      c.stroke();
      c.restore();
    }
    if (L.say) bubbles.push([String(L.say), X, Y, sz / 2, L.think]);
  }
  for (const b of bubbles) bubble(c, ...b);
  if (rt.hud) {
    c.font = '800 16px "DM Sans",system-ui,sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = 'rgba(27,37,64,.85)';
    c.beginPath();
    c.roundRect(10, 10, 96, 30, 15);
    c.fill();
    c.fillStyle = '#FFC857';
    c.fillText('★ ' + rt.score, 22, 26);
    if (rt.lives > 0) {
      const t = '♥'.repeat(Math.min(10, rt.lives));
      const w = c.measureText(t).width + 22;
      c.fillStyle = 'rgba(27,37,64,.85)';
      c.beginPath();
      c.roundRect(470 - w, 10, w, 30, 15);
      c.fill();
      c.fillStyle = '#FF5C7A';
      c.fillText(t, 481 - w, 26);
    }
  }
  drawMonitors(c);
  if (mx) drawFace(mx);
}

/** variable/list monitors on the stage (top left, below the HUD) */
function drawMonitors(c: CanvasRenderingContext2D) {
  let y = rt.hud ? 48 : 8;
  c.font = '700 12px "DM Sans",system-ui,sans-serif';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  for (const m of rt.monitors) {
    if (y > H - 20) break;
    const label = m.name;
    if (m.kind === 'var') {
      const v = String(rt.vars[m.name] ?? 0).slice(0, 24);
      const lw = c.measureText(label).width,
        vw = Math.max(24, c.measureText(v).width + 12);
      const w = lw + vw + 22;
      c.fillStyle = 'rgba(255,255,255,.92)';
      c.strokeStyle = 'rgba(27,37,64,.25)';
      c.beginPath();
      c.roundRect(8, y, w, 24, 6);
      c.fill();
      c.stroke();
      c.fillStyle = '#1B2540';
      c.fillText(label, 15, y + 12);
      c.fillStyle = '#FF8C1A'; /* Variables colour (COLORS.vr), with dark text like the blocks */
      c.beginPath();
      c.roundRect(15 + lw + 6, y + 3, vw, 18, 9);
      c.fill();
      c.fillStyle = '#1B2540';
      c.textAlign = 'center';
      c.fillText(v, 15 + lw + 6 + vw / 2, y + 12.5);
      c.textAlign = 'left';
      y += 30;
    } else {
      const items = rt.lists[m.name] ?? [];
      const shown = items.slice(0, 8),
        h = 24 + Math.max(1, shown.length) * 18 + 18;
      c.fillStyle = 'rgba(255,255,255,.94)';
      c.strokeStyle = 'rgba(27,37,64,.25)';
      c.beginPath();
      c.roundRect(8, y, 130, h, 6);
      c.fill();
      c.stroke();
      c.fillStyle = '#1B2540';
      c.fillText(label, 15, y + 12);
      shown.forEach((it, i) => {
        const ry = y + 24 + i * 18;
        c.fillStyle = '#FF661A';
        c.beginPath();
        c.roundRect(28, ry, 104, 16, 4);
        c.fill();
        c.fillStyle = '#6E675A';
        c.fillText(String(i + 1), 13, ry + 8);
        c.fillStyle = '#fff';
        c.fillText(String(it).slice(0, 14), 32, ry + 8.5);
      });
      if (!items.length) {
        c.fillStyle = '#6E675A';
        c.fillText(t('(empty)'), 15, y + 33);
      }
      c.fillStyle = '#6E675A';
      c.fillText(t('length {n}', { n: items.length }), 15, y + h - 9);
      y += h + 6;
    }
  }
}

/** "#rgb"/"#rrggbb" -> [r, g, b], or null */
export function rgbOf(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
/** Is the colour on the backdrop or the pen drawing anywhere inside the circle (x, y, r) in stage coordinates?
    Sprites are left out, so a sprite never "touches" its own colour. Small differences (shading) still count. */
export function colourUnder(x: number, y: number, r: number, hex: string): boolean {
  const want = rgbOf(hex);
  if (!want) return false;
  const left = Math.max(0, Math.floor(x + 240 - r)),
    top = Math.max(0, Math.floor(180 - y - r)),
    right = Math.min(W, Math.ceil(x + 240 + r)),
    bottom = Math.min(H, Math.ceil(180 - y + r));
  const w = right - left,
    h = bottom - top;
  if (w <= 0 || h <= 0) return false;
  const bg = ctx2d(bgCanvas).getImageData(left, top, w, h).data,
    pn = pen.getImageData(left, top, w, h).data;
  const near = (d: Uint8ClampedArray, i: number) =>
    Math.abs((d[i] ?? 0) - want[0]) <= 24 &&
    Math.abs((d[i + 1] ?? 0) - want[1]) <= 24 &&
    Math.abs((d[i + 2] ?? 0) - want[2]) <= 24;
  for (let py = 0; py < h; py += 2)
    for (let px = 0; px < w; px += 2) {
      const dx = left + px - (x + 240),
        dy = top + py - (180 - y);
      if (dx * dx + dy * dy > r * r) continue;
      const i = (py * w + px) * 4;
      if ((pn[i + 3] ?? 0) > 128 ? near(pn, i) : near(bg, i)) return true;
    }
  return false;
}

/** pointer position -> stage coordinates (centre = 0,0; y points up) */
export function stagePoint(canvas: HTMLCanvasElement, e: { clientX: number; clientY: number }): [number, number] {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) * W) / r.width - 240, 180 - ((e.clientY - r.top) * H) / r.height];
}
/** the top sprite at point (px, py), or null */
export function hit(px: number, py: number): Target | null {
  const s = actors();
  for (let i = s.length - 1; i >= 0; i--) {
    const t = s[i];
    if (t && t.live.show && Math.hypot(t.live.x - px, t.live.y - py) <= (40 * t.live.size) / 100) return t;
  }
  return null;
}
