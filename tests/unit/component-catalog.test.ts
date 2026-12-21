import { describe, expect, it } from 'vitest';
import {
  COMPONENT_CATALOG,
  MAX_COMPONENTS,
  componentDefinition,
  componentIssues,
  createComponentInstance,
  suggestedPins,
  suggestedPinsForTerminal,
  validateComponentWiring
} from '../../src/components/catalog';
import { boardById } from '../../src/hardware/boards';
import { COMPONENT_TYPES, cleanComponents, type ComponentInstance } from '../../src/project/components';

const esp8266 = boardById('esp8266');
const esp32 = boardById('esp32');
const keys = (component: ComponentInstance, board = esp8266, existing: ComponentInstance[] = []) =>
  validateComponentWiring(component, board, existing).map((i) => i.key);
const errors = (component: ComponentInstance, board = esp8266, existing: ComponentInstance[] = []) =>
  validateComponentWiring(component, board, existing).filter((i) => i.severity === 'error');
const pad = (component: ComponentInstance, terminalId: string) =>
  component.terminals.find((t) => t.id === terminalId)?.physicalId;

describe('component catalog definitions', () => {
  it('holds exactly the ten MVP types, in stored-type order', () => {
    expect(COMPONENT_CATALOG.map((d) => d.type)).toEqual([...COMPONENT_TYPES]);
    expect(MAX_COMPONENTS).toBe(12);
  });

  it('gives every type terminals, limits, a control, warnings and manual origin', () => {
    for (const def of COMPONENT_CATALOG) {
      expect(def.name, def.type).toBeTruthy();
      expect(def.description, def.type).toBeTruthy();
      expect(def.terminals.length, def.type).toBeGreaterThan(0);
      expect(new Set(def.terminals.map((t) => t.id)).size, def.type).toBe(def.terminals.length);
      expect(def.supply.maxVolts, def.type).toBeGreaterThanOrEqual(def.supply.minVolts);
      expect(def.limits.estimatedCurrentMa, def.type).toBeGreaterThan(0);
      expect(def.control.kind, def.type).toBe(def.controlKind);
      expect(def.warnings.length, def.type).toBeGreaterThan(0);
      for (const warning of def.warnings) {
        expect(warning.key, def.type).toBeTruthy();
        expect(warning.text, def.type).toBeTruthy();
      }
      expect(def.origin, def.type).toBe('manual');
      expect(def.detection, def.type).toBe('manual-only');
      if (def.suggestedBlock)
        expect(
          def.terminals.some((t) => t.id === def.suggestedBlock?.terminalId),
          def.type
        ).toBe(true);
      for (const setting of def.settings) expect(def.defaultSettings[setting.key], def.type).toEqual(setting.default);
    }
    expect(componentDefinition('mq2').suggestedBlock).toMatchObject({ kind: 'analog-read', terminalId: 'ao' });
    expect(componentDefinition('passive-buzzer').suggestedBlock?.kind).toBe('tone');
    expect(componentDefinition('low-voltage-lamp').suggestedBlock).toBeNull();
    expect(componentDefinition('led').needsResistor).toBe(true);
    expect(componentDefinition('relay').needsDriver).toBe(true);
    expect(componentDefinition('mq2').teacherCheck).toBe(true);
  });
});

