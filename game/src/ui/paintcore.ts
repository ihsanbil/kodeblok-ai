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
