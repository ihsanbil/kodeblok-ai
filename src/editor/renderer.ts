/* KodeBlok's block shapes: Blockly's "zelos" renderer made slimmer — tighter input bubbles, lower blocks and a thinner
   bottom arm on C blocks (repeat, if, forever) — so scripts look as compact as students know them from other block
   tools. */
import * as Blockly from 'blockly/core';

/** height of an input bubble (number, text, menu, empty slot) */
const BUBBLE = 26;

class KbConstants extends Blockly.zelos.ConstantProvider {
  constructor() {
    super();
    const g = this.GRID_UNIT;
    /* C blocks (repeat, if, forever): thinner bottom arm (zelos: 6 units) and a lower empty mouth (zelos: 6) */
    this.BOTTOM_ROW_AFTER_STATEMENT_MIN_HEIGHT = 4 * g;
    this.EMPTY_STATEMENT_INPUT_HEIGHT = 5 * g;
    /* the notch sets the space above and below a block's inputs: 6 px instead of 8 */
    this.NOTCH_HEIGHT = 6;
    /* reporters and input bubbles: 2 px above and below the text instead of 4 */
    this.TOP_ROW_MIN_HEIGHT = 2;
    this.BOTTOM_ROW_MIN_HEIGHT = 2;
    /* a block with only words: 40 px (zelos: 48), still a ≥ 40 px touch target at 100% zoom */
    this.MIN_BLOCK_HEIGHT = 10 * g;
    this.DUMMY_INPUT_MIN_HEIGHT = BUBBLE;
    this.DUMMY_INPUT_SHADOW_MIN_HEIGHT = 5 * g;
  }
  /* Blockly sizes input bubbles (numbers, text, menus) from the font: text height + 2 × 6.5 px ≈ 34 px, which makes
     every block with an input ~50 px tall. Ours hug the text more tightly. */
  override setFontConstants_(theme: Blockly.Theme): void {
    super.setFontConstants_(theme);
    this.FIELD_BORDER_RECT_HEIGHT = BUBBLE;
    this.FIELD_DROPDOWN_BORDER_RECT_HEIGHT = BUBBLE;
    this.FIELD_COLOUR_DEFAULT_HEIGHT = BUBBLE;
    this.EMPTY_INLINE_INPUT_HEIGHT = BUBBLE;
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
