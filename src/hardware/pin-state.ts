/* Explicit runtime pin state (roadmap R4.5, ADR-0011).
   One record per physical pad: aliases such as ESP8266 D1 and GPIO5 resolve to the same state.
   Program output and simulator input are kept side by side, so neither silently erases the other.
   While a simulator input is active it wins for reads and the effective fields; the program output is
   retained underneath and becomes effective again when the input is released. A conflict flag records
   that both sides are driving the same pad at once. */
import { pinProfileOf, type BoardProfile } from './boards';

export type PinMode = 'unknown' | 'input' | 'output' | 'pwm' | 'servo' | 'tone' | 'analog-input';
export type PinSource = 'simulator-input' | 'program' | 'device' | 'unknown';
export type PinPull = 'up' | 'down' | 'none';

export interface PinOutputState {
  mode: Exclude<PinMode, 'unknown' | 'input' | 'analog-input'>;
  digital: 0 | 1 | null;
  /** 0 to 1 */
  pwmDuty: number | null;
  pwmFrequencyHz: number | null;
  servoAngle: number | null;
  toneFrequencyHz: number | null;
  toneUntil: number | null;
  updatedAt: number;
}

export interface PinInputState {
  digital: 0 | 1 | null;
  analogRaw: number | null;
  analogMax: number | null;
  analogVolts: number | null;
  active: boolean;
  updatedAt: number;
}

export interface PinState {
  /** student-facing label of the physical pad, e.g. D1 */
  label: string;
  /** unique pad identity within the board, e.g. D1 or GND-2 */
  physicalId: string;
  /** effective mode: simulator input while active, otherwise the program/device output */
  mode: PinMode;
  digital: 0 | 1 | null;
  pwmDuty: number | null;
  pwmFrequencyHz: number | null;
  servoAngle: number | null;
  toneFrequencyHz: number | null;
  toneUntil: number | null;
  analogRaw: number | null;
  analogMax: number | null;
  analogVolts: number | null;
  pull: PinPull | null;
  source: PinSource;
  updatedAt: number | null;
  stale: boolean;
  /** a simulator input and a program output are both present on this pad */
  conflict: boolean;
  input: PinInputState | null;
  output: PinOutputState | null;
}

export type PinStates = Record<string, PinState>;

const blank = (label: string, physicalId: string): PinState => ({
  label,
  physicalId,
  mode: 'unknown',
  digital: null,
  pwmDuty: null,
  pwmFrequencyHz: null,
  servoAngle: null,
  toneFrequencyHz: null,
  toneUntil: null,
  analogRaw: null,
  analogMax: null,
  analogVolts: null,
  pull: null,
  source: 'unknown',
  updatedAt: null,
  stale: false,
  conflict: false,
  input: null,
  output: null
});

const blankOutput = (mode: PinOutputState['mode'], now: number): PinOutputState => ({
  mode,
  digital: null,
  pwmDuty: null,
  pwmFrequencyHz: null,
  servoAngle: null,
  toneFrequencyHz: null,
  toneUntil: null,
  updatedAt: now
});

/** Resolve a student pin name or alias to its physical pad identity on this board. */
export function physicalPinId(board: BoardProfile, pin: string): string {
  return pinProfileOf(board, pin)?.physicalId ?? pin;
}

/** The state for a pin name/alias, creating an unknown state on first use. */
export function pinStateFor(states: PinStates, board: BoardProfile, pin: string): PinState {
  const profile = pinProfileOf(board, pin);
  const physicalId = profile?.physicalId ?? pin;
  return (states[physicalId] ??= blank(profile?.id ?? pin, physicalId));
}

/** The existing state for a pin name/alias, without creating one. */
export function peekPinState(states: PinStates, board: BoardProfile, pin: string): PinState | undefined {
  return states[physicalPinId(board, pin)];
}

function refresh(state: PinState): PinState {
  const input = state.input?.active ? state.input : null;
  state.conflict = !!input && !!state.output;
  if (input) {
    state.mode = input.analogRaw !== null && input.digital === null ? 'analog-input' : 'input';
    state.digital = input.digital;
    state.pwmDuty = null;
    state.pwmFrequencyHz = null;
    state.servoAngle = null;
    state.toneFrequencyHz = null;
    state.toneUntil = null;
    state.analogRaw = input.analogRaw;
    state.analogMax = input.analogMax;
    state.analogVolts = input.analogVolts;
    state.source = 'simulator-input';
    state.updatedAt = input.updatedAt;
    state.stale = false;
    return state;
  }
  const out = state.output;
  state.analogRaw = null;
  state.analogMax = null;
  state.analogVolts = null;
  if (out) {
    state.mode = out.mode;
    state.digital = out.digital;
    state.pwmDuty = out.pwmDuty;
    state.pwmFrequencyHz = out.pwmFrequencyHz;
    state.servoAngle = out.servoAngle;
    state.toneFrequencyHz = out.toneFrequencyHz;
    state.toneUntil = out.toneUntil;
    state.source = state.source === 'device' ? 'device' : 'program';
    state.updatedAt = out.updatedAt;
    return state;
  }
  state.mode = state.pull && state.pull !== 'none' ? 'input' : 'unknown';
  state.digital = state.pull === 'up' ? 1 : state.pull === 'down' ? 0 : null;
  state.pwmDuty = null;
  state.pwmFrequencyHz = null;
  state.servoAngle = null;
  state.toneFrequencyHz = null;
  state.toneUntil = null;
  if (state.source !== 'device') state.source = state.pull ? 'program' : 'unknown';
  return state;
}

