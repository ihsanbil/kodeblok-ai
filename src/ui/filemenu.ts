/* File menu: examples, save/open .kbk, and (only when this computer has one) the old project's copy. */
import { toProject, ProjectError } from '../project/format';
import { KBK_EXT, MAX_KBK_BYTES, packKbk, projectFileName, unpackProject } from '../project/kbk';
import { $, $in, toast } from './dom';
import { openExamples } from './gallery';
import { t } from '../i18n';
import {
  currentDef,
  deleteUnreadable,
  loadExample,
  oldProject,
  releaseSaves,
  replaceProject,
  unreadableProject
} from '../app/project';

const errText = (e: unknown, dflt: string) => (e instanceof ProjectError && e.message) || dflt;

/** start a download of blob as file; returns the file name */
export function download(blob: Blob, file: string): string {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return file;
}
function saveFile() {
  try {
    const blob = new Blob([packKbk(toProject(currentDef())) as BlobPart], { type: 'application/zip' });
    const file = download(blob, projectFileName($in('pname').value, KBK_EXT));
    toast(t('Project saved to file {file}', { file }));
  } catch (e) {
    console.error(e);
    toast(t('Could not save the file. Try again.'));
  }
}
export async function openFile(file: File | undefined): Promise<void> {
  if (!file) return;
  if (file.size > MAX_KBK_BYTES) {
    toast(t('The file is too big (max 20 MB).'));
    return;
  }
  try {
    await replaceProject(
      unpackProject(new Uint8Array(await file.arrayBuffer())),
      t('Project opened: {file}', { file: file.name })
    );
  } catch (e) {
    toast(errText(e, t("This file can't be opened. Make sure its name ends with .kbk.")));
  }
}
/** the copy of a project from the old EduBlock (stage and sprites), as the text the old version can import */
export function downloadOld(): void {
  const text = oldProject();
  if (!text) {
    toast(t('There is no old project on this computer.'));
    return;
  }
  let name = 'old project';
  try {
    const raw = JSON.parse(text) as { name?: unknown };
    if (typeof raw.name === 'string') name = raw.name;
  } catch {
    /* keep the default name */
  }
  const file = download(
    new Blob([text], { type: 'application/json' }),
    projectFileName(name + ' (old EduBlock)', '.json')
  );
  releaseSaves();
  toast(t('Old project saved to file {file}', { file }));
}

/** the kept copy of a project this version could not read, exactly as it was saved */
export function downloadUnreadable(): void {
  const text = unreadableProject();
  if (!text) {
    toast(t('There is no kept project copy on this computer.'));
    return;
  }
  let name = 'project';
  try {
    const raw = JSON.parse(text) as { name?: unknown };
    if (typeof raw.name === 'string' && raw.name.trim()) name = raw.name;
  } catch {
    /* keep the default name */
  }
  const file = download(
    new Blob([text], { type: 'application/json' }),
    projectFileName(name + ' (kept copy)', '.json')
  );
  toast(t('Kept project copy saved to file {file}', { file }));
}

/** an item of the File menu was chosen */
export function fileAction(b: HTMLElement): void {
  const act = b.dataset.act;
  if (b.dataset.ex) loadExample(b.dataset.ex);
  else if (act === 'examples') openExamples();
  else if (act === 'save') saveFile();
  else if (act === 'old') downloadOld();
  else if (act === 'unreadable') downloadUnreadable();
  else if (act === 'unreadable-delete') {
    if (confirm(t('Delete the kept project copy? This cannot be undone.'))) {
      deleteUnreadable();
      toast(t('The kept project copy was deleted.'));
    }
  } else if (act === 'open') {
    $in('fileIn').value = '';
    $in('fileIn').click();
  }
}

export function initFileMenu(): void {
  $in('fileIn').onchange = () => void openFile($in('fileIn').files?.[0]);
  /* the old project's copy is offered only on a computer that has one */
  const showOld = () => {
    const old = !!oldProject();
    $('oldHead').hidden = !old;
    $('oldItem').hidden = !old;
    const kept = !!unreadableProject();
    $('unreadableHead').hidden = !kept;
    $('unreadableItem').hidden = !kept;
    $('unreadableDeleteItem').hidden = !kept;
  };
  showOld();
  $('fileBtn').addEventListener('click', showOld);
}
