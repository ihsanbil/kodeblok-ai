/* Guided component catalog and electrical validation (roadmap R4.6, ADR-0011, PRD B10-B12).
   Data and pure functions only: no runtime, editor or UI imports, and no executable code in definitions.
   A definition describes a class of part a student chose manually; it never proves a part is connected,
   and passing validation never proves a physical circuit is safe. Pin suggestions come from the physical
   pin metadata in src/hardware/pins.ts, and created instances use the stored shape validated by
   src/project/components.ts (real pads by physicalId, manual origin, at most MAX_COMPONENTS). */
import { pinProfileOf, type BoardProfile, type PinProfile } from '../hardware/boards';
import type { PinRole } from '../hardware/pins';
import { MAX_COMPONENTS, type ComponentInstance, type ComponentType } from '../project/components';

export { MAX_COMPONENTS };
export type { ComponentInstance, ComponentType };

export type SuggestedBlockKind = 'digital-write' | 'analog-read' | 'digital-read' | 'tone' | 'pwm-write';

export interface SuggestedBlock {
  kind: SuggestedBlockKind;
  /** terminal the inserted pin block should use */
  terminalId: string;
  /** English source text for the card button; the UI translates it with t() */
  label: string;
}

export type ComponentControlKind =
  | 'output-state'
  | 'relay-state'
  | 'relay-contact-state'
  | 'tone-state'
  | 'press-and-hold'
  | 'analog-slider'
  | 'light-slider'
  | 'motion-switch';

export interface ComponentTerminalDefinition {
  id: string;
  /** English source text */
  label: string;
  role: PinRole;
  /** roles an instance may store for this terminal; defaults to [role] */
  allowedRoles?: readonly PinRole[];
  required: boolean;
  /** English hint shown in the pin picker, for example "A0 on ESP8266" */
  preferred?: string;
  /** pad identities that score higher when a board has them, for example A0 or D1 */
  preferredPhysicalIds?: readonly string[];
  /** board terminals are wired to a pad; external terminals (relay contacts, lamp supply) never are */
  connection: 'board' | 'external';
}

export interface ComponentSettingDefinition {
  key: string;
  /** English source text */
  label: string;
  kind: 'number' | 'boolean' | 'choice';
  default: string | number | boolean;
  choices?: readonly string[];
  min?: number;
  max?: number;
  unit?: string;
}

export interface ComponentWarning {
  /** stable key for tests and teacher checklists; never translated */
  key: string;
  /** English source text; the UI translates it with t() */
  text: string;
  severity: 'warning' | 'error';
}

export interface ComponentDefinition {
  type: ComponentType;
  /** English source text */
  name: string;
  /** English source text, one short sentence for the gallery */
  description: string;
  category: 'light-and-sound' | 'touch-and-motion' | 'environment';
  /** English source text */
  categoryLabel: string;
  terminals: readonly ComponentTerminalDefinition[];
  supply: {
    minVolts: number;
    maxVolts: number;
    typicalVolts: number;
    source: 'signal-pin' | 'board-power' | 'external-low-voltage' | 'relay-contact';
    /** English source text */
    note: string;
  };
  limits: {
    /** highest voltage a signal terminal may put into a board pin */
    maxSignalVolts: number;
    /** estimated current drawn from a signal pin, for pin-budget checks */
    signalCurrentMa: number;
    /** estimated current drawn from the supply, not from a signal pin */
    supplyCurrentMa: number;
    /** budgeting estimate shown to teachers; the larger of signal and supply current */
    estimatedCurrentMa: number;
  };
  needsResistor: boolean;
  needsDriver: boolean;
  /** default series or divider resistor, when needsResistor is true */
  resistorOhms?: number;
  activeLevel?: 'high' | 'low' | 'either';
  warmUpSeconds?: number;
  settlingSeconds?: number;
  /** null for the lamp: it has no board pin of its own and follows its relay */
  suggestedBlock: SuggestedBlock | null;
  control: { kind: ComponentControlKind };
  controlKind: ComponentControlKind;
  settings: readonly ComponentSettingDefinition[];
  defaultSettings: Readonly<Record<string, string | number | boolean>>;
  warnings: readonly ComponentWarning[];
  /** these parts have no digital identity, so they are always chosen manually (ADR-0011) */
  origin: 'manual';
  detection: 'manual-only';
  teacherCheck: boolean;
  /** English source text: what varies between module clones */
  variantNote: string;
}

export interface PinSuggestion {
  terminalId: string;
  physicalId: string;
  /** label printed on the board, for example D1 or A0 */
  label: string;
  profile: PinProfile;
  score: number;
}

export interface ComponentIssue {
  severity: 'error' | 'warning';
  /** stable key; `code` carries the same value for callers that prefer that name */
  key: string;
  code: string;
  /** English source text with {name} placeholders filled from params by the UI */
  message: string;
  text: string;
  params: Record<string, string | number>;
  componentId: string;
  terminalId?: string;
  physicalId?: string;
}

const warn = (key: string, text: string): ComponentWarning => ({ key, text, severity: 'warning' });
const num = (
  key: string,
  label: string,
  def: number,
  min: number,
  max: number,
  unit?: string
): ComponentSettingDefinition => ({ key, label, kind: 'number', default: def, min, max, unit });
const bool = (key: string, label: string, def: boolean): ComponentSettingDefinition => ({
  key,
  label,
  kind: 'boolean',
  default: def
});
const choice = (key: string, label: string, def: string, choices: readonly string[]): ComponentSettingDefinition => ({
  key,
  label,
  kind: 'choice',
  default: def,
  choices
});
const activeLevelSetting = (def: string) => choice('activeLevel', 'Active level', def, ['high', 'low']);
const boardTerm = (
  id: string,
  label: string,
  role: PinRole,
  extra: Partial<ComponentTerminalDefinition> = {}
): ComponentTerminalDefinition => ({ id, label, role, required: true, connection: 'board', ...extra });
const groundTerm = () => boardTerm('gnd', 'GND', 'ground');
const powerTerm = (preferred: string) => boardTerm('vcc', 'VCC', 'power', { preferred });

function define(
  def: Omit<ComponentDefinition, 'controlKind' | 'defaultSettings' | 'origin' | 'detection'>
): ComponentDefinition {
  return {
    ...def,
    controlKind: def.control.kind,
    defaultSettings: Object.fromEntries(def.settings.map((s) => [s.key, s.default])),
    origin: 'manual',
    detection: 'manual-only'
  };
}

