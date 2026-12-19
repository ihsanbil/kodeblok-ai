/* Example projects, built in the app language. The program is Blockly XML here (short to write); the app turns it
   into format v3 (Blockly JSON) and loads it through readProject() like any other project.
   Until board blocks exist (phase R1), examples use the Console in the board panel ("print"). */
import { t } from '../i18n';

const nb = (v: number | string) => `<block type="math_number"><field name="NUM">${v}</field></block>`;
/** text block in the app language */
const tb = (v: string) => `<block type="text"><field name="TEXT">${t(v)}</field></block>`;
const blk = (type: string, inner = '') => `<block type="${type}">${inner}</block>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const fld = (n: string, v: string) => `<field name="${n}">${v}</field>`;
const st = (n: string, b: string) => `<statement name="${n}">${b}</statement>`;
const chain = (...a: string[]) => {
  let r = '';
  for (let i = a.length - 1; i >= 0; i--)
    r = (a[i] ?? '').replace(/<\/block>$/, r ? `<next>${r}</next></block>` : '</block>');
  return r;
};
const hat = (type: string, body: string, y = 30, inner = '') =>
  `<block type="${type}" x="30" y="${y}">${inner}<next>${body}</next></block>`;
const xml = (vars: [string, string][], ...tops: string[]) =>
  `<xml>${vars.length ? '<variables>' + vars.map(([id, n]) => `<variable id="${id}">${n}</variable>`).join('') + '</variables>' : ''}${tops.join('')}</xml>`;
const print = (b: string) => blk('sr_print', val('T', b));
const wait = (s: number) => blk('ct_wait', val('S', nb(s)));
const v = (id: string, name: string) => `<field name="VAR" id="${id}">${name}</field>`;
const getv = (id: string, name: string) => blk('variables_get', v(id, name));
const msg = (name: string) => `<shadow type="ev_msgmenu"><field name="M">${name}</field></shadow>`;

export interface Example {
  name: string;
  /** board profile id */
  board: string;
  xml: string;
}

export const EXAMPLES: Record<string, () => Example> = {
  blank: () => ({ name: t('New project'), board: 'microbit', xml: '' }),
  hello: () => ({
    name: t('Hello, World!'),
    board: 'microbit',
    xml: xml(
      [],
      hat(
        'ev_start',
        chain(
          print(tb('Hello, World!')),
          print(blk('op_join', val('A', tb('Today is day ')) + val('B', blk('tm_now', fld('P', 'date')))))
        )
      )
    )
  }),
  count: () => {
    const n = t('count');
    return {
      name: t('Counting to ten'),
      board: 'microbit',
      xml: xml(
        [['vc', n]],
        hat(
          'ev_start',
          chain(
            blk('variables_set', v('vc', n) + val('VALUE', nb(0))),
            blk(
              'controls_repeat_ext',
              val('TIMES', nb(10)) +
                st('DO', chain(blk('math_change', v('vc', n) + val('DELTA', nb(1))), print(getv('vc', n)), wait(0.2)))
            ),
            print(tb('Done!'))
          )
        )
      )
    };
  },
  blink: () => ({
    name: t('Blinking light'),
    board: 'esp32',
    xml: xml(
      [],
      hat(
        'ev_start',
        blk('ct_forever', st('DO', chain(print(tb('light on')), wait(0.5), print(tb('light off')), wait(0.5))))
      )
    )
  }),
  dice: () => {
    const r = t('roll');
    const roll = getv('vr', r);
    return {
      name: t('Roll a dice'),
      board: 'microbit',
      xml: xml(
        [['vr', r]],
        hat(
          'ev_start',
          blk(
            'controls_repeat_ext',
            val('TIMES', nb(5)) +
              st(
                'DO',
                chain(
                  blk(
                    'variables_set',
                    v('vr', r) + val('VALUE', blk('math_random_int', val('FROM', nb(1)) + val('TO', nb(6))))
                  ),
                  `<block type="controls_if"><mutation else="1"></mutation>${val('IF0', blk('op_eq', val('A', roll) + val('B', nb(6))))}${st('DO0', print(tb('Six! Lucky!')))}${st('ELSE', print(blk('op_join', val('A', tb('You rolled ')) + val('B', roll))))}</block>`,
                  wait(0.3)
                )
              )
          )
        )
      )
    };
  },
  ping: () => {
    const m = t('ping');
    return {
      name: t('Two scripts talking'),
      board: 'microbit',
      xml: xml(
        [],
        hat(
          'ev_start',
          chain(print(tb('Ping!')), blk('ct_sendwait', val('T', msg(m))), print(tb('Both scripts are done.')))
        ),
        hat('ev_recv', chain(wait(0.5), print(tb('Pong!'))), 170, fld('M', m))
      )
    };
  }
};
