/* My Blocks: blocks students make themselves with "Make a Block" (a name, inputs and labels).
   - my_define: the hat that starts the block's code. Its inputs hold argument blocks; dragging one out gives a
     copy, so the define block always keeps its own.
   - my_call: the block that runs it, shown in the My Blocks palette.
   - my_arg / my_argb: an input's value (number or text / yes or no) inside the block's code.
   The shape is stored in a mutation: proccode ("jump %s times"), argids and argnames. All of it is untrusted
   project data and is cleaned before use. */
import * as Blockly from 'blockly/core';
import { t } from '../i18n';

export type ArgPart = { kind: 's' | 'b'; id: string; name: string };
export type Part = { kind: 'l'; text: string } | ArgPart;
export const MAX_PART = 30;
const MAX_PARTS = 20;
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

export const argsOf = (parts: readonly Part[]): ArgPart[] => parts.filter((p): p is ArgPart => p.kind !== 'l');
export const proccodeOf = (parts: readonly Part[]): string =>
  parts.map((p) => (p.kind === 'l' ? p.text : '%' + p.kind)).join(' ');

function newId(used: Set<string>): string {
  let id: string;
  do id = 'a' + Math.random().toString(36).slice(2, 10);
  while (used.has(id));
  return id;
}
export const newArgId = (): string => newId(new Set());
export const defaultArgName = (kind: 's' | 'b'): string => (kind === 'b' ? t('yes or no') : t('number or text'));

/** Clean parts from a project file or the dialog: trimmed, short, no "%", unique input names and ids. */
export function cleanParts(parts: readonly Part[]): Part[] {
  const out: Part[] = [];
  const names = new Set<string>(),
    ids = new Set<string>();
  const tidy = (s: unknown) =>
    String(s ?? '')
      .replace(/%/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_PART);
  for (const p of parts.slice(0, MAX_PARTS)) {
    if (p.kind === 'l') {
      const text = tidy(p.text);
      if (text) out.push({ kind: 'l', text });
      continue;
    }
    if (p.kind !== 's' && p.kind !== 'b') continue;
    let name = tidy(p.name) || defaultArgName(p.kind);
    const base = name;
    for (let n = 2; names.has(name); n++) name = base.slice(0, MAX_PART - 3) + n;
    names.add(name);
    const id = ID_RE.test(String(p.id)) && !ids.has(p.id) ? p.id : newId(ids);
    ids.add(id);
    out.push({ kind: p.kind, id, name });
  }
  return out;
}

interface State {
  proccode?: unknown;
  argids?: unknown;
  argnames?: unknown;
  /** "Run without pauses" (define blocks only) */
  warp?: unknown;
}
export function partsFromState(s: State): Part[] {
  const ids = Array.isArray(s.argids) ? s.argids : [],
    names = Array.isArray(s.argnames) ? s.argnames : [];
  const parts: Part[] = [];
  let i = 0;
  for (const tok of String(s.proccode ?? '')
    .slice(0, 1000)
    .split(/(%[sb])/)) {
    if (tok === '%s' || tok === '%b') {
      parts.push({ kind: tok === '%b' ? 'b' : 's', id: String(ids[i] ?? ''), name: String(names[i] ?? '') });
      i++;
    } else if (tok.trim()) parts.push({ kind: 'l', text: tok });
  }
  return cleanParts(parts);
}
export const stateOf = (parts: readonly Part[]) => ({
  proccode: proccodeOf(parts),
  argids: argsOf(parts).map((a) => a.id),
  argnames: argsOf(parts).map((a) => a.name)
});
function partsFromDom(m: Element): Part[] {
  const json = (a: string) => {
    try {
      return JSON.parse(m.getAttribute(a) ?? '[]') as unknown;
    } catch {
      return [];
    }
  };
  return partsFromState({ proccode: m.getAttribute('proccode'), argids: json('argids'), argnames: json('argnames') });
}

type MyBlock = Blockly.Block & { parts_: Part[]; warp_?: boolean; updateShape_(): void };
const isMy = (b: Blockly.Block | null | undefined): b is MyBlock => !!b && Array.isArray((b as MyBlock).parts_);
/** the parts of a my_define / my_call block (empty for any other block) */
export const partsOf = (b: Blockly.Block | null | undefined): Part[] => (isMy(b) ? b.parts_ : []);
/** a define block set to "Run without pauses" */
export const isWarp = (b: Blockly.Block | null | undefined): boolean => isMy(b) && b.warp_ === true;

