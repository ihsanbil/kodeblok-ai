/* The "js-runtime" target generator: blocks -> JavaScript that calls the per-sprite `api` object and the shared variables `V`.
   Code that runs comes ONLY from this generator, never from text inside a project. */
import type * as Blockly from 'blockly/core';
import { javascriptGenerator as gen, Order } from 'blockly/javascript';
import { ROWS } from '../blocks/catalog';
import '../blocks/register';
import { argsOf, isWarp, partsOf, proccodeOf } from '../blocks/myblocks';

type Gen = typeof gen;
type B = Blockly.Block;
const v = (b: B, g: Gen, name: string, dflt: string) => g.valueToCode(b, name, Order.NONE) || dflt;

for (const t of ['ev_start', 'ev_key', 'ev_click', 'ev_stage', 'ev_recv', 'ev_bdswitch', 'ev_clone', 'ev_gt'])
  gen.forBlock[t] = () => '';
for (const [type, , args, , fn, kind] of ROWS) {
  gen.forBlock[type] = (b: B, g: Gen) => {
    const vals = args.map((a) =>
      a.type === 'input_value'
        ? v(b, g, a.name, a.check === 'Number' ? '0' : "''")
        : a.type === 'field_variable'
          ? JSON.stringify(b.getField(a.name)?.getText() ?? '')
          : JSON.stringify(b.getFieldValue(a.name))
    );
    const call = `api.${fn}(${vals.join(',')})`;
    return kind === 's' ? `await ${call};\n` : [call, Order.FUNCTION_CALL];
  };
}
gen.forBlock['ct_forever'] = (b: B, g: Gen) => `while(true){\nawait api.tick();\n${g.statementToCode(b, 'DO')}}\n`;
gen.forBlock['ct_waituntil'] = (b: B, g: Gen) => `while(!(${v(b, g, 'C', 'false')})){await api.tick();}\n`;
gen.forBlock['ct_stop'] = (b: B) => {
  const s = b.getFieldValue('S');
  return s === 'this' ? 'api.stopThis();\n' : s === 'other' ? 'await api.stopOthers();\n' : 'api.halt();\n';
};
/* C blocks; every loop waits for the next frame like the others (so a loop can't freeze the page) */
let loopN = 0;
gen.forBlock['ct_repeat'] = (b: B, g: Gen) => {
  const i = '__i' + ++loopN;
  return `for(let ${i}=Math.round(api.n(${v(b, g, 'TIMES', '0')}));${i}>0;${i}--){\nawait api.tick();\n${g.statementToCode(b, 'DO')}}\n`;
};
gen.forBlock['ct_until'] = (b: B, g: Gen) =>
  `while(!(${v(b, g, 'C', 'false')})){\nawait api.tick();\n${g.statementToCode(b, 'DO')}}\n`;
gen.forBlock['ct_if'] = (b: B, g: Gen) => `if(${v(b, g, 'C', 'false')}){\n${g.statementToCode(b, 'DO')}}\n`;
gen.forBlock['ct_ifelse'] = (b: B, g: Gen) =>
  `if(${v(b, g, 'C', 'false')}){\n${g.statementToCode(b, 'DO')}}else{\n${g.statementToCode(b, 'ELSE')}}\n`;
/** the value of "when [loudness/timer] > (…)", worked out again while the program runs */
export const gtValueCode = (b: B): string => v(b, gen, 'V', '0');
gen.forBlock['ct_delclone'] = () => 'api.deleteClone();\n';
/* Scratch-style arithmetic: number text (e.g. the answer "5") is added as a number, not joined */
const ARITH: Record<string, string> = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/', POWER: '**' };
gen.forBlock['math_arithmetic'] = (b: B, g: Gen) => {
  const op = ARITH[String(b.getFieldValue('OP'))] ?? '+';
  return [`(api.n(${v(b, g, 'A', '0')})${op}api.n(${v(b, g, 'B', '0')}))`, Order.ATOMIC];
};
gen.forBlock['sn_of'] = (b: B) => [
  `api.propOf(${JSON.stringify(String(b.getFieldValue('P')))},${JSON.stringify(String(b.getFieldValue('T')))})`,
  Order.FUNCTION_CALL
];
gen.forBlock['ev_msgmenu'] = (b: B) => [JSON.stringify(String(b.getFieldValue('M') ?? '')), Order.ATOMIC];
gen.forBlock['ct_send'] = (b: B, g: Gen) => `await api.send(${v(b, g, 'T', "''")});\n`;
/* say/think with a duration: the second argument only exists in the "for … seconds" variant */
const sayLike = (fn: string) => (b: B, g: Gen) =>
  `await api.${fn}(${v(b, g, 'T', "''")}${b.getInput('S') ? ',' + v(b, g, 'S', '2') : ''});\n`;
