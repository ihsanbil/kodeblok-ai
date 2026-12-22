import { describe, expect, it } from 'vitest';
import { floodFill, hexToRgba } from '../../src/ui/paintcore';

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