export const COMPONENT_CATALOG: readonly ComponentDefinition[] = [
  define({
    type: 'led',
    name: 'LED',
    description: 'A small light that turns on and off with a pin.',
    category: 'light-and-sound',
    categoryLabel: 'Light and sound',
    terminals: [
      boardTerm('signal', 'LED + (through a resistor)', 'digital-out', {
        allowedRoles: ['digital-out', 'pwm'],
        preferred: 'A free output pin, for example D1 on ESP8266',
        preferredPhysicalIds: ['D1']
      }),
      boardTerm('gnd', 'LED - to GND', 'ground')
    ],
    supply: {
      minVolts: 1.8,
      maxVolts: 5,
      typicalVolts: 3.3,
      source: 'signal-pin',
      note: 'Powered by the signal pin through a series resistor.'
    },
    limits: { maxSignalVolts: 5, signalCurrentMa: 10, supplyCurrentMa: 10, estimatedCurrentMa: 10 },
    needsResistor: true,
    needsDriver: false,
    resistorOhms: 220,
    activeLevel: 'high',
    suggestedBlock: { kind: 'digital-write', terminalId: 'signal', label: 'Write digital pin' },
    control: { kind: 'output-state' },
    settings: [
      num('resistorOhms', 'Series resistor', 220, 1, 100000, 'ohms'),
      num('forwardVolts', 'LED forward voltage', 2, 1, 4, 'V'),
      choice('color', 'Colour', 'red', ['red', 'green', 'blue', 'yellow', 'white']),
      bool('activeLow', 'Lights when the pin is LOW', false)
    ],
    warnings: [
      warn(
        'led-resistor-required',
        'An LED always needs a resistor in series. Without one it can damage the LED or the pin.'
      ),
      warn(
        'led-polarity',
        'The long leg of the LED goes towards the pin through the resistor. The short leg goes to GND.'
      )
    ],
    teacherCheck: false,
    variantNote: 'LED colours have different forward voltages; blue and white LEDs need more voltage than red ones.'
  }),
  define({
    type: 'relay',
    name: 'Relay module',
    description: 'A switch the program can turn on and off to control a lamp.',
    category: 'light-and-sound',
    categoryLabel: 'Light and sound',
    terminals: [
      boardTerm('signal', 'Relay signal (IN)', 'digital-out', { preferred: 'A free output pin, never a boot pin' }),
      powerTerm('The supply the module label asks for, often 5V'),
      groundTerm(),
      { id: 'com', label: 'Contact COM (to the lamp supply)', role: 'power', required: false, connection: 'external' },
      { id: 'no', label: 'Contact NO (to the lamp)', role: 'power', required: false, connection: 'external' }
    ],
    supply: {
      minVolts: 3.3,
      maxVolts: 5,
      typicalVolts: 5,
      source: 'board-power',
      note: 'The coil is powered from VCC through the module driver, never from a signal pin.'
    },
    limits: { maxSignalVolts: 5, signalCurrentMa: 5, supplyCurrentMa: 70, estimatedCurrentMa: 70 },
    needsResistor: false,
    needsDriver: true,
    activeLevel: 'either',
    suggestedBlock: { kind: 'digital-write', terminalId: 'signal', label: 'Write digital pin' },
    control: { kind: 'relay-state' },
    settings: [
      activeLevelSetting('low'),
      bool('driverModule', 'Module has a driver transistor', true),
      num('supplyVolts', 'Module supply voltage', 5, 3, 5, 'V'),
      choice('contact', 'Lamp contact', 'normally-open', ['normally-open', 'normally-closed'])
    ],
    warnings: [
      warn('relay-teacher-check', 'Ask a teacher to check the relay wiring before powering a real circuit.'),
      warn(
        'relay-driver-required',
        'Use a relay module with a driver. A pin must never power the relay coil by itself.'
      ),
      warn(
        'relay-contact-low-voltage',
        'Only switch a low-voltage lamp in class. Never switch mains electricity with this component.'
      )
    ],
    teacherCheck: true,
    variantNote:
      'Relay modules differ: some turn on with LOW and some with HIGH, and 5V modules may not trigger reliably from 3.3V logic.'
  }),
  define({
    type: 'low-voltage-lamp',
    name: 'Low-voltage lamp',
    description: 'A small lamp switched by a relay. Not a mains lamp.',
    category: 'light-and-sound',
    categoryLabel: 'Light and sound',
    terminals: [
      {
        id: 'supply',
        label: 'Lamp supply (through the relay contact)',
        role: 'power',
        required: false,
        connection: 'external'
      },
      { id: 'return', label: 'Lamp return to its supply', role: 'ground', required: false, connection: 'external' }
    ],
    supply: {
      minVolts: 3,
      maxVolts: 12,
      typicalVolts: 5,
      source: 'relay-contact',
      note: 'Powered by its own low-voltage supply through the relay contact, never by a board pin.'
    },
    limits: { maxSignalVolts: 0, signalCurrentMa: 0, supplyCurrentMa: 100, estimatedCurrentMa: 100 },
    needsResistor: false,
    needsDriver: true,
    activeLevel: 'high',
    suggestedBlock: null,
    control: { kind: 'relay-contact-state' },
    settings: [num('supplyVolts', 'Lamp supply voltage', 5, 1, 12, 'V'), bool('mains', 'Mains lamp', false)],
    warnings: [
      warn('lamp-low-voltage-only', 'This is a low-voltage lamp only. A mains lamp is not a classroom component.'),
      warn('lamp-needs-relay', 'The lamp is switched by a relay contact. It is never powered by a board pin.')
    ],
    teacherCheck: true,
    variantNote: 'Lamp voltage and current depend on the lamp; check its label against the relay contact rating.'
  }),
  define({
    type: 'active-buzzer',
    name: 'Active buzzer',
    description: 'A buzzer with one fixed sound. Turn the pin on to hear it.',
    category: 'light-and-sound',
    categoryLabel: 'Light and sound',
    terminals: [
      boardTerm('signal', 'Buzzer +', 'digital-out', { preferred: 'A free output pin, never a boot pin' }),
      boardTerm('gnd', 'Buzzer - to GND', 'ground')
    ],
    supply: {
      minVolts: 3.3,
      maxVolts: 5,
      typicalVolts: 3.3,
      source: 'signal-pin',
      note: 'Powered by the signal pin; larger buzzers need a driver module.'
    },
    limits: { maxSignalVolts: 5, signalCurrentMa: 15, supplyCurrentMa: 15, estimatedCurrentMa: 15 },
    needsResistor: false,
    needsDriver: false,
    activeLevel: 'high',
    suggestedBlock: { kind: 'digital-write', terminalId: 'signal', label: 'Write digital pin' },
    control: { kind: 'output-state' },
    settings: [activeLevelSetting('high')],
    warnings: [
      warn('buzzer-polarity', 'An active buzzer has a + and a - side. Check the marks on the buzzer.'),
      warn(
        'buzzer-current',
        'Some buzzers draw more current than a pin should give. Ask a teacher to check the module.'
      )
    ],
    teacherCheck: false,
    variantNote: 'Active buzzers differ in voltage, current and whether they turn on with HIGH or LOW.'
  }),
  define({
    type: 'passive-buzzer',
    name: 'Passive buzzer',
    description: 'A buzzer that plays the note the program asks for.',
    category: 'light-and-sound',
    categoryLabel: 'Light and sound',
    terminals: [
      boardTerm('signal', 'Buzzer signal', 'pwm', { preferred: 'A free PWM pin, never a boot pin' }),
      boardTerm('gnd', 'Buzzer - to GND', 'ground')
    ],
    supply: {
      minVolts: 3.3,
      maxVolts: 5,
      typicalVolts: 3.3,
      source: 'signal-pin',
      note: 'Driven by a tone or PWM signal, not by a steady HIGH.'
    },
    limits: { maxSignalVolts: 5, signalCurrentMa: 10, supplyCurrentMa: 10, estimatedCurrentMa: 10 },
    needsResistor: false,
    needsDriver: false,
    activeLevel: 'high',
    suggestedBlock: { kind: 'tone', terminalId: 'signal', label: 'Play tone on pin' },
    control: { kind: 'tone-state' },
    settings: [num('defaultFrequencyHz', 'Test note frequency', 440, 50, 5000, 'Hz')],
    warnings: [
      warn(
        'passive-buzzer-needs-tone',
        'A passive buzzer needs a tone or PWM block. A steady HIGH makes only a click.'
      ),
      warn(
        'buzzer-current',
        'Some buzzers draw more current than a pin should give. Ask a teacher to check the module.'
      )
    ],
    teacherCheck: false,
    variantNote:
      'Passive buzzers and small speakers differ in resistance and current; some need a series resistor or driver.'
  }),
  define({
    type: 'button',
    name: 'Button',
    description: 'A push button the program can read.',
    category: 'touch-and-motion',
    categoryLabel: 'Touch and motion',
    terminals: [
      boardTerm('signal', 'Button signal', 'digital-in', { preferred: 'A free input pin with a pull-up resistor' }),
      boardTerm('gnd', 'Button other side to GND', 'ground')
    ],
    supply: {
      minVolts: 0,
      maxVolts: 5,
      typicalVolts: 3.3,
      source: 'signal-pin',
      note: 'Read with the board pull-up resistor; the button pulls the pin to GND when pressed.'
    },
    limits: { maxSignalVolts: 5, signalCurrentMa: 1, supplyCurrentMa: 1, estimatedCurrentMa: 1 },
    needsResistor: false,
    needsDriver: false,
    activeLevel: 'low',
    suggestedBlock: { kind: 'digital-read', terminalId: 'signal', label: 'Read digital pin' },
    control: { kind: 'press-and-hold' },
    settings: [choice('pull', 'Pull resistor', 'up', ['up', 'down', 'none']), activeLevelSetting('low')],
    warnings: [
      warn(
        'button-pull-up',
        'Wire the button between the pin and GND and use the pull-up resistor, so the pin is HIGH until pressed.'
      ),
      warn('button-floating', 'Without a pull resistor the pin value floats and the program reads random presses.')
    ],
    teacherCheck: false,
    variantNote: 'Button modules may already include a pull resistor and may read HIGH when pressed instead.'
  }),
  define({
    type: 'potentiometer',
    name: 'Potentiometer',
    description: 'A knob that gives a changing analog value.',
    category: 'environment',
    categoryLabel: 'Environment',
    terminals: [
      powerTerm('Board logic voltage, so the value stays inside the analog pin limit'),
      boardTerm('wiper', 'Middle pin (wiper)', 'analog-in', {
        preferred: 'A free analog pin, for example A0',
        preferredPhysicalIds: ['A0']
      }),
      groundTerm()
    ],
    supply: {
      minVolts: 3.3,
      maxVolts: 5,
      typicalVolts: 3.3,
      source: 'board-power',
      note: 'The outer pins go to logic voltage and GND; the middle pin goes to an analog pin.'
    },
    limits: { maxSignalVolts: 5, signalCurrentMa: 1, supplyCurrentMa: 1, estimatedCurrentMa: 1 },
    needsResistor: false,
    needsDriver: false,
    suggestedBlock: { kind: 'analog-read', terminalId: 'wiper', label: 'Read analog pin' },
    control: { kind: 'analog-slider' },
    settings: [num('resistanceOhms', 'Potentiometer resistance', 10000, 100, 1000000, 'ohms')],
    warnings: [
      warn(
        'potentiometer-reference',
        'Connect the outer pins to the board logic voltage and GND, not to a higher voltage than the analog pin allows.'
      )
    ],
    teacherCheck: false,
    variantNote: 'Potentiometer resistance and pin order vary; the middle pin is usually the wiper.'
  }),
  define({
    type: 'ldr',
    name: 'Light sensor (LDR)',
    description: 'A sensor whose analog value changes with light.',
    category: 'environment',
    categoryLabel: 'Environment',
    terminals: [
      powerTerm('Board logic voltage'),
      boardTerm('signal', 'Divider middle point', 'analog-in', {
        preferred: 'A free analog pin, for example A0',
        preferredPhysicalIds: ['A0']
      }),
      groundTerm()
    ],
    supply: {
      minVolts: 3.3,
      maxVolts: 5,
      typicalVolts: 3.3,
      source: 'board-power',
      note: 'The LDR and a fixed resistor form a voltage divider between logic voltage and GND.'
    },
    limits: { maxSignalVolts: 5, signalCurrentMa: 1, supplyCurrentMa: 1, estimatedCurrentMa: 1 },
    needsResistor: true,
    needsDriver: false,
    resistorOhms: 10000,
    suggestedBlock: { kind: 'analog-read', terminalId: 'signal', label: 'Read analog pin' },
    control: { kind: 'light-slider' },
    settings: [
      num('dividerResistorOhms', 'Fixed divider resistor', 10000, 100, 1000000, 'ohms'),
      bool('brighterIsHigher', 'Brighter light gives a higher value', true)
    ],
    warnings: [
      warn(
        'ldr-divider-resistor',
        'An LDR needs a fixed resistor as a voltage divider. The middle point goes to the analog pin.'
      )
    ],
    teacherCheck: false,
    variantNote: 'LDR resistance in light and dark varies a lot, and swapping the divider order flips the reading.'
  }),
  define({
    type: 'mq2',
    name: 'MQ2 gas sensor',
    description: 'A gas sensor module with an analog value. For learning, not for safety.',
    category: 'environment',
    categoryLabel: 'Environment',
    terminals: [
      boardTerm('ao', 'AO analog output', 'analog-in', { preferred: 'A0 on ESP8266', preferredPhysicalIds: ['A0'] }),
      boardTerm('do', 'DO digital output (optional)', 'digital-in', {
        required: false,
        preferred: 'A free input pin, if DO is used'
      }),
      powerTerm('About 5V for the sensor heater'),
      groundTerm()
    ],
    supply: {
      minVolts: 4.5,
      maxVolts: 5.5,
      typicalVolts: 5,
      source: 'board-power',
      note: 'The heater needs about 5V and draws a large current for a small board.'
    },
    limits: { maxSignalVolts: 5, signalCurrentMa: 1, supplyCurrentMa: 160, estimatedCurrentMa: 160 },
    needsResistor: false,
    needsDriver: false,
    warmUpSeconds: 60,
    suggestedBlock: { kind: 'analog-read', terminalId: 'ao', label: 'Read analog pin' },
    control: { kind: 'analog-slider' },
    settings: [
      num('threshold', 'Alarm threshold (raw value)', 600, 0, 4095),
      choice('doActiveLevel', 'DO active level', 'low', ['high', 'low']),
      bool('voltageDivider', 'AO divider or level check done by a teacher', false)
    ],
    warnings: [
      warn(
        'mq2-ao-voltage',
        'MQ2 AO can rise towards 5V. A teacher must check it against the analog pin limit before powering a real circuit.'
      ),
      warn(
        'mq2-warm-up',
        'A real MQ2 needs warm-up time and its raw value is not a calibrated gas level. It is not a gas safety detector.'
      ),
      warn('mq2-heater-current', 'The MQ2 heater draws about 160 mA. Check the board supply can give that current.')
    ],
    teacherCheck: true,
    variantNote:
      'MQ2 modules differ in AO range, DO active level and the small adjustment knob; board A0 dividers also vary.'
  }),
  define({
    type: 'pir',
    name: 'PIR motion sensor',
    description: 'A sensor that reports when something moves in front of it.',
    category: 'touch-and-motion',
    categoryLabel: 'Touch and motion',
    terminals: [
      boardTerm('signal', 'PIR output', 'digital-in', { preferred: 'A free input pin' }),
      powerTerm('The supply the module label asks for, often 5V'),
      groundTerm()
    ],
    supply: {
      minVolts: 4.5,
      maxVolts: 12,
      typicalVolts: 5,
      source: 'board-power',
      note: 'Most PIR modules need about 5V and give a 3.3V output signal.'
    },
    limits: { maxSignalVolts: 3.3, signalCurrentMa: 1, supplyCurrentMa: 1, estimatedCurrentMa: 1 },
    needsResistor: false,
    needsDriver: false,
    activeLevel: 'high',
    settlingSeconds: 30,
    suggestedBlock: { kind: 'digital-read', terminalId: 'signal', label: 'Read digital pin' },
    control: { kind: 'motion-switch' },
    settings: [activeLevelSetting('high'), num('settlingSeconds', 'Settling time after power on', 30, 0, 300, 's')],
    warnings: [
      warn('pir-settling', 'A real PIR needs settling time after power on and can report motion by itself at first.'),
      warn('pir-supply', 'Check the module supply voltage and output level; clones differ.')
    ],
    teacherCheck: false,
    variantNote: 'PIR modules differ in supply range, output level, delay and sensitivity adjustments.'
  })
];

