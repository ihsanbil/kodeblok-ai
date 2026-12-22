/* What the code views load the first time one opens (its own file, so the blocks start as fast as before):
   the text editor and the code readers and writers. */
export { createCodeEditor } from './codeeditor';
export { canEditAs, codeOf, missingIn, readCode } from '../codetext';
