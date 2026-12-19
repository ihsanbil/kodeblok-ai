import { describe, expect, it } from 'vitest';
import '../../src/extensions/registry';
import { board } from '../../src/runtime/engine';
import { drawGenericBoard, drawModules, setModules } from '../../src/ui/modules';

/* The board panel under the simulator, drawn in the DOM. */
describe('board panel', () => {
  it('draws an ESP32 with its touch pins and network, and the modules of an extension', () => {
    const el = document.createElement('section');
    document.body.append(el);
    board.net.mqtt = 'broker';
    board.ext.motors['motor:left'] = 50;
    board.ext.strips.neopixel = { colors: ['#FF0000', '#000000'], brightness: 255 };
    board.ext.read.push('dht:dht-temp:GPIO4');
    setModules(el, 'esp32', ['neopixel', 'dht']);
    expect(el.hidden).toBe(false);
    expect(el.querySelectorAll('.modpad').length).toBeGreaterThan(0);
    /* WiFi shows once the program uses it */
    expect(el.querySelector('[data-k="wifi"]')).toBeNull();
    expect(el.querySelector('.modform')).toBeTruthy();
    expect(el.querySelectorAll('.moddot')).toHaveLength(2);
    expect(el.querySelector('.modnum')).toBeTruthy();
    board.net.wifi = true;
    board.net.ssid = 'school';
    drawModules();
    expect(el.querySelector('[data-k="wifi"]')?.textContent).toBe('connected to school');
    const sim = document.createElement('div');
    drawGenericBoard(sim);
    expect(sim.querySelector('#simBoardLed')).toBeTruthy();
  });
  it('a micro:bit with no extensions shows nothing', () => {
    const el = document.createElement('section');
    setModules(el, 'microbit', []);
    expect(el.hidden).toBe(true);
  });
});