export const COMPONENT_CATALOG_BY_TYPE: Readonly<Record<ComponentType, ComponentDefinition>> = Object.fromEntries(
  COMPONENT_CATALOG.map((d) => [d.type, d])
) as Record<ComponentType, ComponentDefinition>;

export function componentDefinition(type: ComponentType): ComponentDefinition {
  const def = COMPONENT_CATALOG_BY_TYPE[type];
  if (!def) throw new Error(`Unknown component type: ${String(type)}`);
  return def;
}

/** The terminal a suggested block or a preferred pin refers to; null for the lamp. */
export function primaryTerminal(definition: ComponentDefinition): ComponentTerminalDefinition | null {
  const id = definition.suggestedBlock?.terminalId;
  return (
    definition.terminals.find((t) => t.id === id) ??
    definition.terminals.find((t) => t.connection === 'board' && t.role !== 'power' && t.role !== 'ground') ??
    null
  );
}

const isSignal = (role: PinRole) => role !== 'power' && role !== 'ground';
const usedSignalPads = (existing: readonly ComponentInstance[]): Set<string> =>
  new Set(existing.flatMap((c) => c.terminals.filter((t) => isSignal(t.role)).map((t) => t.physicalId)));
const padUseCount = (existing: readonly ComponentInstance[], physicalId: string): number =>
  existing.reduce((n, c) => n + c.terminals.filter((t) => t.physicalId === physicalId).length, 0);

