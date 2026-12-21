/* Pure component simulator state (R4.6): what a guided component shows, derived from PinState.
   No UI and no runtime imports, so the rules are unit-testable. Output components read the program
   output snapshot only; a simulator input on the same pin never lights them. After Stop the output is
   stale, so the state is "unknown", never a light that looks still on. */
import type { PinState } from '../hardware/pin-state';
import type { ComponentInstance } from '../project/components';
import { componentDefinition, primaryTerminal } from './catalog';

export type ComponentShowState = 'on' | 'off' | 'unknown' | 'stopped';

export interface ComponentShow {
  state: ComponentShowState;
  /** 0..100, for LED and lamp brightness */
  brightness: number;
  /** raw analog value for analog inputs, when known */
  raw: number | null;
  /** English source text for the status line; the UI translates it with t() */
  label: string;
}

const terminalOf = (c: ComponentInstance, id: string) => c.terminals.find((x) => x.id === id);

/** output strength 0..1 from a pin snapshot, or null when the program has not driven the pin */
export function outputStrength(ps: PinState | undefined): number | null {
  const o = ps?.output;
  if (!o || ps?.stale) return null;
  if (o.mode === 'output') return o.digital === 1 ? 1 : o.digital === 0 ? 0 : null;
  if (o.mode === 'pwm') return o.pwmDuty ?? null;
  if (o.mode === 'tone') return o.toneFrequencyHz && o.toneFrequencyHz > 0 ? 0.7 : 0;
  if (o.mode === 'servo') return o.servoAngle !== null ? Math.min(1, Math.max(0, o.servoAngle / 180)) : null;
  return null;
}

const activeLowOf = (c: ComponentInstance): boolean => {
  if (c.settings.activeLow === true) return true;
  return c.settings.activeLevel === 'low';
};

/**
 * What one component shows. `pinOf` returns the PinState for a physical pad id (or its label);
 * `all` is the project component list, used by the lamp to follow its relay.
 */
export function componentShow(
  c: ComponentInstance,
  all: readonly ComponentInstance[],
  pinOf: (physicalId: string) => PinState | undefined,
  running: boolean
): ComponentShow {
  const def = componentDefinition(c.type);
  const primary = primaryTerminal(def);
  const term = primary ? terminalOf(c, primary.id) : undefined;
  const ps = term ? pinOf(term.physicalId) : undefined;

  if (c.type === 'low-voltage-lamp') {
    const relay = all.find((x) => x.id === c.links?.controlledBy && x.type === 'relay');
    if (!relay) return { state: 'unknown', brightness: 0, raw: null, label: 'Needs a relay' };
    const r = componentShow(relay, all, pinOf, running);
    if (r.state === 'on') return { state: 'on', brightness: 100, raw: null, label: 'Lamp on' };
    if (r.state === 'off') return { state: 'off', brightness: 0, raw: null, label: 'Lamp off' };
    return { state: r.state, brightness: 0, raw: null, label: 'Lamp state unknown' };
  }

  if (def.control.kind === 'analog-slider' || def.control.kind === 'light-slider') {
    const raw = ps?.input?.analogRaw ?? null;
    return {
      state: raw === null ? 'unknown' : 'off',
      brightness: 0,
      raw,
      label: c.type === 'mq2' ? 'Raw value (not ppm)' : 'Analog value'
    };
  }
  if (def.control.kind === 'press-and-hold' || def.control.kind === 'motion-switch') {
    const d = ps?.input?.digital;
    if (d === undefined || d === null) return { state: 'unknown', brightness: 0, raw: null, label: 'Not set' };
    const active = activeLowOf(c) ? d === 0 : d === 1;
    return {
      state: active ? 'on' : 'off',
      brightness: active ? 100 : 0,
      raw: d,
      label: c.type === 'pir' ? (active ? 'Motion' : 'No motion') : active ? 'Pressed' : 'Released'
    };
  }

  /* output-driven parts: LED, relay, buzzers */
  const strength = outputStrength(ps);
  if (strength === null)
    return {
      state: running ? 'unknown' : 'stopped',
      brightness: 0,
      raw: null,
      label: running ? 'Waiting for the program' : 'Stopped'
    };
  const level = activeLowOf(c) ? 1 - strength : strength;
  const on = level > 0.02;
  const label =
    c.type === 'led'
      ? on
        ? 'LED on'
        : 'LED off'
      : c.type === 'relay'
        ? on
          ? 'Relay on (contact closed)'
          : 'Relay off (contact open)'
        : on
          ? 'Buzzer on'
          : 'Buzzer off';
  return { state: on ? 'on' : 'off', brightness: Math.round(level * 100), raw: null, label };
}
