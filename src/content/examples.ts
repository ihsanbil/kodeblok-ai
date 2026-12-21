/* Example projects, built in the app language. The program is Blockly XML here (short to write); the app turns it
   into a project object (Blockly JSON) and loads it through readProject() like any other project. */
import { t } from '../i18n';
import type { ComponentInstance } from '../project/components';

const nb = (v: number | string) => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
/** text in the app language */
const tb = (v: string) => `<shadow type="text"><field name="TEXT">${t(v)}</field></shadow>`;
const blk = (type: string, inner = '') => `<block type="${type}">${inner}</block>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const fld = (n: string, v: string) => `<field name="${n}">${v}</field>`;
const chain = (...a: string[]) => {
  let r = '';
  for (let i = a.length - 1; i >= 0; i--)
    r = (a[i] ?? '').replace(/<\/block>$/, r ? `<next>${r}</next></block>` : '</block>');
  return r;
};
/** a block with a mouth that stands alone ("on start", "forever", events) */
const top = (type: string, x: number, y: number, body: string, fields = '') =>
  `<block type="${type}" x="${x}" y="${y}">${fields}${body ? `<statement name="DO">${body}</statement>` : ''}</block>`;
const xml = (vars: [string, string][], ...tops: string[]) =>
  `<xml>${vars.length ? '<variables>' + vars.map(([id, n]) => `<variable id="${id}">${n}</variable>`).join('') + '</variables>' : ''}${tops.join('')}</xml>`;
const v = (id: string, name: string) => `<field name="VAR" id="${id}">${name}</field>`;
const getv = (id: string, name: string) => blk('variables_get', v(id, name));
const line = (b: string) => blk('sr_line', val('T', b));
const pause = (ms: number) => blk('mb_pause', val('MS', nb(ms)));
const icon = (name: string) => blk('mb_showicon', fld('I', name));
const num = (b: string) => blk('mb_shownum', val('N', b));

export interface Example {
  name: string;
  /** board profile id */
  board: string;
  xml: string;
  extensions?: string[];
  components?: ComponentInstance[];
}

export const EXAMPLES: Record<string, () => Example> = {
  /* a new project starts with "on start" and "forever", as in the micro:bit block editor */
  blank: () => ({
    name: t('New project'),
    board: 'microbit',
    xml: xml([], top('mb_onstart', 30, 30, ''), top('mb_forever', 280, 30, ''))
  }),
  hello: () => ({
    name: t('Hello, World!'),
    board: 'microbit',
    xml: xml(
      [],
      top('mb_onstart', 30, 30, chain(line(tb('Hello, World!')), blk('mb_showstr', val('T', tb('Hello!'))))),
      top('mb_forever', 420, 30, chain(icon('Heart'), icon('SmallHeart')))
    )
  }),
  count: () => {
    const n = t('count');
    return {
      name: t('Counting with buttons'),
      board: 'microbit',
      xml: xml(
        [['vc', n]],
        top('mb_onstart', 30, 30, chain(blk('variables_set', v('vc', n) + val('VALUE', nb(0))), num(getv('vc', n)))),
        top(
          'mb_onbutton',
          30,
          190,
          chain(blk('math_change', v('vc', n) + val('DELTA', nb(1))), num(getv('vc', n)), line(getv('vc', n))),
          fld('B', 'A')
        ),
        top(
          'mb_onbutton',
          330,
          190,
          chain(blk('variables_set', v('vc', n) + val('VALUE', nb(0))), num(getv('vc', n))),
          fld('B', 'B')
        )
      )
    };
  },
  dice: () => ({
    name: t('Roll a dice'),
    board: 'microbit',
    xml: xml(
      [],
      top('mb_onstart', 30, 30, blk('mb_showstr', val('T', tb('Shake!')))),
      top('mb_ongesture', 30, 170, num(blk('mt_random', val('A', nb(1)) + val('B', nb(6)))), fld('G', 'shake'))
    )
  }),
  tune: () => ({
    name: t('A little tune'),
    board: 'microbit',
    xml: xml(
      [],
      top('mb_onstart', 30, 30, icon('QuarterNote')),
      top(
        'mb_onbutton',
        30,
        170,
        chain(
          ...['262', '294', '330', '262'].map((f) => blk('mu_tone', fld('F', f) + fld('B', '0.5'))),
          blk('mu_tone', fld('F', '392') + fld('B', '1'))
        ),
        fld('B', 'A')
      )
    )
  }),
  thermo: () => ({
    name: t('Thermometer'),
    board: 'microbit',
    xml: xml(
      [],
      top(
        'mb_forever',
        30,
        30,
        chain(num(blk('mb_temp')), blk('sr_value', val('K', tb('temperature')) + val('V', blk('mb_temp'))), pause(1000))
      )
    )
  }),
  blink: () => ({
    name: t('Blinking light'),
    board: 'esp32',
    xml: xml(
      [],
      top('mb_onstart', 30, 30, line(tb('Blinking!'))),
      top(
        'mb_forever',
        30,
        170,
        chain(blk('pn_led', fld('S', '1')), pause(500), blk('pn_led', fld('S', '0')), pause(500))
      )
    )
  })
};
