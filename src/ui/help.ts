/* Help menu: keyboard shortcuts and "About EduBlock" (version and the open-source parts it is built with). */
import { version } from '../../package.json';
import { t } from '../i18n';
import { $, bindModal } from './dom';

/** [keys, what they do]; key names are not translated */
export const SHORTCUTS: readonly (readonly [string, string])[] = [
  ['Ctrl+Z', 'Undo'],
  ['Ctrl+Y / Ctrl+Shift+Z', 'Redo'],
  ['Ctrl+C', 'Copy the chosen block'],
  ['Ctrl+X', 'Cut the chosen block'],
  ['Ctrl+V', 'Paste the block'],
  ['Delete', 'Delete the chosen block'],
  ['Ctrl + mouse wheel', 'Make blocks bigger or smaller'],
  ['Esc', 'Close a menu or window']
];
/** the open-source parts inside EduBlock, with their licenses */
export const CREDITS: readonly (readonly [string, string])[] = [
  ['Blockly', 'Apache-2.0'],
  ['pxt-microbit © Microsoft (micro:bit font, icons, category colours)', 'MIT'],
  ['pxt-rekabit, pxt-zoombit, pxt-edubit © Cytron Technologies (kit block words and pins)', 'MIT'],
  ['fflate', 'MIT'],
  ['@microbit/microbit-connection, @microbit/microbit-fs © Micro:bit Educational Foundation', 'MIT'],
  ['MicroPython for micro:bit V1 and V2 (firmware in the .hex file)', 'MIT'],
  ['MicroPython for ESP8266, ESP32, ESP32-S3 and ESP32-C3 (firmware installed on the board)', 'MIT'],
  ['esptool-js © Espressif Systems (installs MicroPython on ESP boards)', 'Apache-2.0'],
  ['EduBlock board program for Arduino Uno, Nano and Mega (Firmata-compatible firmware)', 'MIT'],
  ['avr-libc (linked into the Arduino board program)', 'Modified BSD'],
  ['Bricolage Grotesque, DM Sans, JetBrains Mono', 'SIL OFL 1.1']
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function table(rows: readonly (readonly [string, string])[], keyCls: string, translate: boolean): HTMLElement {
  const tb = el('table', '', 'infotab');
  for (const [k, v] of rows) {
    const tr = el('tr');
    tr.append(el('td', k, keyCls), el('td', translate ? t(v) : v));
    tb.append(tr);
  }
  return tb;
}
function show(title: string, ...body: HTMLElement[]) {
  $('infoTitle').textContent = title;
  $('infoBody').replaceChildren(...body);
  $('infoModal').classList.add('on');
}

export function helpAction(what: string | undefined): void {
  if (what === 'keys') show(t('Keyboard shortcuts'), table(SHORTCUTS, 'kb', true));
  else if (what === 'about')
    show(
      t('About EduBlock'),
      el('p', t('Version {v}', { v: version }), 'ver'),
      el(
        'p',
        t(
          'A block coding studio for programming boards like micro:bit and ESP32. It works without the internet and keeps your work on this computer.'
        )
      ),
      el('h3', t('Made with these free parts')),
      table(CREDITS, '', false)
    );
}

export function initHelp(): void {
  bindModal('infoModal', 'infoClose');
}
