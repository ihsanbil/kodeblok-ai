/* Steps of the welcome tour (English; translated when shown). */
export const STEPS = [
  {
    sel: '.blocklyToolbox',
    view: 'code',
    t: 'Block palette',
    p: 'Choose a category to see its blocks. Start with Basic, then try Input and LED.'
  },
  {
    sel: '#extBtn',
    view: 'code',
    t: 'Extensions',
    p: 'Got a robot car, a servo or a screen? Add its blocks here.'
  },
  {
    sel: '#codeView',
    view: 'code',
    t: 'Code area',
    p: 'Drag blocks here and put them inside “on start” or “forever”.'
  },
  {
    sel: '#flagBtn',
    view: 'board',
    t: 'Run button',
    p: 'Press it to try your program. The block that is working lights up.'
  },
  {
    sel: '#boardSel',
    view: 'board',
    t: 'Choose your board',
    p: 'Pick the board you will use, like a micro:bit or an ESP32. The blocks change to match it.'
  },
  {
    sel: '#simHost',
    view: 'board',
    t: 'Simulator',
    p: 'Your program runs here. Press the buttons A and B, touch the logo or shake it.'
  },
  {
    sel: '#consoleBox',
    view: 'board',
    t: 'Console',
    p: 'What the Serial blocks write shows up here.'
  }
] as const;