describe('creating instances', () => {
  it('creates the ESP8266 proof pair: MQ2 on A0 and an LED on a safe pin, fit for cleanComponents', () => {
    const mq2 = createComponentInstance('mq2', esp8266, []);
    const led = createComponentInstance('led', esp8266, [mq2]);
    expect(pad(mq2, 'ao')).toBe('A0');
    expect(pad(mq2, 'vcc')).toBe('VIN-1');
    expect(pad(led, 'signal')).toBe('D1');
    expect(led.settings.resistorOhms).toBe(220);
    expect(mq2.origin).toBe('manual');
    expect(led.origin).toBe('manual');
    expect(mq2.id).not.toBe(led.id);
    expect(mq2.position).not.toEqual(led.position);
    expect(() => cleanComponents([mq2, led], esp8266)).not.toThrow();
    expect(errors(mq2, esp8266, [led])).toEqual([]);
    expect(errors(led, esp8266, [mq2])).toEqual([]);
    expect(keys(mq2, esp8266, [led])).toContain('mq2-ao-voltage');
  });

  it('creates all ten types on ESP32 in catalog order and they round-trip through cleanComponents', () => {
    const made: ComponentInstance[] = [];
    for (const def of COMPONENT_CATALOG) made.push(createComponentInstance(def.type, esp32, made));
    expect(new Set(made.map((c) => c.id)).size).toBe(10);
    expect(new Set(made.map((c) => `${c.position?.column},${c.position?.row}`)).size).toBe(10);
    expect(() => cleanComponents(made, esp32)).not.toThrow();
    const lamp = made.find((c) => c.type === 'low-voltage-lamp');
    const relay = made.find((c) => c.type === 'relay');
    expect(lamp?.links?.controlledBy).toBe(relay?.id);
    expect(lamp?.terminals).toEqual([]);
    for (const component of made) expect(errors(component, esp32, made), component.type).toEqual([]);
  });

  it('keeps ids and labels unique and stops at the maximum', () => {
    const mega = boardById('mega');
    const made: ComponentInstance[] = [];
    for (let i = 0; i < MAX_COMPONENTS; i++) made.push(createComponentInstance('led', mega, made));
    expect(new Set(made.map((c) => c.id)).size).toBe(MAX_COMPONENTS);
    expect(new Set(made.map((c) => c.label)).size).toBe(MAX_COMPONENTS);
    expect(new Set(made.map((c) => pad(c, 'signal'))).size).toBe(MAX_COMPONENTS);
    expect(() => cleanComponents(made, mega)).not.toThrow();
    expect(() => createComponentInstance('led', mega, made)).toThrow(/At most 12/);
  });

  it('honours a preferred signal pad and refuses an unfit or used one', () => {
    const led = createComponentInstance('led', esp8266, [], 'D2');
    expect(pad(led, 'signal')).toBe('D2');
    expect(() => createComponentInstance('led', esp8266, [led], 'D2')).toThrow(/cannot be used/);
    expect(() => createComponentInstance('led', esp8266, [], 'A0')).toThrow(/cannot be used/);
    expect(() => createComponentInstance('led', esp8266, [], 'GPIO5')).toThrow(/cannot be used/);
    const second = createComponentInstance('led', esp8266, [led]);
    expect(pad(second, 'signal')).not.toBe('D2');
  });

  it('refuses a second MQ2 on ESP8266 because A0 is taken', () => {
    const mq2 = createComponentInstance('mq2', esp8266, []);
    expect(() => createComponentInstance('mq2', esp8266, [mq2])).toThrow(/No suitable free pin/);
  });
});

describe('pin suggestions', () => {
  it('suggests D1 for an ESP8266 LED and never a boot pin', () => {
    const suggestions = suggestedPins(componentDefinition('led'), esp8266, []);
    expect(suggestions[0]?.physicalId).toBe('D1');
    const ids = suggestions.map((s) => s.physicalId);
    for (const boot of ['D3', 'D4', 'D8']) expect(ids).not.toContain(boot);
    const led = createComponentInstance('led', esp8266, []);
    expect(suggestedPins('led', esp8266, [led]).map((s) => s.physicalId)).not.toContain('D1');
  });

  it('suggests A0 for MQ2 and accepts a terminal definition', () => {
    expect(suggestedPins('mq2', esp8266, [])[0]?.physicalId).toBe('A0');
    const ao = componentDefinition('mq2').terminals.find((t) => t.id === 'ao');
    expect(ao).toBeTruthy();
    if (ao) expect(suggestedPins(ao, esp8266, [], componentDefinition('mq2'))[0]?.physicalId).toBe('A0');
    expect(suggestedPinsForTerminal('mq2', 'vcc', esp8266, [])[0]?.physicalId).toBe('VIN-1');
    expect(suggestedPinsForTerminal('low-voltage-lamp', 'supply', esp8266, [])).toEqual([]);
  });

  it('never suggests input-only, flash or strapping pins as ESP32 outputs', () => {
    const ids = suggestedPins('led', esp32, []).map((s) => s.physicalId);
    for (const bad of ['GPIO34', 'GPIO35', 'GPIO36', 'GPIO39', 'GPIO6', 'GPIO11', 'GPIO2', 'GPIO5', 'GPIO12', 'GPIO15'])
      expect(ids, bad).not.toContain(bad);
    expect(ids[0]).toBe('GPIO18');
  });

  it('keeps analog suggestions on ADC1 and button suggestions on pull-up pins', () => {
    const analog = suggestedPins('potentiometer', esp32, []).map((s) => s.physicalId);
    expect(analog[0]).toBe('GPIO32');
    for (const adc2 of ['GPIO25', 'GPIO26', 'GPIO27']) expect(analog).not.toContain(adc2);
    const button = suggestedPins('button', esp8266, []).map((s) => s.physicalId);
    expect(button[0]).toBe('D1');
    expect(button).not.toContain('D0'); // no internal pull-up
    expect(suggestedPins('passive-buzzer', esp8266, []).map((s) => s.physicalId)).not.toContain('D0'); // no PWM
    expect(suggestedPins('pir', esp32, [])[0]?.physicalId).toBe('GPIO34'); // input-only is fine for a sensor
  });
});