function writeOutput(
  states: PinStates,
  board: BoardProfile,
  pin: string,
  mode: PinOutputState['mode'],
  now: number,
  fill: (out: PinOutputState) => void,
  source: 'program' | 'device' = 'program'
): PinState {
  const state = pinStateFor(states, board, pin);
  const previous = state.output;
  const out = blankOutput(mode, now);
  /* PWM frequency is configuration, not a value: it survives duty/servo/tone mode changes. */
  out.pwmFrequencyHz = previous?.pwmFrequencyHz ?? null;
  fill(out);
  state.output = out;
  state.source = source;
  state.stale = false;
  return refresh(state);
}

export const writeDigital = (
  states: PinStates,
  board: BoardProfile,
  pin: string,
  value: number,
  now = Date.now()
): PinState =>
  writeOutput(states, board, pin, 'output', now, (out) => {
    out.digital = value ? 1 : 0;
  });

/** Analog write and PWM write share the 0..1023 duty scale the blocks have always used. */
export const writePwmDuty = (
  states: PinStates,
  board: BoardProfile,
  pin: string,
  rawDuty: number,
  now = Date.now()
): PinState =>
  writeOutput(states, board, pin, 'pwm', now, (out) => {
    out.pwmDuty = Math.max(0, Math.min(1023, Math.round(rawDuty))) / 1023;
  });

export function writePwmFrequency(
  states: PinStates,
  board: BoardProfile,
  pin: string,
  hz: number,
  now = Date.now()
): PinState {
  const state = pinStateFor(states, board, pin);
  const duty = state.output?.pwmDuty ?? null;
  return writeOutput(states, board, pin, 'pwm', now, (out) => {
    out.pwmDuty = duty;
    out.pwmFrequencyHz = Math.max(0, Math.round(hz));
  });
}

export const writeServo = (
  states: PinStates,
  board: BoardProfile,
  pin: string,
  angle: number,
  now = Date.now()
): PinState =>
  writeOutput(states, board, pin, 'servo', now, (out) => {
    out.servoAngle = Math.max(0, Math.min(180, Math.round(angle)));
  });

export const writeTone = (
  states: PinStates,
  board: BoardProfile,
  pin: string,
  hz: number,
  ms: number,
  now = Date.now()
): PinState =>
  writeOutput(states, board, pin, 'tone', now, (out) => {
    out.toneFrequencyHz = Math.max(0, Math.round(hz));
    out.toneUntil = now + Math.max(0, ms);
  });

/** End a tone only if it is still the tone that was started (a newer tone wins). */
export function clearTone(
  states: PinStates,
  board: BoardProfile,
  pin: string,
  toneUntil: number | null,
  now = Date.now()
): void {
  const state = peekPinState(states, board, pin);
  if (!state?.output || state.output.mode !== 'tone') return;
  if (toneUntil !== null && state.output.toneUntil !== toneUntil) return;
  state.output = null;
  state.updatedAt = now;
  refresh(state);
}

/** Stop a servo output (extension "stop servo"); other modes are untouched. */
export function clearServo(states: PinStates, board: BoardProfile, pin: string, now = Date.now()): void {
  const state = peekPinState(states, board, pin);
  if (!state?.output || state.output.mode !== 'servo') return;
  state.output = null;
  state.updatedAt = now;
  refresh(state);
}

export function setPull(
  states: PinStates,
  board: BoardProfile,
  pin: string,
  pull: PinPull,
  now = Date.now()
): PinState {
  const state = pinStateFor(states, board, pin);
  state.pull = pull;
  /* Configuring a pull makes the pad an input: the old program output no longer drives it. */
  state.output = null;
  state.source = 'program';
  state.stale = false;
  state.updatedAt = now;
  return refresh(state);
}

/** Simulator digital input. `null` releases the pad back to the program output underneath. */
export function setSimulatorDigital(
  states: PinStates,
  board: BoardProfile,
  pin: string,
  value: 0 | 1 | null,
  now = Date.now()
): PinState {
  const state = pinStateFor(states, board, pin);
  if (value === null) {
    if (state.input) state.input = { ...state.input, digital: null, active: state.input.analogRaw !== null };
    if (state.input && !state.input.active) state.input = null;
  } else {
    state.input = {
      digital: value,
      analogRaw: state.input?.analogRaw ?? null,
      analogMax: state.input?.analogMax ?? null,
      analogVolts: state.input?.analogVolts ?? null,
      active: true,
      updatedAt: now
    };
  }
  state.updatedAt = now;
  return refresh(state);
}

