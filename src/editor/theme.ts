/* Tema Blockly terang & gelap */
import * as Blockly from 'blockly/core';
import { COLORS } from '../blocks/catalog';

type Style = Partial<Blockly.Theme.BlockStyle>;
const bs: Record<string, Style> = {
  logic_blocks: { colourPrimary: '#59C059' },
  loop_blocks: { colourPrimary: '#FFAB19' },
  math_blocks: { colourPrimary: '#59C059' },
  text_blocks: { colourPrimary: '#59C059' },
  variable_blocks: { colourPrimary: '#FF8C1A' },
  variable_dynamic_blocks: { colourPrimary: '#FF8C1A' }
};
for (const [k, c] of Object.entries(COLORS)) bs[k + '_blocks'] = { colourPrimary: c };
bs.ev_blocks = { ...bs.ev_blocks, hat: 'cap' };
const fontStyle = { family: 'DM Sans, system-ui, sans-serif', weight: '700', size: 11 };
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
