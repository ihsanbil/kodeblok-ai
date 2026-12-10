/* KodeBlok's block shapes: Blockly's "zelos" renderer with a thinner bottom arm on C blocks (repeat, if, forever),
   so they look as slim as students know them from other block tools. */
import * as Blockly from 'blockly/core';

class KbConstants extends Blockly.zelos.ConstantProvider {
  constructor() {
    super();
    /* zelos: 6 grid units plus the notch; the arm now ends up as tall as the empty mouth */
    this.BOTTOM_ROW_AFTER_STATEMENT_MIN_HEIGHT = 4 * this.GRID_UNIT;
  }
}
class KbRenderer extends Blockly.zelos.Renderer {
  protected override makeConstants_(): KbConstants {
    return new KbConstants();
  }
}
export const RENDERER = 'kodeblok';
let done = false;
export function registerRenderer(): void {
  if (done) return;
  done = true;
  Blockly.blockRendering.register(RENDERER, KbRenderer);
}
