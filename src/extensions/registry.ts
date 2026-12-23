/* The extensions EduBlock knows: the built-in ones, and ones a project brought along (loaded from a file or a link).
   Each manifest becomes Blockly blocks and generator code here. The generated code only calls
   api.ext(extension, block, values); the engine looks the block up and does its simulator action from a fixed list.
   Nothing from a manifest is ever run as code (docs/adr/0009-extensions.md). */
import * as Blockly from 'blockly/core';
import { javascriptGenerator as gen, Order } from 'blockly/javascript';
import { dynamicOptions, nb, tb, type Category } from '../blocks/catalog';
import { lang, t } from '../i18n';
import { BUILTIN } from './builtin';
import { KITS } from './kits';
import { extBlockType, parseManifest, type ExtArg, type ExtBlock, type Manifest, type Text } from './manifest';

export const COLOR_CHOICES: [Text, string][] = [
  [{ en: 'red', id: 'merah' }, '#FF0000'],
  [{ en: 'orange', id: 'oranye' }, '#FF8000'],
  [{ en: 'yellow', id: 'kuning' }, '#FFD000'],
  [{ en: 'green', id: 'hijau' }, '#00C000'],
  [{ en: 'blue', id: 'biru' }, '#0050FF'],
  [{ en: 'indigo', id: 'nila' }, '#4B0082'],
  [{ en: 'purple', id: 'ungu' }, '#9000FF'],
  [{ en: 'white', id: 'putih' }, '#FFFFFF'],
  [{ en: 'off', id: 'mati' }, '#000000']
];
export const tx = (x: Text): string => x[lang] ?? x.en;

const known = new Map<string, Manifest>();
export const extById = (id: string): Manifest | undefined => known.get(id);
export const allExtensions = (): Manifest[] => [...known.values()];
export const builtinIds = (): string[] =>
  allExtensions()
    .filter((m) => m.builtin)
    .map((m) => m.id);
/** a block of an extension, for the engine */
export const extBlock = (ext: string, block: string): ExtBlock | undefined =>
  known.get(ext)?.blocks.find((b) => b.id === block);

const VALUE = (i: number) => `A${i}`;
function argJson(a: ExtArg, i: number): Record<string, unknown> {
  const name = VALUE(i);
  if (a.type === 'number') return { type: 'input_value', name, check: 'Number' };
  if (a.type === 'text') return { type: 'input_value', name };
  if (a.type === 'pin')
    return {
      type: 'field_dropdown',
      name,
      options: () => dynamicOptions.pinRole(a.pinRole ?? 'any').map((p) => [p, p])
    };
  const opts = a.type === 'color' ? COLOR_CHOICES : (a.options ?? []);
  return { type: 'field_dropdown', name, options: opts.map(([l, v]) => [tx(l), v]) };
}

/** make the Blockly blocks and generator code of one manifest (again, if it changed) */
function define(m: Manifest): void {
  for (const b of m.blocks) {
    const type = extBlockType(m.id, b.id);
    const json: Record<string, unknown> = {
      type,
      message0: tx(b.text),
      args0: b.args.map(argJson),
      inputsInline: true,
      colour: m.color,
      tooltip: tx(m.name)
    };
    if (b.kind === 'statement') {
      json.previousStatement = null;
      json.nextStatement = null;
    } else json.output = b.kind === 'boolean' ? 'Boolean' : null;
    Reflect.deleteProperty(Blockly.Blocks, type);
    Blockly.common.defineBlocksWithJsonArray([json]);
    gen.forBlock[type] = (blk: Blockly.Block, g: typeof gen) => {
      const vals = b.args.map((a, i) =>
        a.type === 'number' || a.type === 'text'
          ? g.valueToCode(blk, VALUE(i), Order.NONE) || (a.type === 'number' ? '0' : "''")
          : JSON.stringify(String(blk.getFieldValue(VALUE(i)) ?? ''))
      );
      const call = `api.ext(${JSON.stringify(m.id)},${JSON.stringify(b.id)},[${vals.join(',')}])`;
      return b.kind === 'statement' ? `await ${call};\n` : [call, Order.FUNCTION_CALL];
    };
  }
}

/** add a manifest (checked first). Throws ManifestError when it is not valid. A built-in id can't be replaced. */
export function addManifest(raw: unknown, builtin = false): Manifest {
  const m = parseManifest(raw, builtin);
  const old = known.get(m.id);
  if (old?.builtin && !builtin) throw new Error(t('An extension with this name is already built in.'));
  known.set(m.id, m);
  define(m);
  return m;
}
export const removeManifest = (id: string): void => {
  if (!known.get(id)?.builtin) known.delete(id);
};
/** Forget every extension a previous project brought along. Built-ins stay. A project must only
 *  ever see its own custom extensions, never ones an earlier project in this session loaded. */
export function clearCustomManifests(): void {
  for (const [id, m] of known) if (!m.builtin) known.delete(id);
}
/** (re)make the built-in extensions, e.g. after the language changed */
export function registerBuiltins(): void {
  for (const raw of [...BUILTIN, ...KITS]) addManifest(raw, true);
}
/** the language changed: block words follow it */
export function redefineAll(): void {
  for (const m of known.values()) define(m);
}

/** the palette block of an extension block, with its default values */
function blockXml(m: Manifest, b: ExtBlock): string {
  let inner = '';
  /* a block with several pins starts with different ones (motor pins, trig and echo), not the same pin four times */
  const pinArgs = b.args.filter((a) => a.type === 'pin').length;
  let k = 0;
  b.args.forEach((a, i) => {
    if (a.type === 'pin' && pinArgs > 1) {
      const options = dynamicOptions.pinRole(a.pinRole ?? 'any');
      const pin = options[Math.min(k++, options.length - 1)];
      if (pin) inner += `<field name="${VALUE(i)}">${escXml(pin)}</field>`;
    }
    if (a.type === 'number') inner += `<value name="${VALUE(i)}">${nb(a.default ?? 0)}</value>`;
    if (a.type === 'text') inner += `<value name="${VALUE(i)}">${tb(escXml(String(a.default ?? '')))}</value>`;
  });
  return `<block type="${extBlockType(m.id, b.id)}">${inner}</block>`;
}
const escXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** palette categories for the project's extensions that work on the board */
export function extCategories(ids: readonly string[], board: string): Category[] {
  const out: Category[] = [];
  for (const id of ids) {
    const m = known.get(id);
    if (!m || !m.boards.includes(board)) continue;
    out.push({ id: 'x-' + m.id, name: tx(m.name), c: m.color, items: m.blocks.map((b) => blockXml(m, b)) });
  }
  return out;
}

/* the built-in extensions are known from the start (their blocks can be in any project) */
registerBuiltins();
