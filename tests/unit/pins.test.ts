import { describe, expect, it } from 'vitest';
import {
  BOARDS,
  analogPinsOf,
  boardById,
  buttonPinsOf,
  digitalInPinsOf,
  outPinsOf,
  pinProfileOf,
  pinsOf,
  pinsWithRole,
  pullPinsOf,
  pwmPinsOf,
  samePhysicalPin,
  touchPinsOf
} from '../../src/hardware/boards';
import { BUILTIN } from '../../src/extensions/builtin';
import { parseManifest } from '../../src/extensions/manifest';
import { boardAnchors } from '../../src/ui/boardart';
import { drawMicrobit } from '../../src/ui/simulator';

const range = (prefix: string, nums: number[]) => nums.map((n) => prefix + n);
const nums = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/* The general, analog and touch lists are unchanged from before pin metadata existed, so old projects and
   the simulator panel keep the same choices in the same order. Output and button lists are narrower on
   purpose: strapping, shared and pull-up-less pins are no longer offered as child-safe choices. */
describe('pin lists derived from metadata', () => {
  it('keeps the general, analog and touch lists of every board', () => {
    const expected: Record<string, [string[], string[], string[]]> = {
      microbit: [range('P', [...nums(0, 16), 19, 20]), range('P', [0, 1, 2, 3, 4, 10]), []],
      esp32: [
        range('GPIO', [2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33]),
        range('GPIO', [32, 33, 34, 35]),
        range('GPIO', [4, 2, 15, 13, 12, 14, 27, 33, 32])
      ],
      esp32s3: [
        range('GPIO', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 21, 38, 47, 48]),
        range('GPIO', nums(1, 10)),
        range('GPIO', nums(1, 14))
      ],
      esp32c3: [range('GPIO', [...nums(0, 10), 20, 21]), range('GPIO', nums(0, 4)), []],
      esp8266: [range('D', nums(0, 8)), ['A0'], []],
      d1mini: [range('D', nums(0, 8)), ['A0'], []],
      pico: [range('GP', [...nums(0, 22), 26, 27, 28]), range('GP', [26, 27, 28]), []],
      picow: [range('GP', [...nums(0, 22), 26, 27, 28]), range('GP', [26, 27, 28]), []],
      uno: [range('D', nums(2, 13)), range('A', nums(0, 5)), []],
      nano: [range('D', nums(2, 13)), range('A', nums(0, 7)), []],
      mega: [range('D', nums(2, 53)), range('A', nums(0, 15)), []]
    };
    for (const b of BOARDS) {
      const [pins, analog, touch] = expected[b.id] as [string[], string[], string[]];
      expect(pinsOf(b), b.id).toEqual(pins);
      expect(analogPinsOf(b), b.id).toEqual(analog);
      expect(touchPinsOf(b), b.id).toEqual(touch);
    }
  });

  it('offers only child-safe outputs and buttons', () => {
    expect(outPinsOf(boardById('esp8266'))).toEqual(['D0', 'D1', 'D2', 'D5', 'D6', 'D7']);
    expect(buttonPinsOf(boardById('esp8266'))).toEqual(['D1', 'D2', 'D5', 'D6', 'D7']);
    expect(outPinsOf(boardById('esp32'))).toEqual(range('GPIO', [2, 4, 5, 18, 19, 21, 22, 23]));
    expect(buttonPinsOf(boardById('esp32'))).toEqual(range('GPIO', [0, 13, 14, 27]));
    expect(outPinsOf(boardById('microbit'))).toEqual(range('P', [0, 1, 2, 8, 12, 13, 14, 15, 16]));
    for (const b of BOARDS) {
      for (const id of outPinsOf(b)) {
        const p = pinProfileOf(b, id);
        expect(p?.roles, `${b.id} ${id}`).toContain('digital-out');
        expect(p?.inputOnly, `${b.id} ${id}`).not.toBe(true);
      }
      for (const id of buttonPinsOf(b)) expect(pinProfileOf(b, id)?.pullUp, `${b.id} ${id}`).toBe(true);
      for (const id of pwmPinsOf(b)) expect(pinProfileOf(b, id)?.roles, `${b.id} ${id}`).toContain('pwm');
    }
  });

  it('reads digitally from input pins, including analog pins that also read digitally', () => {
    expect(digitalInPinsOf(boardById('esp32'))).toContain('GPIO34');
    expect(digitalInPinsOf(boardById('esp32'))).toContain('GPIO35');
    expect(digitalInPinsOf(boardById('uno'))).toContain('A0');
    expect(digitalInPinsOf(boardById('esp8266'))).not.toContain('A0');
    expect(digitalInPinsOf(boardById('nano'))).not.toContain('A6');
    expect(pullPinsOf(boardById('esp8266'))).toContain('D0'); // pull-down only, so no button
    expect(buttonPinsOf(boardById('esp8266'))).not.toContain('D0');
    expect(pwmPinsOf(boardById('esp8266'))).toEqual(['D1', 'D2', 'D5', 'D6', 'D7']);
    expect(pwmPinsOf(boardById('uno'))).toEqual(['D3', 'D5', 'D6', 'D9', 'D10', 'D11']);
  });

  it('answers palette choices per role', () => {
    const esp = boardById('esp8266');
    expect(pinsWithRole(esp, 'any')).toEqual(pinsOf(esp));
    expect(pinsWithRole(esp, 'digital-out')).toEqual(outPinsOf(esp));
    expect(pinsWithRole(esp, 'analog-in')).toEqual(['A0']);
    expect(pinsWithRole(esp, 'pwm')).toEqual(pwmPinsOf(esp));
    expect(pinsWithRole(boardById('esp32'), 'touch')).toEqual(touchPinsOf(boardById('esp32')));
  });
});

