/* Example projects (format v1: block code as XML), built in the app language. Loaded through readProject() like any project. */
import { t } from '../i18n';
import { sentiment } from '../ai/text';
const nb = (v: number | string) => `<block type="math_number"><field name="NUM">${v}</field></block>`;
/** text block in the app language */
const tb = (v: string) => `<block type="text"><field name="TEXT">${t(v)}</field></block>`;
/** text block whose text is already final (not translated) */
const txt = (v: string) => `<block type="text"><field name="TEXT">${v}</field></block>`;
const blk = (t: string, inner?: string) => `<block type="${t}">${inner || ''}</block>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const fld = (n: string, v: string) => `<field name="${n}">${v}</field>`;
/** the message menu inside a broadcast block (message name in the app language) */
const msg = (v: string) => `<shadow type="ev_msgmenu"><field name="M">${t(v)}</field></shadow>`;
const chain = (...a: string[]) => {
  let r = '';
  for (let i = a.length - 1; i >= 0; i--)
    r = (a[i] ?? '').replace(/<\/block>$/, r ? `<next>${r}</next></block>` : '</block>');
  return r;
};
const X = (top: [string, string, string]) =>
  `<xml><block type="${top[0]}" x="30" y="30">${top[1] || ''}<next>${top[2]}</next></block></xml>`;
const sentOf = () => '<block type="ai_sentiment">' + val('T', '<block type="sn_answer"></block>') + '</block>';
const cmp = (op: string, a: string, b: string) =>
  `<block type="logic_compare">${fld('OP', op)}${val('A', a)}${val('B', b)}</block>`;
const rnd = (a: number, b: number) => `<block type="math_random_int">${val('FROM', nb(a))}${val('TO', nb(b))}</block>`;
const ifb = (cond: string, body: string) =>
  `<block type="controls_if">${val('IF0', cond)}<statement name="DO0">${body}</statement></block>`;
const forever = (body: string) => `<block type="ct_forever"><statement name="DO">${body}</statement></block>`;
export const EXAMPLES: Record<string, () => Record<string, unknown>> = {
  blank: () => ({
    name: t('New project'),
    backdrop: 'putih',
    ext: [],
    sprites: [{ name: 'Blip', c: 'blip', x: 0, y: 0 }]
  }),
  square: () => ({
    name: t('Drawing a square'),
    backdrop: 'putih',
    ext: ['pn'],
    sprites: [
      {
        name: 'Blip',
        c: 'blip',
        x: -60,
        y: 60,
        xml: X([
          'ev_start',
          '',
          chain(
            blk('pn_clear'),
            blk('pn_down'),
            blk('pn_color', fld('C', '#ff6b3d')),
            blk('pn_size', val('N', nb(4))),
            `<block type="controls_repeat_ext">${val('TIMES', nb(4))}<statement name="DO">${chain(blk('mo_move', val('N', nb(120))), blk('mo_turn_r', val('N', nb(90))))}</statement></block>`
          )
        ])
      }
    ]
  }),
  robot: () => ({
    name: t('Robot says hello'),
    backdrop: 'langit',
    ext: ['rb', 'sp'],
    sprites: [
      {
        name: 'Blip',
        c: 'blip',
        x: 0,
        y: -40,
        xml: X([
          'ev_start',
          '',
          chain(
            blk('rb_led', fld('C', '#00cc66')),
            blk('rb_face', fld('F', 'smile')),
            blk('sn_ask', val('T', tb("What's your name?"))),
            blk(
              'lk_sayfor',
              val('T', blk('op_join', val('A', tb('Hello, ')) + val('B', '<block type="sn_answer"></block>'))) +
                val('S', nb(2))
            ),
            blk('rb_beep', fld('N', '523.25') + val('S', nb(0.3))),
            blk('sp_speak', val('T', tb('Nice to meet you')))
          )
        ])
      }
    ]
  }),
  mood: () => ({
    name: t('Feeling check'),
    backdrop: 'padang',
    ext: ['ai', 'rb'],
    sprites: [
      {
        name: 'Blip',
        c: 'blip',
        x: 0,
        y: -40,
        xml: X([
          'ev_start',
          '',
          chain(
            blk('sn_ask', val('T', tb('How was your day? (e.g. I am very happy)'))),
            `<block type="controls_if"><mutation elseif="1" else="1"></mutation>${val('IF0', cmp('EQ', sentOf(), txt(sentiment('happy'))))}<statement name="DO0">${chain(blk('rb_face', fld('F', 'smile')), blk('rb_led', fld('C', '#00cc66')), blk('lk_say', val('T', tb("Yay, I'm happy too!"))))}</statement>${val('IF1', cmp('EQ', sentOf(), txt(sentiment('sad'))))}<statement name="DO1">${chain(blk('rb_face', fld('F', 'sad')), blk('rb_led', fld('C', '#3366ff')), blk('lk_say', val('T', tb('Cheer up, tomorrow will be better.'))))}</statement><statement name="ELSE">${chain(blk('rb_face', fld('F', 'wow')), blk('lk_say', val('T', tb('Tell me more!'))))}</statement></block>`
          )
        ])
      }
    ]
  }),
  duet: () => ({
    name: t('Two sprites chatting'),
    backdrop: 'langit',
    ext: [],
    sprites: [
      {
        name: 'Blip',
        c: 'blip',
        x: -120,
        y: -60,
        xml: X([
          'ev_start',
          '',
          chain(
            blk('lk_sayfor', val('T', tb('Hi Mimi!')) + val('S', nb(2))),
            blk('ct_send', val('T', msg('hello'))),
            blk('mo_move', val('N', nb(60)))
          )
        ])
      },
      {
        name: 'Mimi',
        c: 'mimi',
        x: 120,
        y: -60,
        xml: X([
          'ev_recv',
          fld('M', t('hello')),
          chain(
            blk('lk_sayfor', val('T', tb('Hi Blip!')) + val('S', nb(2))),
            blk('mo_turn_r', val('N', nb(360))),
            blk('lk_size', val('N', nb(130)))
          )
        ])
      }
    ]
  }),
  game: () => ({
    name: t('Catch the stars'),
    backdrop: 'angkasa',
    ext: ['sc'],
    sprites: [
      {
        name: 'Blip',
        c: 'roket',
        x: 0,
        y: -130,
        xml:
          '<xml>' +
          X(['ev_start', '', chain(blk('sc_hud', fld('V', '1')), blk('sc_set', val('N', nb(0))))])
            .replace('<xml>', '')
            .replace('</xml>', '') +
          `<block type="ev_key" x="30" y="220">${fld('K', 'ArrowLeft')}<next>${blk('mo_cx', val('N', nb(-24)))}</next></block><block type="ev_key" x="30" y="320">${fld('K', 'ArrowRight')}<next>${blk('mo_cx', val('N', nb(24)))}</next></block></xml>`
      },
      {
        name: t('Star'),
        c: 'bintang',
        x: 0,
        y: 150,
        size: 70,
        sounds: ['koin'],
        xml: X([
          'ev_start',
          '',
          forever(
            chain(
              blk('mo_cy', val('N', nb(-6))),
              ifb(
                '<block type="sn_touch">' + fld('W', 'Blip') + '</block>',
                chain(
                  blk('sc_add', val('N', nb(1))),
                  blk('sd_start', fld('S', 'koin')),
                  blk('mo_goto', val('X', rnd(-200, 200)) + val('Y', nb(170)))
                )
              ),
              ifb(
                cmp('LT', '<block type="mo_y"></block>', nb(-170)),
                blk('mo_goto', val('X', rnd(-200, 200)) + val('Y', nb(170)))
              )
            )
          )
        ])
      }
    ]
  }),
  musik: () => ({
    name: t('Sing the notes'),
    backdrop: 'malam',
    ext: ['mu'],
    sprites: [
      {
        name: 'Blip',
        c: 'blip',
        x: 0,
        y: -40,
        xml: X([
          'ev_start',
          '',
          chain(
            blk('mu_instr', fld('I', 'triangle')),
            blk('lk_say', val('T', txt('♪ do re mi ♪'))),
            ...[60, 62, 64, 65, 67, 65, 64, 62, 60].map((n) => blk('mu_note', val('N', nb(n)) + val('B', nb(0.5)))),
            blk('lk_say', val('T', tb('Done!')))
          )
        ])
      }
    ]
  }),
  chat: () => ({
    name: t('Simple chatbot'),
    backdrop: 'kamar',
    ext: ['ai'],
    sprites: [
      {
        name: 'Blip',
        c: 'blip',
        x: 0,
        y: -20,
        xml: X([
          'ev_start',
          '',
          forever(
            chain(
              blk('sn_ask', val('T', tb("Let's chat! Type something:"))),
              blk(
                'lk_sayfor',
                val('T', '<block type="ai_reply">' + val('T', '<block type="sn_answer"></block>') + '</block>') +
                  val('S', nb(3))
              )
            )
          )
        ])
      }
    ]
  }),
  sensor: () => ({
    name: t('Robot avoids obstacles'),
    backdrop: 'putih',
    ext: ['rb'],
    sprites: [
      {
        name: 'Blip',
        c: 'blip',
        x: -150,
        y: -20,
        xml: X([
          'ev_start',
          '',
          chain(
            blk('mo_rotstyle', fld('R', 'lr')),
            forever(
              `<block type="controls_if"><mutation else="1"></mutation>${val('IF0', cmp('LT', blk('rb_dist'), nb(40)))}<statement name="DO0">${chain(blk('rb_led', fld('C', '#ff3b30')), blk('rb_face', fld('F', 'wow')), blk('rb_beep', fld('N', '523.25') + val('S', nb(0.2))), blk('mo_turn_r', val('N', nb(180))))}</statement><statement name="ELSE">${chain(blk('rb_ledoff'), blk('rb_face', fld('F', 'smile')), blk('mo_move', val('N', nb(4))))}</statement></block>`
            )
          )
        ])
      },
      { name: t('Tree'), c: 'pohon', x: 150, y: -20 }
    ]
  })
};
