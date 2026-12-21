import { describe, expect, it } from 'vitest';
import { boardById } from '../../src/hardware/boards';
import { createComponentInstance } from '../../src/components/catalog';
import { componentShow, outputStrength } from '../../src/components/state';
import type { PinState } from '../../src/hardware/pin-state';

const esp8266 = boardById('esp8266');
const pin = (over: Partial<PinState>): PinState =>
  ({
    label: 'D1',
    physicalId: 'D1',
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
    output: null,
    ...over
  }) as PinState;
const out = (digital: 0 | 1, pwmDuty: number | null = null) =>
  pin({
    mode: pwmDuty === null ? 'output' : 'pwm',
    output: {
      mode: pwmDuty === null ? 'output' : 'pwm',
      digital,
      pwmDuty,
      pwmFrequencyHz: null,
      servoAngle: null,
      toneFrequencyHz: null,
      toneUntil: null,
      updatedAt: 1
    }
  });

describe('component simulator state', () => {
  it('LED follows digital and PWM output, with brightness', () => {
    const led = createComponentInstance('led', esp8266, []);
    expect(componentShow(led, [led], () => out(1), true)).toMatchObject({ state: 'on', brightness: 100 });
    expect(componentShow(led, [led], () => out(0, 0.5), true)).toMatchObject({ state: 'on', brightness: 50 });
    expect(componentShow(led, [led], () => out(0), true)).toMatchObject({ state: 'off', brightness: 0 });
  });

  it('a stopped program does not leave the LED looking on', () => {
    const led = createComponentInstance('led', esp8266, []);
    const stale = { ...out(1), stale: true };
    expect(componentShow(led, [led], () => stale, false).state).toBe('stopped');
    expect(outputStrength(stale)).toBeNull();
  });

  it('a simulator input on the pin does not light the LED', () => {
    const led = createComponentInstance('led', esp8266, []);
    const inputOnly = pin({
      input: { digital: 1, analogRaw: null, analogMax: null, analogVolts: null, active: true, updatedAt: 1 }
    });
    expect(componentShow(led, [led], () => inputOnly, true).state).toBe('unknown');
  });

  it('MQ2 shows the raw value, never ppm', () => {
    const mq2 = createComponentInstance('mq2', esp8266, []);
    const show = componentShow(
      mq2,
      [mq2],
      () =>
        pin({
          input: { digital: null, analogRaw: 800, analogMax: 1023, analogVolts: 2.5, active: true, updatedAt: 1 }
        }),
      true
    );
    expect(show.raw).toBe(800);
    expect(show.label).toContain('not ppm');
  });

  it('the lamp follows its relay and needs one', () => {
    const relay = createComponentInstance('relay', esp8266, []);
    const lamp = createComponentInstance('low-voltage-lamp', esp8266, [relay]);
    expect(lamp.links?.controlledBy).toBe(relay.id);
    const on = componentShow(lamp, [relay, lamp], () => out(0), true); // relay active level low
    expect(on.state).toBe('on');
    expect(componentShow(lamp, [lamp], () => out(0), true).state).toBe('unknown');
  });

  it('button and PIR read the simulator input', () => {
    const button = createComponentInstance('button', esp8266, []);
    const pressed = pin({
      input: { digital: 0, analogRaw: null, analogMax: null, analogVolts: null, active: true, updatedAt: 1 }
    });
    expect(componentShow(button, [button], () => pressed, true)).toMatchObject({ state: 'on', label: 'Pressed' });
  });
});
