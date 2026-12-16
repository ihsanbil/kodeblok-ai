/* "Make a Block" dialog (My Blocks): the student types the block's name and adds inputs and labels.
   The same dialog edits a block that already exists (right-click → Edit). */
import type * as Blockly from 'blockly/core';
import {
  applyEdit,
  cleanParts,
  createDefine,
  defaultArgName,
  isWarp,
  MAX_PART,
  nameTaken,
  newArgId,
  partsOf,
  setMyBlockEditor,
  type Part
} from '../blocks/myblocks';
import { $, bindModal, toast } from './dom';
import { t } from '../i18n';

let parts: Part[] = [];
let target: { ws: Blockly.WorkspaceSvg; define: Blockly.BlockSvg | null } | null = null;

/** the part being edited: the trash button above the block removes it */
let sel = 0;

/** put the trash button above the block, in line with the part being edited */
function placeTrash() {
  const del = $('mbDel'),
    box = $('mbPrev');
  const part = box.querySelectorAll<HTMLElement>('.mbpart')[sel];
  box.querySelectorAll('.mbpart').forEach((el, k) => el.classList.toggle('sel', k === sel));
  del.hidden = !part || parts.length < 2;
  if (!part || del.hidden) return;
  del.style.left = box.offsetLeft + part.offsetLeft + part.offsetWidth / 2 + 'px';
  del.style.top = box.offsetTop - 48 + 'px';
}

function draw(focus?: number) {
  const box = $('mbPrev');
  box.replaceChildren();
  if (focus !== undefined) sel = focus;
  parts.forEach((p, i) => {
    const w = document.createElement('span');
    w.className = 'mbpart ' + (p.kind === 'l' ? 'mbl' : p.kind === 's' ? 'mbs' : 'mbb');
    const inp = document.createElement('input');
    inp.maxLength = MAX_PART;
    inp.value = p.kind === 'l' ? p.text : p.name;
    inp.setAttribute('aria-label', p.kind === 'l' ? t('Words on the block') : t('Input name'));
    if (p.kind === 'l' && i === 0) inp.placeholder = t('block name');
    const fit = () => (inp.style.width = Math.max(inp.placeholder.length, inp.value.length, 3) + 1 + 'ch');
    fit();
    inp.oninput = () => {
      if (p.kind === 'l') p.text = inp.value;
      else p.name = inp.value;
      fit();
      placeTrash();
    };
    inp.onfocus = () => {
      sel = i;
      placeTrash();
    };
    w.appendChild(inp);
    box.appendChild(w);
  });
  placeTrash();
  if (focus !== undefined) {
    const el = box.querySelectorAll('input')[focus];
    el?.focus();
    el?.select();
  }
}

function open(ws: Blockly.WorkspaceSvg, define: Blockly.BlockSvg | null) {
  target = { ws, define };
  parts = define ? partsOf(define).map((p) => ({ ...p })) : [{ kind: 'l', text: '' }];
  ($('mbWarp') as HTMLInputElement).checked = isWarp(define);
  $('mbTitle').textContent = define ? t('Edit Block') : t('Make a Block');
  $('mbModal').classList.add('on');
  draw(0);
}

function ok(close: () => void) {
  if (!target) return;
  const clean = cleanParts(parts);
  if (!clean.length) {
    toast(t('Give your block a name first.'));
    return;
  }
  if (nameTaken(target.ws, clean, target.define)) {
    toast(t('You already have a block with this name. Choose another name.'));
    return;
  }
  const warp = ($('mbWarp') as HTMLInputElement).checked;
  if (target.define) applyEdit(target.define, clean, warp);
  else createDefine(target.ws, clean, warp);
  close();
}

export function initMakeBlock(): void {
  const close = bindModal('mbModal', 'mbClose', () => (target = null));
  setMyBlockEditor(open);
  $('mbCancel').onclick = close;
  const del = $('mbDel');
  /* keep the focus in the block while the trash button is pressed */
  del.onpointerdown = (e) => e.preventDefault();
  del.onclick = () => {
    if (parts.length < 2) return;
    parts.splice(sel, 1);
    draw(Math.min(sel, parts.length - 1));
  };
  window.addEventListener('resize', () => $('mbModal').classList.contains('on') && placeTrash());
  $('mbOk').onclick = () => ok(close);
  $('mbModal').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Enter' && (e.target as Element).tagName === 'INPUT') ok(close);
  });
  document.querySelectorAll<HTMLButtonElement>('.mbadd button').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.add;
      if (k === 'l') parts.push({ kind: 'l', text: t('label') });
      else if (k === 's' || k === 'b') parts.push({ kind: k, id: newArgId(), name: defaultArgName(k) });
      draw(parts.length - 1);
    };
  });
}
