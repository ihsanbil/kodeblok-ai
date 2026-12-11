/* Always-open palette: every category's blocks in one scrolling flyout; clicking a category scrolls to it. */
import * as Blockly from 'blockly/core';
import {
  ContinuousCategory,
  ContinuousFlyout,
  ContinuousMetrics,
  ContinuousToolbox,
  registerContinuousToolbox
} from '@blockly/continuous-toolbox';

/** Fills dynamic categories (Variables with lists, My Blocks) itself. The base class hands them to the flyout as a
 *  "category" item, which Blockly 13 expands but then also reports as an unknown item kind in the console. */
class KbToolbox extends ContinuousToolbox {
  /** scrolling picks the category in view; a closed palette has nothing in view (else it would re-open itself) */
  override selectCategoryByName(name: string): void {
    const flyout = this.getFlyout();
    if (flyout.autoClose && !flyout.isVisible()) return;
    super.selectCategoryByName(name);
  }
  /** The plugin scrolls to the category before a closed palette is shown, so the first tap on a phone landed on
   *  the first category. Show the palette first, then scroll. */
  override updateFlyout_(
    oldItem: Blockly.ISelectableToolboxItem | null,
    newItem: Blockly.ISelectableToolboxItem | null
  ): void {
    const flyout = this.getFlyout();
    if (newItem && !flyout.isVisible()) {
      /* private in the plugin; it builds the full palette contents */
      const all = (
        this as unknown as { getInitialFlyoutContents(): Blockly.utils.toolbox.FlyoutItemInfoArray }
      ).getInitialFlyoutContents();
      flyout.show(all);
    }
    super.updateFlyout_(oldItem, newItem);
  }
  protected override convertToolboxItemToFlyoutItems(
    item: Blockly.IToolboxItem
  ): Blockly.utils.toolbox.FlyoutItemInfoArray {
    if (!(item instanceof Blockly.ToolboxCategory)) return [];
    const contents = item.getContents();
    if (typeof contents !== 'string') return [{ kind: 'LABEL', text: item.getName() }, ...contents];
    /* the base class calls this method unbound (via flatMap), so `this` can't be used here */
    const ws = Blockly.getMainWorkspace() as Blockly.WorkspaceSvg;
    const fill = ws.getToolboxCategoryCallback(contents);
    const def = fill ? fill(ws) : [];
    return [{ kind: 'LABEL', text: item.getName() }, ...Blockly.utils.toolbox.convertFlyoutDefToJsonArray(def)];
  }
}

/** A palette category drawn as a round coloured button with the name below it. */
class KbCategory extends ContinuousCategory {
  override createIconDom_(): Element {
    const el = document.createElement('div');
    el.className = 'kbCatIcon';
    el.style.setProperty('--cat', this.colour_);
    return el;
  }
  override setSelected(isSelected: boolean): void {
    if (!this.rowDiv_ || !this.htmlDiv_) return;
    this.rowDiv_.classList.toggle('kbCatSelected', isSelected);
    this.htmlDiv_.style.setProperty('--cat', this.colour_);
    Blockly.utils.aria.setState(this.htmlDiv_, Blockly.utils.aria.State.SELECTED, isSelected);
  }
}

/** When the student hides the palette, the code canvas gets the whole editor. */
let paletteHidden = false;
export const isPaletteHidden = (): boolean => paletteHidden;
export function setPaletteHidden(value: boolean): void {
  paletteHidden = value;
  document.body.classList.toggle('blocks-hidden', value);
}
const hiddenNow = (): boolean => paletteHidden && innerWidth > NARROW_EDITOR;

/** When the palette closes by itself (narrow editors) it floats over the workspace like Blockly's normal flyout, so
 *  the workspace gets the full width; otherwise the always-open palette takes its own column. */
