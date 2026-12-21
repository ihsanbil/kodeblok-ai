/* Stored component instances (project format v4, roadmap R4.5, ADR-0011).
   R4.6 will add the catalog and gallery; this module only defines and strictly validates the stored
   shape so wiring can round-trip safely before any UI creates it. Component data is untrusted input:
   no executable code, no unknown fields, no unknown types, and every terminal must name a real pad
   on the project board whose role fits the terminal. */
import { pinProfileOf, type BoardProfile } from '../hardware/boards';
import type { PinRole } from '../hardware/pins';

export const MAX_COMPONENTS = 12;
export const MAX_TERMINALS = 8;
export const MAX_SETTINGS = 12;

/** MVP catalog type ids from ADR-0011. Definitions and drawings arrive with R4.6. */
export const COMPONENT_TYPES = [
  'led',
  'relay',
  'low-voltage-lamp',
  'active-buzzer',
  'passive-buzzer',
  'button',
  'potentiometer',
  'ldr',
  'mq2',
  'pir'
] as const;
export type ComponentType = (typeof COMPONENT_TYPES)[number];

export type ComponentOrigin = 'manual' | 'detected' | 'suggested';
export type TerminalRole = PinRole;

export interface ComponentTerminal {
  id: string;
  role: TerminalRole;
  /** unique pad identity on the project board, e.g. D1, A0, GND-2, 3V3-1 */
  physicalId: string;
  /** explicit bus sharing; only honoured for I2C terminals, and only when every user sets it */
  shared?: boolean;
}

export interface ComponentInstance {
  id: string;
  type: ComponentType;
  label: string;
  origin: ComponentOrigin;
  terminals: ComponentTerminal[];
  settings: Record<string, string | number | boolean>;
  links?: Record<string, string>;
  position?: { column: number; row: number };
}

const ID = /^[a-z][a-z0-9-]{0,31}$/;
const TERMINAL_ID = /^[a-z][a-z0-9-]{0,23}$/;
const SETTING_KEY = /^[a-z][a-zA-Z0-9]{0,31}$/;
const LINK_KEY = /^[a-z][a-zA-Z0-9]{0,23}$/;
const ROLES: readonly string[] = [
  'digital-in',
  'digital-out',
  'analog-in',
  'pwm',
  'i2c-sda',
  'i2c-scl',
  'uart',
  'touch',
  'power',
  'ground'
];
const ORIGINS: readonly string[] = ['manual', 'detected', 'suggested'];
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'code', 'script', 'html', 'eval']);
const COMPONENT_KEYS = new Set(['id', 'type', 'label', 'origin', 'terminals', 'settings', 'links', 'position']);
const TERMINAL_KEYS = new Set(['id', 'role', 'physicalId', 'shared']);

function fail(why: string): never {
  throw new Error(`Invalid component: ${why}`);
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function exactKeys(obj: Record<string, unknown>, allowed: Set<string>, what: string): void {
  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key)) fail(`${what} has a forbidden field`);
    if (!allowed.has(key)) fail(`${what} has an unknown field`);
  }
}

function cleanLabel(v: unknown): string {
  if (typeof v !== 'string') fail('label must be text');
  const label = v.trim();
  if (!label || label.length > 40) fail('label must be 1 to 40 characters');
  if ([...label].some((c) => c.charCodeAt(0) < 32)) fail('label has control characters');
  return label;
}

function cleanSettings(v: unknown): Record<string, string | number | boolean> {
  if (v === undefined) return {};
  if (!isObj(v)) fail('settings must be an object');
  const entries = Object.entries(v);
  if (entries.length > MAX_SETTINGS) fail('too many settings');
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of entries) {
    if (DANGEROUS_KEYS.has(key) || !SETTING_KEY.test(key)) fail('bad setting name');
    if (typeof value === 'string') {
      if (value.length > 60 || [...value].some((c) => c.charCodeAt(0) < 32)) fail('bad setting text');
      out[key] = value;
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value) || Math.abs(value) > 1_000_000) fail('bad setting number');
      out[key] = value;
    } else if (typeof value === 'boolean') out[key] = value;
    else fail('settings may only hold text, numbers and booleans');
  }
  return out;
}

