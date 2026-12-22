/* Guided components UI (R4.6, ADR-0011): gallery, cards, pin picker and wiring checklist in the
   Components panel, plus the component bench with labelled wires inside the simulator host, so the
   bench stays visible next to the Console on desktop. Components are chosen manually; nothing here
   claims a part was detected or that a physical circuit is safe. */
import { app } from '../app/state';
import {
  COMPONENT_CATALOG,
  MAX_COMPONENTS,
  componentDefinition,
  createComponentInstance,
  primaryTerminal,
  suggestedPins,
  validateComponentWiring,
  type ComponentDefinition
} from '../components/catalog';
import { componentShow } from '../components/state';
import { boardById, type BoardProfile, type PinProfile } from '../hardware/boards';
import type { ComponentInstance, ComponentType } from '../project/components';
import { isActive, pinState, simulatorAnalog, simulatorDigital } from '../runtime/engine';
import { ws } from '../editor/workspace';
import { t } from '../i18n';
import { esc, toast } from './dom';

let onChange: () => void = () => {};
let galleryOpen = false;
let picker: { mode: 'add' | 'change'; type: ComponentType; componentId?: string; pin?: string } | null = null;
let deleteId: string | null = null;
let checklistOpen = false;
let wireQueued = false;

export function initComponents(changed: () => void): void {
  onChange = changed;
  window.addEventListener('resize', queueWires);
  const sim = document.getElementById('simHost');
  if (sim && 'ResizeObserver' in window) new ResizeObserver(queueWires).observe(sim);
}

const boardProfile = (): BoardProfile => boardById(app.proj?.board ?? '');
const components = (): ComponentInstance[] => app.proj?.components ?? [];
const padOf = (b: BoardProfile, physicalId: string): PinProfile | undefined =>
  b.pinProfiles.find((p) => p.physicalId === physicalId);
const pinLabel = (b: BoardProfile, physicalId: string): string => padOf(b, physicalId)?.id ?? physicalId;
const isSignalRole = (role: string) => role !== 'power' && role !== 'ground';
const primaryTerm = (c: ComponentInstance) => {
  const p = primaryTerminal(componentDefinition(c.type));
  return p ? c.terminals.find((x) => x.id === p.id) : undefined;
};
const showOf = (c: ComponentInstance) =>
  componentShow(c, components(), (physicalId) => pinState(pinLabel(boardProfile(), physicalId)), isActive());

/* ---------- simulator inputs ---------- */

/** Give an input component a starting simulator value, unless the student already set one. */
function applyInputDefault(c: ComponentInstance): void {
  const b = boardProfile();
  const term = primaryTerm(c);
  if (!term) return;
  const label = pinLabel(b, term.physicalId);
  const ps = pinState(label);
  const kind = componentDefinition(c.type).control.kind;
  if ((kind === 'analog-slider' || kind === 'light-slider') && !ps?.input?.analogRaw)
    simulatorAnalog(label, Math.round(b.analogMax / 2));
  if (kind === 'press-and-hold' && (ps?.input?.digital === undefined || ps?.input?.digital === null))
    simulatorDigital(label, c.settings.activeLevel === 'low' ? 1 : 0);
  if (kind === 'motion-switch' && (ps?.input?.digital === undefined || ps?.input?.digital === null))
    simulatorDigital(label, c.settings.activeLevel === 'low' ? 1 : 0);
}

/** Release a simulator input when its component goes away or moves pin, unless another component uses it. */
function releaseInput(physicalId: string, exceptId?: string): void {
  const stillUsed = components().some(
    (c) => c.id !== exceptId && c.terminals.some((x) => isSignalRole(x.role) && x.physicalId === physicalId)
  );
  if (stillUsed) return;
  const label = pinLabel(boardProfile(), physicalId);
  simulatorAnalog(label, null);
  simulatorDigital(label, null);
}

function mutate(next: ComponentInstance[]): void {
  if (!app.proj) return;
  app.proj.components = next;
  renderComponents();
  onChange();
}

/* ---------- component art (original simple SVG) ---------- */

