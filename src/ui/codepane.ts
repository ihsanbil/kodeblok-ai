/* The code views (Python and JavaScript): the program as text that a student can read and type. Typed code is
   read back into blocks a moment after the last key (src/codetext): when it reads, the blocks change with it (one
   step to undo); when a line can't become a block yet, that line is marked with a short message and the blocks
   stay as they were. Leaving the view then asks first, and the code is kept as a draft so a reload never loses it.
   A program with blocks that have no text form in a language yet is shown read only in that language. */
import type { CodeLang } from '../codetext';
import type { CodeIssue } from '../codetext/ast';
import type { JWorkspace } from '../codetext/blockjson';
import { blockNames } from '../codegen/micropython';
import { applyProgram, saveJson } from '../editor/workspace';
import { boardById } from '../hardware/boards';
import { app } from '../app/state';
import { t } from '../i18n';
import { storage } from '../storage/local';
import { $, bindModal, toast } from './dom';
import { codeView, onCodeView, setCodeViewGuard, showCodeView, type CodeView } from './codeview';
import type { CodeEditor } from './codeeditor';

type State = 'ok' | 'checking' | 'error' | 'readonly';
type Lib = typeof import('./codelib');
let lib: Lib | null = null;
let loadingLib: Promise<Lib> | null = null;
let editor: CodeEditor | null = null;
/** the language on screen */
let lang: CodeLang = 'py';
/** the text the blocks make now (what the editor showed when it was in step with the blocks) */
let base = '';
let issues: CodeIssue[] = [];
let readOnly = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let pending = false;
let leaveTo: CodeView = 'blocks';
/** the board the view was opened for: another board makes other code */
let openedFor = '';

const DRAFT = 'kb.codeDraft';
interface Draft {
  lang: CodeLang;
  board: string;
  base: string;
  text: string;
}
const boardId = () => boardById(app.proj?.board ?? '').id;
const program = () => saveJson() as JWorkspace | null;
const isCode = (v: CodeView): v is CodeLang => v === 'py' || v === 'js';
const langName = (l: CodeLang) => (l === 'py' ? 'Python' : 'JavaScript');
const dark = () => document.documentElement.dataset.theme === 'dark';

/* ---------- the text editor and the code readers, loaded the first time ---------- */
function loadLib(): Promise<Lib> {
  if (lib) return Promise.resolve(lib);
  loadingLib ??= import('./codelib').then((m) => (lib = m));
  return loadingLib;
}
function ensureEditor(l: Lib, text: string): CodeEditor {
  if (editor) return editor;
  const host = $('pyCode');
  host.replaceChildren();
  editor = l.createCodeEditor(host, {
    text,
    lang,
    dark: dark(),
    label: t('Code'),
    empty: t('Type your code here'),
    onEdit: edited
  });
  new MutationObserver(() => editor?.setDark(dark())).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });
  return editor;
}

/* ---------- the line above the code ---------- */
function status(state: State, extra = ''): void {
  const note = $('pyNote');
  note.dataset.state = state;
  const icon = { ok: 'check', checking: 'dots', error: 'warn', readonly: 'lock' }[state];
  note.querySelector('use')?.setAttribute('href', `#i-${icon}`);
  let text: string;
  if (state === 'ok')
    text =
      lang === 'py'
        ? t('This code matches your blocks. Change one and the other follows.')
        : t(
            'This JavaScript matches your blocks. Change one and the other follows. The board runs MicroPython made from them.'
          );
  else if (state === 'checking') text = t('Turning your code into blocks…');
  else if (state === 'error') {
    const first = issues[0] as CodeIssue;
    text = t('Line {line}: {message}', { line: first.line, message: first.message });
    if (issues.length > 1) text += ' ' + t('(and {n} more)', { n: issues.length - 1 });
  } else text = extra;
  $('pyNoteText').textContent = text;
  note.classList.toggle('tap', state === 'error');
  $<HTMLButtonElement>('tidyCode').disabled = state !== 'ok';
}

/* ---------- open a view: the text of the blocks (or the draft that was not blocks yet) ---------- */
function open(l: CodeLang): void {
  lang = l;
  openedFor = boardId();
  clearTimeout(timer);
  pending = false;
  issues = [];
  readOnly = false;
  status('checking');
  void loadLib().then((L) => {
    if (codeView() !== l) return;
    const json = program();
    base = L.codeOf(l, json, boardId());
    const draft = readDraft();
    const text = draft && draft.lang === l && draft.board === boardId() && draft.base === base ? draft.text : base;
    const ed = ensureEditor(L, text);
    ed.setLang(l);
    ed.setText(text);
    ed.setIssues([]);
    ed.setReadOnly(false);
    /* can the code be edited without losing a block? (checked after the text is on screen) */
    setTimeout(() => {
      if (codeView() !== l) return;
      readOnly = !L.canEditAs(l, json, boardId());
      ed.setReadOnly(readOnly);
      if (readOnly) {
        const names = blockNames(L.missingIn(l, json, boardId()));
        status(
          'readonly',
          names
            ? t('Your program has blocks that have no {lang} yet ({names}). Change it with the blocks.', {
                lang: langName(l),
                names
              })
            : t('Your program has blocks that have no {lang} yet. Change it with the blocks.', { lang: langName(l) })
        );
      } else if (text !== base) check();
      else status('ok');
    }, 0);
  });
}

