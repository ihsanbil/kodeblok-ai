/* Steps of the welcome tour (English; translated when shown). */
export const STEPS = [
  {
    sel: '.blocklyToolbox',
    view: 'code',
    t: 'Block palette',
    p: 'All the blocks are here, grouped by color. Start with Events, then try Motion and Looks.'
  },
  {
    sel: '#extBtn',
    view: 'code',
    t: 'Add extensions',
    p: 'Need more? Add Music, AI Text, Virtual Robot, Score, Physics and more from here.'
  },
  {
    sel: '#codeView',
    view: 'code',
    t: 'Code area',
    p: 'Drag blocks here and snap them one by one under a yellow block. Each sprite has its own code.'
  },
  {
    sel: '#flagBtn',
    view: 'stage',
    t: 'Run button',
    p: 'Press it to see what happens. The block that is working lights up.'
  },
  {
    sel: '#stageWrap',
    view: 'stage',
    t: 'Stage',
    p: 'This is where sprites act. When nothing is running, you can drag a sprite to set where it starts.'
  },
  {
    sel: '#spritePane',
    view: 'stage',
    t: 'Sprite list',
    p: 'The + button opens the sprite library by group: animals, fantasy, food and lots more.'
  },
  {
    sel: '#stagePane',
    view: 'stage',
    t: 'Stage & backdrops',
    p: 'Choose the Stage to give it code and to change the backdrop from the library.'
  }
] as const;