function artSvg(c: ComponentInstance): string {
  const glow = '<circle class="comp-glow" cx="30" cy="24" r="17"/>';
  const body: Record<ComponentType, string> = {
    led: `${glow}<path d="M22 30a8 9 0 1 1 16 0v6H22z"/><path d="M25 36v10M35 36v7"/>`,
    relay:
      '<rect x="12" y="14" width="36" height="24" rx="3"/><path d="M18 26h10M32 26l8-6"/><circle cx="18" cy="26" r="2"/><circle cx="42" cy="26" r="2"/>',
    'low-voltage-lamp': `${glow}<circle cx="30" cy="24" r="11"/><path d="M25 36h10M27 41h6"/>`,
    'active-buzzer':
      '<circle cx="30" cy="26" r="13"/><circle cx="30" cy="26" r="3"/><path d="M48 18a10 10 0 0 1 0 16M52 14a15 15 0 0 1 0 24"/>',
    'passive-buzzer':
      '<circle cx="28" cy="26" r="13"/><path d="M46 16v14M46 16l8-3v14"/><circle cx="42" cy="32" r="4"/><circle cx="50" cy="29" r="4"/>',
    button: '<rect x="14" y="18" width="32" height="20" rx="4"/><circle cx="30" cy="28" r="7"/>',
    potentiometer: '<circle cx="30" cy="27" r="14"/><path d="M30 27l8-8"/><path d="M20 44v-6M30 45v-5M40 44v-6"/>',
    ldr: '<circle cx="30" cy="25" r="12"/><path d="M22 19l16 12M22 31l16-12M24 40v6M36 40v6"/>',
    mq2: '<rect x="16" y="12" width="28" height="26" rx="4"/><path d="M22 20h16M22 26h16M22 32h16M24 38v8M36 38v8"/>',
    pir: '<path d="M16 38a16 16 0 0 1 28 0z"/><path d="M23 30a9 9 0 0 1 14 0M30 38v8"/>'
  };
  return `<svg class="comp-art" viewBox="0 0 60 50" aria-hidden="true">${body[c.type]}</svg>`;
}

/* ---------- status sync (called on every runtime change) ---------- */

export function componentsChanged(): void {
  for (const c of components()) {
    const show = showOf(c);
    document.querySelectorAll<HTMLElement>(`[data-comp-status-for="${CSS.escape(c.id)}"]`).forEach((el) => {
      el.dataset.state = show.state;
      el.dataset.brightness = String(show.brightness);
      el.textContent =
        t(show.label) + (show.raw !== null && show.state !== 'on' && show.state !== 'off' ? ` ${show.raw}` : '');
    });
    document
      .querySelectorAll<HTMLElement>(`[data-testid="component-bench-item"][data-component-id="${CSS.escape(c.id)}"]`)
      .forEach((el) => {
        el.style.setProperty('--glow', String(show.brightness / 100));
        el.dataset.state = show.state;
      });
    const term = primaryTerm(c);
    if (term && show.raw !== null) {
      const slider = document.querySelector<HTMLInputElement>(
        `[data-testid="component-slider"][data-component-id="${CSS.escape(c.id)}"]`
      );
      if (slider && document.activeElement !== slider) slider.value = String(show.raw);
      const num = document.querySelector<HTMLInputElement>(
        `[data-testid="component-value-input"][data-component-id="${CSS.escape(c.id)}"]`
      );
      if (num && document.activeElement !== num) num.value = String(show.raw);
      const val = document.querySelector<HTMLElement>(
        `[data-testid="component-value"][data-component-id="${CSS.escape(c.id)}"]`
      );
      if (val) val.textContent = String(show.raw);
    }
  }
  queueWires();
}

/* ---------- wires ---------- */

function queueWires(): void {
  if (wireQueued) return;
  wireQueued = true;
  requestAnimationFrame(() => {
    wireQueued = false;
    drawWires();
  });
}

