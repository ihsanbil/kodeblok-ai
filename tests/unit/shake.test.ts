/* The micro:bit simulator's shake: a real shake of the tablet, the Shake button before Run, and the
   gesture chips (src/ui/simulator.ts). */
import { describe, expect, it } from 'vitest';
import { drawMicrobit, onSimInput, setGestures, shake, shakeDetector } from '../../src/ui/simulator';
import { board, run, start, stopAll } from '../../src/runtime/engine';

describe('shakeDetector', () => {
  it('a tablet at rest or carried around is not a shake', () => {
    const shaken = shakeDetector();
    expect(shaken(0, 0, 9.8, 0)).toBe(false);
    expect(shaken(3, 4, 11, 100)).toBe(false);
    expect(shaken(8, 9, 12, 200)).toBe(false);
  });
  it('a hard shake fires once, and again only after the gap', () => {
    const shaken = shakeDetector(20, 800);
    expect(shaken(25, 3, 9.8, 1000)).toBe(true);
    expect(shaken(-24, 2, 9.8, 1200)).toBe(false);
    expect(shaken(26, 0, 9.8, 1900)).toBe(true);
  });
});

describe('the simulated board', () => {
  it('a gesture moves the accelerometer to that pose', () => {
    shake('tilt left');
    expect(board.input.accel.x).toBeLessThan(-900);
    shake('logo up');
    expect(board.input.accel.y).toBeLessThan(-900);
    shake('shake');
    const a = board.input.accel;
    expect(Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0)).toBeGreaterThan(1500);
  });
  it('Shake before Run starts the program through the starter', () => {
    stopAll();
    let asked = 0;
    onSimInput(() => {
      asked++;
      return false;
    });
    shake('shake');
    expect(asked).toBe(1);
    /* a running program is not started again */
    start([]);
    run.armed = true;
    shake('shake');
    expect(asked).toBe(1);
    stopAll();
    onSimInput(() => false);
  });
  it('a chip shows for each gesture the program listens for, besides shake', async () => {
    const host = document.createElement('div');
    const sense = document.createElement('div');
    sense.id = 'simSense';
    document.body.append(host, sense);
    drawMicrobit(host);
    await Promise.resolve();
    const box = document.getElementById('simGest') as HTMLElement;
    expect(box.hidden).toBe(true);
    setGestures(['shake', 'tilt left', 'tilt left', 'free fall', 'nonsense']);
    expect([...box.querySelectorAll<HTMLElement>('.gest')].map((b) => b.dataset.gesture)).toEqual([
      'tilt left',
      'free fall'
    ]);
    expect(box.hidden).toBe(false);
    setGestures(['shake']);
    expect(box.hidden).toBe(true);
    host.remove();
    sense.remove();
  });
});
