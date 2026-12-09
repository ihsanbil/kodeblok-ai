/* Menu Berkas: contoh, simpan/buka .kbk, salin/impor teks, lihat kode JavaScript. */
import { compile, run } from '../runtime/engine';
import { toV2, ProjectError } from '../project/format';
import { blocklyCodec } from '../project/blockly-codec';
import { kbkFileName, KBK_MIME, MAX_KBK_BYTES, packKbk, unpackKbk } from '../project/kbk';
import { $, $in, bindModal, toast } from './dom';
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
    toast('Proyek disimpan ke berkas ' + a.download);
  } catch (e) {
    console.error(e);
    toast('Gagal menyimpan berkas. Coba lagi.');
  }
}
export async function openFile(file: File | undefined): Promise<void> {
  if (!file) return;
  if (file.size > MAX_KBK_BYTES) {
    toast('Berkas terlalu besar (maksimal 20 MB).');
    return;
  }
  try {
    replaceProject(unpackKbk(new Uint8Array(await file.arrayBuffer())), 'Proyek dibuka: ' + file.name);
  } catch (e) {
    toast(errText(e, 'Berkas ini tidak bisa dibuka. Pastikan berkasnya berakhiran .kbk.'));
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
  openText('Kode JavaScript', 'Kode ini dihasilkan otomatis dari blokmu.', js || '// belum ada kode', false);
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
        'Salin proyek',
        'Salin teks ini dan simpan di tempat aman. Tempel lagi lewat Berkas → Impor proyek.',
        serialize(),
        false
      );
    else if (act === 'import')
      openText('Impor proyek', 'Tempel teks proyek yang tadi disalin, lalu tekan Impor.', '', true);
    else if (act === 'js') showJs();
  };
  $in('fileIn').onchange = () => void openFile($in('fileIn').files?.[0]);
  bindModal('txtModal', 'txtClose');
  $('txtCopy').onclick = () => {
    const a = $<HTMLTextAreaElement>('txtArea');
    a.select();
    const fail = () => toast('Tekan Ctrl+C untuk menyalin.');
    if (navigator.clipboard) navigator.clipboard.writeText(a.value).then(() => toast('Tersalin.'), fail);
    else fail();
  };
  $('txtOk').onclick = () => {
    let raw: unknown;
    try {
      raw = JSON.parse($<HTMLTextAreaElement>('txtArea').value);
    } catch {
      toast('Teks proyek tidak valid.');
      return;
    }
    try {
      replaceProject(raw, 'Proyek diimpor.');
      $('txtModal').classList.remove('on');
    } catch (e) {
      toast(errText(e, 'Teks proyek tidak valid.'));
    }
  };
}
