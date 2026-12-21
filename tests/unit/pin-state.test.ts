import { describe, expect, it } from 'vitest';
import { boardById } from '../../src/hardware/boards';
import {
  clearProgramOutputs,
  formatPinState,
  ledIsOn,
  markProgramOutputsStale,
  markStaleDeviceStates,
  outputIsHigh,
  peekPinState,
  reportDeviceDigital,
  setPull,
  setSimulatorAnalog,
  setSimulatorDigital,
  writeDigital,
  writePwmDuty,
  writePwmFrequency,
  writeServo,
  writeTone,
  type PinState,
  type PinStates
} from '../../src/hardware/pin-state';
import { board, setBoardProfile, simulatorAnalog, simulatorDigital, start, stopAll } from '../../src/runtime/engine';

const esp8266 = boardById('esp8266');

describe('explicit pin state', () => {
  it('keeps digital, PWM, servo and tone values in separate fields', () => {
    const states: PinStates = {};
    writeServo(states, esp8266, 'D1', 90, 1000);
    let state = peekPinState(states, esp8266, 'D1');
    expect(state).toMatchObject({ mode: 'servo', servoAngle: 90, pwmDuty: null, digital: null, source: 'program' });

    writePwmDuty(states, esp8266, 'D1', 90, 1100);
    state = peekPinState(states, esp8266, 'D1');
    expect(state?.mode).toBe('pwm');
    expect(state?.pwmDuty).toBeCloseTo(90 / 1023);
    expect(state?.servoAngle).toBeNull();

    writePwmFrequency(states, esp8266, 'D1', 440, 1200);
    expect(peekPinState(states, esp8266, 'D1')).toMatchObject({ pwmFrequencyHz: 440 });
    expect(peekPinState(states, esp8266, 'D1')?.pwmDuty).toBeCloseTo(90 / 1023);

    writeTone(states, esp8266, 'D1', 262, 500, 2000);
    expect(peekPinState(states, esp8266, 'D1')).toMatchObject({
      mode: 'tone',
      toneFrequencyHz: 262,
      toneUntil: 2500,
      servoAngle: null
    });
    expect(formatPinState(peekPinState(states, esp8266, 'D1') as PinState)).toBe('D1=tone 262Hz');
  });

  it('aliases share one physical state', () => {
    const states: PinStates = {};
    writeDigital(states, esp8266, 'GPIO5', 1, 1000);
    expect(Object.keys(states)).toEqual(['D1']);
    expect(peekPinState(states, esp8266, 'D1')).toBe(peekPinState(states, esp8266, 'GPIO5'));
    expect(peekPinState(states, esp8266, 'D1')?.label).toBe('D1');
  });

  it('simulator input wins for reads without erasing program output', () => {
    const states: PinStates = {};
    writeDigital(states, esp8266, 'D1', 1, 1000);
    setSimulatorDigital(states, esp8266, 'D1', 0, 1100);
    let state = peekPinState(states, esp8266, 'D1') as PinState;
    expect(state).toMatchObject({ mode: 'input', digital: 0, source: 'simulator-input', conflict: true });
    expect(state.output?.digital).toBe(1);
    expect(outputIsHigh(state)).toBe(true);

    setSimulatorDigital(states, esp8266, 'D1', null, 1200);
    state = peekPinState(states, esp8266, 'D1') as PinState;
    expect(state).toMatchObject({ mode: 'output', digital: 1, source: 'program', conflict: false });
  });

  it('analog input carries raw, max and volts from the ADC profile', () => {
    const states: PinStates = {};
    setSimulatorAnalog(states, esp8266, 'A0', 512, 1000);
    expect(peekPinState(states, esp8266, 'A0')).toMatchObject({
      mode: 'analog-input',
      analogRaw: 512,
      analogMax: 1023,
      analogVolts: 1.6,
      source: 'simulator-input'
    });
    setSimulatorAnalog(states, esp8266, 'A0', 9999, 1100);
    expect(peekPinState(states, esp8266, 'A0')).toMatchObject({ analogRaw: 1023, analogVolts: 3.2 });
  });

  it('pull configuration is explicit and replaces output', () => {
    const states: PinStates = {};
    writeDigital(states, esp8266, 'D2', 0, 1000);
    setPull(states, esp8266, 'D2', 'up', 1100);
    expect(peekPinState(states, esp8266, 'D2')).toMatchObject({
      mode: 'input',
      pull: 'up',
      digital: 1,
      output: null
    });
  });

  it('Start clears outputs but keeps simulator inputs; Stop marks outputs stale', () => {
    const states: PinStates = {};
    writeDigital(states, esp8266, 'D1', 1, 1000);
    setSimulatorAnalog(states, esp8266, 'A0', 512, 1000);
    markProgramOutputsStale(states);
    expect(peekPinState(states, esp8266, 'D1')?.stale).toBe(true);
    expect(outputIsHigh(peekPinState(states, esp8266, 'D1'))).toBe(false);
    expect(peekPinState(states, esp8266, 'A0')?.stale).toBe(false);

    clearProgramOutputs(states, 2000);
    expect(peekPinState(states, esp8266, 'D1')).toMatchObject({ mode: 'unknown', digital: null, stale: false });
    expect(peekPinState(states, esp8266, 'A0')).toMatchObject({ mode: 'analog-input', analogRaw: 512 });
  });

  it('device reports go stale by age', () => {
    const states: PinStates = {};
    reportDeviceDigital(states, esp8266, 'D1', 1, 1000);
    markStaleDeviceStates(states, 2500);
    expect(peekPinState(states, esp8266, 'D1')).toMatchObject({ source: 'device', stale: false });
    markStaleDeviceStates(states, 4000);
    expect(peekPinState(states, esp8266, 'D1')?.stale).toBe(true);
  });

  it('active-low built-in LEDs light on LOW', () => {
    const states: PinStates = {};
    writeDigital(states, esp8266, 'D4', 0, 1000);
    expect(ledIsOn(peekPinState(states, esp8266, 'D4'), true)).toBe(true);
    writeDigital(states, esp8266, 'D4', 1, 1100);
    expect(ledIsOn(peekPinState(states, esp8266, 'D4'), true)).toBe(false);
  });

  it('runtime reads use simulator input and never fall back to PWM output', async () => {
    setBoardProfile(esp8266);
    board.pinStates = {};
    simulatorAnalog('A0', 512);
    simulatorDigital('D1', 0);
    start([]);
    /* Start kept the student-set inputs. */
    expect(board.pinStates.A0?.analogRaw).toBe(512);
    expect(board.pinStates.D1?.digital).toBe(0);
    stopAll();
    expect(board.pinStates.A0?.stale).toBe(false);
  });
});
