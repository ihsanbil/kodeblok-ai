# AGENTS.md — Panduan untuk agen AI & pengembang

Berkas ini dibaca otomatis oleh agen coding (Claude Code lewat `CLAUDE.md`, Codex, Cursor, dll.).
Isinya aturan kerja di repo ini. Bila bertentangan dengan permintaan langsung pemilik repo, ikuti pemilik repo
dan usulkan pembaruan berkas ini.

## 1. Produk dalam 30 detik

KodeBlok adalah studio coding blok berbahasa Indonesia untuk kelas coding anak & remaja:
panggung + sprite (gaya Scratch), ekstensi, misi, dan — sesuai roadmap — micro:bit/ESP32/Arduino/robot kit,
akun guru & siswa, kelas, dan tugas. Pengguna utama: **anak 8–17 tahun** dan **guru**.

Baca sebelum mengerjakan fitur:
- [`docs/PRD.md`](docs/PRD.md) — apa & kenapa (ID kebutuhan seperti `B3`, `D4`)
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — fase aktif & urutan kerja
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — struktur, antarmuka, data model
- [`docs/HARDWARE.md`](docs/HARDWARE.md) — board, protokol, checklist uji
- [`docs/adr/`](docs/adr/) — keputusan yang sudah diambil

## 2. Kondisi kode saat ini

Vite + TypeScript `strict` (Fase 0, ADR-0004). Blockly 13.5.1 & `@blockly/field-colour` dari npm — jangan disalin ke repo.

| Folder | Isi |
| --- | --- |
| `index.html` | Kerangka halaman, ikon SVG; memuat `src/main.ts` (merangkai semua modul) |
| `src/assets/` | Sprite SVG, latar (canvas), suara sintetis, font (OFL), polyfill |
| `src/blocks/` | `catalog.ts` (tabel blok `ROWS`, kategori `CATS`, ekstensi `EXTS`), `register.ts` (daftar ke Blockly) |
| `src/codegen/js-runtime.ts` | Generator blok → JavaScript yang memanggil `api` |
| `src/runtime/` | `engine.ts` (compile, penjadwal, `makeApi`), `stage.ts` (gambar panggung), `model.ts`, `state.ts` |
| `src/editor/` | Area kerja Blockly, tema, palet (`toolbox.ts`), simpan/muat kode per target |
| `src/project/` | Validasi `cleanDef`, format v2 + migrasi v1, berkas `.kbk`, codec XML↔JSON |
| `src/content/` + `content/missions/` | Misi (data JSON) dan contoh proyek |
| `src/ai/`, `src/storage/` | AI teks offline; `localStorage` yang aman dari error |
| `src/app/` | Proyek yang terbuka: muat, simpan otomatis, pilih target (`project.ts`, `state.ts`) |
| `src/ui/` | Panel, pustaka, tab, ekstensi, misi, menu Berkas, tur, kontrol Jalankan/Berhenti |
| `tests/unit/` | Vitest (jsdom, canvas tiruan di `setup.ts`) |
| `tests/e2e/` | @playwright/test terhadap `vite preview`; `*.spec.*` = desktop, `*.m.ts` = ponsel (iPhone 13) |

Batas modul (ARCHITECTURE §3) diperiksa ESLint (`no-restricted-imports`): `runtime`/`codegen`/`blocks` tidak boleh
mengimpor `editor`/`ui`/`app`; modul data (`project`, `content`, `ai`, `storage`, `assets`) juga tidak boleh mengimpor `runtime`.
Runtime berbicara ke UI hanya lewat antarmuka `RuntimeHost` (`src/runtime/engine.ts`).

Perintah:
```bash
npm ci                             # sekali (Node 22)
npx playwright install chromium    # sekali
npm run dev                        # http://localhost:5173
npm test                           # typecheck + lint/format + unit + build + e2e — WAJIB lulus sebelum commit
npm run format                     # rapikan format (Prettier)
```

## 3. Aturan wajib

### Keamanan & privasi (pengguna adalah anak-anak)
- Semua data proyek (impor, file, localStorage, cloud) adalah **input tak tepercaya**: validasi dulu lewat `readProject()` di `src/project/format.ts` (satu pintu untuk v1 & v2).
- Jangan memasukkan data pengguna ke `innerHTML` tanpa `esc()`. Utamakan `textContent`.
- Kode yang dijalankan hanya berasal dari **generator blok**, tidak pernah dari teks di dalam proyek.
- Tidak ada rahasia (kunci service role, token) di kode klien atau di repo. Gunakan variabel lingkungan / secret.
- Tidak ada analitik, iklan, pelacak, atau CDN pihak ketiga. Semua aset di-host sendiri.
- Data siswa minimal: tidak meminta email, alamat, sekolah, atau foto siswa.
- Setiap tabel Supabase wajib RLS + tes RLS. Perubahan skema hanya lewat `supabase/migrations/`.