/** Simulator analog input (a slider). `null` releases the pad. Volts come from the ADC profile. */
export function setSimulatorAnalog(
  states: PinStates,
  board: BoardProfile,
  pin: string,
  raw: number | null,
  now = Date.now()
): PinState {
  const state = pinStateFor(states, board, pin);
  if (raw === null) {
    if (state.input)
      state.input = {
        ...state.input,
        analogRaw: null,
        analogMax: null,
        analogVolts: null,
        active: state.input.digital !== null
      };
    if (state.input && !state.input.active) state.input = null;
  } else {
    const profile = pinProfileOf(board, pin);
    const max = profile?.adc ? 2 ** profile.adc.bits - 1 : board.analogMax;
    const clamped = Math.max(0, Math.min(max, Math.round(raw)));
    const fullScale = profile?.adc?.fullScaleVolts ?? board.volt;
    state.input = {
      digital: state.input?.digital ?? null,
      analogRaw: clamped,
      analogMax: max,
      analogVolts: Math.round((clamped / max) * fullScale * 100) / 100,
      active: true,
      updatedAt: now
    };
  }
  state.updatedAt = now;
  return refresh(state);
}

/** A pin report from a real board (future digital twin): same fields, source `device`. */
export function reportDeviceDigital(
  states: PinStates,
  board: BoardProfile,
  pin: string,
  value: number,
  now = Date.now()
): PinState {
  return writeOutput(
    states,
    board,
    pin,
    'output',
    now,
    (out) => {
      out.digital = value ? 1 : 0;
    },
    'device'
  );
}

/** Mark device-sourced states stale when their last report is older than `maxAgeMs`. */
export function markStaleDeviceStates(states: PinStates, now = Date.now(), maxAgeMs = 2000): void {
  for (const state of Object.values(states)) {
    if (state.source === 'device' && state.updatedAt !== null && now - state.updatedAt > maxAgeMs) state.stale = true;
  }
}

/** Start: program outputs and pulls are cleared; student-set simulator inputs stay. */
export function clearProgramOutputs(states: PinStates, now = Date.now()): void {
  for (const state of Object.values(states)) {
    state.output = null;
    state.pull = null;
    state.stale = false;
    state.updatedAt = now;
    if (state.source === 'program' || state.source === 'device') state.source = 'unknown';
    refresh(state);
  }
}

/** Stop: program outputs stay readable as last-known data, but are stale and must not look live. */
export function markProgramOutputsStale(states: PinStates): void {
  for (const state of Object.values(states)) {
    if (state.output && state.source === 'program') state.stale = true;
    refresh(state);
    if (state.output && !state.input?.active) state.stale = true;
  }
}

/** True when the program/device output is actively driving the pad high (for board drawings). */
export function outputIsHigh(state: PinState | undefined, now = Date.now()): boolean {
  const out = state?.output;
  if (!state || !out || state.stale) return false;
  switch (out.mode) {
    case 'output':
      return out.digital === 1;
    case 'pwm':
      return (out.pwmDuty ?? 0) > 0;
    case 'servo':
      return out.servoAngle !== null;
    case 'tone':
      return (out.toneFrequencyHz ?? 0) > 0 && (out.toneUntil === null || out.toneUntil > now);
  }
}

/** One short line for the Parts panel, e.g. `D1=1`, `D2=PWM 50%`, `A0=512`, with stale/conflict marks. */
export function formatPinState(state: PinState, staleLabel = 'last known'): string {
  let value: string;
  switch (state.mode) {
    case 'output':
    case 'input':
      value = state.digital === null ? '?' : String(state.digital);
      break;
    case 'pwm':
      value = state.pwmDuty === null ? 'PWM ?' : `PWM ${Math.round(state.pwmDuty * 100)}%`;
      break;
    case 'servo':
      value = state.servoAngle === null ? 'servo ?' : `servo ${state.servoAngle}°`;
      break;
    case 'tone':
      value = state.toneFrequencyHz === null ? 'tone ?' : `tone ${state.toneFrequencyHz}Hz`;
      break;
    case 'analog-input':
      value = state.analogRaw === null ? '?' : String(state.analogRaw);
      break;
    default:
      value = '?';
  }
  return `${state.label}=${value}${state.conflict ? ' !' : ''}${state.stale ? ` (${staleLabel})` : ''}`;
}

/** True when a built-in LED is lit by this state, honouring active-low wiring. */
export function ledIsOn(state: PinState | undefined, activeLow = false, now = Date.now()): boolean {
  const out = state?.output;
  if (!state || !out || state.stale) return false;
  if (out.mode === 'output') return activeLow ? out.digital === 0 : out.digital === 1;
  if (out.mode === 'pwm') return activeLow ? (out.pwmDuty ?? 1) < 1 : (out.pwmDuty ?? 0) > 0;
  return outputIsHigh(state, now);
}