describe('wiring validation', () => {
  it('warns on a boot pin and errors on an input-only output and on a conflict', () => {
    const bootLed = createComponentInstance('led', esp8266, [], 'D8');
    expect(keys(bootLed)).toContain('pin-strapping-boot');
    expect(errors(bootLed)).toEqual([]);

    const led = createComponentInstance('led', esp32, []);
    const inputOnly: ComponentInstance = {
      ...led,
      terminals: led.terminals.map((t) => (t.id === 'signal' ? { ...t, physicalId: 'GPIO34' } : t))
    };
    expect(keys(inputOnly, esp32)).toContain('pin-input-only');
    expect(errors(inputOnly, esp32).length).toBeGreaterThan(0);

    const first = createComponentInstance('led', esp8266, []);
    const clash: ComponentInstance = {
      ...createComponentInstance('led', esp8266, [first]),
      terminals: first.terminals
    };
    expect(keys(clash, esp8266, [first])).toContain('pin-conflict');
    expect(componentIssues(clash, esp8266, [first])).toEqual(validateComponentWiring(clash, esp8266, [first]));
  });

  it('blocks an LED without a resistor and a passive buzzer on a digital-only terminal', () => {
    const led = createComponentInstance('led', esp8266, []);
    const noResistor = { ...led, settings: { ...led.settings, resistorOhms: 0 } };
    expect(keys(noResistor)).toContain('led-resistor-required');
    expect(errors(noResistor).length).toBeGreaterThan(0);

    const buzzer = createComponentInstance('passive-buzzer', esp8266, []);
    const digitalOnly: ComponentInstance = {
      ...buzzer,
      terminals: buzzer.terminals.map((t) => (t.id === 'signal' ? { ...t, role: 'digital-out' as const } : t))
    };
    expect(keys(digitalOnly)).toContain('passive-buzzer-needs-tone');
  });

  it('warns about relay supply and driver, and about the lamp needing its relay', () => {
    const relay = createComponentInstance('relay', esp8266, []);
    expect(keys(relay)).toContain('relay-teacher-check');
    expect(keys(relay)).toContain('relay-5v-logic');
    expect(errors(relay)).toEqual([]);
    const noDriver = { ...relay, settings: { ...relay.settings, driverModule: false } };
    expect(keys(noDriver)).toContain('relay-driver-required');
    expect(errors(noDriver).length).toBeGreaterThan(0);

    const orphanLamp = createComponentInstance('low-voltage-lamp', esp8266, []);
    expect(keys(orphanLamp)).toContain('lamp-needs-relay');
    expect(keys(orphanLamp)).toContain('lamp-low-voltage-only');
    const lamp = createComponentInstance('low-voltage-lamp', esp8266, [relay]);
    expect(lamp.links?.controlledBy).toBe(relay.id);
    expect(errors(lamp, esp8266, [relay])).toEqual([]);
    expect(keys(lamp, esp8266, [relay])).toContain('lamp-low-voltage-only');
    expect(() => cleanComponents([relay, lamp], esp8266)).not.toThrow();
  });

  it('checks button pull-up, analog terminals and PIR digital input', () => {
    const button = createComponentInstance('button', esp8266, []);
    expect(button.settings.pull).toBe('up');
    expect(errors(button)).toEqual([]);
    const floating = { ...button, settings: { ...button.settings, pull: 'none' } };
    expect(keys(floating)).toContain('button-floating');

    const pot = createComponentInstance('potentiometer', esp32, []);
    const ldr = createComponentInstance('ldr', esp32, [pot]);
    expect(pad(pot, 'wiper')).toBe('GPIO32');
    expect(pad(ldr, 'signal')).toBe('GPIO33');
    expect(errors(pot, esp32, [ldr])).toEqual([]);
    expect(errors(ldr, esp32, [pot])).toEqual([]);
    const noDivider = { ...ldr, settings: { ...ldr.settings, dividerResistorOhms: 0 } };
    expect(keys(noDivider, esp32)).toContain('ldr-divider-resistor');

    const pir = createComponentInstance('pir', esp32, []);
    expect(pir.terminals.find((t) => t.id === 'signal')?.role).toBe('digital-in');
    expect(errors(pir, esp32)).toEqual([]);
  });

  it('never calls manual parts detected', () => {
    const mq2 = createComponentInstance('mq2', esp8266, []);
    const claimed: ComponentInstance = { ...mq2, origin: 'detected' };
    expect(keys(claimed)).toContain('origin-not-manual');
    expect(errors(claimed).length).toBeGreaterThan(0);
  });
});