/* Power pads store their voltage in maxInputVolts. Reference and system-input pads are never offered as a
   component supply, even though they carry a power role in the pin metadata. */
const NOT_A_SUPPLY = new Set(['REF', 'AREF', 'IOREF', 'VSYS', 'EN', 'RST', 'RESET']);

function scorePin(
  definition: ComponentDefinition | undefined,
  terminal: ComponentTerminalDefinition,
  profile: PinProfile,
  existing: readonly ComponentInstance[]
): number | null {
  if (terminal.connection !== 'board') return null;
  const uses = padUseCount(existing, profile.physicalId);
  if (terminal.role === 'ground') {
    if (!profile.roles.includes('ground')) return null;
    return (profile.id === 'GND' ? 50 : 20) - uses * 5;
  }
  if (terminal.role === 'power') {
    if (!profile.roles.includes('power') || NOT_A_SUPPLY.has(profile.id)) return null;
    const volts = profile.maxInputVolts;
    const supply = definition?.supply;
    if (supply && (volts < supply.minVolts - 0.01 || volts > supply.maxVolts + 0.01)) return null;
    let score = 50 - uses * 5;
    if (supply) score += volts === supply.typicalVolts ? 60 : 30 - Math.abs(volts - supply.typicalVolts) * 10;
    if (profile.id === '5V' || profile.id === '3V3' || profile.id === '3V' || profile.id === '3.3V') score += 10;
    if (profile.id === 'VIN' || profile.id === 'VBUS') score -= 5; // input voltage varies by variant
    return score;
  }
  /* Signal terminals: capability is not a recommendation. Strapping/boot pins, flash or system pads,
     input-only outputs, ADC2-while-WiFi pins and pads already wired to another component are not suggested. */
  if (!profile.exposed || profile.strapping) return null;
  if (!profile.roles.includes(terminal.role)) return null;
  if (profile.inputOnly && (terminal.role === 'digital-out' || terminal.role === 'pwm')) return null;
  if (terminal.role === 'analog-in' && profile.adc?.wifiConflict) return null;
  if (usedSignalPads(existing).has(profile.physicalId)) return null;
  if (definition?.type === 'button' && !profile.pullUp) return null;

  let score = 50;
  if (terminal.preferredPhysicalIds?.includes(profile.physicalId)) score += 25;
  if (profile.listed) score += 5;
  if (profile.anchor) score += 5;
  for (const shared of profile.sharedWith ?? []) score -= shared === 'display' || shared === 'USB' ? 40 : 15;
  if (terminal.role === 'digital-out' || terminal.role === 'pwm') {
    if (profile.recommendedOutput) score += 30;
    else score -= 30;
    if (!profile.pullUp) score -= 10; // for example ESP8266 D0/GPIO16
    if (definition?.type === 'led' && profile.roles.includes('pwm')) score += 10; // brightness stays possible
  }
  if (terminal.role === 'digital-in') {
    if (definition?.type === 'button' && profile.recommendedButton) score += 30;
    if (definition?.type !== 'button' && profile.inputOnly) score += 15; // a sensor output can use an input-only pin
    if (profile.pullUp) score += 5;
  }
  if (terminal.role === 'analog-in') {
    if (profile.adc) score += 20;
    if (profile.inputOnly) score += 5;
  }
  return score;
}

