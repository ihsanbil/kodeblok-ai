/* The code view's two languages in one place: the text of a program, reading text back into blocks, and the
   check that the text of a program reads back into the same program (only then can the text be edited
   without losing anything). */
import { toJavaScriptText } from '../codegen/js-text';
import { toMicroPython } from '../codegen/micropython';
import type { JWorkspace, ReadResult } from './blockjson';
import { fromJavaScript } from './fromjs';
import { fromPython } from './frompython';

export type CodeLang = 'py' | 'js';

/** the text of the program in a language */
export function codeOf(lang: CodeLang, json: object | null, board: string): string {
  return lang === 'py' ? toMicroPython(json, board).code : toJavaScriptText(json).code;
}
/** block types of the program that the language has no text for */
export function missingIn(lang: CodeLang, json: object | null, board: string): string[] {
  return lang === 'py' ? toMicroPython(json, board).unsupported : toJavaScriptText(json).unsupported;
}
/** read text of a language back into the project's blocks */
export function readCode(lang: CodeLang, code: string, board: string, old: JWorkspace | null): ReadResult {
  return lang === 'py' ? fromPython(code, board, old) : fromJavaScript(code, old);
}
/**
 * Can the program be edited as text in this language? Yes when its text reads back into a program with the
 * very same text: then nothing the text shows is lost. (Blocks the text does not show at all, like a loose
 * block, are kept as they are by the reader.)
 */
export function canEditAs(lang: CodeLang, json: object | null, board: string): boolean {
  const text = codeOf(lang, json, board);
  try {
    const back = readCode(lang, text, board, json as JWorkspace | null);
    return !!back.json && codeOf(lang, back.json, board) === text;
  } catch {
    return false;
  }
}
