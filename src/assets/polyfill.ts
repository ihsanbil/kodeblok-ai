/* Polyfill roundRect untuk browser lama (Safari < 16, Chrome < 99) yang masih banyak di perangkat sekolah */
type RoundRect = (x: number, y: number, w: number, h: number, r?: number) => void;
const proto = (typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D.prototype : null) as
  | (CanvasRenderingContext2D & { roundRect?: RoundRect })
  | null;
if (proto && !proto.roundRect) {
  proto.roundRect = function (this: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r?: number) {
    r = Math.max(0, Math.min(typeof r === 'number' ? r : 0, w / 2, h / 2));
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}
