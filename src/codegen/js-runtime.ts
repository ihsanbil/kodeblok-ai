/* The "js-runtime" target generator: blocks -> JavaScript that calls the `api` object and the shared variables `V`.
   It runs the program in the browser (Live mode; boards act as sensors and actuators in later phases).
   Code that runs comes ONLY from this generator, never from text inside a project. */
import type * as Blockly from 'blockly/core';
import { javascriptGenerator as gen, Order } from 'blockly/javascript';
import { HAT_KINDS, ROWS } from '../blocks/catalog';
import { LED_NAMES } from '../blocks/register';
import { argsOf, isWarp, partsOf, proccodeOf } from '../blocks/myblocks';

type Gen = typeof gen;
type B = Blockly.Block;
const v = (b: B, g: Gen, name: string, dflt: string) => g.valueToCode(b, name, Order.NONE) || dflt;
const vn = (b: B) => JSON.stringify(b.getField('VAR')?.getText() ?? '');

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
/* ---------- blocks with a mouth that stand alone: the body is the script ---------- */
const body = (b: B, g: Gen) => g.statementToCode(b, 'DO');
for (const t of Object.keys(HAT_KINDS)) gen.forBlock[t] = (b: B, g: Gen) => body(b, g);
/* "forever" repeats its body; like on the board, it waits a moment between rounds */
gen.forBlock['mb_forever'] = (b: B, g: Gen) => `while(true){\n${body(b, g)}await api.foreverPause();\n}\n`;
gen.forBlock['lp_every'] = (b: B, g: Gen) =>
  `const __ms=api.n(${v(b, g, 'MS', '500')});\nwhile(true){\n${body(b, g)}await api.waitMs(__ms);\n}\n`;
gen.forBlock['mb_showleds'] = (b: B) =>
  `await api.showLeds(${JSON.stringify(LED_NAMES.map((n) => (b.getFieldValue(n) ? '1' : '0')).join(''))});\n`;
gen.forBlock['mb_showicon'] = (b: B) => `await api.showIcon(${JSON.stringify(String(b.getFieldValue('I')))});\n`;
/* ---------- loops ---------- */
gen.forBlock['lp_while'] = (b: B, g: Gen) => `while(${v(b, g, 'C', 'false')}){\nawait api.tick();\n${body(b, g)}}\n`;
gen.forBlock['lp_for'] = (b: B, g: Gen) => {
  const n = vn(b);
  return `for(V[${n}]=0;V[${n}]<=api.n(${v(b, g, 'TO', '0')});V[${n}]=api.n(V[${n}])+1){\nawait api.tick();\n${body(b, g)}}\n`;
};
gen.forBlock['lp_foreach'] = (b: B, g: Gen) => {
  const list = JSON.stringify(b.getField('L')?.getText() ?? '');
  return `for(const __v of api.listCopy(${list})){\nV[${vn(b)}]=__v;\nawait api.tick();\n${body(b, g)}}\n`;
};
/* arithmetic with numbers: number text (e.g. "5") counts as a number, not joined */
const ARITH: Record<string, string> = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/', POWER: '**' };
gen.forBlock['math_arithmetic'] = (b: B, g: Gen) => {
  const op = ARITH[String(b.getFieldValue('OP'))] ?? '+';
  return [`(api.n(${v(b, g, 'A', '0')})${op}api.n(${v(b, g, 'B', '0')}))`, Order.ATOMIC];
};
/* variables are shared by every script */
/* inside My Blocks, parameter names are read from __p (local), otherwise from V (shared) */
gen.forBlock['variables_get'] = (b: B) => [
  `((typeof __p!=='undefined'&&Object.hasOwn(__p,${vn(b)}))?__p[${vn(b)}]:(V[${vn(b)}]??0))`,
  Order.ATOMIC
];
gen.forBlock['variables_set'] = (b: B, g: Gen) => `V[${vn(b)}]=${v(b, g, 'VALUE', '0')};\n`;
gen.forBlock['math_change'] = (b: B, g: Gen) => `V[${vn(b)}]=(Number(V[${vn(b)}])||0)+(${v(b, g, 'DELTA', '1')});\n`;
/* ---------- My Blocks (procedures): async functions of the program ---------- */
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
  /* "Run without pauses": the body doesn't wait for the next frame in loops (the engine caps it) */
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
