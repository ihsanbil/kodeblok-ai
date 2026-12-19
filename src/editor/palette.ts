/* Block palette in the pattern of the micro:bit block editor: a list of categories, each a coloured icon and its
   name; choosing one opens its blocks next to the list. "Advanced" folds more categories away. */
import * as Blockly from 'blockly/core';

/** small icons of our own, one per category (drawn with currentColor) */
const ICON: Record<string, string> = {
  basic:
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  input:
    '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="12" cy="12" r="3.6"/>',
  music:
    '<path d="M9 17.5V5l11-2v12.5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="6.5" cy="17.5" r="3"/><circle cx="17.5" cy="15.5" r="3"/>',
  led: '<rect x="2.5" y="7" width="19" height="10" rx="5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="16.5" cy="12" r="3"/>',
  radio:
    '<rect x="3" y="15" width="3.5" height="6" rx="1"/><rect x="8.5" y="11" width="3.5" height="10" rx="1"/><rect x="14" y="7" width="3.5" height="14" rx="1"/><rect x="19.5" y="3" width="2.5" height="18" rx="1"/>',
  loops:
    '<path d="M5 12a7 7 0 0 1 12-5l2 2M19 12a7 7 0 0 1-12 5l-2-2" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M20 4v6h-6zM4 20v-6h6z"/>',
  logic:
    '<path d="M4 7h5l6 10h5M4 17h5l6-10h5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  variables:
    '<rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M8 9l8 6M16 9l-8 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  math: '<rect x="4" y="3" width="16" height="18" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M8 8h8M8 13h2M14 13h2M8 17h2M14 17h2" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>',
  functions:
    '<path d="M15 4h-2a3 3 0 0 0-3 3v13M7 10h7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  arrays:
    '<path d="M8 6h13M8 12h13M8 18h13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="4" cy="6" r="1.8"/><circle cx="4" cy="12" r="1.8"/><circle cx="4" cy="18" r="1.8"/>',
  text: '<path d="M5 6h14M12 6v13" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
  pins: '<path d="M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
  serial:
    '<path d="M12 3v14M8 7l4-4 4 4M7 13v3h3M17 11v5h-3" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="19" r="2.2"/>',
  advanced:
    '<path d="M8 10l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  pwm: '<path d="M3 17h4V7h5v10h5V7h4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  touch:
    '<path d="M9 11V5.5a2 2 0 0 1 4 0V11M13 9.5a2 2 0 0 1 4 0V13M17 11.5a2 2 0 0 1 3 1.7V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-5-2.7L4.7 14a1.8 1.8 0 0 1 2.8-2.2L9 13.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.7 16a5 5 0 0 1 6.6 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="19.5" r="1.8"/>',
  web: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" fill="none" stroke="currentColor" stroke-width="2"/>',
  mqtt: '<circle cx="12" cy="12" r="2.6"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  ble: '<path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
  time: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 7v5l3.5 2.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  ext: '<path d="M10 3.5a2 2 0 0 1 4 0V6h4a1 1 0 0 1 1 1v4h-2.5a2 2 0 0 0 0 4H19v4a1 1 0 0 1-1 1h-4v-2.5a2 2 0 0 0-4 0V20H6a1 1 0 0 1-1-1v-4h2.5a2 2 0 0 0 0-4H5V7a1 1 0 0 1 1-1h4z"/>'
};
const iconFor = (id: string | undefined): string =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">${ICON[id?.startsWith('x-') ? 'ext' : (id ?? '')] ?? ICON.basic}</svg>`;
const catId = (c: Blockly.ToolboxCategory) => c.getId().replace(/^cat-/, '');

function decorate(c: Blockly.ToolboxCategory, iconDom: Element): Element {
  iconDom.className = 'kbCatIcon';
  (iconDom as HTMLElement).innerHTML = iconFor(catId(c));
  return iconDom;
}

/** A category row: our icon in the category colour, then the name; chosen = filled with the colour. */
class KbCategory extends Blockly.ToolboxCategory {
  override createIconDom_(): Element {
    return decorate(this, document.createElement('span'));
  }
  override addColourBorder_(colour: string): void {
    this.rowDiv_?.style.setProperty('--cat', colour);
  }
  override setSelected(isSelected: boolean): void {
    if (!this.rowDiv_) return;
    this.rowDiv_.classList.toggle('kbCatSelected', isSelected);
    Blockly.utils.aria.setState(this.htmlDiv_ as Element, Blockly.utils.aria.State.SELECTED, isSelected);
  }
}
/** "Advanced": opens and closes to show more categories */
class KbFold extends Blockly.CollapsibleToolboxCategory {
  override createIconDom_(): HTMLSpanElement {
    const s = document.createElement('span');
    decorate(this, s);
    return s;
  }
  override addColourBorder_(colour: string): void {
    this.rowDiv_?.style.setProperty('--cat', colour);
  }
  override setExpanded(isExpanded: boolean): void {
    super.setExpanded(isExpanded);
    this.rowDiv_?.classList.toggle('kbFoldOpen', isExpanded);
  }
}

let done = false;
export function registerPalette(): void {
  if (done) return;
  done = true;
  Blockly.registry.register(
    Blockly.registry.Type.TOOLBOX_ITEM,
    Blockly.ToolboxCategory.registrationName,
    KbCategory,
    true
  );
  Blockly.registry.register(
    Blockly.registry.Type.TOOLBOX_ITEM,
    Blockly.CollapsibleToolboxCategory.registrationName,
    KbFold,
    true
  );
}

/** Narrow editors (phones): blocks stay a bit bigger there, so they are still ≥ 40 px to tap */
export const NARROW_EDITOR = 640;
/** close an open category (e.g. after the palette was rebuilt) */
export function closePalette(ws: Blockly.WorkspaceSvg): void {
  const box = ws.getToolbox() as Blockly.Toolbox | null;
  box?.clearSelection();
  box?.getFlyout()?.hide();
}
