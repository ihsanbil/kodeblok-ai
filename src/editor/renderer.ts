/* Block shapes in the pattern of the micro:bit block editor: rounded reporters and yes/no hexagons (like Blockly's
   "zelos" renderer), a small straight-sided notch between stacked blocks, and blocks a little lower than zelos. */
import * as Blockly from 'blockly/core';

class KbConstants extends Blockly.zelos.ConstantProvider {
  constructor() {
    super();
    this.NOTCH_WIDTH = 16;
    this.NOTCH_HEIGHT = 4;
    this.NOTCH_OFFSET_LEFT = 3 * this.GRID_UNIT;
    this.MIN_BLOCK_HEIGHT = 10 * this.GRID_UNIT;
    this.CORNER_RADIUS = this.GRID_UNIT;
  }
  /** a trapezoid notch with straight sides */
  override makeNotch() {
    const width = this.NOTCH_WIDTH,
      height = this.NOTCH_HEIGHT,
      inner = 4,
      side = (width - inner) / 2;
    const path = (dir: number) =>
      Blockly.utils.svgPaths.line([
        Blockly.utils.svgPaths.point(dir * side, height),
        Blockly.utils.svgPaths.point(dir * inner, 0),
        Blockly.utils.svgPaths.point(dir * side, -height)
      ]);
    return { type: this.SHAPES.NOTCH, width, height, pathLeft: path(1), pathRight: path(-1) };
  }
}
class KbRenderer extends Blockly.zelos.Renderer {
  protected override makeConstants_(): Blockly.zelos.ConstantProvider {
    return new KbConstants();
  }
}
let done = false;
export function registerRenderer(): void {
  if (done) return;
  done = true;
  Blockly.blockRendering.register('kb', KbRenderer);
}