export function suggestedPinsForTerminal(
  definition: ComponentDefinition | ComponentType,
  terminalId: string,
  board: BoardProfile,
  existing: readonly ComponentInstance[] = []
): PinSuggestion[] {
  const def = typeof definition === 'string' ? componentDefinition(definition) : definition;
  const terminal = def.terminals.find((t) => t.id === terminalId);
  if (!terminal) throw new Error(`Unknown terminal ${terminalId} for component ${def.type}`);
  return board.pinProfiles
    .map((profile, index) => ({ profile, index, score: scorePin(def, terminal, profile, existing) }))
    .filter((s): s is { profile: PinProfile; index: number; score: number } => s.score !== null)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((s) => ({
      terminalId: terminal.id,
      physicalId: s.profile.physicalId,
      label: s.profile.id,
      profile: s.profile,
      score: s.score
    }));
}

export function suggestedPins(
  definition: ComponentDefinition | ComponentType,
  board: BoardProfile,
  existing?: readonly ComponentInstance[],
  terminalId?: string
): PinSuggestion[];
export function suggestedPins(
  terminal: ComponentTerminalDefinition,
  board: BoardProfile,
  existing?: readonly ComponentInstance[],
  definition?: ComponentDefinition
): PinSuggestion[];
/**
 * Suggested pads for one terminal, best first. Given a definition (or type) it uses the primary signal
 * terminal unless terminalId names another; given a terminal definition it uses that terminal, with the
 * owning definition as the optional fourth argument for supply and button rules.
 */
export function suggestedPins(
  target: ComponentDefinition | ComponentType | ComponentTerminalDefinition,
  board: BoardProfile,
  existing: readonly ComponentInstance[] = [],
  terminalIdOrDefinition?: string | ComponentDefinition
): PinSuggestion[] {
  if (typeof target === 'string' || 'terminals' in target) {
    const def = typeof target === 'string' ? componentDefinition(target) : target;
    const terminalId = typeof terminalIdOrDefinition === 'string' ? terminalIdOrDefinition : primaryTerminal(def)?.id;
    if (!terminalId) return [];
    return suggestedPinsForTerminal(def, terminalId, board, existing);
  }
  const definition = typeof terminalIdOrDefinition === 'object' ? terminalIdOrDefinition : undefined;
  return board.pinProfiles
    .map((profile, index) => ({ profile, index, score: scorePin(definition, target, profile, existing) }))
    .filter((s): s is { profile: PinProfile; index: number; score: number } => s.score !== null)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((s) => ({
      terminalId: target.id,
      physicalId: s.profile.physicalId,
      label: s.profile.id,
      profile: s.profile,
      score: s.score
    }));
}

export interface CreateComponentOptions {
  preferredSignalPhysicalId?: string;
  label?: string;
}

/**
 * Create one manually chosen component instance with suggested wiring. The result fits cleanComponents
 * together with `existing` when `existing` itself is valid: unique id, real pads, free signal pins,
 * safe default settings and a free bench-grid position. A preferred signal pad is honoured when it is a
 * real, exposed, role-fitting, free pad (a strapping pad is allowed but validation then warns); anything
 * else throws instead of silently wiring a different pin. Throws when the project already holds
 * MAX_COMPONENTS or no suitable free pin exists for a required terminal.
 */
