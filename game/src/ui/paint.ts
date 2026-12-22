/* Paint editor for costumes (ROADMAP 0C.1, part 1: bitmap tools).
   One picture (320x320 for costumes, 480x360 for backdrops): select, brush, eraser, paint bucket, text, line, circle, rectangle; fill and outline colours,
   thickness, undo/redo, flip, clear and zoom. Every finished stroke is handed to `commit` as a PNG data URI. */
import { $, $in } from './dom';
import {
  alphaBounds,
  floodFill,
  gripPoints,
  halfSize,
  hexToRgba,
  inside,
  rotateBox,
  scaleBox,
  SCALE_GRIPS,
  toWorld,
  type Box,
  type Grip
} from './paintcore';

/** costumes are square; backdrops have the stage's shape */
export const COSTUME_SIZE: Size = [320, 320];
export const BACKDROP_SIZE: Size = [480, 360];
type Size = [number, number];
let W = 320,
  H = 320;
/** a clear 1x1 picture: the start of a new painted costume */
export const BLANK_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
type Tool = 'select' | 'brush' | 'eraser' | 'fill' | 'text' | 'line' | 'circle' | 'rect';
const TOOLS: readonly Tool[] = ['select', 'brush', 'eraser', 'fill', 'text', 'line', 'circle', 'rect'];
const MAX_UNDO = 30;

let can: HTMLCanvasElement, over: HTMLCanvasElement, cx: CanvasRenderingContext2D, ox: CanvasRenderingContext2D;
let tool: Tool = 'brush';
let commit: (uri: string) => void = () => {};
let undo: ImageData[] = [],
  redo: ImageData[] = [];
let zoom = 0; /* 0 = fit the space */
let loadNo = 0;

const fill = () => $in('pFill').value;
const line = () => $in('pLine').value;
const thick = () => Math.max(1, Math.min(40, Number($in('pThick').value) || 1));
const snap = () => cx.getImageData(0, 0, W, H);

/** the picture as it is now, with a lifted part drawn where it floats */
export function paintPng(): string {
  if (!sel) return can.toDataURL('image/png');
  const t = document.createElement('canvas');
  t.width = W;
  t.height = H;
  const g = t.getContext('2d');
  if (!g) return can.toDataURL('image/png');
  g.drawImage(can, 0, 0);
  paintSel(g, sel);
  return t.toDataURL('image/png');
}
function save() {
  commit(paintPng());
  updateButtons();
}
/** remember the picture before a change, so it can be undone */
function before() {
  undo.push(snap());
  if (undo.length > MAX_UNDO) undo.shift();
  redo = [];
}
function updateButtons() {
  $<HTMLButtonElement>('pUndo').disabled = !undo.length;
  $<HTMLButtonElement>('pRedo').disabled = !redo.length;
}
function step(from: ImageData[], to: ImageData[]) {
  const s = from.pop();
  if (!s) return;
  to.push(snap());
  cx.putImageData(s, 0, 0);
  save();
}

