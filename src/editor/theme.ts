/* Light & dark Blockly themes */
import * as Blockly from 'blockly/core';
import { BLOCK_INK, COLORS } from '../blocks/catalog';

type Style = Partial<Blockly.Theme.BlockStyle>;
/* Blockly's built-in blocks (if, repeat, numbers, text, variables, My Blocks) use the same category colours */
const bs: Record<string, Style> = {
  logic_blocks: { colourPrimary: COLORS.op },
  loop_blocks: { colourPrimary: COLORS.ct },
  math_blocks: { colourPrimary: COLORS.op },
  text_blocks: { colourPrimary: COLORS.op },
  variable_blocks: { colourPrimary: COLORS.vr },
  variable_dynamic_blocks: { colourPrimary: COLORS.vr },
  procedure_blocks: { colourPrimary: COLORS.my }
};
for (const [k, c] of Object.entries(COLORS)) bs[k + '_blocks'] = { colourPrimary: c };
bs.ev_blocks = { ...bs.ev_blocks, hat: 'cap' };
/* "define" of My Blocks: a hat in the My Blocks colour */
bs.myhat_blocks = { ...bs.my_blocks, hat: 'cap' };

/* Blockly draws block text white; our colours are bright, so every block's labels and dropdown words are dark */
Blockly.Css.register(
  `.blocklyBlock>.blocklyLabelField>.blocklyText,.blocklyBlock>.blocklyDropdownField>.blocklyText{fill:${BLOCK_INK}!important}`
);
/* the same text size as Scratch's blocks (12 pt), medium weight */
const fontStyle = { family: 'DM Sans, system-ui, sans-serif', weight: '500', size: 12 };
const blockStyles = bs as Record<string, Blockly.Theme.BlockStyle>;

export const themeLight = Blockly.Theme.defineTheme('kb-light', {
  name: 'kb-light',
  base: Blockly.Themes.Classic,
  blockStyles,
  fontStyle,
  componentStyles: {
    workspaceBackgroundColour: '#FFFFFF',
    toolboxBackgroundColour: '#FFF6E8',
    toolboxForegroundColour: '#1B2540',
    flyoutBackgroundColour: '#FFEFD9',
    flyoutForegroundColour: '#1B2540',
    flyoutOpacity: 1,
    scrollbarColour: '#C9BBA0',
    insertionMarkerColour: '#1B2540',
    insertionMarkerOpacity: 0.25
  }
});
export const themeDark = Blockly.Theme.defineTheme('kb-dark', {
  name: 'kb-dark',
  base: Blockly.Themes.Classic,
  blockStyles,
  fontStyle,
  componentStyles: {
    workspaceBackgroundColour: '#222A47',
    toolboxBackgroundColour: '#1B2240',
    toolboxForegroundColour: '#EEE8DA',
    flyoutBackgroundColour: '#2C355A',
    flyoutForegroundColour: '#EEE8DA',
    flyoutOpacity: 1,
    scrollbarColour: '#4A5273',
    insertionMarkerColour: '#EEE8DA',
    insertionMarkerOpacity: 0.25
  }
});
