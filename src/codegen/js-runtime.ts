/* Generator target "js-runtime": blok -> JavaScript yang memanggil objek `api` per sprite dan variabel bersama `V`.
   Kode yang dijalankan HANYA berasal dari generator ini, tidak pernah dari teks di dalam proyek. */
import type * as Blockly from 'blockly/core';
import { javascriptGenerator as gen, Order } from 'blockly/javascript';
import { ROWS } from '../blocks/catalog';
import '../blocks/register';

type Gen = typeof gen;
type B = Blockly.Block;
const v = (b: B, g: Gen, name: string, dflt: string) => g.valueToCode(b, name, Order.NONE) || dflt;

for (const t of ['ev_start', 'ev_key', 'ev_click', 'ev_stage', 'ev_recv']) gen.forBlock[t] = () => '';
for (const [type, , args, , fn, kind] of ROWS) {
  gen.forBlock[type] = (b: B, g: Gen) => {
    const vals = args.map((a) =>
      a.type === 'input_value'
        ? v(b, g, a.name, a.check === 'Number' ? '0' : "''")
        : JSON.stringify(b.getFieldValue(a.name))
    );
    const call = `api.${fn}(${vals.join(',')})`;
    return kind === 's' ? `await ${call};\n` : [call, Order.FUNCTION_CALL];
  };
}
gen.forBlock['ct_forever'] = (b: B, g: Gen) => `while(true){\nawait api.tick();\n${g.statementToCode(b, 'DO')}}\n`;
gen.forBlock['ct_waituntil'] = (b: B, g: Gen) => `while(!(${v(b, g, 'C', 'false')})){await api.tick();}\n`;
gen.forBlock['ct_stop'] = () => 'api.halt();\n';
gen.forBlock['ct_send'] = (b: B, g: Gen) => `await api.send(${v(b, g, 'T', "''")});\n`;
/* say/think dengan durasi: argumen kedua ada hanya di varian "selama" */
const sayLike = (fn: string) => (b: B, g: Gen) =>
  `await api.${fn}(${v(b, g, 'T', "''")}${b.getInput('S') ? ',' + v(b, g, 'S', '2') : ''});\n`;
gen.forBlock['lk_say'] = sayLike('say');
gen.forBlock['lk_sayfor'] = sayLike('say');
gen.forBlock['lk_think'] = sayLike('think');
gen.forBlock['lk_thinkfor'] = sayLike('think');
/* variabel dipakai bersama semua sprite */
const vn = (b: B) => JSON.stringify(b.getField('VAR')?.getText() ?? '');
gen.forBlock['variables_get'] = (b: B) => [`(V[${vn(b)}]??0)`, Order.ATOMIC];
gen.forBlock['variables_set'] = (b: B, g: Gen) => `V[${vn(b)}]=${v(b, g, 'VALUE', '0')};\n`;
gen.forBlock['math_change'] = (b: B, g: Gen) => `V[${vn(b)}]=(Number(V[${vn(b)}])||0)+(${v(b, g, 'DELTA', '1')});\n`;
gen.INFINITE_LOOP_TRAP = 'await api.tick();\n';
gen.STATEMENT_PREFIX = 'api.hl(%1);\n';

export { gen };

/** Fungsi bantu generator (mis. mathRandomInt untuk blok "acak") yang harus ikut disertakan; deklarasi var tidak dipakai karena variabel ada di V. */
export function helperDefinitions(): string {
  const d = (gen as unknown as { definitions_?: Record<string, string> }).definitions_ ?? {};
  return Object.keys(d)
    .filter((k) => k !== 'variables')
    .map((k) => d[k])
    .join('\n');
}