/* ---------- opening the "Make a Block" dialog (set by the app UI; the blocks don't know the UI) ---------- */
export type MyBlockEditor = (ws: Blockly.WorkspaceSvg, define: Blockly.BlockSvg | null) => void;
let editor: MyBlockEditor | null = null;
export const setMyBlockEditor = (fn: MyBlockEditor): void => void (editor = fn);
export const openMyBlockEditor = (ws: Blockly.WorkspaceSvg, define: Blockly.BlockSvg | null): void =>
  editor?.(ws, define);
export const findDefine = (ws: Blockly.Workspace, proccode: string): Blockly.Block | undefined =>
  ws.getBlocksByType('my_define', false).find((d) => proccodeOf(partsOf(d)) === proccode);

const mutation = {
  mutationToDom(this: MyBlock): Element {
    const m = Blockly.utils.xml.createElement('mutation');
    const s = stateOf(this.parts_);
    m.setAttribute('proccode', s.proccode);
    m.setAttribute('argids', JSON.stringify(s.argids));
    m.setAttribute('argnames', JSON.stringify(s.argnames));
    if (this.warp_) m.setAttribute('warp', 'true');
    return m;
  },
  domToMutation(this: MyBlock, m: Element): void {
    this.parts_ = partsFromDom(m);
    this.warp_ = this.type === 'my_define' && m.getAttribute('warp') === 'true';
    this.updateShape_();
  },
  saveExtraState(this: MyBlock) {
    return this.warp_ ? { ...stateOf(this.parts_), warp: true } : stateOf(this.parts_);
  },
  loadExtraState(this: MyBlock, s: State): void {
    this.parts_ = partsFromState(s);
    this.warp_ = this.type === 'my_define' && s.warp === true;
    this.updateShape_();
  }
};
const editItem = (b: Blockly.Block): Blockly.ContextMenuRegistry.LegacyContextMenuOption => ({
  text: t('Edit'),
  enabled: b.workspace.rendered && !b.isInFlyout,
  callback: () => {
    const d = b.type === 'my_define' ? b : findDefine(b.workspace, proccodeOf(partsOf(b)));
    if (d) openMyBlockEditor(b.workspace as Blockly.WorkspaceSvg, d as Blockly.BlockSvg);
  }
});
type MenuOptions = (
  Blockly.ContextMenuRegistry.ContextMenuOption | Blockly.ContextMenuRegistry.LegacyContextMenuOption
)[];
const textOf = (o: MenuOptions[number]) => ('text' in o ? String(o.text) : '');

Blockly.Blocks['my_define'] = {
  ...mutation,
  parts_: [] as Part[],
  init(this: MyBlock) {
    this.parts_ = [];
    this.setStyle('functionshat_blocks');
    this.setNextStatement(true);
    this.setInputsInline(true);
    this.setTooltip(t('The code under this block runs when your block is used.'));
    this.updateShape_();
  },
  updateShape_(this: MyBlock) {
    /* argument blocks are kept by input id; the define block makes missing ones itself (repairDefine) */
    const keep = new Map<string, Blockly.Block>();
    for (const inp of [...this.inputList]) {
      const c = inp.connection?.targetBlock();
      if (c) {
        keep.set(inp.name, c);
        c.unplug();
      }
      this.removeInput(inp.name);
    }
    this.appendDummyInput('DEF').appendField(t('function'));
    let n = 0;
    for (const p of this.parts_) {
      if (p.kind === 'l') this.appendDummyInput('L' + n++).appendField(p.text);
      else {
        /* any block fits (repairDefine pushes out anything but the input's own argument block) */
        const inp = this.appendValueInput(p.id);
        const old = keep.get(p.id);
        if (old?.outputConnection && inp.connection) inp.connection.connect(old.outputConnection);
        keep.delete(p.id);
      }
    }
    /* inputs that were removed: their argument blocks go too */
    for (const b of keep.values()) b.dispose(false);
  },
  customContextMenu(this: MyBlock, options: MenuOptions) {
    /* a copy would make two blocks with the same name */
    const dup = Blockly.Msg['DUPLICATE_BLOCK'];
    for (let i = options.length - 1; i >= 0; i--)
      if (textOf(options[i] as MenuOptions[number]) === dup) options.splice(i, 1);
    options.unshift(editItem(this));
  }
};