### Kualitas
- Setiap perbaikan bug menyertakan tes yang gagal sebelum perbaikan dan lulus sesudahnya.
- Setiap fitur baru menyertakan tes (unit atau e2e). Jangan melewati, menonaktifkan, atau melemahkan tes agar lulus.
- `npm test` harus hijau. Jangan bilang "selesai" tanpa menjalankannya; laporkan hasil apa adanya.
- Tidak ada `console.error`/peringatan baru di konsol saat menjalankan contoh proyek (dites otomatis).
- Perubahan UI: cek tampilan desktop (1400×900) **dan** ponsel (iPhone 13 di Playwright), terang & gelap.

### Hardware
- Jangan pernah menulis kode yang bisa membuat board tidak bisa dipakai (mis. menimpa bootloader/DAPLink).
- Setiap driver diuji dengan `MockTransport`; perubahan driver/firmware menyertakan hasil checklist HARDWARE.md §6 di PR,
  atau ditandai jelas "belum diuji di board nyata".
- Firmware punya nomor versi dan dicek saat jabat tangan; ubah versi setiap kali protokol berubah.
- Pesan error koneksi harus memberi tahu **langkah berikutnya** dalam bahasa anak (mis. "Coba kabel lain — kabel ini mungkin hanya untuk mengisi daya.").

### UX untuk anak
- Teks UI dalam **Bahasa Indonesia** yang sederhana; kalimat pendek; tanpa istilah teknis di layar siswa.
- Target sentuh ≥ 40 px, kontras WCAG AA, dukung `prefers-reduced-motion`.
- Jangan pernah menghapus pekerjaan siswa tanpa konfirmasi + bisa diurungkan.

### Hukum & merek
- Jangan menyalin kode, aset, atau tampilan khas Scratch/PictoBlox/MakeCode (Scratch berlisensi AGPL-3.0 — ADR-0001).
- Nama pihak ketiga (micro:bit, Arduino, nama robot kit) hanya untuk menyatakan kompatibilitas, bukan nama fitur.
- Dependensi baru: cek lisensi (boleh: MIT, Apache-2.0, BSD, ISC, OFL untuk font). GPL/AGPL butuh persetujuan pemilik.
  Sertakan berkas lisensinya bila di-vendor.

### Dependensi & arsitektur
- Teknologi baru (framework, layanan, database, protokol) butuh **ADR** yang disetujui sebelum dipakai.
- Ikuti batas modul di ARCHITECTURE §3 (mis. driver board tidak mengimpor kode editor/UI).
- Blok baru: definisi, generator untuk setiap target yang didukung, metadata mode (`live`/`upload`), dan entri palet ditulis bersama.

## 4. Alur kerja

1. Cari butir di ROADMAP fase aktif (atau ID PRD yang diminta). Bila permintaan tidak ada di PRD, tanyakan apakah perlu ditambahkan.
2. Satu butir = satu branch & satu PR kecil. Pecah pekerjaan yang lebih dari ±3 hari.
3. Butir **Spike** = eksperimen terbatas waktu; hasilnya catatan di HARDWARE.md §7 / ADR, bukan kode produksi.
4. Perbarui dokumen yang terdampak dalam PR yang sama: status ROADMAP, PRD (bila perilaku berubah), ARCHITECTURE (bila struktur berubah), bagian 2 berkas ini (bila perintah berubah).
5. Commit dengan pesan berbahasa Indonesia: baris pertama ringkas (≤ 72 karakter), isi menjelaskan *kenapa*.
6. Jangan push ke `main` langsung; jangan force-push branch orang lain; jangan membuat PR tanpa diminta pemilik.

## 5. Definisi selesai (Definition of Done)

- [ ] Memenuhi kriteria penerimaan di PRD/ROADMAP untuk butir tersebut
- [ ] `npm test` lulus; tes baru menutup perilaku baru/bug yang diperbaiki
- [ ] Tidak ada error/peringatan konsol baru; dicek di desktop & ponsel
- [ ] Data pengguna divalidasi & di-escape; tidak ada rahasia di klien
- [ ] Dokumen terkait diperbarui (ROADMAP status, PRD, ARCHITECTURE, AGENTS.md)
- [ ] Untuk hardware: checklist HARDWARE.md §6 atau label "belum diuji di board nyata"

## 6. Hal yang sering salah (pelajaran dari audit Desember 2026)

- Generator Blockly butuh **fungsi bantu** (`gen.definitions_`, mis. `mathRandomInt`) — sertakan saat kompilasi.
- Blockly hanya menyimpan variabel yang dipakai blok; `saveCur()` sengaja menyimpan semua variabel.
- Memuat workspace harus mematikan event (`Blockly.Events.disable()`) agar tidak masuk undo / tidak menandai proyek berubah.
- Nama kelas CSS toolbox Blockly berubah antar versi mayor; cek tampilan palet setelah upgrade.
- Elemen dropdown di header butuh `z-index` di atas area kerja (pernah tertutup editor).
- `localStorage` bisa penuh/diblokir: selalu tangani kegagalan simpan dan beri tahu pengguna.
