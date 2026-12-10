/* "Make a Block" dialog (My Blocks): the student types the block's name and adds inputs and labels.
   The same dialog edits a block that already exists (right-click → Edit). */
import type * as Blockly from 'blockly/core';
import {
  applyEdit,
  cleanParts,
  createDefine,
  defaultArgName,
  MAX_PART,
  nameTaken,
  newArgId,
  partsOf,
  setMyBlockEditor,
  type Part
} from '../blocks/myblocks';
import { $, bindModal, icon, toast } from './dom';
import { t } from '../i18n';

let parts: Part[] = [];
let target: { ws: Blockly.WorkspaceSvg; define: Blockly.BlockSvg | null } | null = null;

function draw(focus?: number) {
  const box = $('mbPrev');
  box.replaceChildren();
  parts.forEach((p, i) => {
    const w = document.createElement('span');
    w.className = 'mbpart ' + (p.kind === 'l' ? 'mbl' : p.kind === 's' ? 'mbs' : 'mbb');
    const inp = document.createElement('input');
    inp.maxLength = MAX_PART;
    inp.value = p.kind === 'l' ? p.text : p.name;
    inp.setAttribute('aria-label', p.kind === 'l' ? t('Words on the block') : t('Input name'));
    if (p.kind === 'l' && i === 0) inp.placeholder = t('block name');
    const fit = () => (inp.style.width = Math.max(inp.placeholder.length, inp.value.length, 3) + 2 + 'ch');
    fit();
    inp.oninput = () => {
      if (p.kind === 'l') p.text = inp.value;
      else p.name = inp.value;
      fit();
    };
    w.appendChild(inp);
    if (parts.length > 1) {
      const d = document.createElement('button');
      d.type = 'button';
      d.className = 'mbdel';
      d.setAttribute('aria-label', t('Remove'));
      d.innerHTML = icon('x');
      d.onclick = () => {
        parts.splice(i, 1);
        draw();
      };
      w.appendChild(d);
    }
    box.appendChild(w);
  });
  if (focus !== undefined) {
    const el = box.querySelectorAll('input')[focus];
    el?.focus();
    el?.select();
  }
}

function open(ws: Blockly.WorkspaceSvg, define: Blockly.BlockSvg | null) {
  target = { ws, define };
  parts = define ? partsOf(define).map((p) => ({ ...p })) : [{ kind: 'l', text: '' }];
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
  if (target.define) applyEdit(target.define, clean);
  else createDefine(target.ws, clean);
  close();
}

export function initMakeBlock(): void {
  const close = bindModal('mbModal', 'mbClose', () => (target = null));
  setMyBlockEditor(open);
  $('mbCancel').onclick = close;
  $('mbOk').onclick = () => ok(close);
  $('mbModal').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'Enter' && (e.target as Element).tagName === 'INPUT') ok(close);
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
