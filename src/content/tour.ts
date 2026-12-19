/* Steps of the welcome tour (English; translated when shown). */
export const STEPS = [
  {
    sel: '.blocklyToolbox',
    view: 'code',
    t: 'Block palette',
    p: 'All the blocks are here, grouped by color. Start with Events, then try Control and Serial.'
  },
  {
    sel: '#codeView',
    view: 'code',
    t: 'Code area',
    p: 'Drag blocks here and snap them one by one under a yellow block.'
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
    p: 'Pick the board you will use, like a micro:bit or an ESP32.'
  },
  {
    sel: '#simHost',
    view: 'board',
    t: 'Simulator',
    p: 'Try your program on the screen before you put it on a real board.'
  },
  {
    sel: '#consoleBox',
    view: 'board',
    t: 'Console',
    p: 'What the “print” block writes shows up here.'
  }
] as const;