function cleanLinks(v: unknown): Record<string, string> | undefined {
  if (v === undefined) return undefined;
  if (!isObj(v)) fail('links must be an object');
  const entries = Object.entries(v);
  if (entries.length > 4) fail('too many links');
  const out: Record<string, string> = {};
  for (const [key, value] of entries) {
    if (DANGEROUS_KEYS.has(key) || !LINK_KEY.test(key)) fail('bad link name');
    if (typeof value !== 'string' || !ID.test(value)) fail('bad link target');
    out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

function cleanPosition(v: unknown): { column: number; row: number } | undefined {
  if (v === undefined) return undefined;
  if (!isObj(v)) fail('position must be an object');
  exactKeys(v, new Set(['column', 'row']), 'position');
  const { column, row } = v;
  if (
    typeof column !== 'number' ||
    typeof row !== 'number' ||
    !Number.isInteger(column) ||
    !Number.isInteger(row) ||
    column < 0 ||
    column > 5 ||
    row < 0 ||
    row > 11
  )
    fail('position is outside the bench grid');
  return { column, row };
}

function cleanTerminal(v: unknown, board: BoardProfile): ComponentTerminal {
  if (!isObj(v)) fail('terminal must be an object');
  exactKeys(v, TERMINAL_KEYS, 'terminal');
  if (typeof v.id !== 'string' || !TERMINAL_ID.test(v.id)) fail('bad terminal id');
  if (typeof v.role !== 'string' || !ROLES.includes(v.role)) fail('unknown terminal role');
  if (typeof v.physicalId !== 'string' || !v.physicalId) fail('terminal needs a physicalId');
  if (v.shared !== undefined && typeof v.shared !== 'boolean') fail('shared must be a boolean');
  const role = v.role as TerminalRole;
  if (v.shared && role !== 'i2c-sda' && role !== 'i2c-scl') fail('only I2C terminals may share a pin');
  const profile = pinProfileOf(board, v.physicalId);
  /* physicalId must name the pad itself, not an alias label: wiring survives label changes. */
  if (!profile || profile.physicalId !== v.physicalId) fail(`unknown pad ${v.physicalId} on ${board.id}`);
  if (!profile.roles.includes(role)) fail(`pad ${v.physicalId} cannot be ${role}`);
  /* Signal terminals may not use hidden system/flash pads. Power and ground pads are the exception. */
  if (role !== 'power' && role !== 'ground' && !profile.exposed) fail(`pad ${v.physicalId} is not exposed`);
  return {
    id: v.id,
    role,
    physicalId: v.physicalId,
    ...(v.shared ? { shared: true } : {})
  };
}

/**
 * Validate stored components against a board. Throws on any damaged, unknown or conflicting data:
 * a v4 project with broken wiring is refused whole, never opened with wiring silently dropped.
 */
export function cleanComponents(raw: unknown, board: BoardProfile): ComponentInstance[] {
  if (!Array.isArray(raw)) fail('components must be a list');
  if (raw.length > MAX_COMPONENTS) fail(`at most ${MAX_COMPONENTS} components`);
  const ids = new Set<string>();
  const signalUse = new Map<string, { component: string; terminal: string; shared: boolean }>();
  const components = raw.map((entry): ComponentInstance => {
    if (!isObj(entry)) fail('component must be an object');
    exactKeys(entry, COMPONENT_KEYS, 'component');
    if (typeof entry.id !== 'string' || !ID.test(entry.id)) fail('bad component id');
    if (ids.has(entry.id)) fail(`duplicate component id ${entry.id}`);
    ids.add(entry.id);
    if (typeof entry.type !== 'string' || !(COMPONENT_TYPES as readonly string[]).includes(entry.type))
      fail('unknown component type');
    if (typeof entry.origin !== 'string' || !ORIGINS.includes(entry.origin)) fail('unknown component origin');
    if (!Array.isArray(entry.terminals) || entry.terminals.length > MAX_TERMINALS) fail('bad terminal list');
    const terminalIds = new Set<string>();
    const terminals = entry.terminals.map((t) => {
      const terminal = cleanTerminal(t, board);
      if (terminalIds.has(terminal.id)) fail(`duplicate terminal ${terminal.id}`);
      terminalIds.add(terminal.id);
      if (terminal.role !== 'power' && terminal.role !== 'ground') {
        const previous = signalUse.get(terminal.physicalId);
        if (previous && !(previous.shared && terminal.shared))
          fail(
            `pad ${terminal.physicalId} is used by both ${previous.component}.${previous.terminal} and ${entry.id}.${terminal.id}`
          );
        if (!previous)
          signalUse.set(terminal.physicalId, {
            component: entry.id as string,
            terminal: terminal.id,
            shared: !!terminal.shared
          });
      }
      return terminal;
    });
    const links = cleanLinks(entry.links);
    const position = cleanPosition(entry.position);
    return {
      id: entry.id,
      type: entry.type as ComponentType,
      label: cleanLabel(entry.label),
      origin: entry.origin as ComponentOrigin,
      terminals,
      settings: cleanSettings(entry.settings),
      ...(links ? { links } : {}),
      ...(position ? { position } : {})
    };
  });
  /* Links must point at real components and never form a cycle (a lamp controlled by a relay). */
  for (const component of components) {
    for (const target of Object.values(component.links ?? {})) {
      if (!ids.has(target)) fail(`link target ${target} does not exist`);
      if (target === component.id) fail('a component cannot link to itself');
    }
  }
  const byId = new Map(components.map((c) => [c.id, c]));
  const visit = (id: string, path: Set<string>): void => {
    if (path.has(id)) fail('component links form a cycle');
    path.add(id);
    for (const target of Object.values(byId.get(id)?.links ?? {})) visit(target, path);
    path.delete(id);
  };
  for (const component of components) visit(component.id, new Set());
  return components;
}

/** True when these components still fit a board (used before a board change is accepted). */
export function componentsFitBoard(components: readonly ComponentInstance[], board: BoardProfile): boolean {
  try {
    cleanComponents(structuredClone(components), board);
    return true;
  } catch {
    return false;
  }
}
