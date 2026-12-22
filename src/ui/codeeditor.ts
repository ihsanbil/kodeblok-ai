/* The text editor of the code view: CodeMirror 6 (MIT License, docs/adr/0016-code-view-both-ways.md), with
   colours for Python and JavaScript, line numbers, a marked line for a mistake, and the app's yellow and white.
   It is loaded the first time the code view opens (its own file), so the blocks start as fast as before. */
import { defaultKeymap, history, historyKeymap, indentWithTab, insertNewlineAndIndent } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { HighlightStyle, bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { CodeIssue } from '../codetext/ast';
import type { CodeLang } from '../codetext';

/* colours that keep WCAG AA on white and on the dark panel */
const light = HighlightStyle.define([
  {
    tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword],
    color: '#7B2CBF',
    fontWeight: '700'
  },
  { tag: [tags.string, tags.special(tags.string)], color: '#1E7B34' },
  { tag: [tags.number, tags.bool, tags.null], color: '#B35900' },
  { tag: tags.comment, color: '#6B7280', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#0B5CAD' },
  { tag: [tags.propertyName], color: '#0B5CAD' },
  { tag: [tags.operator, tags.punctuation, tags.bracket], color: '#5C6370' }
]);
const dark = HighlightStyle.define([
  {
    tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword],
    color: '#D7A8FF',
    fontWeight: '700'
  },
  { tag: [tags.string, tags.special(tags.string)], color: '#8EE6A0' },
  { tag: [tags.number, tags.bool, tags.null], color: '#FFC266' },
  { tag: tags.comment, color: '#A9AFBA', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.propertyName], color: '#8CC8FF' },
  { tag: [tags.operator, tags.punctuation, tags.bracket], color: '#C9CED8' }
]);
const frame = EditorView.theme({
  '&': { height: '100%', fontSize: 'var(--code-size, 16px)', backgroundColor: 'var(--panel)', color: 'var(--ink)' },
  '.cm-scroller': { fontFamily: 'var(--fm)', lineHeight: '1.6' },
  '.cm-content': { padding: '10px 0', caretColor: 'var(--ink)' },
  '.cm-gutters': {
    backgroundColor: 'var(--panel2)',
    color: 'var(--mut)',
    border: 'none',
    borderRight: '1px solid var(--line)'
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 12px', minWidth: '2.2em' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--brand) 12%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--brand) 30%, transparent)', color: 'var(--ink)' },
  '&.cm-focused': { outline: 'none' },
  '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--ink)', borderLeftWidth: '2px' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'color-mix(in srgb, var(--brand) 45%, transparent) !important'
  },
  '.cm-lintRange-error': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy var(--bad)',
    textUnderlineOffset: '4px'
  },
  '.cm-lint-marker-error': { content: 'none' },
  '.cm-placeholder': { color: 'var(--mut)' }
});

export interface CodeEditor {
  /** the text now */
  text(): string;
  /** put new text in (not an edit of the student: no change is reported) */
  setText(text: string): void;
  setLang(lang: CodeLang): void;
  setReadOnly(on: boolean): void;
  setDark(on: boolean): void;
  setIssues(issues: readonly CodeIssue[]): void;
  /** put the cursor at the start of a line and show it */
  goToLine(line: number): void;
  /** type text at the cursor (the keys row for a tablet keyboard) */
  insert(text: string): void;
  focus(): void;
}

/** Make the editor in `host`. onEdit is called after each change the student makes. */
export function createCodeEditor(
  host: HTMLElement,
  opts: { text: string; lang: CodeLang; dark: boolean; label: string; empty: string; onEdit: () => void }
): CodeEditor {
  const langC = new Compartment();
  const roC = new Compartment();
  const colours = new Compartment();
  let quiet = false;
  const langExt = (l: CodeLang) =>
    l === 'py' ? [python(), indentUnit.of('    ')] : [javascript(), indentUnit.of('    ')];
  const view = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: opts.text,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        indentOnInput(),
        bracketMatching(),
        lintGutter(),
        placeholder(opts.empty),
        EditorState.tabSize.of(4),
        keymap.of([{ key: 'Enter', run: insertNewlineAndIndent }, indentWithTab, ...defaultKeymap, ...historyKeymap]),
        langC.of(langExt(opts.lang)),
        roC.of(EditorState.readOnly.of(false)),
        colours.of(syntaxHighlighting(opts.dark ? dark : light)),
        frame,
        EditorView.contentAttributes.of({
          'aria-label': opts.label,
          autocapitalize: 'off',
          autocorrect: 'off',
          spellcheck: 'false'
        }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !quiet) opts.onEdit();
        })
      ]
    })
  });
  return {
    text: () => view.state.doc.toString(),
    setText(text) {
      if (text === view.state.doc.toString()) return;
      quiet = true;
      try {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
      } finally {
        quiet = false;
      }
    },
    setLang: (l) => view.dispatch({ effects: langC.reconfigure(langExt(l)) }),
    setReadOnly: (on) =>
      view.dispatch({
        effects: roC.reconfigure([EditorState.readOnly.of(on), EditorView.editable.of(!on)])
      }),
    setDark: (on) => view.dispatch({ effects: colours.reconfigure(syntaxHighlighting(on ? dark : light)) }),
    setIssues(issues) {
      const doc = view.state.doc;
      const diags: Diagnostic[] = issues
        .filter((i) => i.line >= 1 && i.line <= doc.lines)
        .map((i) => {
          const l = doc.line(i.line);
          const from = l.from + (l.text.length - l.text.trimStart().length);
          return { from, to: Math.max(from, l.to), severity: 'error', message: i.message };
        });
      view.dispatch(setDiagnostics(view.state, diags));
    },
    goToLine(line) {
      const doc = view.state.doc;
      const l = doc.line(Math.max(1, Math.min(doc.lines, line)));
      view.dispatch({ selection: { anchor: l.to }, scrollIntoView: true });
      view.focus();
    },
    insert(text) {
      const r = view.state.selection.main;
      view.dispatch({ changes: { from: r.from, to: r.to, insert: text }, selection: { anchor: r.from + text.length } });
      view.focus();
    },
    focus: () => view.focus()
  };
}
