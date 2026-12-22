/* Pixel helpers for the paint editor; pure, so they are easy to test. */

export type RGBA = readonly [number, number, number, number];

/** "#4c97ff" -> [76, 151, 255, 255]; anything else -> black */
export function hexToRgba(hex: string): RGBA {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return [0, 0, 0, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/** Paint bucket: fills the area of similar colour around (x, y) with `color`, in place.
 *  `tolerance` is how far (0-255, per channel) a pixel may differ from the clicked one and still be filled.
 *  Returns false when nothing changed (outside, or the area already has that colour). */
export function floodFill(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  color: RGBA,
  tolerance = 40
): boolean {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= w || y >= h || data.length < w * h * 4) return false;
  const at = (y * w + x) * 4;
  const start = [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0, data[at + 3] ?? 0];
  if (start.every((v, i) => Math.abs(v - (color[i] ?? 0)) <= 2)) return false;
  const like = (p: number) => {
    /* fully clear pixels match each other whatever their (invisible) colour */
    if ((start[3] ?? 0) === 0 && data[p + 3] === 0) return true;
    for (let i = 0; i < 4; i++) if (Math.abs((data[p + i] ?? 0) - (start[i] ?? 0)) > tolerance) return false;
    return true;
  };
  const seen = new Uint8Array(w * h);
  const stack = [x, y];
  while (stack.length) {
    const cy = stack.pop() ?? 0,
      cx0 = stack.pop() ?? 0;
    let cx = cx0;
    /* run left, then fill the whole row segment and queue the rows above and below */
    while (cx > 0 && !seen[cy * w + cx - 1] && like((cy * w + cx - 1) * 4)) cx--;
    let up = false,
      down = false;
    for (; cx < w; cx++) {
      const i = cy * w + cx;
      if (seen[i] || !like(i * 4)) break;
      seen[i] = 1;
      data.set(color, i * 4);
      if (cy > 0) {
        const a = i - w,
          ok = !seen[a] && like(a * 4);
        if (ok && !up) stack.push(cx, cy - 1);
        up = ok;
      }
      if (cy < h - 1) {
        const b = i + w,
          ok = !seen[b] && like(b * 4);
        if (ok && !down) stack.push(cx, cy + 1);
        down = ok;
      }
    }
  }
  return true;
}

/* ---------- select tool: a lifted part of the picture that can be moved, resized and turned ---------- */

/** a lifted part: centre (x, y) in picture coordinates, natural size w x h, scale sx/sy and turn rot (radians) */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  sx: number;
  sy: number;
  rot: number;
}
export type Grip = 'move' | 'rot' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const SCALE_GRIPS: readonly Grip[] = ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w'];

const turn = (x: number, y: number, a: number): [number, number] => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
};
/** half width and half height as drawn */
export const halfSize = (b: Box): [number, number] => [(b.w * b.sx) / 2, (b.h * b.sy) / 2];
/** picture point -> the box's own frame (origin at its centre, not turned) */
export const toLocal = (b: Box, px: number, py: number): [number, number] => turn(px - b.x, py - b.y, -b.rot);
export function toWorld(b: Box, lx: number, ly: number): [number, number] {
  const [x, y] = turn(lx, ly, b.rot);
  return [b.x + x, b.y + y];
}
const signs = (g: Grip): [number, number] => [
  g.includes('e') ? 1 : g.includes('w') ? -1 : 0,
  g.includes('s') ? 1 : g.includes('n') ? -1 : 0
];
/** where each handle sits on the picture; the turn handle hangs `gap` below the box */
export function gripPoints(b: Box, gap: number): Record<Exclude<Grip, 'move'>, [number, number]> {
  const [hw, hh] = halfSize(b);
  const out = {} as Record<Exclude<Grip, 'move'>, [number, number]>;
  for (const g of SCALE_GRIPS) {
    const [gx, gy] = signs(g);
    out[g as Exclude<Grip, 'move'>] = toWorld(b, gx * hw, gy * hh);
  }
  out.rot = toWorld(b, 0, hh + gap);
  return out;
}
export const inside = (b: Box, px: number, py: number): boolean => {
  const [lx, ly] = toLocal(b, px, py),
    [hw, hh] = halfSize(b);
  return Math.abs(lx) <= hw && Math.abs(ly) <= hh;
};

/** drag a scale handle of `b0` to (px, py): the opposite corner or side stays put.
 *  Corner handles keep the shape; side handles stretch one way. Never smaller than `min` pixels. */
export function scaleBox(b0: Box, g: Grip, px: number, py: number, min = 4): Box {
  const [gx, gy] = signs(g);
  if (!gx && !gy) return b0;
  const [hw, hh] = halfSize(b0);
  const anchor = toWorld(b0, -gx * hw, -gy * hh);
  const [vx, vy] = turn(px - anchor[0], py - anchor[1], -b0.rot);
  let fx = 1,
    fy = 1;
  if (gx && gy) {
    const dx = gx * 2 * hw,
      dy = gy * 2 * hh;
    fx = fy = Math.max((vx * dx + vy * dy) / (dx * dx + dy * dy), min / Math.max(2 * hw, 2 * hh));
  } else if (gx) fx = Math.max(vx / (gx * 2 * hw), min / (2 * hw));
  else fy = Math.max(vy / (gy * 2 * hh), min / (2 * hh));
  const nhw = hw * fx,
    nhh = hh * fy;
  const [cx, cy] = turn(gx * nhw, gy * nhh, b0.rot);
  return { ...b0, sx: b0.sx * fx, sy: b0.sy * fy, x: anchor[0] + cx, y: anchor[1] + cy };
}

/** turn `b0` by how far the pointer went round its centre since it was at angle `a0`;
 *  close to a multiple of 15 degrees, it snaps there */
export function rotateBox(b0: Box, a0: number, px: number, py: number): Box {
  let rot = b0.rot + Math.atan2(py - b0.y, px - b0.x) - a0;
  const step = Math.PI / 12,
    near = Math.round(rot / step) * step;
  if (Math.abs(rot - near) < Math.PI / 60) rot = near;
  return { ...b0, rot };
}

/** smallest rectangle [x, y, w, h] around the pixels that can be seen, or null when none can */
export function alphaBounds(data: Uint8ClampedArray, w: number, h: number): [number, number, number, number] | null {
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if ((data[(y * w + x) * 4 + 3] ?? 0) > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
