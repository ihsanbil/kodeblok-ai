/* Scratch's checkboxes beside variables and lists in the palette: a ticked one shows on the stage, from the start of
   every run and in the saved project. The "show variable" blocks still show and hide them while the program runs. */
import * as Blockly from 'blockly/core';
import { setPaletteDecorator } from '../editor/palette';
import { rt } from '../runtime/state';
import { dirty } from '../runtime/stage';
import { project } from '../app/state';
import { scheduleSave } from '../app/project';
import { t } from '../i18n';
import type { Monitor } from '../runtime/model';

const SVG = 'http://www.w3.org/2000/svg';
const KINDS: Record<string, { field: string; kind: Monitor['kind'] }> = {
  variables_get: { field: 'VAR', kind: 'var' },
  ls_get: { field: 'L', kind: 'list' }
};
const same = (a: Monitor) => (b: Monitor) => a.kind === b.kind && a.name === b.name;
const isShown = (m: Monitor) => !!rt.proj?.monitors.some(same(m));

function toggle(m: Monitor, box: SVGGElement) {
  const p = project(),
    on = !isShown(m);
  p.monitors = on ? [...p.monitors, m] : p.monitors.filter((x) => !same(m)(x));
  rt.monitors = on ? [...rt.monitors.filter((x) => !same(m)(x)), m] : rt.monitors.filter((x) => !same(m)(x));
  draw(box, on, m);
  dirty();
  scheduleSave();
}
function draw(box: SVGGElement, on: boolean, m: Monitor) {
  box.setAttribute('aria-checked', String(on));
  box.setAttribute(
    'aria-label',
    t(m.kind === 'var' ? 'Show variable {name} on the stage' : 'Show list {name} on the stage', { name: m.name })
  );
  box.classList.toggle('on', on);
}

/** a checkbox to the right of each variable and list reporter in the palette */
function addBoxes(fws: Blockly.WorkspaceSvg) {
  for (const b of fws.getTopBlocks(false)) {
    const k = KINDS[b.type];
    const name = k && b.getField(k.field)?.getText();
    if (!k || !name) continue;
    const root = b.getSvgRoot();
    root.querySelector(':scope > .kbMon')?.remove();
    const m: Monitor = { kind: k.kind, name },
      { width, height } = b.getHeightWidth();
    const g = document.createElementNS(SVG, 'g');
    g.setAttribute('class', 'kbMon');
    g.setAttribute('role', 'checkbox');
    g.setAttribute('tabindex', '0');
    g.setAttribute('transform', `translate(${width + 8} ${height / 2 - 11})`);
    g.innerHTML =
      '<rect class="kbMonHit" x="-6" y="-6" width="34" height="34" fill="transparent"></rect>' +
      '<rect class="kbMonBox" width="22" height="22" rx="5"></rect>' +
      '<path class="kbMonTick" d="M5.5 11.5l4 4 7-8" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"></path>';
    draw(g, isShown(m), m);
    /* stop the palette from dragging the block out when the box is pressed */
    g.addEventListener('pointerdown', (e) => e.stopPropagation());
    g.addEventListener('click', (e) => {
      e.stopPropagation();
      toggle(m, g);
    });
    g.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      toggle(m, g);
    });
    root.appendChild(g);
  }
}

export const initMonitorBoxes = (): void => setPaletteDecorator(addBoxes);