describe('physical pin metadata', () => {
  it('resolves aliases to the same physical pad', () => {
    const esp = boardById('esp8266');
    expect(pinProfileOf(esp, 'D1')?.gpio).toBe(5);
    expect(pinProfileOf(esp, 'GPIO5')?.id).toBe('D1');
    expect(samePhysicalPin(esp, 'D1', 'GPIO5')).toBe(true);
    expect(samePhysicalPin(esp, 'D1', 'D2')).toBe(false);
    expect(samePhysicalPin(boardById('uno'), 'A4', 'SDA')).toBe(false); // separate pads, same net
    expect(pinProfileOf(boardById('uno'), 'A4')?.roles).toContain('i2c-sda');
    expect(pinProfileOf(boardById('uno'), 'A5')?.roles).toContain('i2c-scl');
  });

  it('models the ESP8266 A0 ADC and boot pins honestly', () => {
    const esp = boardById('esp8266');
    const a0 = pinProfileOf(esp, 'A0');
    expect(a0?.roles).toEqual(['analog-in']);
    expect(a0?.inputOnly).toBe(true);
    expect(a0?.adc?.fullScaleVolts).toBeCloseTo(3.2);
    expect(a0?.maxInputVolts).toBeCloseTo(3.2);
    expect(pinProfileOf(esp, 'D8')?.strapping?.requiredLevelAtBoot).toBe('low');
    expect(pinProfileOf(esp, 'D3')?.strapping?.requiredLevelAtBoot).toBe('high');
    expect(pinProfileOf(esp, 'D4')?.strapping?.requiredLevelAtBoot).toBe('high');
    expect(pinProfileOf(esp, 'D0')?.pullUp).toBe(false);
    expect(pinProfileOf(esp, 'D0')?.roles).not.toContain('pwm');
  });

  it('models ESP32 input-only, flash, strapping and ADC2 WiFi conflict', () => {
    const esp = boardById('esp32');
    for (const id of ['GPIO34', 'GPIO35']) {
      expect(pinProfileOf(esp, id)?.inputOnly, id).toBe(true);
      expect(outPinsOf(esp), id).not.toContain(id);
      expect(analogPinsOf(esp), id).toContain(id);
    }
    for (let n = 6; n <= 11; n++) {
      const p = pinProfileOf(esp, `GPIO${n}`);
      expect(p?.exposed, `GPIO${n}`).toBe(false);
      expect(p?.sharedWith).toContain('flash');
    }
    for (const n of [0, 2, 5, 12, 15])
      expect(pinProfileOf(esp, `GPIO${n}`)?.strapping?.warningKey, `GPIO${n}`).toBeTruthy();
    expect(pinProfileOf(esp, 'GPIO25')?.adc?.wifiConflict).toBe(true);
    expect(analogPinsOf(esp)).not.toContain('GPIO25');
    expect(pinProfileOf(esp, 'GPIO32')?.adc?.channel).toBe('ADC1');
  });

  it('marks micro:bit display-shared pins', () => {
    const mb = boardById('microbit');
    for (const id of ['P3', 'P4', 'P10']) expect(pinProfileOf(mb, id)?.sharedWith).toContain('display');
    expect(pinProfileOf(mb, 'P0')?.roles).toContain('touch');
    expect(touchPinsOf(mb)).toEqual([]);
  });

  it('gives every pad a unique physical identity and honest limits', () => {
    for (const b of BOARDS) {
      const ids = b.pinProfiles.map((p) => p.physicalId);
      expect(new Set(ids).size, b.id).toBe(ids.length);
      expect(
        b.pinProfiles.some((p) => p.roles.includes('ground')),
        b.id
      ).toBe(true);
      expect(
        b.pinProfiles.some((p) => p.roles.includes('power')),
        b.id
      ).toBe(true);
      for (const p of b.pinProfiles) {
        expect(p.maxInputVolts, `${b.id} ${p.physicalId}`).toBeGreaterThanOrEqual(0);
        if (p.roles.includes('power') || p.roles.includes('ground'))
          expect(p.exposed, `${b.id} ${p.physicalId}`).toBe(false);
      }
    }
    const grounds = boardById('esp8266').pinProfiles.filter((p) => p.id === 'GND');
    expect(grounds.length).toBe(4);
    expect(new Set(grounds.map((p) => p.physicalId)).size).toBe(4);
  });
});

