# Architecture Decision Records (ADR)

Catatan keputusan arsitektur: apa yang diputuskan, kenapa, dan konsekuensinya.
Buat ADR baru bila sebuah perubahan sulit dibalik atau memengaruhi banyak modul
(teknologi baru, format data, protokol, layanan pihak ketiga, struktur folder).

- Nama berkas: `NNNN-judul-singkat.md`, nomor berurutan, tidak pernah dipakai ulang.
- Status: **Diusulkan** → **Diterima** / **Ditolak** → (nanti) **Digantikan oleh ADR-XXXX**.
- Jangan mengedit isi ADR yang sudah Diterima; buat ADR baru yang menggantikannya.

| ADR | Judul | Status |
| --- | --- | --- |
| [0001](0001-mesin-editor-sendiri.md) | Mesin editor sendiri di atas Blockly, bukan fork Scratch | Diusulkan |
| [0002](0002-backend-supabase.md) | Supabase untuk akun, database, dan penyimpanan | Diusulkan |
| [0003](0003-arsitektur-hardware.md) | Driver board + transport + protokol; MicroPython lebih dulu | Diusulkan |
| [0004](0004-vite-typescript.md) | Vite + TypeScript, migrasi bertahap dari skrip statis | Diusulkan |

Templat:

```markdown
# ADR-NNNN: Judul
- Status: Diusulkan
- Tanggal: YYYY-MM-DD
## Konteks
## Pilihan yang dipertimbangkan
## Keputusan
## Konsekuensi
```
