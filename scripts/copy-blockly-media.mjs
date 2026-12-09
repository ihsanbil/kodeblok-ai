/* Salin media Blockly (kursor, suara klik) dari node_modules ke public/ agar di-host sendiri. */
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
mkdirSync(root + 'public', { recursive: true });
cpSync(root + 'node_modules/blockly/media', root + 'public/blockly-media', { recursive: true });
