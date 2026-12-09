# KodeBlok AI

Editor coding blok bergaya Scratch untuk siswa dan umum: susun blok, jalankan, dan lihat sprite beraksi di panggung.

## Menjalankan

Buka `index.html` di browser. Tidak perlu build, server, atau koneksi internet:
Blockly 10.4.3 dan font sudah disertakan di folder `vendor/`. Salin folder ini **utuh**
(termasuk `vendor/`) bila ingin memindahkannya ke komputer lain atau ke hosting statis.

Browser yang didukung: Chrome/Edge 90+, Firefox 90+, Safari 14+.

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
| `vendor/` | Blockly (Apache-2.0) dan font (SIL OFL 1.1), beserta lisensinya |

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