function setTool(t: Tool) {
  if (t !== 'select') endSelection();
  tool = t;
  over.style.cursor = '';
  showSelButtons();
  document
    .querySelectorAll<HTMLElement>('.ptools button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
  $('pBoard').dataset.tool = t;
  finishText();
}

/** the board is drawn bigger than the picture; zoom 0 fits it to the free space */
function fitZoom(): number {
  const w = $('pWrap');
  const k = Math.min((w.clientWidth - 24) / W, (w.clientHeight - 24) / H);
  return Math.max(0.5, Math.floor(k * 8) / 8);
}
export function layoutPaint(): void {
  const z = zoom || fitZoom(),
    b = $('pBoard');
  b.style.width = W * z + 'px';
  b.style.height = H * z + 'px';
}
function setZoom(z: number) {
  zoom = Math.max(0.5, Math.min(4, z));
  layoutPaint();
  if (sel) drawSel(); /* handles keep their size on screen */
}

/** picture coordinates of a pointer event */
function point(e: PointerEvent | MouseEvent): [number, number] {
  const r = over.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
}

function shape(g: CanvasRenderingContext2D, t: Tool, x0: number, y0: number, x1: number, y1: number, square: boolean) {
  if (square) {
    const s = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    x1 = x0 + Math.sign(x1 - x0 || 1) * s;
    y1 = y0 + Math.sign(y1 - y0 || 1) * s;
  }
  g.lineWidth = thick();
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = line();
  g.fillStyle = fill();
  g.beginPath();
  if (t === 'line') {
    g.strokeStyle = line();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    return;
  }
  if (t === 'rect') g.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  else g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

/* ---------- select: drag a box round part of the picture (or tap to take the whole drawing),
   then move it, resize it from its handles, turn it, flip, duplicate or delete it ---------- */
type Sel = Box & { img: HTMLCanvasElement };
let sel: Sel | null = null;
/** whether the lifted part was moved, resized, turned, flipped or copied since it was lifted */
let selChanged = false;
let selDrag: {
  grip: Grip | 'marquee';
  id: number;
  x0: number;
  y0: number;
  b0: Sel | null;
  a0: number;
  moved: boolean;
} | null = null;
const HANDLE = 9; /* handle radius and turn-handle gap, in screen pixels */
/** picture pixels per screen pixel, so handles stay the same size at every zoom */
const unit = () => W / (over.getBoundingClientRect().width || W);
const cssVar = (name: string, or: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || or;
/* the theme's accent fills the turn handle; lines and rims use the dark ink so they show on any picture */
const accent = () => cssVar('--blue', '#3D7BE0');
const ink = () => cssVar('--ink', '#1B2540');
/** handles near the edge are drawn (and caught) just inside the picture */
const keepIn = ([x, y]: [number, number], r: number): [number, number] => [
  Math.min(Math.max(x, r), W - r),
  Math.min(Math.max(y, r), H - r)
];

/** costumes have a centre the sprite turns round and stands on; backdrops do not */
const hasCenter = () => W === H;
const SNAP = 10; /* how near the centre (screen pixels) a moved part jumps onto it */
function markCenter(on: boolean) {
  document.getElementById('pCenter')?.classList.toggle('on', on);
}
/** a part moved near the costume's centre lands exactly on it */
function snapToCenter(b: Box): Box {
  const near = hasCenter() && Math.hypot(b.x - W / 2, b.y - H / 2) <= SNAP * unit();
  markCenter(near);
  return near ? { ...b, x: W / 2, y: H / 2 } : b;
}

function paintSel(g: CanvasRenderingContext2D, b: Sel) {
  g.save();
  /* an unturned part at its own size lands on whole pixels, so moving it never blurs it */
  const crisp = b.rot === 0 && Math.abs(b.sx) === 1 && Math.abs(b.sy) === 1,
    px = (c: number, n: number) => (crisp ? Math.round(c - n / 2) + n / 2 : c);
  g.translate(px(b.x, b.w), px(b.y, b.h));
  g.rotate(b.rot);
  g.scale(b.sx, b.sy);
  g.drawImage(b.img, -b.w / 2, -b.h / 2);
  g.restore();
}
function drawSel(marquee?: [number, number, number, number]) {
  ox.clearRect(0, 0, W, H);
  const k = unit(),
    blue = accent(),
    dark = ink();
  /* a dashed dark line over a white one: easy to see on light and dark drawings alike */
  const dashed = (draw: () => void) => {
    ox.lineWidth = 3 * k;
    ox.setLineDash([]);
    ox.strokeStyle = 'rgba(255,255,255,.9)';
    draw();
    ox.lineWidth = 1.5 * k;
    ox.setLineDash([5 * k, 4 * k]);
    ox.strokeStyle = dark;
    draw();
  };
  if (marquee) {
    const [x0, y0, x1, y1] = marquee,
      x = Math.min(x0, x1),
      y = Math.min(y0, y1),
      w = Math.abs(x1 - x0),
      h = Math.abs(y1 - y0);
    ox.save();
    ox.fillStyle = 'rgba(27,37,64,.06)';
    ox.fillRect(x, y, w, h);
    dashed(() => ox.strokeRect(x, y, w, h));
    ox.restore();
  }
  if (!sel) return;
  paintSel(ox, sel);
  const [hw, hh] = halfSize(sel),
    r = HANDLE * k;
  ox.save();
  ox.translate(sel.x, sel.y);
  ox.rotate(sel.rot);
  dashed(() => ox.strokeRect(-hw, -hh, hw * 2, hh * 2));
  /* the part's own middle: lay it on the costume's centre to centre the sprite */
  ox.beginPath();
  ox.arc(0, 0, 3.2 * k, 0, Math.PI * 2);
  ox.fillStyle = '#fff';
  ox.fill();
  ox.lineWidth = 1.5 * k;
  ox.setLineDash([]);
  ox.strokeStyle = dark;
  ox.stroke();
  ox.restore();
  const g = gripPoints(sel, HANDLE * 3 * k);
  const s = keepIn(toWorld(sel, 0, hh), r),
    rot = keepIn(g.rot, r);
  ox.save();
  ox.strokeStyle = dark;
  ox.lineWidth = 1.5 * k;
  ox.beginPath();
  ox.moveTo(...s);
  ox.lineTo(...rot);
  ox.stroke();
  for (const name of [...SCALE_GRIPS, 'rot'] as const) {
    const [x, y] = keepIn(g[name as Exclude<Grip, 'move'>], r);
    ox.beginPath();
    ox.arc(x, y, name === 'rot' ? r : r * 0.75, 0, Math.PI * 2);
    ox.fillStyle = name === 'rot' ? blue : '#fff';
    ox.fill();
    ox.stroke();
    if (name === 'rot') {
      /* a little turn arrow inside the handle */
      ox.lineWidth = 1.6 * k;
      ox.beginPath();
      ox.arc(x, y, r * 0.5, -Math.PI * 0.9, Math.PI * 0.5);
      ox.stroke();
      ox.lineWidth = 1.5 * k;
    }
  }
  ox.restore();
}
/** which handle (or the box itself) is under the pointer */
function hitSel(px: number, py: number): Grip | null {
  if (!sel) return null;
  const k = unit(),
    r = HANDLE * k * 1.4,
    g = gripPoints(sel, HANDLE * 3 * k);
  for (const name of ['rot', ...SCALE_GRIPS] as const) {
    const [x, y] = keepIn(g[name as Exclude<Grip, 'move'>], HANDLE * k);
    if (Math.hypot(px - x, py - y) <= r) return name as Grip;
  }
  return inside(sel, px, py) ? 'move' : null;
}
const CURSOR: Record<Grip, string> = {
  move: 'move',
  rot: 'grab',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize'
};

/** take a part of the picture off the page so it can be moved; trimmed to what is drawn there */
function lift(x0: number, y0: number, x1: number, y1: number): boolean {
  const x = Math.max(0, Math.floor(Math.min(x0, x1))),
    y = Math.max(0, Math.floor(Math.min(y0, y1))),
    w = Math.min(W, Math.ceil(Math.max(x0, x1))) - x,
    h = Math.min(H, Math.ceil(Math.max(y0, y1))) - y;
  if (w < 1 || h < 1) return false;
  const area = cx.getImageData(x, y, w, h),
    bb = alphaBounds(area.data, w, h);
  if (!bb) return false;
  const [bx, by, bw, bh] = bb;
  const img = document.createElement('canvas');
  img.width = bw;
  img.height = bh;
  img.getContext('2d')?.putImageData(cx.getImageData(x + bx, y + by, bw, bh), 0, 0);
  before();
  cx.clearRect(x + bx, y + by, bw, bh);
  sel = { img, x: x + bx + bw / 2, y: y + by + bh / 2, w: bw, h: bh, sx: 1, sy: 1, rot: 0 };
  selChanged = false;
  showSelButtons();
  drawSel();
  return true;
}
/** put the lifted part back down on the picture */
export function endSelection(): void {
  if (!sel || !cx) return;
  if (selChanged) paintSel(cx, sel);
  else {
    /* only looked at: put the picture back as it was, with no edit and nothing to undo */
    const was = undo.pop();
    if (was) cx.putImageData(was, 0, 0);
    else paintSel(cx, sel);
  }
  const changed = selChanged;
  sel = null;
  selDrag = null;
  selChanged = false;
  markCenter(false);
  ox.clearRect(0, 0, W, H);
  showSelButtons();
  if (changed) save();
  else updateButtons();
}
function deleteSelection() {
  if (!sel) return;
  sel = null;
  selChanged = false;
  markCenter(false);
  ox.clearRect(0, 0, W, H);
  showSelButtons();
  save();
}
function duplicateSelection() {
  if (!sel) return;
  selChanged = true;
  paintSel(cx, sel); /* the copy stays where it was, the lifted part moves a little */
  const k = 16;
  sel.x = Math.min(W, sel.x + k);
  sel.y = Math.min(H, sel.y + k);
  drawSel();
  save();
}
/** move the lifted part so its middle sits on the picture's centre */
function centerSelection() {
  if (!sel) return;
  if (sel.x === W / 2 && sel.y === H / 2) return markCenter(true);
  sel.x = W / 2;
  sel.y = H / 2;
  selChanged = true;
  markCenter(true);
  drawSel();
  save();
}
function flipSelection(h: boolean) {
  if (!sel) return;
  const t = document.createElement('canvas');
  t.width = sel.w;
  t.height = sel.h;
  const g = t.getContext('2d');
  if (!g) return;
  g.translate(h ? sel.w : 0, h ? 0 : sel.h);
  g.scale(h ? -1 : 1, h ? 1 : -1);
  g.drawImage(sel.img, 0, 0);
  sel.img = t;
  selChanged = true;
  drawSel();
  save();
}
/** with the select tool, Duplicate and Delete take the place of the colours and thickness in the same row,
 *  so the picture never jumps; they are usable only while a part is lifted */
function showSelButtons() {
  const g = document.getElementById('pSelBtns');
  if (!g) return;
  g.hidden = tool !== 'select';
  $('paint').dataset.tool = tool;
  for (const id of ['pSelCenter', 'pSelDup', 'pSelDel']) $<HTMLButtonElement>(id).disabled = !sel;
}

function selDown(e: PointerEvent, x: number, y: number) {
  const hit = hitSel(x, y);
  if (sel && hit) {
    selDrag = {
      grip: hit,
      id: e.pointerId,
      x0: x,
      y0: y,
      b0: { ...sel },
      a0: Math.atan2(y - sel.y, x - sel.x),
      moved: false
    };
    if (hit === 'rot') over.style.cursor = 'grabbing';
  } else {
    endSelection(); /* a press outside puts the part down and starts a new box */
    selDrag = { grip: 'marquee', id: e.pointerId, x0: x, y0: y, b0: null, a0: 0, moved: false };
  }
  over.setPointerCapture(e.pointerId);
}
function selMove(e: PointerEvent, x: number, y: number) {
  if (!selDrag || e.pointerId !== selDrag.id) {
    if (!selDrag) {
      const hit = hitSel(x, y);
      over.style.cursor = hit ? CURSOR[hit] : '';
    }
    return;
  }
  const d = selDrag;
  if (Math.hypot(x - d.x0, y - d.y0) > 1.5 * unit()) d.moved = true;
  if (d.grip === 'marquee') return drawSel([d.x0, d.y0, x, y]);
  if (!sel || !d.b0) return;
  const img = sel.img;
  let b: Box;
  if (d.grip === 'move') b = snapToCenter({ ...d.b0, x: d.b0.x + x - d.x0, y: d.b0.y + y - d.y0 });
  else if (d.grip === 'rot') b = rotateBox(d.b0, d.a0, x, y);
  else b = scaleBox(d.b0, d.grip, x, y);
  sel = { ...b, img };
  drawSel();
}
function selUp(e: PointerEvent, x: number, y: number) {
  const d = selDrag;
  if (!d || e.pointerId !== d.id) return;
  selDrag = null;
  if (d.grip === 'marquee') {
    ox.clearRect(0, 0, W, H);
    /* a tap takes the whole drawing; a drag takes what is inside the box */
    if (d.moved) lift(d.x0, d.y0, x, y);
    else lift(0, 0, W, H);
    return;
  }
  over.style.cursor = CURSOR[d.grip];
  if (sel?.x !== W / 2 || sel?.y !== H / 2) markCenter(false);
  if (d.moved) {
    selChanged = true;
    save();
  }
}
function selKey(e: KeyboardEvent) {
  if (!sel) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  const step = e.shiftKey ? 10 : 1;
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step]
  };
  if (e.key === 'Delete' || e.key === 'Backspace') deleteSelection();
  else if (e.key === 'Escape' || e.key === 'Enter') endSelection();
  else if (moves[e.key]) {
    const [dx, dy] = moves[e.key] ?? [0, 0];
    sel.x += dx;
    sel.y += dy;
    markCenter(hasCenter() && sel.x === W / 2 && sel.y === H / 2);
    selChanged = true;
    drawSel();
    save();
  } else return;
  /* these keys belong to the picture now, not to "when key pressed" scripts */
  e.preventDefault();
  e.stopImmediatePropagation();
}

/* ---------- text: typed into a box on the picture, drawn when Enter is pressed or the box is left ---------- */
let textAt: [number, number] | null = null;
function startText(x: number, y: number) {
  finishText();
  textAt = [x, y];
  const t = $in('pText'),
    r = over.getBoundingClientRect(),
    k = r.width / W;
  t.hidden = false;
  t.value = '';
  t.style.left = x * k + 'px';
  t.style.top = y * k + 'px';
  t.style.fontSize = Math.round(textPx() * k) + 'px';
  t.style.color = fill();
  t.focus();
}
const textPx = () => Math.max(12, thick() * 3);
function finishText() {
  const t = document.getElementById('pText') as HTMLInputElement | null;
  if (!t || t.hidden || !textAt) return;
  const s = t.value.trim(),
    [x, y] = textAt;
  t.hidden = true;
  textAt = null;
  if (!s) return;
  before();
  cx.fillStyle = fill();
  cx.textBaseline = 'top';
  cx.font = `700 ${textPx()}px "DM Sans", system-ui, sans-serif`;
  cx.fillText(s, x, y);
  save();
}

/** show a picture in the editor; `onCommit` gets the new PNG after every change */
export function openPaint(src: string, onCommit: (uri: string) => void, size: Size = COSTUME_SIZE): void {
  finishText();
  endSelection();
  [W, H] = size;
  for (const c of [can, over]) {
    c.width = W; /* also clears the picture */
    c.height = H;
  }
  $('pBoard').dataset.shape = W === H ? 'square' : 'wide';
  commit = () => {};
  undo = [];
  redo = [];
  updateButtons();
  cx.clearRect(0, 0, W, H);
  layoutPaint();
  const no = ++loadNo;
  const done = () => {
    if (no === loadNo) commit = onCommit;
  };
  if (!src) return done();
  const im = new Image();
  im.onload = () => {
    if (no !== loadNo) return;
    /* fit inside the square, keeping its shape */
    const iw = im.naturalWidth || W,
      ih = im.naturalHeight || H,
      k = Math.min(W / iw, H / ih);
    cx.drawImage(im, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
    done();
  };
  im.onerror = done;
  im.src = src;
}

export function initPaint(): void {
  can = $<HTMLCanvasElement>('pCan');
  over = $<HTMLCanvasElement>('pOver');
  const g1 = can.getContext('2d', { willReadFrequently: true }),
    g2 = over.getContext('2d');
  if (!g1 || !g2) return;
  cx = g1;
  ox = g2;
  document.querySelectorAll<HTMLButtonElement>('.ptools button').forEach((b) => {
    b.onclick = () => {
      const t = b.dataset.tool as Tool;
      if (TOOLS.includes(t)) setTool(t);
    };
  });
  setTool('brush');

  let down: { x: number; y: number; id: number } | null = null;
  over.onpointerdown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const [x, y] = point(e);
    if (tool === 'select') return selDown(e, x, y);
    if (tool === 'text') {
      e.preventDefault(); /* keep the focus in the text box that opens now */
      return startText(x, y);
    }
    if (tool === 'fill') {
      const img = snap();
      const old = new Uint8ClampedArray(img.data);
      if (floodFill(img.data, W, H, x, y, hexToRgba(fill()))) {
        undo.push(new ImageData(old, W, H));
        if (undo.length > MAX_UNDO) undo.shift();
        redo = [];
        cx.putImageData(img, 0, 0);
        save();
      }
      return;
    }
    over.setPointerCapture(e.pointerId);
    down = { x, y, id: e.pointerId };
    before();
    if (tool === 'brush' || tool === 'eraser') {
      cx.save();
      cx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
      cx.strokeStyle = cx.fillStyle = fill();
      cx.lineWidth = tool === 'eraser' ? thick() * 2 : thick();
      cx.lineCap = cx.lineJoin = 'round';
      cx.beginPath();
      cx.arc(x, y, cx.lineWidth / 2, 0, Math.PI * 2);
      cx.fill();
      cx.beginPath();
      cx.moveTo(x, y);
    }
  };
  over.onpointermove = (e) => {
    if (tool === 'select') return selMove(e, ...point(e));
    if (!down || e.pointerId !== down.id) return;
    const [x, y] = point(e);
    if (tool === 'brush' || tool === 'eraser') {
      cx.lineTo(x, y);
      cx.stroke();
      cx.beginPath();
      cx.moveTo(x, y);
    } else {
      ox.clearRect(0, 0, W, H);
      shape(ox, tool, down.x, down.y, x, y, e.shiftKey);
    }
  };
  const up = (e: PointerEvent) => {
    if (tool === 'select') return selUp(e, ...point(e));
    if (!down || e.pointerId !== down.id) return;
    const [x, y] = point(e);
    if (tool === 'brush' || tool === 'eraser') cx.restore();
    else {
      ox.clearRect(0, 0, W, H);
      if (Math.hypot(x - down.x, y - down.y) < 2) {
        undo.pop(); /* a tap without dragging draws nothing */
        down = null;
        return;
      }
      shape(cx, tool, down.x, down.y, x, y, e.shiftKey);
    }
    down = null;
    save();
  };
  over.onpointerup = up;
  over.onpointercancel = up;

  const t = $in('pText');
  t.onkeydown = (e) => {
    if (e.key === 'Enter') finishText();
    else if (e.key === 'Escape') {
      t.value = '';
      finishText();
    }
    e.stopPropagation(); /* typed letters must not start "when key pressed" scripts */
  };
  t.onblur = finishText;

  $('pUndo').onclick = () => {
    endSelection(); /* the whole move, resize and turn comes back as one step */
    step(undo, redo);
  };
  $('pRedo').onclick = () => {
    endSelection();
    step(redo, undo);
  };
  $('pSelCenter').onclick = centerSelection;
  $('pSelDup').onclick = duplicateSelection;
  $('pSelDel').onclick = deleteSelection;
  addEventListener('keydown', selKey, true);
  const flip = (h: boolean) => {
    if (sel) return flipSelection(h);
    before();
    const img = snap(),
      tmp = document.createElement('canvas');
    tmp.width = W;
    tmp.height = H;
    tmp.getContext('2d')?.putImageData(img, 0, 0);
    cx.save();
    cx.clearRect(0, 0, W, H);
    cx.translate(h ? W : 0, h ? 0 : H);
    cx.scale(h ? -1 : 1, h ? 1 : -1);
    cx.drawImage(tmp, 0, 0);
    cx.restore();
    save();
  };
  $('pFlipH').onclick = () => flip(true);
  $('pFlipV').onclick = () => flip(false);
  $('pClear').onclick = () => {
    endSelection();
    before();
    cx.clearRect(0, 0, W, H);
    save();
  };
  $('pZin').onclick = () => setZoom((zoom || fitZoom()) * 1.25);
  $('pZout').onclick = () => setZoom((zoom || fitZoom()) / 1.25);
  $('pZreset').onclick = () => {
    zoom = 0;
    layoutPaint();
  };
  addEventListener('resize', () => {
    if (!zoom) layoutPaint();
    if (sel) drawSel();
  });
  updateButtons();
}