describe('drawing anchors match the metadata', () => {
  it('every drawn pad has metadata at the same anchor, and every anchor is drawn', () => {
    for (const b of BOARDS.filter((x) => x.family !== 'microbit')) {
      const anchors = boardAnchors(b);
      const drawn = anchors.map((a) => a.physicalId);
      expect(new Set(drawn).size, b.id).toBe(drawn.length);
      for (const a of anchors) {
        expect(a.profile, `${b.id} ${a.physicalId}`).toBeTruthy();
        expect(a.profile?.anchor, `${b.id} ${a.physicalId}`).toEqual({ x: a.x, y: a.y, side: a.side });
      }
      const modelled = b.pinProfiles.filter((p) => p.anchor).map((p) => p.physicalId);
      expect([...modelled].sort(), b.id).toEqual([...drawn].sort());
    }
  });

  it('anchors the ESP32 BOOT button as GPIO0 and keeps ESP32-S3 extra pads unexposed', () => {
    const esp = boardAnchors(boardById('esp32')).find((a) => a.physicalId === 'GPIO0');
    expect(esp?.pin).toBe('GPIO0');
    const s3 = boardById('esp32s3');
    for (const id of ['GPIO19', 'GPIO20', 'GPIO35', 'GPIO46']) {
      expect(pinProfileOf(s3, id)?.anchor, id).toBeTruthy();
      expect(pinProfileOf(s3, id)?.exposed, id).toBe(false);
      expect(pinsOf(s3), id).not.toContain(id);
    }
  });

  it('draws only the five large micro:bit pads with anchors', () => {
    const host = document.createElement('div');
    drawMicrobit(host);
    const pads = [...host.querySelectorAll<SVGGElement>('.simpad')];
    expect(pads.map((g) => g.dataset.physicalId)).toEqual(['P0', 'P1', 'P2', '3V-1', 'GND-1']);
    const mb = boardById('microbit');
    for (const g of pads) {
      const p = pinProfileOf(mb, g.dataset.physicalId ?? '');
      expect(p?.anchor, g.dataset.physicalId).toBeTruthy();
      expect(g.dataset.side).toBe('bottom');
    }
    expect(mb.pinProfiles.filter((p) => p.anchor).map((p) => p.physicalId)).toEqual([
      'P0',
      'P1',
      'P2',
      '3V-1',
      'GND-1'
    ]);
  });
});

