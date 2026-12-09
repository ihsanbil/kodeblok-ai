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

Buka `index.html` di browser. Tidak perlu build, server, atau koneksi internet:
Blockly 13.5.1 (plus plugin `@blockly/field-colour`) dan font sudah disertakan di folder `vendor/`. Salin folder ini **utuh**
(termasuk `vendor/`) bila ingin memindahkannya ke komputer lain atau ke hosting statis.

Browser: Chrome/Edge, Firefox, dan Safari versi terbaru (Blockly resmi mendukung dua versi
terakhir browser utama). Browser lama mungkin tetap berjalan, tetapi tidak diuji.

Suara klik/tempel blok Blockly hanya berbunyi bila halaman disajikan lewat `http(s)://`
(mis. hosting statis atau `python3 -m http.server`); saat `index.html` dibuka langsung
(`file://`) suara editor itu dimatikan karena browser melarang `fetch` berkas lokal.
Suara di dalam proyek (blok Suara/Musik) tetap berfungsi di keduanya.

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

| Berkas | Isi |
| --- | --- |
| `index.html` | Kerangka halaman dan ikon |
| `css/app.css` | Tampilan |
| `js/lib.js` | Pustaka sprite, latar, suara |
| `js/blocks.js` | Definisi blok, generator kode, palet, daftar ekstensi |
| `js/app.js` | Runtime, panggung, panel, pustaka, misi, contoh, impor/ekspor |
| `tests/smoke.js` | Tes regresi end-to-end (Playwright) |
| `vendor/` | Blockly 13.5.1 + plugin field-colour (Apache-2.0) dan font (SIL OFL 1.1), beserta lisensinya |

### Memperbarui Blockly

Unduh paket `blockly` dan `@blockly/field-colour` versi yang sama dari npm, lalu salin
`blockly_compressed.js`, `blocks_compressed.js`, `javascript_compressed.js`, `msg/id.js`,
dan folder `media/` ke `vendor/blockly/`, serta `dist/index.js` plugin ke
`vendor/blockly/plugins/field-colour.js`. Jalankan `npm test`: tes memeriksa versi, plugin
warna, dan tidak adanya peringatan/error konsol.

## Tes

```bash
npm install
npx playwright install chromium   # sekali saja
npm test
```

Tes berjalan sepenuhnya offline dan memeriksa: semua contoh proyek berjalan tanpa error,
menu bisa diklik, impor proyek berbahaya ditolak, misi tidak bisa didapat tanpa mengubah
kode, dan regresi lain yang pernah ditemukan. Tes yang sama berjalan otomatis di GitHub Actions.

## Lisensi

Belum ditentukan untuk kode KodeBlok sendiri. Komponen pihak ketiga di `vendor/` memakai
lisensinya masing-masing (lihat berkas LICENSE/OFL di sana).
