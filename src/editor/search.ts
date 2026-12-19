/* Search box at the top of the palette: type a few letters and the blocks whose words match open in the palette. */
import * as Blockly from 'blockly/core';
import { t } from '../i18n';

let index: { xml: string; words: string }[] = [];
let indexOf = '';

/** every palette block of the current toolbox, with the words it shows */
function buildIndex(toolboxXml: string): void {
  if (toolboxXml === indexOf) return;
  indexOf = toolboxXml;
  index = [];
  const dom = Blockly.utils.xml.textToDom(toolboxXml);
  const hw = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    for (const b of Array.from(dom.querySelectorAll('category > block'))) {
      try {
        const blk = Blockly.Xml.domToBlock(b, hw);
        index.push({ xml: Blockly.Xml.domToText(b), words: blk.toString().toLowerCase() });
        blk.dispose(false);
      } catch {
        /* a block that can't be shown here is left out of the search */
      }
    }
  } finally {
    Blockly.Events.enable();
    hw.dispose();
  }
}

export function attachSearch(ws: Blockly.WorkspaceSvg, toolboxXml: () => string): void {
  const box = (ws.getToolbox() as Blockly.Toolbox | null)?.HtmlDiv;
  if (!box || box.querySelector('.blocksearch')) return;
  const wrap = document.createElement('label');
  wrap.className = 'blocksearch';
  const ico = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-search');
  ico.append(use);
  const inp = document.createElement('input');
  inp.type = 'search';
  inp.id = 'blockSearch';
  inp.placeholder = t('Search blocks');
  inp.setAttribute('aria-label', t('Search blocks'));
  inp.autocomplete = 'off';
  wrap.append(ico, inp);
  box.prepend(wrap);
  let timer = 0;
  inp.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const q = inp.value.trim().toLowerCase();
      const tb = ws.getToolbox() as Blockly.Toolbox | null;
      const fly = tb?.getFlyout();
      if (!tb || !fly) return;
      if (!q) {
        fly.hide();
        return;
      }
      tb.clearSelection();
      buildIndex(toolboxXml());
      const hits = index.filter((e) => e.words.includes(q)).slice(0, 40);
      const contents: Blockly.utils.toolbox.FlyoutItemInfoArray = hits.length
        ? hits.map((h) => ({ kind: 'block', blockxml: h.xml }))
        : [{ kind: 'label', text: t('No blocks match “{q}”', { q: inp.value.trim() }) }];
      fly.show(contents);
    }, 150);
  });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      inp.value = '';
      (ws.getToolbox() as Blockly.Toolbox | null)?.getFlyout()?.hide();
    }
  });
}