function drawWires(): void {
  const host = document.getElementById('simHost');
  const svg = host?.querySelector<SVGSVGElement>('.comp-wires');
  const labels = host?.querySelector<HTMLElement>('.comp-wire-labels');
  if (!host || !svg || !labels) return;
  const b = boardProfile();
  const hostRect = host.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${hostRect.width} ${hostRect.height}`);
  const paths: string[] = [];
  const chips: string[] = [];
  for (const c of components()) {
    for (const term of c.terminals) {
      const pad = host.querySelector<HTMLElement>(`[data-physical-id="${CSS.escape(term.physicalId)}"]`);
      const dot = host.querySelector<HTMLElement>(
        `[data-testid="component-bench-item"][data-component-id="${CSS.escape(c.id)}"] [data-terminal-dot="${CSS.escape(term.id)}"]`
      );
      if (!pad || !dot) continue;
      const pr = pad.getBoundingClientRect();
      const dr = dot.getBoundingClientRect();
      const x1 = pr.left + pr.width / 2 - hostRect.left;
      const y1 = pr.top + pr.height / 2 - hostRect.top;
      const x2 = dr.left + dr.width / 2 - hostRect.left;
      const y2 = dr.top + dr.height / 2 - hostRect.top;
      const midY = Math.max(y1, y2) + 18;
      const kind = term.role === 'power' ? 'power' : term.role === 'ground' ? 'ground' : 'signal';
      const label = `${pinLabel(b, term.physicalId)} → ${term.id.toUpperCase()}`;
      paths.push(
        `<path class="comp-wire ${kind}" data-testid="component-wire" data-component-id="${esc(c.id)}" data-terminal-id="${esc(term.id)}" data-from-pin="${esc(pinLabel(b, term.physicalId))}" data-to-terminal="${esc(term.id.toUpperCase())}" d="M${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}"><title>${esc(label)}</title></path>`
      );
      chips.push(
        `<span class="comp-wire-label ${kind}" data-testid="component-wire-label" style="left:${Math.max(42, Math.min(hostRect.width - 42, x1 + (x2 - x1) * 0.35))}px;top:${y1 + (midY - y1) * 0.55}px">${esc(label)}</span>`
      );
    }
  }
  svg.innerHTML = paths.join('');
  labels.innerHTML = chips.join('');
}

/* ---------- bench ---------- */

function controlHtml(c: ComponentInstance): string {
  const b = boardProfile();
  const def = componentDefinition(c.type);
  const term = primaryTerm(c);
  const show = showOf(c);
  if ((def.control.kind === 'analog-slider' || def.control.kind === 'light-slider') && term) {
    const raw = show.raw ?? Math.round(b.analogMax / 2);
    const label = c.type === 'mq2' ? t('Raw value (not ppm)') : t('Analog value');
    return `<div class="comp-control">
      <label>${esc(label)} <output data-testid="component-value" data-component-id="${esc(c.id)}">${raw}</output></label>
      <input type="range" min="0" max="${b.analogMax}" step="1" value="${raw}" data-testid="component-slider" data-component-id="${esc(c.id)}" aria-label="${esc(t('{name} value', { name: t(def.name) }))}">
      <input type="number" min="0" max="${b.analogMax}" step="1" value="${raw}" data-testid="component-value-input" data-component-id="${esc(c.id)}" aria-label="${esc(t('{name} value', { name: t(def.name) }))}">
    </div>`;
  }
  if (def.control.kind === 'press-and-hold')
    return `<button type="button" class="comp-press" data-testid="component-press" data-component-id="${esc(c.id)}">${esc(t('Press and hold'))}</button>`;
  if (def.control.kind === 'motion-switch')
    return `<button type="button" class="comp-press" data-testid="component-motion" data-component-id="${esc(c.id)}" aria-pressed="${show.state === 'on'}">${esc(t('Motion'))}</button>`;
  return '';
}

function benchHtml(): string {
  const list = components();
  if (!list.length) return '';
  const items = list
    .map((c) => {
      const show = showOf(c);
      const dots = c.terminals
        .map(
          (term) =>
            `<span class="comp-dot ${term.role === 'power' ? 'power' : term.role === 'ground' ? 'ground' : 'signal'}" data-terminal-dot="${esc(term.id)}" title="${esc(term.id.toUpperCase())}"></span>`
        )
        .join('');
      return `<div class="comp-bench-item" data-testid="component-bench-item" data-component-id="${esc(c.id)}" data-component-type="${esc(c.type)}" data-state="${show.state}" style="--glow:${show.brightness / 100};grid-column:${((c.position?.column ?? 0) % 2) + 1}">
        <div class="comp-bench-art">${artSvg(c)}</div>
        <b>${esc(c.label)}</b>
        <span class="comp-status" data-testid="component-status" data-comp-status-for="${esc(c.id)}" data-state="${show.state}" data-brightness="${show.brightness}">${esc(t(show.label))}</span>
        <div class="comp-dots">${dots}</div>
        ${controlHtml(c)}
        <span class="comp-origin" data-testid="component-origin">${esc(t('Chosen manually'))}</span>
      </div>`;
    })
    .join('');
  return `<section class="comp-bench" data-testid="component-bench" aria-label="${esc(t('Components'))}"><div class="comp-bench-grid">${items}</div></section>`;
}

/* ---------- panel ---------- */

function warningsHtml(c: ComponentInstance): string {
  const b = boardProfile();
  const issues = validateComponentWiring(c, b, components());
  const seen = new Set(issues.map((i) => i.key));
  const def = componentDefinition(c.type);
  const extra = def.warnings.filter((w) => !seen.has(w.key));
  const rows = [
    ...issues.map(
      (i) =>
        `<li class="comp-warn ${i.severity}" data-testid="component-warning" data-warning="${esc(i.key)}">${esc(t(i.message, { ...i.params, terminal: t(String(i.params.terminal ?? '')), name: t(String(i.params.name ?? '')) }))}</li>`
    ),
    ...extra.map(
      (w) =>
        `<li class="comp-warn warning" data-testid="component-warning" data-warning="${esc(w.key)}">${esc(t(w.text))}</li>`
    )
  ];
  return rows.length ? `<ul class="comp-warnings">${rows.join('')}</ul>` : '';
}

function cardHtml(c: ComponentInstance): string {
  const b = boardProfile();
  const def = componentDefinition(c.type);
  const show = showOf(c);
  const wires = c.terminals
    .map((term) => {
      const td = def.terminals.find((x) => x.id === term.id);
      return `<li>${esc(t(td?.label ?? term.id))} → <b>${esc(pinLabel(b, term.physicalId))}</b></li>`;
    })
    .join('');
  const resistor =
    c.type === 'led'
      ? `<p class="comp-note">${esc(t('Series resistor: {ohms} ohms', { ohms: Number(c.settings.resistorOhms ?? 220) }))}</p>`
      : '';
  const teacher = def.teacherCheck ? `<span class="comp-teacher">${esc(t('Teacher check'))}</span>` : '';
  const blockBtn = def.suggestedBlock
    ? `<button type="button" class="tbtn" data-testid="component-add-block" data-component-id="${esc(c.id)}">${esc(t('Add block'))}: ${esc(t(def.suggestedBlock.label))}</button>`
    : '';
  const pinBtn = primaryTerminal(def)
    ? `<button type="button" class="tbtn" data-testid="component-change-pin" data-component-id="${esc(c.id)}">${esc(t('Change pin'))}</button>`
    : '';
  return `<article class="comp-card" data-testid="component-card" data-component-id="${esc(c.id)}" data-component-type="${esc(c.type)}" data-origin="manual">
    <header>${artSvg(c)}<div><b>${esc(c.label)}</b><span class="comp-origin" data-testid="component-origin">${esc(t('Chosen manually'))}</span>${teacher}
    <span class="comp-status" data-testid="component-status" data-comp-status-for="${esc(c.id)}" data-state="${show.state}" data-brightness="${show.brightness}">${esc(t(show.label))}</span></div></header>
    <ul class="comp-wiring">${wires}</ul>${resistor}
    ${warningsHtml(c)}
    <div class="comp-actions">${blockBtn}${pinBtn}
    <button type="button" class="tbtn danger" data-testid="component-delete" data-component-id="${esc(c.id)}">${esc(t('Remove'))}</button></div>
  </article>`;
}

function pickerHtml(): string {
  if (!picker) return '';
  const b = boardProfile();
  const def = componentDefinition(picker.type);
  const primary = primaryTerminal(def);
  if (!primary)
    return `<div class="comp-picker" data-testid="component-pin-picker"><p>${esc(t('The lamp has no board pin. It follows its relay.'))}</p>
      <button type="button" class="tbtn run" data-testid="component-confirm-add">${esc(t('Add component'))}</button>
      <button type="button" class="tbtn" data-testid="component-cancel-picker">${esc(t('Cancel'))}</button></div>`;
  const others = components().filter((c) => c.id !== picker?.componentId);
  const suggested = suggestedPins(def, b, others);
  const suggestedIds = new Map(suggested.map((s, i) => [s.physicalId, i]));
  const usedBy = new Map<string, ComponentInstance>();
  for (const c of others) for (const term of c.terminals) if (isSignalRole(term.role)) usedBy.set(term.physicalId, c);
  const allowed = primary.allowedRoles ?? [primary.role];
  const options = b.pinProfiles
    .filter((p) => p.exposed && p.roles.some((r) => isSignalRole(r)))
    .map((p) => {
      const used = usedBy.get(p.physicalId);
      const rank = suggestedIds.get(p.physicalId);
      const fits = allowed.some((r) => p.roles.includes(r)) && !(p.inputOnly && allowed.includes('digital-out'));
      let state: string;
      let reason: string;
      if (used) {
        state = 'used';
        reason = t('Used by {name}. Choose a free pin or swap pins.', { name: used.label });
      } else if (!fits) {
        state = 'incompatible';
        reason = p.inputOnly ? t('This pin can only read.') : t('This pin cannot do what this terminal needs.');
      } else if (p.strapping) {
        state = 'caution';
        reason = t('Boot pin: it must be {level} while the board starts.', {
          level: p.strapping.requiredLevelAtBoot.toUpperCase()
        });
      } else if (rank === 0) {
        state = 'suggested';
        reason = t('Suggested pin');
      } else if (rank !== undefined) {
        state = 'available';
        reason = t('Free pin');
      } else {
        state = 'caution';
        reason = t('Ask a teacher to check this pin.');
      }
      const disabled = state === 'incompatible' ? 'disabled' : '';
      const selected = picker?.pin === p.physicalId ? ' aria-pressed="true" class="on"' : ' aria-pressed="false"';
      return `<button type="button"${selected} ${disabled} data-testid="component-pin-option" data-physical-id="${esc(p.physicalId)}" data-pin-label="${esc(p.id)}" data-pin-state="${state}" ${used ? `data-used-by="${esc(used.id)}"` : ''}>
        <b>${esc(p.id)}</b><span>${esc(reason)}</span></button>`;
    })
    .join('');
  const conflict =
    picker.pin && usedBy.has(picker.pin)
      ? `<p class="comp-conflict" data-testid="component-pin-conflict">${esc(t('Pin {pin} is already used by {name}. Choose a free pin or swap pins.', { pin: pinLabel(b, picker.pin), name: usedBy.get(picker.pin)?.label ?? '' }))}</p>
         <button type="button" class="tbtn" data-testid="component-swap-pin">${esc(t('Swap pins'))}</button>`
      : '';
  return `<div class="comp-picker" data-testid="component-pin-picker">
    <h3>${esc(t('Choose a pin for {name}', { name: t(def.name) }))}</h3>
    <p>${esc(t(primary.label))}${primary.preferred ? ` · ${esc(t(primary.preferred))}` : ''}</p>
    <div class="comp-pin-grid">${options}</div>${conflict}
    <div class="comp-actions">
      <button type="button" class="tbtn run" data-testid="component-confirm-add">${esc(picker.mode === 'add' ? t('Add component') : t('Use this pin'))}</button>
      <button type="button" class="tbtn" data-testid="component-cancel-picker">${esc(t('Cancel'))}</button>
    </div></div>`;
}

function galleryHtml(): string {
  if (!galleryOpen) return '';
  const full = components().length >= MAX_COMPONENTS;
  const opts = COMPONENT_CATALOG.map(
    (def: ComponentDefinition) =>
      `<button type="button" class="comp-option" data-testid="component-option" data-component-type="${def.type}" ${full ? 'disabled' : ''}>
        ${artSvg({ id: def.type, type: def.type, label: def.name, origin: 'manual', terminals: [], settings: {} })}
        <b>${esc(t(def.name))}</b><span>${esc(t(def.description))}</span>
        ${def.teacherCheck ? `<em>${esc(t('Teacher check'))}</em>` : ''}
      </button>`
  ).join('');
  return `<div class="comp-gallery" data-testid="component-gallery">${opts}</div>`;
}

function checklistHtml(): string {
  if (!checklistOpen) return '';
  const b = boardProfile();
  const rows = components()
    .flatMap((c) => {
      const def = componentDefinition(c.type);
      const termRows = c.terminals.map((term) => {
        const td = def.terminals.find((x) => x.id === term.id);
        return `<tr data-testid="wiring-checklist-row" data-component-id="${esc(c.id)}" data-terminal-id="${esc(term.id)}" data-from-pin="${esc(pinLabel(b, term.physicalId))}">
          <td>${esc(c.label)}</td><td>${esc(t(td?.label ?? term.id))}</td><td><b>${esc(pinLabel(b, term.physicalId))}</b></td></tr>`;
      });
      const notes = validateComponentWiring(c, b, components()).map(
        (i) =>
          `<tr class="check-warn"><td colspan="3">${esc(t(i.message, { ...i.params, terminal: t(String(i.params.terminal ?? '')), name: t(String(i.params.name ?? '')) }))}</td></tr>`
      );
      return [...termRows, ...notes];
    })
    .join('');
  return `<div class="modal on comp-modal" role="dialog" aria-modal="true" aria-label="${esc(t('Wiring checklist'))}">
    <div class="sheet comp-check-sheet" data-testid="wiring-checklist">
      <h2>${esc(t('Wiring checklist'))}</h2>
      <p>${esc(t('Board: {board}', { board: b.name }))} · ${esc(t('Chosen manually'))}</p>
      <p class="comp-note">${esc(t('Unplug USB before changing real wiring. This checklist does not prove a physical circuit is safe. A lit simulator is not proof either.'))}</p>
      <table class="comp-check-table"><thead><tr><th>${esc(t('Component'))}</th><th>${esc(t('Terminal'))}</th><th>${esc(t('Board pin'))}</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="comp-actions">
        <button type="button" class="tbtn" data-testid="wiring-checklist-print">${esc(t('Print checklist'))}</button>
        <button type="button" class="tbtn" data-testid="wiring-checklist-close">${esc(t('Close'))}</button>
      </div>
    </div></div>`;
}

function deleteHtml(): string {
  if (!deleteId) return '';
  const c = components().find((x) => x.id === deleteId);
  if (!c) return '';
  return `<div class="modal on comp-modal" role="dialog" aria-modal="true" aria-label="${esc(t('Remove component'))}">
    <div class="sheet comp-check-sheet">
      <h2>${esc(t('Remove {name}?', { name: c.label }))}</h2>
      <p>${esc(t('Its blocks stay in your program. You can undo this.'))}</p>
      <div class="comp-actions">
        <button type="button" class="tbtn danger" data-testid="component-delete-confirm">${esc(t('Remove'))}</button>
        <button type="button" class="tbtn" data-testid="component-delete-cancel">${esc(t('Cancel'))}</button>
      </div>
    </div></div>`;
}

function panelHtml(): string {
  const list = components();
  const full = list.length >= MAX_COMPONENTS;
  return `<section class="comp-panel" data-testid="components-panel" aria-label="${esc(t('Components'))}">
    <div class="comp-head">
      <h2>${esc(t('Components'))}</h2>
      <span data-testid="component-count">${list.length}/${MAX_COMPONENTS}</span>
      <button type="button" class="tbtn run" data-testid="component-add" ${full ? 'disabled' : ''}>${esc(t('Add component'))}</button>
      <button type="button" class="tbtn" data-testid="wiring-checklist-open" ${list.length ? '' : 'disabled'}>${esc(t('Wiring checklist'))}</button>
    </div>
    ${full ? `<p class="comp-note" data-testid="component-limit-message">${esc(t('At most {max} components fit in one project. Remove one first.', { max: MAX_COMPONENTS }))}</p>` : ''}
    <p class="comp-note">${esc(t('Components are chosen manually. EduBlock cannot detect these parts, and a lit simulator does not prove a real circuit is safe.'))}</p>
    ${galleryHtml()}${pickerHtml()}
    <div class="comp-cards">${list.map(cardHtml).join('')}</div>
  </section>`;
}

/* ---------- actions ---------- */

function addComponent(): void {
  if (!picker || picker.mode !== 'add') return;
  const b = boardProfile();
  try {
    const inst = createComponentInstance(picker.type, b, components(), picker.pin);
    picker = null;
    galleryOpen = false;
    mutate([...components(), inst]);
    applyInputDefault(inst);
    componentsChanged();
    toast(
      t('{name} added on {pin}.', {
        name: inst.label,
        pin: primaryTerm(inst) ? pinLabel(b, primaryTerm(inst)?.physicalId ?? '') : t('the relay')
      })
    );
  } catch (e) {
    toast(t(e instanceof Error ? e.message : 'That component cannot be added here.'));
  }
}

function changePin(swap = false): void {
  if (!picker || picker.mode !== 'change' || !picker.componentId || !picker.pin) return;
  const b = boardProfile();
  const list = components().map((c) => structuredClone(c));
  const target = list.find((c) => c.id === picker?.componentId);
  const term = target ? primaryTerm(target) : undefined;
  if (!target || !term) return;
  const oldPin = term.physicalId;
  const other = list.find(
    (c) => c.id !== target.id && c.terminals.some((x) => isSignalRole(x.role) && x.physicalId === picker?.pin)
  );
  if (other && !swap) {
    renderComponents();
    return;
  }
  const pad = padOf(b, picker.pin);
  const def = componentDefinition(target.type);
  const primary = primaryTerminal(def);
  const allowed = primary?.allowedRoles ?? [primary?.role ?? 'digital-out'];
  const role = allowed.find((r) => pad?.roles.includes(r));
  if (!pad || !role) {
    toast(t('That pin cannot do what this terminal needs.'));
    return;
  }
  if (other && swap) {
    const otherTerm = other.terminals.find((x) => isSignalRole(x.role) && x.physicalId === picker?.pin);
    const otherDef = componentDefinition(other.type);
    const otherPrimary = primaryTerminal(otherDef);
    const otherAllowed = otherPrimary?.allowedRoles ?? [otherPrimary?.role ?? 'digital-out'];
    const oldPad = padOf(b, oldPin);
    const otherRole = otherAllowed.find((r) => oldPad?.roles.includes(r));
    if (!otherTerm || !otherRole) {
      toast(t('Those pins cannot be swapped. Choose a free pin.'));
      return;
    }
    otherTerm.physicalId = oldPin;
    otherTerm.role = otherRole;
  }
  term.physicalId = picker.pin;
  term.role = role;
  picker = null;
  mutate(list);
  releaseInput(oldPin, target.id);
  applyInputDefault(target);
  componentsChanged();
}

const BLOCK_FOR: Record<string, string> = {
  'digital-write': 'pn_dwrite',
  'analog-read': 'pn_aread',
  'digital-read': 'pn_dread',
  tone: 'pw_tone',
  'pwm-write': 'pw_write'
};

function insertBlock(c: ComponentInstance): void {
  const def = componentDefinition(c.type);
  const term = primaryTerm(c);
  if (!def.suggestedBlock || !term) return;
  const type = BLOCK_FOR[def.suggestedBlock.kind];
  if (!type) return;
  const block = ws.newBlock(type);
  block.setFieldValue(pinLabel(boardProfile(), term.physicalId), 'P');
  block.initSvg();
  block.render();
  const n = ws.getAllBlocks(false).length;
  block.moveBy(40 + (n % 5) * 24, 320 + (n % 4) * 30);
  block.select();
  toast(t('Block added. Drag it into your program.'));
}

function wirePanel(root: HTMLElement): void {
  root.querySelector<HTMLButtonElement>('[data-testid="component-add"]')?.addEventListener('click', () => {
    galleryOpen = !galleryOpen;
    picker = null;
    renderComponents();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-testid="component-option"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.componentType as ComponentType;
      const def = componentDefinition(type);
      const suggested = suggestedPins(def, boardProfile(), components());
      picker = { mode: 'add', type, pin: suggested[0]?.physicalId };
      galleryOpen = false;
      renderComponents();
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-testid="component-pin-option"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (picker) picker.pin = btn.dataset.physicalId;
      renderComponents();
    });
  });
  root.querySelector('[data-testid="component-confirm-add"]')?.addEventListener('click', () => {
    if (picker?.mode === 'add') addComponent();
    else changePin(false);
  });
  root.querySelector('[data-testid="component-swap-pin"]')?.addEventListener('click', () => changePin(true));
  root.querySelector('[data-testid="component-cancel-picker"]')?.addEventListener('click', () => {
    picker = null;
    renderComponents();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-testid="component-change-pin"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = components().find((x) => x.id === btn.dataset.componentId);
      if (!c) return;
      picker = { mode: 'change', type: c.type, componentId: c.id, pin: primaryTerm(c)?.physicalId };
      galleryOpen = false;
      renderComponents();
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-testid="component-add-block"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = components().find((x) => x.id === btn.dataset.componentId);
      if (c) insertBlock(c);
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-testid="component-delete"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteId = btn.dataset.componentId ?? null;
      renderComponents();
    });
  });
  root.querySelector('[data-testid="component-delete-cancel"]')?.addEventListener('click', () => {
    deleteId = null;
    renderComponents();
  });
  root.querySelector('[data-testid="component-delete-confirm"]')?.addEventListener('click', () => {
    const c = components().find((x) => x.id === deleteId);
    deleteId = null;
    if (!c) return;
    const before = structuredClone(components());
    const pins = c.terminals.filter((x) => isSignalRole(x.role)).map((x) => x.physicalId);
    mutate(components().filter((x) => x.id !== c.id));
    pins.forEach((p) => releaseInput(p));
    toast(t('{name} removed.', { name: c.label }), () => {
      mutate(before);
      before.forEach(applyInputDefault);
      componentsChanged();
    });
  });
  root.querySelector('[data-testid="wiring-checklist-open"]')?.addEventListener('click', () => {
    checklistOpen = true;
    renderComponents();
  });
  root.querySelector('[data-testid="wiring-checklist-close"]')?.addEventListener('click', () => {
    checklistOpen = false;
    renderComponents();
  });
  root.querySelector('[data-testid="wiring-checklist-print"]')?.addEventListener('click', () => {
    document.body.classList.add('printing-checklist');
    window.print();
    document.body.classList.remove('printing-checklist');
  });
}

function wireBench(root: HTMLElement): void {
  const b = boardProfile();
  root
    .querySelectorAll<HTMLInputElement>('[data-testid="component-slider"], [data-testid="component-value-input"]')
    .forEach((input) => {
      input.addEventListener('input', () => {
        const c = components().find((x) => x.id === input.dataset.componentId);
        const term = c ? primaryTerm(c) : undefined;
        if (!c || !term) return;
        const raw = Math.max(0, Math.min(b.analogMax, Math.round(Number(input.value) || 0)));
        simulatorAnalog(pinLabel(b, term.physicalId), raw);
        componentsChanged();
      });
    });
  root.querySelectorAll<HTMLButtonElement>('[data-testid="component-press"]').forEach((btn) => {
    const c = components().find((x) => x.id === btn.dataset.componentId);
    const term = c ? primaryTerm(c) : undefined;
    if (!c || !term) return;
    const label = pinLabel(b, term.physicalId);
    const active = c.settings.activeLevel === 'low' ? 0 : 1;
    const idle = active === 0 ? 1 : 0;
    btn.addEventListener('pointerdown', () => simulatorDigital(label, active as 0 | 1));
    btn.addEventListener('pointerup', () => simulatorDigital(label, idle as 0 | 1));
    btn.addEventListener('pointerleave', () => simulatorDigital(label, idle as 0 | 1));
    btn.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') simulatorDigital(label, active as 0 | 1);
    });
    btn.addEventListener('keyup', () => simulatorDigital(label, idle as 0 | 1));
  });
  root.querySelectorAll<HTMLButtonElement>('[data-testid="component-motion"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = components().find((x) => x.id === btn.dataset.componentId);
      const term = c ? primaryTerm(c) : undefined;
      if (!c || !term) return;
      const label = pinLabel(b, term.physicalId);
      const now = pinState(label)?.input?.digital;
      const active = c.settings.activeLevel === 'low' ? 0 : 1;
      const idle = active === 0 ? 1 : 0;
      simulatorDigital(label, (now === active ? idle : active) as 0 | 1);
      btn.setAttribute('aria-pressed', String(now !== active));
    });
  });
}

/** Rebuild the Components panel and the bench. Called after board/project/component changes. */
export function renderComponents(): void {
  const host = document.getElementById('compHost');
  if (host) {
    host.innerHTML = panelHtml();
    wirePanel(host);
    /* the panel under the simulator is short: bring the chooser that just opened into view */
    const open = host.querySelector<HTMLElement>('[data-testid="component-gallery"], .comp-picker');
    open?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }
  /* Modals live on the body: inside the panel the Blockly toolbox paints over them. */
  let modalHost = document.getElementById('compModalHost');
  if (!modalHost) {
    modalHost = document.createElement('div');
    modalHost.id = 'compModalHost';
    document.body.appendChild(modalHost);
  }
  modalHost.innerHTML = checklistHtml() + deleteHtml();
  wirePanel(modalHost);
  const sim = document.getElementById('simHost');
  if (sim) {
    sim.querySelector('.comp-bench')?.remove();
    sim.querySelector('.comp-wires')?.remove();
    sim.querySelector('.comp-wire-labels')?.remove();
    const bench = benchHtml();
    if (bench) {
      const wrap = document.createElement('div');
      wrap.innerHTML = bench;
      const el = wrap.firstElementChild as HTMLElement;
      sim.appendChild(el);
      wireBench(el);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'comp-wires');
      svg.setAttribute('aria-hidden', 'true');
      sim.appendChild(svg);
      const labels = document.createElement('div');
      labels.className = 'comp-wire-labels';
      labels.setAttribute('aria-hidden', 'true');
      sim.appendChild(labels);
    }
  }
  for (const c of components()) applyInputDefault(c);
  componentsChanged();
}