export function createComponentInstance(
  type: ComponentType,
  board: BoardProfile,
  existing: readonly ComponentInstance[] = [],
  preferred?: string | CreateComponentOptions
): ComponentInstance {
  const definition = componentDefinition(type);
  if (existing.length >= MAX_COMPONENTS)
    throw new Error(`At most ${MAX_COMPONENTS} components fit in one project. Remove one first.`);
  const options: CreateComponentOptions =
    typeof preferred === 'string' ? { preferredSignalPhysicalId: preferred } : (preferred ?? {});

  const usedIds = new Set(existing.map((c) => c.id));
  let n = 1;
  while (usedIds.has(`${type}-${n}`)) n++;
  const id = `${type}-${n}`;
  const usedLabels = new Set(existing.map((c) => c.label));
  let label = options.label?.trim() || definition.name;
  if (!options.label && usedLabels.has(label)) {
    let k = 2;
    while (usedLabels.has(`${definition.name} ${k}`)) k++;
    label = `${definition.name} ${k}`;
  }

  const primary = primaryTerminal(definition);
  const terminals: ComponentInstance['terminals'] = [];
  for (const terminal of definition.terminals) {
    if (terminal.connection !== 'board' || !terminal.required) continue;
    let physicalId: string;
    let role: PinRole = terminal.role;
    if (options.preferredSignalPhysicalId && primary && terminal.id === primary.id) {
      const profile = pinProfileOf(board, options.preferredSignalPhysicalId);
      const allowed = terminal.allowedRoles ?? [terminal.role];
      const fitRole = allowed.find((r) => profile?.roles.includes(r));
      if (
        !profile ||
        profile.physicalId !== options.preferredSignalPhysicalId ||
        !profile.exposed ||
        !fitRole ||
        (profile.inputOnly && (fitRole === 'digital-out' || fitRole === 'pwm')) ||
        usedSignalPads(existing).has(profile.physicalId)
      )
        throw new Error(
          `Pin ${options.preferredSignalPhysicalId} cannot be used for the ${definition.name} on ${board.name}. Choose a free pin that fits.`
        );
      physicalId = profile.physicalId;
      role = fitRole;
    } else {
      const [best] = suggestedPinsForTerminal(definition, terminal.id, board, existing);
      if (!best)
        throw new Error(
          `No suitable free pin for the ${terminal.label} terminal of the ${definition.name} on ${board.name}.`
        );
      physicalId = best.physicalId;
    }
    terminals.push({ id: terminal.id, role, physicalId });
  }
  if (options.preferredSignalPhysicalId && !primary)
    throw new Error(`The ${definition.name} has no board pin of its own. It follows its relay.`);

  const settings: Record<string, string | number | boolean> = { ...definition.defaultSettings };
  if (type === 'led') settings.resistorOhms = board.id === 'microbit' || board.volt === 5 ? 330 : 220;
  if (type === 'mq2') settings.threshold = Math.round(board.analogMax * 0.6);

  const occupied = new Set(existing.filter((c) => c.position).map((c) => `${c.position?.column},${c.position?.row}`));
  /* Bench positions fill three columns first so the drawing stays readable on a phone. */
  const cells: { column: number; row: number }[] = [];
  for (let row = 0; row <= 11; row++)
    for (let column = 0; column <= 5; column++) if (!(row < 4 && column >= 3)) cells.push({ column, row });
  const position = cells.find((c) => !occupied.has(`${c.column},${c.row}`)) ?? { column: 0, row: 0 };

  const instance: ComponentInstance = {
    id,
    type,
    label: label.slice(0, 40),
    origin: 'manual',
    terminals,
    settings,
    position
  };
  if (type === 'low-voltage-lamp') {
    const linkedRelays = new Set(
      existing.filter((c) => c.type === 'low-voltage-lamp').map((c) => c.links?.controlledBy)
    );
    const relay =
      existing.find((c) => c.type === 'relay' && !linkedRelays.has(c.id)) ?? existing.find((c) => c.type === 'relay');
    if (relay) instance.links = { controlledBy: relay.id };
  }
  return instance;
}

function makeIssue(
  component: ComponentInstance,
  severity: ComponentIssue['severity'],
  key: string,
  message: string,
  params: Record<string, string | number> = {},
  terminalId?: string,
  physicalId?: string
): ComponentIssue {
  return {
    severity,
    key,
    code: key,
    message,
    text: message,
    params,
    componentId: component.id,
    terminalId,
    physicalId
  };
}

/**
 * Electrical and wiring issues for one component. `existing` may hold the other components or the whole
 * list including this one. Errors mean the wiring must not be called ready for a real board; warnings need
 * a teacher check. No issues still does not prove a physical circuit is safe.
 */
