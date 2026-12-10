/* Paint editor for costumes (ROADMAP 0C.1, part 1: bitmap tools).
   One picture (320x320 for costumes, 480x360 for backdrops): brush, eraser, paint bucket, text, line, circle, rectangle; fill and outline colours,
   thickness, undo/redo, flip, clear and zoom. Every finished stroke is handed to `commit` as a PNG data URI. */
import { $, $in } from './dom';
import { floodFill, hexToRgba } from './paintcore';

/** costumes are square; backdrops have the stage's shape */
export const COSTUME_SIZE: Size = [320, 320];
export const BACKDROP_SIZE: Size = [480, 360];
type Size = [number, number];
let W = 320,
  H = 320;
/** a clear 1x1 picture: the start of a new painted costume */
export const BLANK_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
type Tool = 'brush' | 'eraser' | 'fill' | 'text' | 'line' | 'circle' | 'rect';
const TOOLS: readonly Tool[] = ['brush', 'eraser', 'fill', 'text', 'line', 'circle', 'rect'];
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

/** the picture as it is now */
export const paintPng = (): string => can.toDataURL('image/png');
function save() {
  commit(can.toDataURL('image/png'));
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
  tool = t;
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

  $('pUndo').onclick = () => step(undo, redo);
  $('pRedo').onclick = () => step(redo, undo);
  const flip = (h: boolean) => {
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
  });
  updateButtons();
}
