/* The micro:bit simulator's shake: a real shake of the tablet, the Shake button before Run, and the
   gesture chips (src/ui/simulator.ts). */
import { describe, expect, it, vi } from 'vitest';
import { drawMicrobit, setGestures, shake, shakeDetector } from '../../src/ui/simulator';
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
    const toastEl = Object.assign(document.createElement('div'), { id: 'toast' });
    document.body.append(toastEl);
    shake('tilt left');
    expect(board.input.accel.x).toBeLessThan(-900);
    shake('logo up');
    expect(board.input.accel.y).toBeLessThan(-900);
    shake('shake');
    const a = board.input.accel;
    expect(Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0)).toBeGreaterThan(1500);
    toastEl.remove();
  });
  it('Shake before Run moves the board on screen but does not start the program', () => {
    stopAll();
    const toastEl = document.createElement('div');
    toastEl.id = 'toast';
    const host = document.createElement('div');
    document.body.append(toastEl, host);
    drawMicrobit(host);
    /* the hint shows at most every few seconds: step past the one the test above caused */
    const later = Date.now() + 10_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    shake('shake');
    const svg = host.querySelector('.simboard') as SVGSVGElement;
    expect(svg.classList.contains('moving')).toBe(true);
    expect(svg.dataset.move).toBe('shake');
    expect(run.armed).toBe(false);
    expect(toastEl.textContent).toContain('Press Run');
    /* while a program runs, no hint */
    toastEl.textContent = '';
    start([]);
    run.armed = true;
    shake('tilt left');
    expect(svg.dataset.move).toBe('tilt left');
    expect(toastEl.textContent).toBe('');
    stopAll();
    vi.restoreAllMocks();
    host.remove();
    toastEl.remove();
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
