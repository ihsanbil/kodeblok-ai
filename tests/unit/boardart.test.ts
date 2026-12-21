import { describe, expect, it } from 'vitest';
import { BOARDS, boardById, outPinsOf } from '../../src/hardware/boards';
import { boardFacts, drawBoardArt, paintBoardArt } from '../../src/ui/boardart';
import { board, setBoardProfile } from '../../src/runtime/engine';
import { markProgramOutputsStale, writeDigital } from '../../src/hardware/pin-state';
import { useLang } from '../../src/i18n';

const others = BOARDS.filter((b) => b.family !== 'microbit');
const lit = (sel: string, cls: string) => !!document.querySelector(sel)?.classList.contains(cls);
const pinsOf = (svg: SVGSVGElement) => [...svg.querySelectorAll<SVGGElement>('.hp.io')].map((g) => g.dataset.pin);

describe('board drawings', () => {
  it('every board has a drawing of its own', () => {
    const svgs = others.map((b) => drawBoardArt(b));
    expect(new Set(svgs.map((s) => s.dataset.board)).size).toBe(others.length);
    expect(new Set(svgs.map((s) => s.innerHTML)).size).toBe(others.length);
    for (const s of svgs) expect(s.querySelector('#simBoardLed')).toBeTruthy();
  });
  it("every pin a program can switch on is on the board's drawing", () => {
    for (const b of others) {
      const drawn = new Set(pinsOf(drawBoardArt(b)));
      const missing = outPinsOf(b).filter((p) => !drawn.has(p));
      expect(missing, b.id).toEqual([]);
      for (const p of b.analogPins) expect(drawn.has(p), `${b.id} ${p}`).toBe(true);
    }
  });
  it('the Uno has digital 2–13, analog A0–A5 and no WiFi', () => {
    const uno = boardById('uno');
    const drawn = pinsOf(drawBoardArt(uno));
    for (let n = 2; n <= 13; n++) expect(drawn).toContain(`D${n}`);
    for (let n = 0; n <= 5; n++) expect(drawn).toContain(`A${n}`);
    const facts = boardFacts(uno);
    expect(facts).toContain('5 V pins');
    expect(facts).not.toContain('WiFi');
    expect(facts).not.toContain('MicroPython');
    expect(boardFacts(boardById('esp32'))).toEqual(['3.3 V pins', 'ESP32', 'WiFi', 'Bluetooth', 'MicroPython']);
    useLang('id');
    expect(boardFacts(uno)[0]).toBe('Pin 5 V');
    useLang('en');
  });
  it('the built-in LED and a pin light up when the program switches them on', () => {
    const uno = boardById('uno');
    document.body.innerHTML = '<div id="simHost"></div>';
    document.getElementById('simHost')?.append(drawBoardArt(uno));
    setBoardProfile(uno);
    board.pinStates = {};
    writeDigital(board.pinStates, uno, 'D13', 1);
    writeDigital(board.pinStates, uno, 'D7', 1);
    writeDigital(board.pinStates, uno, 'A4', 1);
    paintBoardArt(uno);
    expect(lit('#simBoardLed', 'on')).toBe(true);
    expect(lit('[data-pin="D7"]', 'hi')).toBe(true);
    expect(lit('[data-pin="D8"]', 'hi')).toBe(false);
    /* SDA is a second pad on the A4 net: it lights with A4. */
    expect(lit('[data-physical-id="SDA-1"]', 'hi')).toBe(true);
    markProgramOutputsStale(board.pinStates);
    paintBoardArt(uno);
    expect(lit('#simBoardLed', 'on')).toBe(false);
    expect(lit('[data-pin="D7"]', 'hi')).toBe(false);
  });
});
