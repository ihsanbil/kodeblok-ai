# KodeBlok AI

Editor coding blok bergaya Scratch untuk siswa dan umum: susun blok, jalankan, dan lihat sprite beraksi di panggung.

## Dokumen perencanaan

| Dokumen | Isi |
| --- | --- |
| [docs/PRD.md](docs/PRD.md) | Kebutuhan produk: pengguna, fitur & prioritas, non-fungsional, risiko, keputusan terbuka |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Fase kerja 0–6 beserta kriteria keluar dan status |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arsitektur target, lapisan hardware, data model, keamanan, pengujian |
| [docs/HARDWARE.md](docs/HARDWARE.md) | Board & robot kit, dukungan browser, checklist uji hardware |
| [docs/adr/](docs/adr/) | Catatan keputusan arsitektur |
| [AGENTS.md](AGENTS.md) | Aturan kerja untuk agen AI & pengembang (dibaca Claude Code lewat CLAUDE.md) |

## Menjalankan

```bash
npm ci                              # sekali (Node 22)
npm run dev                         # server pengembangan di http://localhost:5173
npm run build && npm run preview    # versi produksi di http://localhost:4173
```

Hasil `npm run build` ada di `dist/` dan bisa di-host di hosting statis mana pun (jalur relatif, boleh di subfolder).
Semua aset (Blockly, font, ikon) di-host sendiri; tanpa CDN. Setelah kunjungan pertama, aplikasi bisa dibuka
**tanpa internet** (PWA) dan bisa dipasang ke layar utama Chromebook/Android.

Browser: Chrome/Edge, Firefox, dan Safari versi terbaru (Blockly resmi mendukung dua versi
terakhir browser utama). Browser lama mungkin tetap berjalan, tetapi tidak diuji.

Proyek tersimpan otomatis di browser (format v2). Menu **Berkas → Simpan ke berkas (.kbk)** mengunduh proyek
sebagai berkas yang bisa dibuka lagi lewat **Buka berkas…** di perangkat mana pun.

## Fitur

- Tab **Kode**, **Kostum/Latar**, dan **Suara**; banyak sprite dengan kode masing-masing.
- Pustaka sprite (SVG), latar (digambar dengan canvas), dan suara (disintesis dengan WebAudio), semuanya tanpa unduhan.
- Unggah gambar sendiri (diubah jadi PNG maks. 220 px).
- Ekstensi: Pena, Musik, Bicara (Web Speech), AI Teks, Robot Virtual, Bentuk & Teks, Skor & Nyawa, Fisika Game.
- 8 misi belajar, 8 contoh proyek, tur panduan, mode gelap, tampilan ponsel.
- Proyek tersimpan otomatis di browser (localStorage). Cadangkan lewat **Berkas → Salin proyek**.

## Tentang "AI Teks"

Ekstensi AI Teks adalah **AI sederhana berbasis aturan**: daftar kata positif/negatif,
kamus terjemahan ±40 kata (diganti kata per kata), daftar golongan kata, dan chatbot
berbasis pola. Tidak ada model pembelajaran mesin dan tidak ada data yang dikirim ke
internet. Cocok untuk mengenalkan ide klasifikasi teks, bukan untuk hasil yang akurat.

## Privasi

Aplikasi tidak memuat apa pun dari server luar dan tidak mengirim data. Proyek hanya
disimpan di browser pengguna. Di komputer bersama, gunakan **Berkas → Proyek kosong**
setelah selesai agar proyek tidak terlihat pengguna berikutnya.

## Struktur

| Folder | Isi |
| --- | --- |
| `src/main.ts` | Titik masuk: merangkai semua modul |
| `src/assets/` | Sprite, latar, suara, font |
| `src/blocks/`, `src/codegen/` | Katalog blok, pendaftaran ke Blockly, generator JavaScript |
| `src/runtime/` | Mesin eksekusi dan gambar panggung |
| `src/editor/` | Area kerja Blockly, tema, palet |
| `src/project/` | Validasi, format v2 + migrasi v1, berkas `.kbk` |
| `src/content/`, `content/missions/` | Misi dan contoh proyek |
| `src/app/`, `src/ui/` | Proyek yang terbuka dan antarmuka (panel, pustaka, menu, tur) |
| `tests/unit/`, `tests/e2e/` | Vitest; @playwright/test (desktop & ponsel) |
| `.github/workflows/` | `test.yml` (CI), `deploy.yml` (GitHub Pages: produksi + staging per branch) |

Blockly, plugin, dan pesan bahasa Indonesia diimpor dari npm (versi terkunci di `package-lock.json`).
Untuk memperbarui: `npm install blockly@<versi> @blockly/field-colour@<versi> -E`, lalu `npm test`.

## Tes

```bash
npx playwright install chromium   # sekali saja
npm test                          # typecheck, lint+format, unit, build, e2e
```

Tes e2e memblokir semua akses internet selain server lokal dan memeriksa: semua contoh proyek berjalan tanpa error,
menu bisa diklik, impor proyek berbahaya ditolak, misi tidak bisa didapat tanpa mengubah kode, migrasi proyek lama,
berkas `.kbk`, mode offline, tampilan ponsel, dan regresi lain yang pernah ditemukan.

## Deploy

`deploy.yml` menerbitkan hasil build ke branch `gh-pages` setelah tes lulus: `main` → akar situs (produksi),
branch lain → `preview/<nama-branch>/` (staging, dihapus saat branch dihapus). Aktifkan sekali di
**Settings → Pages → Source: Deploy from a branch → `gh-pages` / root**.

## Lisensi

Belum ditentukan untuk kode KodeBlok sendiri. Dependensi npm memakai lisensinya masing-masing
(Blockly & plugin: Apache-2.0; fflate: MIT). Font di `src/assets/fonts/` memakai SIL OFL 1.1 (lihat `OFL.txt`).