export function validateComponentWiring(
  component: ComponentInstance,
  board: BoardProfile,
  existing: readonly ComponentInstance[] = []
): ComponentIssue[] {
  const issues: ComponentIssue[] = [];
  const add = (
    severity: ComponentIssue['severity'],
    key: string,
    message: string,
    params: Record<string, string | number> = {},
    terminalId?: string,
    physicalId?: string
  ) => issues.push(makeIssue(component, severity, key, message, params, terminalId, physicalId));

  const definition = COMPONENT_CATALOG_BY_TYPE[component.type] as ComponentDefinition | undefined;
  if (!definition) {
    add('error', 'unknown-component-type', 'This component type is not in the catalog.');
    return issues;
  }
  const others = existing.filter((c) => c.id !== component.id);
  const total = existing.some((c) => c.id === component.id) ? existing.length : existing.length + 1;
  if (total > MAX_COMPONENTS)
    add('error', 'too-many-components', 'At most {max} components fit in one project.', { max: MAX_COMPONENTS });
  if (existing.filter((c) => c.id === component.id).length > 1)
    add('error', 'duplicate-component-id', 'Two components share the same id.');
  if (component.origin !== 'manual')
    add(
      'error',
      'origin-not-manual',
      'This part has no digital identity, so it must stay labelled as chosen manually.'
    );

  const terminalDefs = new Map(definition.terminals.map((t) => [t.id, t]));
  const seenTerminals = new Set<string>();
  const ownSignalPads = new Map<string, string>();
  const padOf = (terminalId: string) => {
    const t = component.terminals.find((x) => x.id === terminalId);
    return t ? pinProfileOf(board, t.physicalId) : undefined;
  };

  for (const terminal of definition.terminals)
    if (terminal.connection === 'board' && terminal.required && !component.terminals.some((t) => t.id === terminal.id))
      add(
        'error',
        'missing-terminal',
        'The {terminal} terminal is not wired yet.',
        { terminal: terminal.label },
        terminal.id
      );

  for (const terminal of component.terminals) {
    const def = terminalDefs.get(terminal.id);
    if (!def) {
      add(
        'error',
        'unknown-terminal',
        'This component has no terminal called {terminal}.',
        { terminal: terminal.id },
        terminal.id,
        terminal.physicalId
      );
      continue;
    }
    if (seenTerminals.has(terminal.id))
      add(
        'error',
        'duplicate-terminal',
        'The {terminal} terminal is wired twice.',
        { terminal: def.label },
        terminal.id,
        terminal.physicalId
      );
    seenTerminals.add(terminal.id);
    if (def.connection !== 'board') {
      add(
        'error',
        'external-terminal-on-board',
        'The {terminal} terminal connects outside the board, not to a board pin.',
        { terminal: def.label },
        terminal.id,
        terminal.physicalId
      );
      continue;
    }
    const allowed = def.allowedRoles ?? [def.role];
    if (!allowed.includes(terminal.role))
      add(
        'error',
        component.type === 'passive-buzzer' ? 'passive-buzzer-needs-tone' : 'terminal-role-mismatch',
        component.type === 'passive-buzzer'
          ? 'A passive buzzer needs a tone or PWM pin. A steady digital output makes only a click.'
          : 'The {terminal} terminal needs a different kind of pin.',
        { terminal: def.label },
        terminal.id,
        terminal.physicalId
      );
    const profile = pinProfileOf(board, terminal.physicalId);
    if (!profile || profile.physicalId !== terminal.physicalId) {
      add(
        'error',
        'unknown-pad',
        'Pin {pin} does not exist on this board.',
        { pin: terminal.physicalId },
        terminal.id,
        terminal.physicalId
      );
      continue;
    }
    if (!profile.roles.includes(terminal.role))
      add(
        'error',
        'pin-role-mismatch',
        'Pin {pin} cannot do what the {terminal} terminal needs.',
        { pin: profile.id, terminal: def.label },
        terminal.id,
        terminal.physicalId
      );
    if (isSignal(terminal.role) && !profile.exposed)
      add(
        'error',
        'pin-not-exposed',
        'Pin {pin} is a system or flash pin. Never wire a component to it.',
        { pin: profile.id },
        terminal.id,
        terminal.physicalId
      );
    if (profile.inputOnly && (terminal.role === 'digital-out' || terminal.role === 'pwm'))
      add(
        'error',
        'pin-input-only',
        'Pin {pin} can only read. It cannot drive the {name}.',
        { pin: profile.id, name: definition.name },
        terminal.id,
        terminal.physicalId
      );
    if (profile.strapping)
      add(
        'warning',
        'pin-strapping-boot',
        'Pin {pin} is used while the board starts and must be {level} then. Choose another pin if you can.',
        { pin: profile.id, level: profile.strapping.requiredLevelAtBoot.toUpperCase() },
        terminal.id,
        terminal.physicalId
      );
    if (profile.adc?.wifiConflict && terminal.role === 'analog-in')
      add(
        'warning',
        'pin-adc2-wifi',
        'Pin {pin} analog reading stops while WiFi is on. Choose an ADC1 pin if you can.',
        { pin: profile.id },
        terminal.id,
        terminal.physicalId
      );
    if (profile.sharedWith?.length)
      add(
        'warning',
        'pin-shared',
        'Pin {pin} is shared with {shared}. It may not behave as a plain pin.',
        { pin: profile.id, shared: profile.sharedWith.join(', ') },
        terminal.id,
        terminal.physicalId
      );
    if (
      (terminal.role === 'digital-out' || terminal.role === 'pwm') &&
      board.outPins.length > 0 &&
      !board.outPins.includes(profile.id)
    )
      add(
        'warning',
        'pin-not-recommended-output',
        'Pin {pin} is not in the recommended output list. Ask a teacher to check it.',
        { pin: profile.id },
        terminal.id,
        terminal.physicalId
      );

    if (isSignal(terminal.role)) {
      const own = ownSignalPads.get(terminal.physicalId);
      if (own)
        add(
          'error',
          'pin-conflict',
          'Pin {pin} is wired to two terminals of this component.',
          { pin: profile.id },
          terminal.id,
          terminal.physicalId
        );
      ownSignalPads.set(terminal.physicalId, terminal.id);
      const other = others.find((c) =>
        c.terminals.some(
          (t) => isSignal(t.role) && t.physicalId === terminal.physicalId && !(t.shared && terminal.shared)
        )
      );
      if (other)
        add(
          'error',
          'pin-conflict',
          'Pin {pin} is already used by {other}. Choose a free pin or swap pins.',
          { pin: profile.id, other: other.label },
          terminal.id,
          terminal.physicalId
        );
    }
    if (
      terminal.role === 'power' &&
      (profile.maxInputVolts < definition.supply.minVolts - 0.01 ||
        profile.maxInputVolts > definition.supply.maxVolts + 0.01)
    )
      add(
        'warning',
        'supply-voltage',
        'The {name} supply should be {min} to {max} V, but pin {pin} gives {volts} V. Ask a teacher to check the module.',
        {
          name: definition.name,
          min: definition.supply.minVolts,
          max: definition.supply.maxVolts,
          pin: profile.id,
          volts: profile.maxInputVolts
        },
        terminal.id,
        terminal.physicalId
      );
  }

  /* Settings: unknown or out-of-range values are warnings, except the unsafe cases handled per type below. */
  const settingDefs = new Map(definition.settings.map((s) => [s.key, s]));
  for (const [key, value] of Object.entries(component.settings)) {
    const def = settingDefs.get(key);
    if (!def) {
      add('warning', 'unknown-setting', 'Setting {setting} is not part of this component.', { setting: key });
      continue;
    }
    if (def.kind === 'choice' && !(def.choices ?? []).includes(String(value)))
      add('warning', 'setting-choice', 'Setting {setting} has a value this component does not use.', {
        setting: def.label
      });
    if (def.kind === 'boolean' && typeof value !== 'boolean')
      add('warning', 'setting-type', 'Setting {setting} should be on or off.', { setting: def.label });
    if (def.kind === 'number' && (typeof value !== 'number' || !Number.isFinite(value)))
      add('warning', 'setting-type', 'Setting {setting} should be a number.', { setting: def.label });
    else if (
      def.kind === 'number' &&
      typeof value === 'number' &&
      ((def.min !== undefined && value < def.min) || (def.max !== undefined && value > def.max))
    )
      add('warning', 'setting-range', 'Setting {setting} is outside the range this component uses.', {
        setting: def.label
      });
  }
  const setting = (key: string) => component.settings[key] ?? definition.defaultSettings[key];
  const numSetting = (key: string): number | null => {
    const v = setting(key);
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };

  const signalProfile = (() => {
    const primary = primaryTerminal(definition);
    return primary ? padOf(primary.id) : undefined;
  })();
  if (
    signalProfile?.recommendedMaxCurrentMa !== undefined &&
    definition.limits.signalCurrentMa > signalProfile.recommendedMaxCurrentMa &&
    component.type !== 'led'
  )
    add(
      'warning',
      'pin-current',
      'The {name} may draw about {ma} mA from pin {pin}, more than the recommended {limit} mA. Ask a teacher to check the module.',
      {
        name: definition.name,
        ma: definition.limits.signalCurrentMa,
        pin: signalProfile.id,
        limit: signalProfile.recommendedMaxCurrentMa
      },
      primaryTerminal(definition)?.id,
      signalProfile.physicalId
    );

  switch (component.type) {
    case 'led': {
      const resistor = numSetting('resistorOhms');
      if (resistor === null || resistor <= 0) {
        add(
          'error',
          'led-resistor-required',
          'An LED always needs a resistor in series. Add the resistor value before powering a real circuit.',
          {},
          'signal'
        );
        break;
      }
      const forward = numSetting('forwardVolts') ?? 2;
      const currentMa = Math.max(0, ((board.volt - forward) / resistor) * 1000);
      const limit = signalProfile?.recommendedMaxCurrentMa ?? 20;
      if (currentMa > limit * 2 || currentMa > 40)
        add(
          'error',
          'led-current-too-high',
          'The resistor is too small: the LED current would be about {ma} mA. Use a larger resistor.',
          { ma: Math.round(currentMa) },
          'signal',
          signalProfile?.physicalId
        );
      else if (currentMa > limit)
        add(
          'warning',
          'led-current',
          'The LED current would be about {ma} mA, more than the recommended {limit} mA for this pin.',
          { ma: Math.round(currentMa), limit },
          'signal',
          signalProfile?.physicalId
        );
      break;
    }
    case 'relay': {
      add('warning', 'relay-teacher-check', 'Ask a teacher to check the relay wiring before powering a real circuit.');
      if (setting('driverModule') !== true)
        add(
          'error',
          'relay-driver-required',
          'Use a relay module with a driver. A pin must never power the relay coil by itself.',
          {},
          'signal'
        );
      const supplyVolts = numSetting('supplyVolts');
      const vcc = padOf('vcc');
      if (supplyVolts !== null && vcc && Math.abs(vcc.maxInputVolts - supplyVolts) > 0.6)
        add(
          'warning',
          'relay-supply-mismatch',
          'The relay module is set to {volts} V but pin {pin} gives {padVolts} V. Ask a teacher to check the module.',
          { volts: supplyVolts, pin: vcc.id, padVolts: vcc.maxInputVolts },
          'vcc',
          vcc.physicalId
        );
      if (supplyVolts !== null && supplyVolts >= 4.5 && board.volt === 3.3)
        add(
          'warning',
          'relay-5v-logic',
          'A 5V relay module may not switch reliably from 3.3V logic. Ask a teacher to check the exact module.',
          {},
          'signal'
        );
      if (setting('contact') !== 'normally-open')
        add('warning', 'relay-contact', 'Use the normally-open contact so the lamp is off when the board starts.', {});
      break;
    }
    case 'low-voltage-lamp': {
      add(
        'warning',
        'lamp-low-voltage-only',
        'This is a low-voltage lamp only, switched by a relay. A mains lamp is not a classroom component.'
      );
      if (setting('mains') === true)
        add(
          'error',
          'lamp-mains-not-allowed',
          'A mains lamp is not a classroom component. Use a low-voltage lamp through a relay.'
        );
      const supplyVolts = numSetting('supplyVolts');
      if (supplyVolts !== null && supplyVolts > definition.supply.maxVolts)
        add(
          'error',
          'lamp-voltage-too-high',
          'This lamp is set to {volts} V. The classroom lamp must stay low-voltage.',
          { volts: supplyVolts }
        );
      const relayId = component.links?.controlledBy;
      if (!relayId)
        add(
          'error',
          'lamp-needs-relay',
          'Add a relay module first. The lamp is switched by the relay contact, never by a board pin.'
        );
      else {
        const relay = [...others, component].find((c) => c.id === relayId);
        if (!relay)
          add('error', 'lamp-relay-not-found', 'The relay that switches this lamp is missing from the project.');
        else if (relay.type !== 'relay')
          add('error', 'lamp-needs-relay', 'The lamp must be switched by a relay module, not by another component.');
      }
      break;
    }
    case 'active-buzzer': {
      const t = component.terminals.find((x) => x.id === 'signal');
      if (t?.role === 'pwm')
        add(
          'warning',
          'active-buzzer-fixed-tone',
          'An active buzzer has one fixed sound. Use a digital write block, not PWM.',
          {},
          'signal',
          t.physicalId
        );
      break;
    }
    case 'passive-buzzer':
      break; // the tone requirement is the terminal-role check above
    case 'button': {
      const pull = setting('pull');
      const profile = padOf('signal');
      if (pull === 'none')
        add(
          'warning',
          'button-floating',
          'Without a pull resistor the button pin floats and the program reads random presses.',
          {},
          'signal',
          profile?.physicalId
        );
      else if (pull === 'up' && profile && !profile.pullUp)
        add(
          'warning',
          'button-pull-up',
          'Pin {pin} has no internal pull-up resistor. Choose another pin or add an external resistor.',
          { pin: profile.id },
          'signal',
          profile.physicalId
        );
      else if (pull === 'down' && profile && !profile.pullDown)
        add(
          'warning',
          'button-pull-down',
          'Pin {pin} has no internal pull-down resistor. Choose another pin or add an external resistor.',
          { pin: profile.id },
          'signal',
          profile.physicalId
        );
      break;
    }
    case 'potentiometer':
    case 'ldr': {
      if (component.type === 'ldr') {
        const divider = numSetting('dividerResistorOhms');
        if (divider === null || divider <= 0)
          add(
            'error',
            'ldr-divider-resistor',
            'An LDR needs a fixed divider resistor. Add the resistor value before powering a real circuit.',
            {},
            'signal'
          );
      }
      const vcc = padOf('vcc');
      const analog = signalProfile;
      if (vcc && analog?.adc && vcc.maxInputVolts > analog.adc.fullScaleVolts + 0.1)
        add(
          'warning',
          'analog-reference-too-high',
          'The {name} is powered from {volts} V, but pin {pin} analog reading ends at {limit} V. Power it from the board logic voltage.',
          { name: definition.name, volts: vcc.maxInputVolts, pin: analog.id, limit: analog.adc.fullScaleVolts },
          'vcc',
          vcc.physicalId
        );
      break;
    }
    case 'mq2': {
      const ao = padOf('ao');
      if (ao?.adc && definition.limits.maxSignalVolts > ao.adc.fullScaleVolts + 0.1)
        add(
          'warning',
          'mq2-ao-voltage',
          'MQ2 AO can rise towards {volts} V, but pin {pin} analog reading ends at about {limit} V. A teacher must check the divider or module limit before powering a real circuit.',
          { volts: definition.limits.maxSignalVolts, pin: ao.id, limit: ao.adc.fullScaleVolts },
          'ao',
          ao.physicalId
        );
      add(
        'warning',
        'mq2-warm-up',
        'A real MQ2 needs warm-up time and its raw value is not a calibrated gas level. It is not a gas safety detector.',
        {},
        'ao',
        ao?.physicalId
      );
      break;
    }
    case 'pir': {
      if (board.volt === 5)
        add(
          'warning',
          'pir-logic-level',
          'Many PIR modules give a 3.3V signal, which a 5V board may not read as HIGH. Ask a teacher to check the module.',
          {},
          'signal',
          signalProfile?.physicalId
        );
      const settling = numSetting('settlingSeconds');
      if (settling !== null && settling < 30)
        add(
          'warning',
          'pir-settling',
          'A real PIR needs settling time after power on and can report motion by itself at first.',
          {},
          'signal',
          signalProfile?.physicalId
        );
      break;
    }
  }

  const seen = new Set<string>();
  return issues.filter((issue) => {
    const k = `${issue.key}|${issue.terminalId ?? ''}|${issue.physicalId ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Alias with the same signature and result as validateComponentWiring. */
export const componentIssues = validateComponentWiring;
