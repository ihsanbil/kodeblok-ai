/* Web, MQTT and Bluetooth blocks on a real board: real MicroPython where the board has the radio, a note where
   it has not (the Pico without W has no WiFi, the ESP8266 has no Bluetooth). */
import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { blockNames, toMicroPython } from '../../src/codegen/micropython';
import { canEditAs } from '../../src/codetext';
import '../../src/blocks/register';

const txt = (v: string) => `<shadow type="text"><field name="TEXT">${v}</field></shadow>`;
const num = (v: number) => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
const val = (n: string, b: string) => `<value name="${n}">${b}</value>`;
const blk = (t: string, inner = '') => `<block type="${t}">${inner}</block>`;
const chain = (...a: string[]) =>
  a.reduceRight((acc, b) => (acc ? b.replace(/<\/block>$/, `<next>${acc}</next></block>`) : b), '');
const top = (t: string, body: string) => `<block type="${t}"><statement name="DO">${body}</statement></block>`;
const line = (b: string) => blk('sr_line', val('T', b));
function json(tops: string[]): object {
  const ws = new Blockly.Workspace();
  try {
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(`<xml>${tops.join('')}</xml>`), ws);
    return Blockly.serialization.workspaces.save(ws);
  } finally {
    ws.dispose();
  }
}
const py = (tops: string[], board: string) => toMicroPython(json(tops), board);
const start = top(
  'mb_onstart',
  chain(
    blk('wf_connect', val('S', txt('kelas')) + val('K', txt('rahasia'))),
    line(blk('ht_get', val('U', txt('http://example.com/suhu')))),
    blk('ht_post', val('D', txt('halo')) + val('U', txt('https://example.com/kirim'))),
    blk('mq_connect', val('H', txt('broker.sekolah')) + val('P', num(1883))),
    blk('mq_sub', val('T', txt('kelas/lampu'))),
    blk('mq_pub', val('M', txt('25')) + val('T', txt('kelas/suhu'))),
    blk('bt_start', val('N', txt('Robotku')))
  )
);
const onMqtt = top('mq_onmsg', chain(line(blk('mq_topic')), line(blk('mq_msg'))));
const onMqtt2 = top('mq_onmsg', line(blk('mq_msg')));
const onBle = top('bt_onrecv', blk('bt_send', val('T', blk('bt_msg'))));

describe('web, MQTT and Bluetooth on a real board', () => {
  it.each(['esp32', 'picow'])(
    '%s: every block is real code, and each event block runs inside its own check',
    (board) => {
      const { code, unsupported } = py([start, onMqtt, onMqtt2, onBle], board);
      expect(unsupported).toEqual([]);
      expect(code).toContain("web('GET', 'http://example.com/suhu', None)");
      expect(code).toContain("web('POST', 'https://example.com/kirim', 'halo')");
      expect(code).toContain("_mq_connect('broker.sekolah', 1883)");
      expect(code).toContain("_mq_listen('kelas/lampu')");
      expect(code).toContain("_mq_send('25', 'kelas/suhu')");
      expect(code).toContain('from umqtt.simple import MQTTClient');
      /* a missing step says what to do next */
      expect(code).toContain('print("Connect to WiFi first")');
      expect(code).toContain('print("Connect to MQTT first")');
      expect(code).toContain("_bt_start('Robotku')");
      /* new messages are taken once per round, for both MQTT event blocks */
      expect(code.match(/_mq_got = _mq_poll\(\)/g)).toHaveLength(1);
      expect(code).toContain('    if _mq_got:\n        print(_mq_topic)\n        print(_mq_msg)\n');
      expect(code).toContain('    if _mq_got:\n        print(_mq_msg)\n');
      expect(code).toContain('    if _bt_got:\n        _bt_send(_bt_msg)\n');
    }
  );

  it('the program can be edited as Python text and reads back the same (two MQTT events and a Bluetooth event)', () => {
    expect(canEditAs('py', json([start, onMqtt, onMqtt2, onBle]), 'esp32')).toBe(true);
  });

  it('ESP8266 has WiFi but no Bluetooth: web and MQTT run, Bluetooth becomes a readable note', () => {
    const { code, unsupported } = py([start, onMqtt, onBle], 'esp8266');
    expect(unsupported).toEqual(['bt_start', 'bt_send', 'bt_onrecv']);
    expect(code).toContain("_mq_connect('broker.sekolah', 1883)");
    expect(code).not.toContain('import bluetooth');
    expect(code).toMatch(/^# .*Bluetooth start with name …, Bluetooth send …, on Bluetooth received$/m);
  });

  it('Pico without W: no network code at all, and event blocks are named as students see them', () => {
    const { code } = py([start, onMqtt], 'pico');
    expect(code).not.toMatch(/import (network|socket|bluetooth)/);
    expect(code).toMatch(/^# .*on MQTT message received/m);
  });

  it('the note names every kind of block by its text, never by its internal name', () => {
    expect(blockNames(['mq_onmsg', 'bt_onrecv', 'mb_onbutton', 'lp_every'])).toBe(
      'on MQTT message received, on Bluetooth received, on button … pressed, every … ms'
    );
  });
});
