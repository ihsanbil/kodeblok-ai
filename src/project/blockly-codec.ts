/* Pengubah XML <-> JSON memakai workspace Blockly tanpa tampilan. Event dimatikan agar tidak masuk undo. */
import * as Blockly from 'blockly/core';
import type { BlockCodec } from './format';

function withWorkspace<T>(fn: (ws: Blockly.Workspace) => T): T {
  const ws = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    return fn(ws);
  } finally {
    Blockly.Events.enable();
    ws.dispose();
  }
}

export const blocklyCodec: BlockCodec = {
  toJson(xml) {
    return withWorkspace((ws) => {
      Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), ws);
      return Blockly.serialization.workspaces.save(ws);
    });
  },
  toXml(json) {
    return withWorkspace((ws) => {
      Blockly.serialization.workspaces.load(json as Record<string, unknown>, ws);
      /* workspaceToDom hanya menulis variabel yang dipakai blok; tulis semua agar variabel baru tidak hilang */
      const dom = Blockly.Xml.workspaceToDom(ws);
      Array.from(dom.children)
        .filter((c) => c.tagName.toLowerCase() === 'variables')
        .forEach((c) => c.remove());
      const vars = ws.getVariableMap().getAllVariables();
      if (vars.length) dom.insertBefore(Blockly.Xml.variablesToDom(vars), dom.firstChild);
      return Blockly.Xml.domToText(dom);
    });
  }
};