class KbMetrics extends ContinuousMetrics {
  private closes(): boolean {
    return !!this.workspace_.getToolbox()?.getFlyout()?.autoClose;
  }
  override getViewMetrics(coords = false): Blockly.MetricsManager.ContainerRegion {
    if (hiddenNow()) {
      /* neither the category column nor the flyout is on screen: all of the editor belongs to the canvas */
      const scale = coords ? this.workspace_.scale : 1;
      const svg = this.getSvgMetrics();
      return {
        width: svg.width / scale,
        height: svg.height / scale,
        top: -this.workspace_.scrollY / scale,
        left: -this.workspace_.scrollX / scale
      };
    }
    return this.closes()
      ? Blockly.MetricsManager.prototype.getViewMetrics.call(this, coords)
      : super.getViewMetrics(coords);
  }
  override getAbsoluteMetrics(): Blockly.MetricsManager.AbsoluteMetrics {
    if (hiddenNow()) return { top: 0, left: 0 };
    return this.closes() ? Blockly.MetricsManager.prototype.getAbsoluteMetrics.call(this) : super.getAbsoluteMetrics();
  }
}

/** A palette that closes by itself only opens for a chosen category (the plugin also re-shows it after a delayed
 *  refresh, which would open it again right after it was closed). */
class KbFlyout extends ContinuousFlyout {
  private popupWait?: ReturnType<typeof setTimeout>;

  override show(contents: Blockly.utils.toolbox.FlyoutDefinition): void {
    if (this.autoClose && !this.getTargetWorkspace().getToolbox()?.getSelectedItem()) return;
    /* Rebuilding the palette disposes the blocks drawn in it, and Blockly closes an open popup (block menu,
       field editor) whenever a block is disposed. Let the popup finish first: a block change up to 100 ms
       after the menu opens must not make the menu disappear. */
    if (Blockly.WidgetDiv.isVisible()) {
      clearTimeout(this.popupWait);
      this.popupWait = setTimeout(() => this.show(contents), 100);
      return;
    }
    clearTimeout(this.popupWait);
    super.show(contents);
  }
}

let done = false;
export function registerPalette(): void {
  if (done) return;
  done = true;
  registerContinuousToolbox();
  Blockly.registry.register(Blockly.registry.Type.TOOLBOX, 'KbToolbox', KbToolbox, true);
  Blockly.registry.register(Blockly.registry.Type.METRICS_MANAGER, 'KbMetrics', KbMetrics, true);
  Blockly.registry.register(Blockly.registry.Type.FLYOUTS_VERTICAL_TOOLBOX, 'KbFlyout', KbFlyout, true);
  Blockly.registry.register(
    Blockly.registry.Type.TOOLBOX_ITEM,
    Blockly.ToolboxCategory.registrationName,
    KbCategory,
    true
  );
}

export const PALETTE_PLUGINS = {
  flyoutsVerticalToolbox: 'KbFlyout',
  metricsManager: 'KbMetrics',
  toolbox: 'KbToolbox'
};

/** Narrow editors (phones, small tablets) can't spare the width of an always-open palette: there it opens when a
 *  category is tapped and closes after a block is dragged out or the workspace is tapped. */
export const NARROW_EDITOR = 640;
/** Returns true when the palette changed between always-open and closes-by-itself. */
export function fitPalette(ws: Blockly.WorkspaceSvg, editorWidth: number): boolean {
  const box = ws.getToolbox() as KbToolbox | null;
  const flyout = box?.getFlyout();
  if (!box || !flyout) return false;
  const narrow = editorWidth < NARROW_EDITOR;
  if (flyout.autoClose === narrow) return false;
  flyout.autoClose = narrow;
  if (narrow) closePalette(ws);
  else box.selectItemByPosition(0);
  return true;
}
/** close a palette that closes by itself (e.g. after the palette was rebuilt, which opens it again) */
export function closePalette(ws: Blockly.WorkspaceSvg): void {
  const box = ws.getToolbox() as KbToolbox | null;
  const flyout = box?.getFlyout();
  if (!box || !flyout?.autoClose) return;
  box.clearSelection();
  flyout.hide();
}
