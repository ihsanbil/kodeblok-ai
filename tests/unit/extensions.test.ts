import { beforeEach, describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import {
  board,
  compile,
  mqttDeliver,
  resetStats,
  run,
  setHost,
  start,
  stopAll,
  type RuntimeHost
} from '../../src/runtime/engine';
import { ManifestError, extBlockType, parseManifest } from '../../src/extensions/manifest';
import { addManifest, allExtensions, extById, extCategories } from '../../src/extensions/registry';
import { catsFor } from '../../src/blocks/catalog';
import { supported, markUnsupported } from '../../src/blocks/support';
import { BOARDS, boardById } from '../../src/hardware/boards';
import { readProject, toV3 } from '../../src/project/format';

let lines: string[] = [];
const host: RuntimeHost = {
  highlight: () => {},
  print: (t) => lines.push(t),
  display: () => {},
  tone: () => {},
  modules: () => {},
  changed: () => {},
  error: (e) => {
    throw e;
  }
};
setHost(host);

const num = (v: number) =>
  `<value name="A1"><shadow type="math_number"><field name="NUM">${v}</field></shadow></value>`;
const top = (t: string, body: string) => `<block type="${t}"><statement name="DO">${body}</statement></block>`;
const chain = (...a: string[]) =>
  a.reduceRight((acc, b) => (acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b), '');
function program(x: string): object {
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(`<xml>${x}</xml>`), ws);
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const runAll = async (x: string, ms = 150) => {
  start(compile(program(x)).scripts);
  await wait(ms);
};
const good = {
  id: 'my-sensor',
  name: { en: 'My sensor', id: 'Sensorku' },
  boards: ['esp32'],
  blocks: [
    {
      id: 'read',
      kind: 'reporter',
      text: 'my value pin %1',
      args: [{ type: 'pin' }],
      sim: { action: 'sensor', sensor: 'x', value: 3 }
    }
  ]
};

describe('extension manifests (data only)', () => {
  it('reads a good manifest and leaves out anything that is not data', () => {
    const m = parseManifest({ ...good, code: 'alert(1)', blocks: [{ ...good.blocks[0], js: 'alert(2)' }] });
    expect(m.id).toBe('my-sensor');
    expect(JSON.stringify(m)).not.toContain('alert');
  });
  it.each([
    ['a bad id', { ...good, id: 'Bad Id' }],
    ['no boards', { ...good, boards: [] }],
    ['wrong number of %n', { ...good, blocks: [{ ...good.blocks[0], text: 'no values' }] }],
    ['an unknown simulator action', { ...good, blocks: [{ ...good.blocks[0], sim: { action: 'eval' } }] }],
    ['too many blocks', { ...good, blocks: Array.from({ length: 41 }, (_, i) => ({ id: 'b' + i, text: 'x' })) }],
    ['a block id used twice', { ...good, blocks: [good.blocks[0], good.blocks[0]] }]
  ])('refuses %s', (_, raw) => {
    expect(() => parseManifest(raw)).toThrow(ManifestError);
  });
  it('a loaded extension can not replace a built-in one', () => {
    expect(() => addManifest({ ...good, id: 'zoombit' })).toThrow();
    expect(extById('zoombit')?.builtin).toBe(true);
  });
});

describe('built-in extensions and kits', () => {
  it('has the Cytron kits and the common modules, each with blocks', () => {
    const ids = allExtensions().map((m) => m.id);
    for (const id of ['rekabit', 'zoombit', 'edubit', 'neopixel', 'servo', 'sonar', 'dht', 'lcd', 'oled', 'motor'])
      expect(ids).toContain(id);
    for (const m of allExtensions())
      for (const b of m.blocks) expect(Blockly.Blocks[extBlockType(m.id, b.id)]).toBeTruthy();
  });
  it('the gallery for a board lists only extensions that work with it', () => {
    expect(extCategories(['zoombit', 'dht'], 'microbit').map((c) => c.id)).toEqual(['x-zoombit']);
    expect(extCategories(['zoombit', 'dht'], 'esp32').map((c) => c.id)).toEqual(['x-dht']);
  });
});

describe('extension blocks in the simulator', () => {
  beforeEach(() => {
    stopAll();
    lines = [];
  });
  it('ZOOM:BIT moves its motors and lights its headlights', async () => {
    await runAll(
      top(
        'mb_onstart',
        chain(
          `<block type="x_zoombit_turn"><field name="A0">left</field><value name="A1"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block>`,
          `<block type="x_zoombit_headlight"><field name="A0">all</field><field name="A1">on</field></block>`
        )
      )
    );
    expect(board.ext.motors).toEqual({ 'zoombit:left': -100, 'zoombit:right': 100 });
    expect(board.ext.lights).toEqual({ 'zoombit:left': true, 'zoombit:right': true });
  });
  it('EDU:BIT colour LEDs, motors and a sensor value set in the panel', async () => {
    board.ext.sensors['edubit:potentiometer'] = 900;
    await runAll(
      top(
        'mb_onstart',
        chain(
          `<block type="x_edubit_rgbfill"><field name="A0">#00C000</field></block>`,
          `<block type="x_edubit_run"><field name="A0">M1</field><field name="A1">backward</field><value name="A2"><shadow type="math_number"><field name="NUM">50</field></shadow></value></block>`,
          `<block type="sr_num"><value name="N"><block type="x_edubit_pot"></block></value></block>`,
          `<block type="sr_line"><value name="T"><shadow type="text"><field name="TEXT"></field></shadow></value></block>`
        )
      )
    );
    expect(board.ext.strips.edubit?.colors).toEqual(['#00C000', '#00C000', '#00C000', '#00C000']);
    expect(board.ext.motors['edubit:M1']).toBe(-50);
    expect(lines).toEqual(['900']);
    expect(board.ext.read).toContain('edubit:potentiometer');
  });
  it('kit outputs and sensor reads count for missions like the board ones', async () => {
    resetStats();
    await runAll(
      top(
        'mb_onstart',
        chain(
          `<block type="x_zoombit_headlight"><field name="A0">all</field><field name="A1">on</field></block>`,
          `<block type="x_zoombit_brake"></block>`,
          `<block type="sr_num"><value name="N"><block type="x_zoombit_distance"></block></value></block>`
        )
      )
    );
    expect(run.stats.pinOut).toBe(2);
    expect(run.stats.sensed).toBe(1);
  });
  it('an LCD writes its text to the Console', async () => {
    await runAll(
      top(
        'mb_onstart',
        `<block type="x_lcd_show"><value name="A0"><shadow type="text"><field name="TEXT">Hi</field></shadow></value>${num(2)}</block>`
      )
    );
    expect(lines).toEqual(['LCD 2: Hi']);
  });
});

describe('each board has its own palette', () => {
  const ids = (b: string) => {
    const p = boardById(b);
    return catsFor(p.family === 'microbit' ? 'microbit' : 'other', p.caps).map((c) => c.id);
  };
  it('ESP32 has WiFi, web, MQTT, Bluetooth, touch and PWM; Arduino Uno has no WiFi; micro:bit has its screen and radio', () => {
    expect(ids('esp32')).toEqual(
      expect.arrayContaining(['pins', 'pwm', 'touch', 'wifi', 'web', 'mqtt', 'ble', 'time'])
    );
    expect(ids('esp8266')).toEqual(expect.arrayContaining(['wifi', 'mqtt']));
    expect(ids('esp8266')).not.toContain('ble');
    expect(ids('uno')).not.toContain('wifi');
    expect(ids('microbit')).toEqual(expect.arrayContaining(['basic', 'led', 'radio', 'music']));
    expect(ids('esp32')).not.toContain('radio');
  });
  it('knows which blocks work on which board', () => {
    expect(supported('mb_showleds', 'microbit')).toBe(true);
    expect(supported('mb_showleds', 'esp32')).toBe(false);
    expect(supported('wf_connect', 'esp32')).toBe(true);
    expect(supported('wf_connect', 'uno')).toBe(false);
    expect(supported('controls_if', 'uno')).toBe(true);
    expect(supported('mb_forever', 'pico')).toBe(true);
    expect(supported('x_zoombit_move', 'microbit')).toBe(true);
    expect(supported('x_zoombit_move', 'esp32')).toBe(false);
    for (const b of BOARDS) expect(supported('mb_onstart', b.id)).toBe(true);
  });
  it('blocks a new board can not run are switched off and come back on the first board', () => {
    const ws = new Blockly.Workspace();
    Blockly.Xml.domToWorkspace(
      Blockly.utils.xml.textToDom(`<xml>${top('mb_onstart', '<block type="mb_showleds"></block>')}</xml>`),
      ws
    );
    expect(markUnsupported(ws, 'esp32')).toBe(1);
    const leds = ws.getAllBlocks(false).find((b) => b.type === 'mb_showleds');
    expect(leds?.isEnabled()).toBe(false);
    expect(markUnsupported(ws, 'microbit')).toBe(0);
    expect(leds?.isEnabled()).toBe(true);
    ws.dispose();
  });
});

describe('simulated network (nothing leaves the browser)', () => {
  beforeEach(() => {
    stopAll();
    lines = [];
  });
  it('MQTT: a program that subscribed gets its own message back, and one sent from the panel', async () => {
    const txt = (v: string) => `<shadow type="text"><field name="TEXT">${v}</field></shadow>`;
    await runAll(
      top(
        'mb_onstart',
        chain(
          `<block type="wf_connect"><value name="S">${txt('school')}</value><value name="K">${txt('')}</value></block>`,
          `<block type="mq_connect"><value name="H">${txt('broker')}</value><value name="P"><shadow type="math_number"><field name="NUM">1883</field></shadow></value></block>`,
          `<block type="mq_sub"><value name="T">${txt('class/#')}</value></block>`,
          `<block type="mq_pub"><value name="M">${txt('25')}</value><value name="T">${txt('class/temp')}</value></block>`
        )
      ) + top('mq_onmsg', `<block type="sr_line"><value name="T"><block type="mq_msg"></block></value></block>`),
      900
    );
    expect(lines).toContain('25');
    expect(mqttDeliver('class/lamp', 'on')).toBe(true);
    await wait(50);
    expect(lines.at(-1)).toBe('on');
    expect(mqttDeliver('other/topic', 'x')).toBe(false);
  });
});

describe('projects keep their own extensions', () => {
  it('a project brings a checked extension along; a bad one is skipped', () => {
    const raw = {
      schemaVersion: 3,
      app: 'kodeblok',
      name: 'Kebun',
      board: 'esp32',
      extensions: ['my-sensor', 'dht', 'nope'],
      customExtensions: [good, { id: 'BAD' }],
      pristine: false,
      blocks: null
    };
    const { def, problems } = readProject(raw);
    expect(def.extensions).toEqual(['my-sensor', 'dht']);
    expect(def.customExtensions.map((m) => (m as { id: string }).id)).toEqual(['my-sensor']);
    expect(problems).toContain('extension');
    expect(toV3(def).customExtensions).toHaveLength(1);
  });
  it('a later project without the extension does not inherit it from the registry', () => {
    const withExt = {
      schemaVersion: 3,
      app: 'kodeblok',
      name: 'Kebun',
      board: 'esp32',
      extensions: ['my-sensor'],
      customExtensions: [good],
      pristine: false,
      blocks: null
    };
    expect(readProject(withExt).def.extensions).toEqual(['my-sensor']);
    expect(extById('my-sensor')).toBeDefined();
    const without = { ...withExt, name: 'Lain', customExtensions: [] };
    const def = readProject(without).def;
    expect(def.extensions).toEqual([]);
    expect(def.customExtensions).toEqual([]);
    expect(extById('my-sensor')).toBeUndefined();
    expect(allExtensions().every((m) => m.builtin)).toBe(true);
  });
});