/* ---------- typed code -> blocks ---------- */
function edited(): void {
  if (readOnly) return;
  pending = true;
  status('checking');
  clearTimeout(timer);
  timer = setTimeout(check, 600);
}
/** read the code now; true when the blocks follow it */
function check(): boolean {
  clearTimeout(timer);
  pending = false;
  if (!editor || !lib || readOnly) return true;
  const text = editor.text();
  const json = program();
  const r = lib.readCode(lang, text, boardId(), json);
  if (!r.json) {
    issues = r.issues;
    editor.setIssues(issues);
    status('error');
    writeDraft(text);
    return false;
  }
  issues = [];
  editor.setIssues([]);
  const next = lib.codeOf(lang, r.json, boardId());
  /* only a real change touches the blocks (spaces or a comment change nothing) */
  if (next !== lib.codeOf(lang, json, boardId())) applyProgram(r.json);
  base = next;
  clearDraft();
  status('ok');
  return true;
}
/** before the program runs: code typed a moment ago becomes blocks first; false when it can't */
export function flushCode(): boolean {
  if (!isCode(codeView()) || !(pending || issues.length)) return true;
  return check();
}

/* ---------- the blocks changed (another board, a loaded project, undo) ---------- */
export function refreshCode(): void {
  const v = codeView();
  if (!isCode(v)) return;
  if (openedFor !== boardId() || v !== lang) open(v);
  else codeEdited();
}
/** the blocks changed: the code follows them, unless the student is typing or has code that is not blocks yet */
export function codeEdited(): void {
  const v = codeView();
  if (!isCode(v) || !lib || !editor || pending || issues.length) return;
  const next = lib.codeOf(v, program(), boardId());
  if (next === base) return;
  base = next;
  editor.setText(next);
}

/* ---------- a draft of code that is not blocks yet ---------- */
function readDraft(): Draft | null {
  try {
    const d = JSON.parse(storage.get(DRAFT) ?? 'null') as Draft | null;
    return d && typeof d.text === 'string' && typeof d.base === 'string' ? d : null;
  } catch {
    return null;
  }
}
const writeDraft = (text: string) =>
  storage.set(DRAFT, JSON.stringify({ lang, board: boardId(), base, text } satisfies Draft));
const clearDraft = () => storage.set(DRAFT, 'null');

/* ---------- leaving a view with code that is not blocks yet ---------- */
function leave(to: CodeView): boolean {
  if (!isCode(codeView())) return true;
  if (pending && check()) return true;
  if (!issues.length) return true;
  leaveTo = to;
  const first = issues[0] as CodeIssue;
  $('codeLeaveLine').textContent = t('Line {line}: {message}', { line: first.line, message: first.message });
  $('codeLeaveModal').classList.add('on');
  return false;
}

export function initCodePane(): void {
  setCodeViewGuard(leave);
  onCodeView((v) => {
    if (isCode(v)) open(v);
  });
  bindModal('codeLeaveModal', 'codeLeaveFix');
  $('codeLeaveFix').addEventListener('click', () => {
    const first = issues[0];
    if (first) setTimeout(() => editor?.goToLine(first.line), 50);
  });
  $('codeLeaveDrop').onclick = () => {
    $('codeLeaveModal').classList.remove('on');
    issues = [];
    pending = false;
    clearDraft();
    editor?.setIssues([]);
    showCodeView(leaveTo, true);
  };
  $('pyNote').onclick = () => {
    const first = issues[0];
    if (first) editor?.goToLine(first.line);
  };
  $('tidyCode').onclick = () => {
    if (!lib || readOnly || issues.length || pending) return;
    base = lib.codeOf(lang, program(), boardId());
    editor?.setText(base);
    toast(t('The code is tidy again.'));
  };
  $('copyPy').onclick = () => {
    const text = editor?.text() ?? base;
    void navigator.clipboard?.writeText(text).then(
      () => toast(t('Code copied.')),
      () => toast(t('Could not copy the code.'))
    );
  };
  for (const key of document.querySelectorAll<HTMLButtonElement>('#codeKeys button')) {
    /* the keys row must not take the focus away from the code (the keyboard would close) */
    key.onpointerdown = (e) => e.preventDefault();
    key.onclick = () => editor?.insert(key.dataset.key === 'tab' ? '    ' : (key.dataset.key ?? ''));
  }
  /* another project: its own code. A draft belongs to the program it was typed over (base), so the draft of
     another program never shows; the draft of this one comes back after a reload. */
  addEventListener('kb:projectloaded', () => {
    issues = [];
    pending = false;
    const v = codeView();
    if (isCode(v)) open(v);
  });
}