gen.forBlock['lk_say'] = sayLike('say');
gen.forBlock['lk_sayfor'] = sayLike('say');
gen.forBlock['lk_think'] = sayLike('think');
gen.forBlock['lk_thinkfor'] = sayLike('think');
/* variables are shared by every sprite */
const vn = (b: B) => JSON.stringify(b.getField('VAR')?.getText() ?? '');
/* inside My Blocks, parameter names are read from __p (local), otherwise from V (shared) */
gen.forBlock['variables_get'] = (b: B) => [
  `((typeof __p!=='undefined'&&Object.hasOwn(__p,${vn(b)}))?__p[${vn(b)}]:(V[${vn(b)}]??0))`,
  Order.ATOMIC
];
gen.forBlock['variables_set'] = (b: B, g: Gen) => `V[${vn(b)}]=${v(b, g, 'VALUE', '0')};\n`;
gen.forBlock['math_change'] = (b: B, g: Gen) => `V[${vn(b)}]=(Number(V[${vn(b)}])||0)+(${v(b, g, 'DELTA', '1')});\n`;
/* ---------- My Blocks (procedures): async functions owned by that target ---------- */
const procName = (name: string) =>
  'p_' + Array.from(name, (c) => (/[A-Za-z0-9_]/.test(c) ? c : '_' + c.charCodeAt(0).toString(36))).join('');
const procDef = (ret: boolean) => (b: B, g: Gen) => {
  const name = procName(String(b.getFieldValue('NAME')));
  const body = g.statementToCode(b, 'STACK');
  const r = ret ? `return ${v(b, g, 'RETURN', "''")};\n` : '';
  (g as unknown as { definitions_: Record<string, string> }).definitions_['%' + name] =
    `async function ${name}(__p){\n${body}${r}}`;
  return null;
};
const procArgs = (b: B, g: Gen) =>
  '{' +
  b
    .getVarModels()
    .map((m) => m.getName())
    .map((n, i) => `${JSON.stringify(n)}:${v(b, g, 'ARG' + i, "''")}`)
    .join(',') +
  '}';
gen.forBlock['procedures_defnoreturn'] = procDef(false);
gen.forBlock['procedures_defreturn'] = procDef(true);
gen.forBlock['procedures_callnoreturn'] = (b: B, g: Gen) =>
  `await ${procName(String(b.getFieldValue('NAME')))}(${procArgs(b, g)});\n`;
gen.forBlock['procedures_callreturn'] = (b: B, g: Gen) => [
  `(await ${procName(String(b.getFieldValue('NAME')))}(${procArgs(b, g)}))`,
  Order.ATOMIC
];
gen.forBlock['procedures_ifreturn'] = (b: B, g: Gen) =>
  `if (${v(b, g, 'CONDITION', 'false')}) {\nreturn${b.getInput('VALUE') ? ' ' + v(b, g, 'VALUE', "''") : ''};\n}\n`;

/* ---------- My Blocks made with "Make a Block" (my_define / my_call / my_arg) ---------- */
const myName = (b: B) => 'm' + procName(proccodeOf(partsOf(b)));
gen.forBlock['my_define'] = (b: B, g: Gen) => {
  const next = b.getNextBlock();
  const body = next ? String(g.blockToCode(next)) : '';
  /* "Run without screen refresh": the body doesn't wait for the next frame in loops (the engine caps it) */
  const code = isWarp(b) ? `api.warpIn();\ntry{\n${body}}finally{api.warpOut();}\n` : body;
  (g as unknown as { definitions_: Record<string, string> }).definitions_['%' + myName(b)] =
    `async function ${myName(b)}(__p){\n${code}}`;
  return null;
};
gen.forBlock['my_call'] = (b: B, g: Gen) => {
  const n = myName(b);
  const a = argsOf(partsOf(b)).map(
    (p) => `${JSON.stringify(p.name)}:${v(b, g, p.id, p.kind === 'b' ? 'false' : "''")}`
  );
  /* a block whose define was deleted does nothing */
  return `if (typeof ${n}==='function') await ${n}({${a.join(',')}});\n`;
};
const myArg = (dflt: string) => (b: B) => {
  const n = JSON.stringify(String(b.getFieldValue('A') ?? ''));
  return [`((typeof __p!=='undefined'&&Object.hasOwn(__p,${n}))?__p[${n}]:${dflt})`, Order.ATOMIC] as [string, number];
};
gen.forBlock['my_text'] = (b: B) => [JSON.stringify(String(b.getFieldValue('TEXT') ?? '')), Order.ATOMIC];
gen.forBlock['my_arg'] = myArg("''");
gen.forBlock['my_argb'] = myArg('false');

gen.INFINITE_LOOP_TRAP = 'await api.tick();\n';
gen.STATEMENT_PREFIX = 'api.hl(%1);\n';

export { gen };

/** Generator helper functions (e.g. mathRandomInt for the "random" block) that must be included; var declarations are dropped because variables live in V. */
export function helperDefinitions(): string {
  const d = (gen as unknown as { definitions_?: Record<string, string> }).definitions_ ?? {};
  return Object.keys(d)
    .filter((k) => k !== 'variables')
    .map((k) => d[k])
    .join('\n');
}
