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

/* ---------- sprites and their graphic effects ---------- */
const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const fxCache = new Map<string, HTMLCanvasElement>();
/** The costume at size n×n with the shape effects (mosaic, pixelate, whirl, fisheye) in the usual order. */
function shaped(im: HTMLImageElement, n: number, mosaic: number, pix: number, whirl: number, fish: number) {
  const key = [im.src.length, im.src.slice(-40), n, mosaic, pix, whirl, fish].join('|');
  const hit = fxCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return cv;
  g.drawImage(im, 0, 0, n, n);
  const m = clampN(Math.round((Math.abs(mosaic) + 10) / 10), 1, Math.min(64, n));
  if (m > 1) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = Math.max(1, Math.round(n / m));
    tile.getContext('2d')?.drawImage(cv, 0, 0, tile.width, tile.height);
    g.clearRect(0, 0, n, n);
    const pat = g.createPattern(tile, 'repeat');
    if (pat) {
      g.fillStyle = pat;
      g.fillRect(0, 0, n, n);
    }
  }
  const b = (Math.abs(pix) / 10) * (n / 80);
  if (b >= 1.5) {
    const k = Math.max(1, Math.round(n / b));
    const small = document.createElement('canvas');
    small.width = small.height = k;
    const sg = small.getContext('2d');
    if (sg) {
      sg.imageSmoothingEnabled = false;
      sg.drawImage(cv, 0, 0, k, k);
      g.clearRect(0, 0, n, n);
      g.imageSmoothingEnabled = false;
      g.drawImage(small, 0, 0, n, n);
      g.imageSmoothingEnabled = true;
    }
  }
  if (whirl || fish) {
    const src = g.getImageData(0, 0, n, n),
      dst = g.createImageData(n, n);
    const a = (whirl * Math.PI) / 180,
      f = Math.max(0, (fish + 100) / 100);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let u = (x + 0.5) / n,
          v = (y + 0.5) / n;
        if (a) {
          const ox = u - 0.5,
            oy = v - 0.5,
            k = Math.max(1 - Math.hypot(ox, oy) / 0.5, 0),
            w = a * k * k,
            cs = Math.cos(w),
            sn = Math.sin(w);
          u = cs * ox + sn * oy + 0.5;
          v = -sn * ox + cs * oy + 0.5;
        }
        if (fish) {
          const vx = (u - 0.5) / 0.5,
            vy = (v - 0.5) / 0.5,
            len = Math.hypot(vx, vy);
          if (len > 0) {
            const r = Math.pow(Math.min(len, 1), f) * Math.max(1, len);
            u = 0.5 + ((r * vx) / len) * 0.5;
            v = 0.5 + ((r * vy) / len) * 0.5;
          }
        }
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        const si = (Math.floor(v * n) * n + Math.floor(u * n)) * 4,
          di = (y * n + x) * 4;
        dst.data[di] = src.data[si] ?? 0;
        dst.data[di + 1] = src.data[si + 1] ?? 0;
        dst.data[di + 2] = src.data[si + 2] ?? 0;
        dst.data[di + 3] = src.data[si + 3] ?? 0;
      }
    g.putImageData(dst, 0, 0);
  }
  if (fxCache.size > 48) fxCache.delete(fxCache.keys().next().value ?? '');
  fxCache.set(key, cv);
  return cv;
}
/** Draw one sprite with its effects. withGhost = false draws it solid (its shape, for the touching blocks). */
export function drawSprite(c: CanvasRenderingContext2D, sp: Target, withGhost: boolean): void {
  const L = sp.live;
  const im = img(L.costume);
  if (!im.complete || !im.naturalWidth) return;
  const sz = (80 * L.size) / 100;
  c.save();
  if (withGhost) c.globalAlpha = Math.max(0, 1 - L.ghost / 100);
  c.translate(240 + L.x, 180 - L.y);
  if (L.rot === 'all') c.rotate(((L.dir - 90) * Math.PI) / 180);
  else if (L.rot === 'lr' && ((L.dir % 360) + 360) % 360 > 180) c.scale(-1, 1);
  if (L.color || L.bright)
    c.filter = `hue-rotate(${(L.color % 200) * 1.8}deg) brightness(${Math.max(0, 100 + L.bright)}%)`;
  const n = Math.max(1, Math.ceil(sz));
  const src = L.mosaic || L.pix || L.whirl || L.fish ? shaped(im, n, L.mosaic, L.pix, L.whirl, L.fish) : im;
  c.drawImage(src, -sz / 2, -sz / 2, sz, sz);
  c.restore();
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
    c.globalAlpha = 1;
    drawSprite(c, sp, true);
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

/* ---------- the touching blocks look at the pixels, like students expect ---------- */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const senseA = offscreen(),
  senseB = offscreen();
const sa = readable(senseA),
  sb = readable(senseB);
/** the square a sprite can cover (whatever way it is turned), cut to the stage; null when it is off the stage */
function boxOf(sp: Target): Box | null {
  const L = sp.live,
    r = (80 * L.size) / 100 / Math.SQRT2 + 2;
  const x0 = Math.max(0, Math.floor(240 + L.x - r)),
    y0 = Math.max(0, Math.floor(180 - L.y - r)),
    x1 = Math.min(W, Math.ceil(240 + L.x + r)),
    y1 = Math.min(H, Math.ceil(180 - L.y + r));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
const overlap = (a: Box, b: Box): Box | null => {
  const x0 = Math.max(a.x, b.x),
    y0 = Math.max(a.y, b.y),
    x1 = Math.min(a.x + a.w, b.x + b.w),
    y1 = Math.min(a.y + a.h, b.y + b.h);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
};
/** the pixels of these sprites alone, inside the box */
function pixelsOf(g: CanvasRenderingContext2D, sps: Target[], b: Box, withGhost: boolean): Uint8ClampedArray {
  g.clearRect(b.x, b.y, b.w, b.h);
  g.save();
  g.beginPath();
  g.rect(b.x, b.y, b.w, b.h);
  g.clip();
  for (const sp of sps) drawSprite(g, sp, withGhost);
  g.restore();
  return g.getImageData(b.x, b.y, b.w, b.h).data;
}
/** what the stage shows inside the box without this sprite: backdrop, pen drawing and the other sprites */
function sceneWithout(sp: Target, b: Box): Uint8ClampedArray {
  sb.clearRect(b.x, b.y, b.w, b.h);
  sb.drawImage(bgCanvas, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h);
  sb.drawImage(penCanvas, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h);
  sb.save();
  sb.beginPath();
  sb.rect(b.x, b.y, b.w, b.h);
  sb.clip();
  for (const o of actors()) if (o !== sp && o.live.show) drawSprite(sb, o, true);
  sb.restore();
  return sb.getImageData(b.x, b.y, b.w, b.h).data;
}
/** "#rgb"/"#rrggbb" -> [r, g, b], or null */
export function rgbOf(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
/** Colours count as the same when they differ only a little: red and green in steps of 8, blue in steps of 16. */
const sameColour = (d: Uint8ClampedArray, i: number, c: [number, number, number]) =>
  ((d[i] ?? 0) & 0xf8) === (c[0] & 0xf8) &&
  ((d[i + 1] ?? 0) & 0xf8) === (c[1] & 0xf8) &&
  ((d[i + 2] ?? 0) & 0xf0) === (c[2] & 0xf0);
/** Does the sprite touch this colour (on the backdrop, the pen drawing or another sprite)? With `own`, only the
    parts of the sprite that have the colour `own` count ("color … is touching …?"). */
export function touchesColour(sp: Target, hex: string, own?: string): boolean {
  const want = rgbOf(hex),
    mine = own === undefined ? null : rgbOf(own);
  if (!want || (own !== undefined && !mine) || !sp.live.show) return false;
  const b = boxOf(sp);
  if (!b) return false;
  const me = pixelsOf(sa, [sp], b, false),
    scene = sceneWithout(sp, b);
  for (let i = 0; i < me.length; i += 4) {
    if ((me[i + 3] ?? 0) < 128) continue;
    if (mine && !sameColour(me, i, mine)) continue;
    if ((scene[i + 3] ?? 0) > 0 && sameColour(scene, i, want)) return true;
  }
  return false;
}
/** Is the sprite's picture (not just its square) at this stage point? */
export function covers(sp: Target, px: number, py: number): boolean {
  if (!sp.live.show) return false;
  const x = Math.floor(240 + px),
    y = Math.floor(180 - py),
    b = boxOf(sp);
  if (!b || x < b.x || y < b.y || x >= b.x + b.w || y >= b.y + b.h) return false;
  const d = pixelsOf(sa, [sp], { x, y, w: 1, h: 1 }, false);
  return (d[3] ?? 0) >= 128;
}
/** Does the sprite's picture reach the edge of the stage (or is it off the stage)? */
export function touchesEdge(sp: Target): boolean {
  const b = boxOf(sp);
  if (!b) return true;
  const d = pixelsOf(sa, [sp], b, false);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const ax = b.x + x,
        ay = b.y + y;
      if (ax > 0 && ay > 0 && ax < W - 1 && ay < H - 1) continue;
      if ((d[(y * b.w + x) * 4 + 3] ?? 0) >= 128) return true;
    }
  return false;
}
/** Do the pictures of two sprites overlap? */
export function touchesSprite(sp: Target, o: Target): boolean {
  if (!sp.live.show || !o.live.show) return false;
  const a = boxOf(sp),
    c = boxOf(o),
    b = a && c ? overlap(a, c) : null;
  if (!b) return false;
  const x = pixelsOf(sa, [sp], b, false),
    y = pixelsOf(sb, [o], b, false);
  for (let i = 3; i < x.length; i += 4) if ((x[i] ?? 0) >= 128 && (y[i] ?? 0) >= 128) return true;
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
    if (t && covers(t, px, py)) return t;
  }
  return null;
}