describe('extension pin roles', () => {
  const manifest = (pinRole?: unknown) => ({
    id: 'probe',
    name: { en: 'Probe' },
    description: { en: 'Probe' },
    color: '#123456',
    boards: ['esp32'],
    blocks: [
      {
        id: 'go',
        kind: 'statement',
        text: { en: 'go %1' },
        args: [{ type: 'pin', ...(pinRole === undefined ? {} : { pinRole }) }],
        sim: { action: 'none' }
      }
    ]
  });

  it('keeps a known role, and falls back to any for absent or unknown roles', () => {
    expect(parseManifest(manifest('pwm')).blocks[0]?.args[0]?.pinRole).toBe('pwm');
    expect(parseManifest(manifest()).blocks[0]?.args[0]?.pinRole).toBeUndefined();
    expect(parseManifest(manifest('nonsense')).blocks[0]?.args[0]?.pinRole).toBeUndefined();
  });

  it('gives the built-in pin arguments their roles', () => {
    const roles = new Map<string, (string | undefined)[]>();
    for (const raw of BUILTIN) {
      const m = parseManifest(raw, true);
      for (const b of m.blocks)
        roles.set(
          `${m.id}.${b.id}`,
          b.args.filter((a) => a.type === 'pin').map((a) => a.pinRole)
        );
    }
    expect(roles.get('neopixel.init')).toEqual(['digital-out']);
    expect(roles.get('servo.angle')).toEqual(['pwm']);
    expect(roles.get('servo.stop')).toEqual(['pwm']);
    expect(roles.get('sonar.distance')).toEqual(['digital-out', 'digital-in']);
    expect(roles.get('dht.temp')).toEqual(['digital']);
    expect(roles.get('dht.hum')).toEqual(['digital']);
  });
});

describe('old projects with now-unoffered pins', () => {
  it('keeps the saved pin value instead of silently replacing it', async () => {
    const Blockly = await import('blockly/core');
    await import('../../src/blocks/register');
    const { dynamicOptions, withLegacyPinOptions } = await import('../../src/blocks/catalog');
    const saved = { ...dynamicOptions };
    try {
      dynamicOptions.outPins = () => [...pinsOf(boardById('esp8266'))];
      const wide = new Blockly.Workspace();
      Blockly.Xml.domToWorkspace(
        Blockly.utils.xml.textToDom('<xml><block type="pn_dwrite"><field name="P">D8</field></block></xml>'),
        wide
      );
      const state = Blockly.serialization.workspaces.save(wide);
      wide.dispose();
      dynamicOptions.pins = () => [...pinsOf(boardById('esp8266'))];
      dynamicOptions.outPins = () => [...outPinsOf(boardById('esp8266'))];
      const narrow = new Blockly.Workspace();
      withLegacyPinOptions(() => Blockly.serialization.workspaces.load(state, narrow));
      const block = narrow.getTopBlocks()[0];
      expect(block?.getFieldValue('P')).toBe('D8');
      narrow.dispose();
    } finally {
      Object.assign(dynamicOptions, saved);
    }
  });
});