Blockly.Blocks['my_call'] = {
  ...mutation,
  parts_: [] as Part[],
  init(this: MyBlock) {
    this.parts_ = [];
    this.setStyle('functions_blocks');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setInputsInline(true);
    this.updateShape_();
  },
  updateShape_(this: MyBlock) {
    /* keep what was plugged into inputs that still exist (matched by id) */
    const saved = new Map<string, { block: Blockly.Block | null; shadow: Element | null }>();
    for (const inp of [...this.inputList]) {
      const c = inp.connection;
      if (c) {
        const tb = c.targetBlock();
        const block = tb && !tb.isShadow() ? tb : null;
        saved.set(inp.name, { block, shadow: c.getShadowDom() });
        block?.unplug();
      }
      this.removeInput(inp.name);
    }
    let n = 0;
    if (!this.parts_.length) this.appendDummyInput('L0').appendField('?');
    for (const p of this.parts_) {
      if (p.kind === 'l') {
        this.appendDummyInput('L' + n++).appendField(p.text);
        continue;
      }
      const c = this.appendValueInput(p.id).setCheck(p.kind === 'b' ? 'Boolean' : null).connection;
      const s = saved.get(p.id);
      if (!c) continue;
      if (p.kind === 's')
        c.setShadowDom(
          s?.shadow ?? Blockly.utils.xml.textToDom('<shadow type="my_text"><field name="TEXT"></field></shadow>')
        );
      if (s?.block?.outputConnection) c.connect(s.block.outputConnection);
      saved.delete(p.id);
    }
    for (const s of saved.values()) s.block?.dispose(false);
  },
  customContextMenu(this: MyBlock, options: MenuOptions) {
    options.unshift(editItem(this));
  }
};

/** Dragging an argument out of a define block drags a copy; the define block keeps its own. */
class ArgDragStrategy extends Blockly.dragging.BlockDragStrategy {
  constructor(private readonly arg: Blockly.BlockSvg) {
    super(arg);
  }
  protected override getTargetBlock(): Blockly.BlockSvg {
    const parent = this.arg.getParent();
    if (parent?.type !== 'my_define' || this.arg.isInFlyout) return super.getTargetBlock();
    const copy = this.arg.workspace.newBlock(this.arg.type) as Blockly.BlockSvg;
    copy.setFieldValue(this.arg.getFieldValue('A'), 'A');
    copy.initSvg();
    copy.render();
    const at = this.arg.getRelativeToSurfaceXY();
    copy.moveBy(at.x, at.y);
    copy.setDragging(true);
    return copy;
  }
}
const argBlock = (output: string | null, desc: string) => ({
  init(this: Blockly.Block) {
    this.appendDummyInput().appendField(new Blockly.FieldLabelSerializable(''), 'A');
    this.setOutput(true, output);
    this.setStyle('functions_blocks');
    this.setTooltip(t(desc));
    if (this instanceof Blockly.BlockSvg) this.setDragStrategy(new ArgDragStrategy(this));
  },
  customContextMenu(this: Blockly.Block, options: MenuOptions) {
    /* the define block's own arguments can only be dragged (which copies them) */
    if (this.getParent()?.type === 'my_define') options.length = 0;
  }
});
/* a plain white slot for a number or text (no quote marks), used in the inputs of a block the student made */
Blockly.defineBlocksWithJsonArray([
  {
    type: 'my_text',
    message0: '%1',
    args0: [{ type: 'field_input', name: 'TEXT', text: '' }],
    output: null,
    style: 'functions_blocks'
  }
]);
Blockly.Blocks['my_arg'] = argBlock(null, 'The value given to this input when your block is used.');
Blockly.Blocks['my_argb'] = argBlock('Boolean', 'The yes/no value given to this input when your block is used.');

/** Make sure a define block holds one argument block per input, with the right name. Intruders are pushed out. */
export function repairDefine(d: Blockly.Block): void {
  for (const p of argsOf(partsOf(d))) {
    const c = d.getInput(p.id)?.connection;
    if (!c) continue;
    const want = p.kind === 'b' ? 'my_argb' : 'my_arg';
    const tb = c.targetBlock();
    if (tb?.type === want) {
      if (tb.getFieldValue('A') !== p.name) tb.setFieldValue(p.name, 'A');
      continue;
    }
    tb?.unplug(false);
    const nb = d.workspace.newBlock(want);
    nb.setFieldValue(p.name, 'A');
    if (nb instanceof Blockly.BlockSvg) {
      nb.initSvg();
      nb.render();
    }
    if (nb.outputConnection) c.connect(nb.outputConnection);
  }
}

