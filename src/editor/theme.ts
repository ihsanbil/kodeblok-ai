/* Light & dark Blockly themes: every category has its colour (src/blocks/catalog.ts), block text is white and bold. */
import * as Blockly from 'blockly/core';
import { COLORS } from '../blocks/catalog';

type Style = Partial<Blockly.Theme.BlockStyle>;
const bs: Record<string, Style> = {};
for (const [k, c] of Object.entries(COLORS)) bs[k + '_blocks'] = { colourPrimary: c };
/* Blockly's own blocks use these style names */
Object.assign(bs, {
  logic_blocks: { colourPrimary: COLORS.logic },
  loop_blocks: { colourPrimary: COLORS.loops },
  math_blocks: { colourPrimary: COLORS.math },
  text_blocks: { colourPrimary: COLORS.text },
  variable_blocks: { colourPrimary: COLORS.variables },
  variable_dynamic_blocks: { colourPrimary: COLORS.variables },
  procedure_blocks: { colourPrimary: COLORS.functions },
  functionshat_blocks: { colourPrimary: COLORS.functions, hat: 'cap' }
});

/* the LEDs of "show leds" */
Blockly.Css.register(
  `.kbLedCell .kbLed{fill:rgba(0,0,0,.38)!important;stroke:rgba(255,255,255,.35)!important;stroke-width:1px!important;cursor:pointer}.kbLedCell .kbLed.on{fill:#FF3B30!important;stroke:#FFFFFF!important}`
);
const fontStyle = { family: 'DM Sans, system-ui, sans-serif', weight: '700', size: 12 };
const blockStyles = bs as Record<string, Blockly.Theme.BlockStyle>;

export const themeLight = Blockly.Theme.defineTheme('kb-light', {
  name: 'kb-light',
  base: Blockly.Themes.Classic,
  blockStyles,
  fontStyle,
  componentStyles: {
    workspaceBackgroundColour: '#FBFAF5',
    toolboxBackgroundColour: '#FFFFFF',
    toolboxForegroundColour: '#1F2328',
    flyoutBackgroundColour: '#F0EDE2',
    flyoutForegroundColour: '#1F2328',
    flyoutOpacity: 1,
    scrollbarColour: '#C9C2AA',
    insertionMarkerColour: '#1F2328',
    insertionMarkerOpacity: 0.25
  }
});
export const themeDark = Blockly.Theme.defineTheme('kb-dark', {
  name: 'kb-dark',
  base: Blockly.Themes.Classic,
  blockStyles,
  fontStyle,
  componentStyles: {
    workspaceBackgroundColour: '#14161C',
    toolboxBackgroundColour: '#1E2129',
    toolboxForegroundColour: '#F5F1E6',
    flyoutBackgroundColour: '#262A33',
    flyoutForegroundColour: '#F5F1E6',
    flyoutOpacity: 1,
    scrollbarColour: '#4A4F5C',
    insertionMarkerColour: '#F5F1E6',
    insertionMarkerOpacity: 0.25
  }
});
