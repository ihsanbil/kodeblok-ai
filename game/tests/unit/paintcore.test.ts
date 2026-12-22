import { describe, expect, it } from 'vitest';
import {
  alphaBounds,
  floodFill,
  gripPoints,
  hexToRgba,
  inside,
  rotateBox,
  scaleBox,
  toLocal,
  toWorld,
  type Box
} from '../../src/ui/paintcore';

/* a w x h image, every pixel clear */
const blank = (w: number, h: number) => new Uint8ClampedArray(w * h * 4);
const px = (d: Uint8ClampedArray, w: number, x: number, y: number) => [
  ...d.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)
];

describe('paint bucket', () => {
  it('reads colours from the colour picker', () => {
    expect(hexToRgba('#4C97FF')).toEqual([76, 151, 255, 255]);
    expect(hexToRgba('red')).toEqual([0, 0, 0, 255]);
  });

  it('fills the inside of a closed outline and stops at the outline', () => {
    const w = 10,
      h = 10,
      d = blank(w, h);
    /* a black square outline from (2,2) to (7,7) */
    for (let i = 2; i <= 7; i++)
      for (const [x, y] of [
        [i, 2],
        [i, 7],
        [2, i],
        [7, i]
      ] as const)
        d.set([0, 0, 0, 255], (y * w + x) * 4);
    expect(floodFill(d, w, h, 4, 4, [255, 0, 0, 255])).toBe(true);
    expect(px(d, w, 4, 4)).toEqual([255, 0, 0, 255]);
    expect(px(d, w, 6, 6)).toEqual([255, 0, 0, 255]);
    expect(px(d, w, 2, 4)).toEqual([0, 0, 0, 255]); /* the outline stays */
    expect(px(d, w, 0, 0)).toEqual([0, 0, 0, 0]); /* the outside stays clear */
  });

  it('does nothing outside the picture or on the same colour', () => {
    const d = blank(4, 4);
    expect(floodFill(d, 4, 4, -1, 0, [1, 2, 3, 255])).toBe(false);
    expect(floodFill(d, 4, 4, 0, 0, [9, 9, 9, 255])).toBe(true);
    expect(floodFill(d, 4, 4, 0, 0, [9, 9, 9, 255])).toBe(false);
    expect(px(d, 4, 3, 3)).toEqual([9, 9, 9, 255]);
  });
});

describe('select tool geometry', () => {
  const box = (): Box => ({ x: 50, y: 50, w: 20, h: 10, sx: 1, sy: 1, rot: 0 });
  const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9);

  it('finds the drawn part of a picture', () => {
    const d = blank(10, 8);
    expect(alphaBounds(d, 10, 8)).toBeNull();
    d[(2 * 10 + 3) * 4 + 3] = 255;
    d[(5 * 10 + 7) * 4 + 3] = 10;
    expect(alphaBounds(d, 10, 8)).toEqual([3, 2, 5, 4]);
  });

  it('knows what is inside a turned box', () => {
    const b = box();
    expect(inside(b, 59, 54)).toBe(true);
    expect(inside(b, 50, 58)).toBe(false);
    b.rot = Math.PI / 2; /* now 10 wide and 20 tall */
    expect(inside(b, 50, 58)).toBe(true);
    expect(inside(b, 59, 50)).toBe(false);
    const [x, y] = toWorld(b, ...toLocal(b, 61, 47));
    near(x, 61);
    near(y, 47);
  });

  it('puts the handles on the corners, the sides and below', () => {
    const g = gripPoints(box(), 6);
    expect(g.nw).toEqual([40, 45]);
    expect(g.se).toEqual([60, 55]);
    expect(g.e).toEqual([60, 50]);
    expect(g.rot).toEqual([50, 61]);
  });

  it('corner handles keep the shape and hold the opposite corner', () => {
    const b = scaleBox(box(), 'se', 80, 65); /* twice as big */
    near(b.sx, 2);
    near(b.sy, 2);
    const g = gripPoints(b, 0);
    near(g.nw[0], 40);
    near(g.nw[1], 45);
  });

  it('side handles stretch one way only and never go below the smallest size', () => {
    const b = scaleBox(box(), 'e', 70, 99);
    near(b.sx, 1.5);
    near(b.sy, 1);
    near(gripPoints(b, 0).w[0], 40);
    const tiny = scaleBox(box(), 'w', 200, 50);
    expect(tiny.w * tiny.sx).toBeGreaterThanOrEqual(4 - 1e-9);
  });

  it('turns with the pointer and snaps to 15 degrees', () => {
    const b = box();
    const a0 = Math.atan2(61 - 50, 0); /* the turn handle straight below */
    const r = rotateBox(b, a0, 50 - 11, 50); /* moved a quarter turn round */
    near(r.rot, Math.PI / 2);
    const s = rotateBox(b, 0, 50 + Math.cos(0.27), 50 + Math.sin(0.27)); /* about 15.5 degrees */
    near(s.rot, Math.PI / 12);
  });
});