/** A block shape changed: record it as one undoable change. */
function setParts(b: MyBlock, parts: Part[], warp?: boolean) {
  const before = Blockly.Xml.domToText(mutation.mutationToDom.call(b));
  b.parts_ = parts.map((p) => ({ ...p }));
  if (warp !== undefined) b.warp_ = warp;
  b.updateShape_();
  const after = Blockly.Xml.domToText(mutation.mutationToDom.call(b));
  if (before !== after)
    Blockly.Events.fire(new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(b, 'mutation', null, before, after));
}

/** "Make a Block" → OK: a new define block in view of the student. */
export function createDefine(ws: Blockly.WorkspaceSvg, raw: readonly Part[], warp = false): Blockly.BlockSvg {
  const parts = cleanParts(raw);
  Blockly.Events.setGroup(true);
  try {
    const d = ws.newBlock('my_define') as Blockly.BlockSvg & MyBlock;
    d.parts_ = parts;
    d.warp_ = warp;
    d.updateShape_();
    d.initSvg();
    d.render();
    repairDefine(d);
    /* an empty spot: under the code that is already there (or the top-left of the view), then scroll to it */
    const others = ws.getTopBlocks(false).filter((b) => b !== d);
    if (others.length) {
      const rects = others.map((b) => (b as Blockly.BlockSvg).getBoundingRectangle());
      d.moveBy(Math.min(...rects.map((r) => r.left)), Math.max(...rects.map((r) => r.bottom)) + 48);
    } else {
      const v = ws.getMetricsManager().getViewMetrics(true);
      d.moveBy(v.left + 40 / ws.scale, v.top + 40 / ws.scale);
    }
    d.select();
    ws.scrollBoundsIntoView(d.getBoundingRectangle());
    return d;
  } finally {
    Blockly.Events.setGroup(false);
  }
}

/** Edit → OK: change the define block, every block that uses it, and the renamed inputs in its code. */
export function applyEdit(d: Blockly.Block, raw: readonly Part[], warp = isWarp(d)): void {
  if (!isMy(d)) return;
  const parts = cleanParts(raw);
  const old = proccodeOf(d.parts_);
  const oldNames = new Map(argsOf(d.parts_).map((a) => [a.name, a]));
  Blockly.Events.setGroup(true);
  try {
    setParts(d, parts, warp);
    repairDefine(d);
    for (const c of d.workspace.getBlocksByType('my_call', false))
      if (isMy(c) && proccodeOf(c.parts_) === old) setParts(c, parts);
    /* argument blocks used in the code follow a renamed input (matched by the input's id) */
    const byId = new Map(argsOf(parts).map((a) => [a.id, a.name]));
    for (const b of d.getDescendants(false)) {
      if ((b.type !== 'my_arg' && b.type !== 'my_argb') || b.getParent() === d) continue;
      const was = oldNames.get(String(b.getFieldValue('A')));
      const now = was && byId.get(was.id);
      if (now && now !== was.name) b.setFieldValue(now, 'A');
    }
  } finally {
    Blockly.Events.setGroup(false);
  }
}

/** Another block (other than `except`) already has this shape. */
export const nameTaken = (ws: Blockly.Workspace, parts: readonly Part[], except: Blockly.Block | null): boolean =>
  ws
    .getBlocksByType('my_define', false)
    .some((d) => d !== except && proccodeOf(partsOf(d)) === proccodeOf(cleanParts(parts)));

/** palette entry for a block: <block type="my_call"> with its mutation and empty inputs */
export function callXml(parts: readonly Part[]): string {
  const s = stateOf(parts);
  const m = Blockly.utils.xml.createElement('mutation');
  m.setAttribute('proccode', s.proccode);
  m.setAttribute('argids', JSON.stringify(s.argids));
  m.setAttribute('argnames', JSON.stringify(s.argnames));
  return `<block type="my_call">${Blockly.Xml.domToText(m)}</block>`;
}

/** Keeps define blocks whole while the student edits (an argument dragged out, deleted or replaced). */
export function watchDefines(ws: Blockly.WorkspaceSvg): void {
  ws.addChangeListener((e: Blockly.Events.Abstract) => {
    if (e.isUiEvent || !Blockly.Events.isEnabled() || ws.isDragging()) return;
    if (e.type !== Blockly.Events.BLOCK_MOVE && e.type !== Blockly.Events.BLOCK_DELETE) return;
    const group = Blockly.Events.getGroup();
    Blockly.Events.setGroup(e.group || group || true);
    try {
      for (const d of ws.getBlocksByType('my_define', false)) repairDefine(d);
    } finally {
      Blockly.Events.setGroup(group);
    }
  });
}
