/* Menu Berkas: contoh, simpan/buka .kbk, salin/impor teks, lihat kode JavaScript. */
import { compile, run } from '../runtime/engine';
import { toV2, ProjectError } from '../project/format';
import { blocklyCodec } from '../project/blockly-codec';
import { kbkFileName, KBK_MIME, MAX_KBK_BYTES, packKbk, unpackKbk } from '../project/kbk';
import { $, $in, bindModal, toast } from './dom';
import { t } from '../i18n';
import { project } from '../app/state';
import { currentDef, loadExample, replaceProject, saveCur, serialize } from '../app/project';

function openText(title: string, sub: string, text: string, canImport: boolean) {
  $('txtTitle').textContent = title;
  $('txtSub').textContent = sub;
  const a = $<HTMLTextAreaElement>('txtArea');
  a.value = text;
  a.readOnly = !canImport;
  $('txtOk').style.display = canImport ? '' : 'none';
  $('txtModal').classList.add('on');
}
const errText = (e: unknown, dflt: string) => (e instanceof ProjectError && e.message) || dflt;

function saveFile() {
  try {
    const blob = new Blob([packKbk(toV2(currentDef(), blocklyCodec)) as BlobPart], { type: KBK_MIME });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = kbkFileName($in('pname').value);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(t('Project saved to file {file}', { file: a.download }));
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
    replaceProject(
      unpackKbk(new Uint8Array(await file.arrayBuffer())),
      t('Project opened: {file}', { file: file.name })
    );
  } catch (e) {
    toast(errText(e, t("This file can't be opened. Make sure its name ends with .kbk.")));
  }
}
function showJs() {
  let js = run.lastJs;
  if (!js) {
    try {
      saveCur();
      js = compile(project())
        .scripts.map((s) => `// ${s.sp.name}\n` + s.code)
        .join('\n');
    } catch {
      js = '';
    }
  }
  openText(
    t('JavaScript code'),
    t('This code is made automatically from your blocks.'),
    js || '// ' + t('no code yet'),
    false
  );
}

export function initFileMenu(): void {
  $('fileBtn').onclick = (e) => {
    e.stopPropagation();
    const d = $('fileDD');
    d.classList.toggle('on');
    $('fileBtn').setAttribute('aria-expanded', String(d.classList.contains('on')));
  };
  $('fileDD').onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    $('fileDD').classList.remove('on');
    const act = b.dataset.act;
    if (b.dataset.ex) loadExample(b.dataset.ex);
    else if (act === 'save') saveFile();
    else if (act === 'open') {
      $in('fileIn').value = '';
      $in('fileIn').click();
    } else if (act === 'export')
      openText(
        t('Copy project'),
        t('Copy this text and keep it somewhere safe. Paste it back with File → Import project.'),
        serialize(),
        false
      );
    else if (act === 'import')
      openText(t('Import project'), t('Paste the project text you copied, then press Import.'), '', true);
    else if (act === 'js') showJs();
  };
  $in('fileIn').onchange = () => void openFile($in('fileIn').files?.[0]);
  bindModal('txtModal', 'txtClose');
  $('txtCopy').onclick = () => {
    const a = $<HTMLTextAreaElement>('txtArea');
    a.select();
    const fail = () => toast(t('Press Ctrl+C to copy.'));
    if (navigator.clipboard) navigator.clipboard.writeText(a.value).then(() => toast(t('Copied.')), fail);
    else fail();
  };
  $('txtOk').onclick = () => {
    let raw: unknown;
    try {
      raw = JSON.parse($<HTMLTextAreaElement>('txtArea').value);
    } catch {
      toast(t('The project text is not valid.'));
      return;
    }
    try {
      replaceProject(raw, t('Project imported.'));
      $('txtModal').classList.remove('on');
    } catch (e) {
      toast(errText(e, t('The project text is not valid.')));
    }
  };
}
