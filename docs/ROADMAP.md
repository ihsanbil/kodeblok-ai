# Roadmap KodeBlok

> Urutan kerja dari kondisi sekarang sampai visi di [PRD](PRD.md). Setiap fase punya **kriteria keluar**:
> fase berikutnya baru dimulai setelah kriteria fase sebelumnya terpenuhi.
>
> Perkiraan durasi sangat kasar, dengan asumsi 1 pengembang paruh waktu dibantu agen AI.
> Perbarui kolom Status setiap selesai satu butir.

Legenda status: ⬜ belum · 🟨 berjalan · ✅ selesai · ⛔ diblokir

## Ringkasan

| Fase | Tema | Hasil utama | Perkiraan |
| --- | --- | --- | --- |
| 0 | Fondasi | Kode modular TypeScript, format proyek v2, PWA, CI, staging | 2–4 minggu |
| 1 | micro:bit Live (USB) | Colok micro:bit → blok hardware → berinteraksi dengan sprite | 3–5 minggu |
| 2 | micro:bit Upload + Bluetooth | Program ditanam ke micro:bit, panel Python, simulator, Bluetooth | 3–5 minggu |
| 3 | Akun & kelas | Guru, siswa (tanpa email), kelas, cloud save, tugas, penilaian | 5–8 minggu |
| 4 | Board lain | ESP32, Arduino Uno/Nano (Live + Upload), opsional Pico | 6–10 minggu |
| 5 | Robot kit & ML | 2–3 robot kit milik guru, pelatih model gambar/suara | 4–8 minggu |
| 6 | Konten & komunitas kelas | Modul pelajaran, tutorial interaktif, galeri kelas, paint, impor .sb3 | berkelanjutan |

Urutan ini sengaja menaruh micro:bit **sebelum** akun: micro:bit adalah pembeda utama dan tidak butuh backend,
sehingga bisa langsung dipakai di kelas sambil akun dikembangkan.

---

## Fase 0 — Fondasi

Tujuan: kode siap tumbuh tanpa mengubah perilaku yang dilihat pengguna.

| # | Pekerjaan | Status |
| --- | --- | --- |
| 0.1 | Setujui ADR-0001 (mesin sendiri) & ADR-0004 (Vite + TypeScript) | ✅ |
| 0.2 | Siapkan Vite + TypeScript (`strict`), ESLint, Prettier; Blockly & plugin dari npm (bukan file vendor) | ✅ |
| 0.3 | Pecah `js/app.js` ke modul `src/` sesuai [ARCHITECTURE](ARCHITECTURE.md) §3, satu modul per PR, tes e2e tetap hijau | ✅ |
| 0.4 | Format proyek v2 (`schemaVersion`), validasi dengan skema, migrasi dari format v1 (localStorage & file salinan lama) | ✅ |
| 0.5 | Simpan/buka proyek sebagai file `.kbk` (unduh/unggah), selain salin-tempel teks | ✅ |
| 0.6 | Unit test (Vitest) untuk runtime, validasi proyek, AI teks; e2e Playwright yang sudah ada dipindah ke `@playwright/test` | ✅ |
| 0.7 | PWA (service worker) — editor bisa dibuka offline | ✅ |
| 0.8 | Deploy otomatis: staging per branch + produksi dari `main` (GitHub Pages lewat branch `gh-pages`) | ✅ |
| 0.9 | Misi bawaan dipindah ke berkas data (`content/missions/*.json`) | ✅ |

**Kriteria keluar:** semua tes lama lulus di kode baru; ukuran unduhan pertama ≤ 2 MB (gzip); staging bisa diakses guru;
proyek lama di localStorage terbuka tanpa kehilangan apa pun.

## Fase 0B — Kelengkapan blok & tampilan (permintaan pemilik, 2026-12-09)

Tujuan: murid yang terbiasa Scratch/PictoBlox bisa membuat program yang sama di KodeBlok, dengan tampilan yang rapi di laptop dan tablet.
Urutan dikerjakan dari atas.

| # | Pekerjaan | Status |
| --- | --- | --- |
| 0B.1 | Blok inti setara Scratch: kloning, daftar (list), Blok Buatanku (prosedur), tampilan variabel/daftar di panggung, efek & lapisan, gaya putar, hadap/ke sprite atau mouse, jarak ke, tanggal/waktu, operator teks & matematika, kirim pesan dan tunggu, saat latar berganti, berhenti dengan pilihan, hentikan semua suara | ✅ |
| 0B.2 | Desain ulang editor: tata letak yang familier (palet kiri, panggung kanan atas, daftar sprite kanan bawah), blok lebih besar dan mudah dibaca, warna kategori konsisten, ikon & ilustrasi sendiri (tanpa menyalin aset/tampilan khas Scratch — ADR-0001) | ⬜ |
| 0B.3 | Tampilan tablet/Chromebook layar sentuh: target sentuh ≥ 44 px, seret blok nyaman, panggung layar penuh | ⬜ |
| 0B.4 | Paket blok game: tabrakan, latar bergulir, animasi kostum otomatis, timer game, level | ⬜ |
| 0B.5 | Ekstensi ala PictoBlox (kamera/deteksi wajah, pengenal suara, ML sederhana) — butuh ADR dulu (privasi anak, model lokal) | ⬜ |

Blok micro:bit dikerjakan di Fase 1 (di bawah) setelah 0B.1–0B.3.

Catatan 0B.1: kategori baru **Daftar** dan **Blok Buatanku**; variabel memakai kategori sendiri (`KB_VARS`). Kata "peubah" dari Blockly diganti "variabel". Klon dibatasi 300 per proyek dan hilang saat Berhenti. Tombol "Buat variabel/daftar" masih kecil — dibesarkan di 0B.2/0B.3.

**Kriteria keluar:** 10 proyek kelas yang biasa dibuat di Scratch (game tangkap, labirin, kuis, animasi cerita, piano, dll.) bisa dibuat ulang tanpa blok yang kurang; uji tampilan di laptop 1366×768, Chromebook, dan tablet Android 10".

## Fase 1 — micro:bit mode Live (USB)

| # | Pekerjaan | Status |
| --- | --- | --- |
| 1.1 | **Spike** (maks. 3 hari): uji `@microbit/microbit-connection` untuk flash + serial di Chrome Windows & ChromeOS; catat hasil di HARDWARE.md | ⬜ |
| 1.2 | Lapisan `hardware/core`: antarmuka `Transport`, `BoardDriver`, `HardwareExtension`, transport tiruan untuk tes | ⬜ |
| 1.3 | Firmware Live micro:bit (MicroPython `main.py` yang menjalankan protokol KSP), versi tercantum di firmware | ⬜ |
| 1.4 | Board Manager UI: pilih board, Hubungkan, status, pasang/perbarui firmware dengan bilah progres | ⬜ |
| 1.5 | Blok micro:bit Live: tombol A/B/A+B, layar LED (gambar, teks, piksel), akselerometer & gerakan, kompas, suhu, cahaya, pin digital/analog, suara (V2), logo sentuh (V2), mikrofon (V2) | ⬜ |
| 1.6 | Blok topi berbasis event: "saat tombol A ditekan", "saat micro:bit diguncang" | ⬜ |
| 1.7 | Penanganan putus/sambung ulang, pesan error berbahasa Indonesia, halaman bantuan koneksi | ⬜ |
| 1.8 | Contoh proyek: kendali sprite dengan kemiringan, pengukur suhu, game tombol | ⬜ |
| 1.9 | Uji manual di kelas nyata (checklist di HARDWARE.md §6) | ⬜ |

**Kriteria keluar:** US-1 di PRD terpenuhi di 3 jenis perangkat kelas; uji di ≥ 5 board micro:bit (V1 & V2) tanpa kegagalan;
tes otomatis driver dengan transport tiruan.

## Fase 2 — micro:bit Upload, simulator, Bluetooth

| # | Pekerjaan | Status |
| --- | --- | --- |
| 2.1 | Generator **MicroPython** dari blok (target upload); blok yang tidak didukung ditandai | ⬜ |
| 2.2 | Rakit `.hex` (MicroPython + `main.py`) dengan `@microbit/microbit-fs`; flash via WebUSB; cadangan "Unduh .hex" | ⬜ |
| 2.3 | Panel Kode: tampilkan Python hasil terjemahan (baca saja), bisa disalin | ⬜ |
| 2.4 | Simulator micro:bit di layar untuk mode Live (tanpa board fisik) | ⬜ |
| 2.5 | Blok "Fungsi saya" (prosedur) + klon sprite (PRD A5) | ⬜ |
| 2.6 | **Spike** Bluetooth: firmware Live berbasis MakeCode/CODAL dengan layanan UART BLE untuk tablet Android | ⬜ |
| 2.7 | Mode Live via Bluetooth (jika spike berhasil) | ⬜ |
| 2.8 | Fitur radio micro:bit di mode Upload (kirim/terima antar-board) | ⬜ |

**Kriteria keluar:** US-2 terpenuhi; 10 program contoh lulus uji upload otomatis (hex terbentuk & Python lulus pemeriksaan sintaks) dan uji manual di board.

## Fase 3 — Akun, kelas, tugas (Supabase)

| # | Pekerjaan | Status |
| --- | --- | --- |
| 3.1 | Setujui ADR-0002; buat proyek Supabase dev & prod; migrasi skema dari [ARCHITECTURE](ARCHITECTURE.md) §6 | ⬜ |
| 3.2 | Kebijakan RLS + tes RLS otomatis (siswa tidak bisa membaca proyek siswa lain, dsb.) | ⬜ |
| 3.3 | Login guru (email/Google), profil, persetujuan syarat & kebijakan privasi | ⬜ |
| 3.4 | Kelas + kode kelas; pembuatan akun siswa massal; kartu login (PDF/cetak dengan QR) | ⬜ |
| 3.5 | Login siswa (kode kelas + username + PIN) lewat Edge Function; reset PIN oleh guru | ⬜ |
| 3.6 | Penyimpanan cloud + sinkron offline (antrian lokal, versi, tanpa menimpa data diam-diam) | ⬜ |
| 3.7 | Riwayat versi & pemulihan | ⬜ |
| 3.8 | Tugas: buat dari template, tenggat, status kumpul, buka proyek siswa baca-saja, nilai + komentar | ⬜ |
| 3.9 | Dasbor guru per kelas; ekspor nilai CSV | ⬜ |
| 3.10 | Kebijakan privasi, formulir persetujuan orang tua, hapus akun & data | ⬜ |
| 3.11 | Audit keamanan (gunakan skill `security-audit`) sebelum dipakai siswa | ⬜ |

**Kriteria keluar:** US-3, US-4, US-5 terpenuhi; audit keamanan tanpa temuan kritis/tinggi terbuka; uji coba 1 kelas nyata selama 2 minggu.

## Fase 4 — Board lain

| # | Pekerjaan | Status |
| --- | --- | --- |
| 4.1 | **Spike ESP32**: `esptool-js` untuk memasang MicroPython; REPL via Web Serial | ⬜ |
| 4.2 | ESP32 Live (firmware KSP di MicroPython) + Upload (`main.py` via raw REPL) + blok GPIO, PWM/servo, ADC, sentuh, Wi-Fi dasar | ⬜ |
| 4.3 | **Spike Arduino**: Firmata via Web Serial (Live); upload hex via STK500 dari browser | ⬜ |
| 4.4 | Arduino Uno/Nano Live (StandardFirmata) | ⬜ |
| 4.5 | Generator C++ Arduino + **server kompilasi** (`arduino-cli` di kontainer, antrian, batas waktu, tanpa akses jaringan) | ⬜ |
| 4.6 | Arduino Upload: kompilasi di server → flash dari browser; cadangan unduh `.hex` | ⬜ |
| 4.7 | (Opsional) Raspberry Pi Pico/Pico W — memakai ulang driver MicroPython | ⬜ |
| 4.8 | Blok sensor/modul umum: ultrasonik, servo, LED RGB (NeoPixel), DHT, LCD I2C, buzzer | ⬜ |

**Kriteria keluar:** setiap board lulus checklist uji HARDWARE.md §6; board yang belum lulus tidak ditampilkan ke siswa (feature flag).

## Fase 5 — Robot kit & ML

| # | Pekerjaan | Status |
| --- | --- | --- |
| 5.1 | Guru memilih 2–3 kit yang **dimiliki** kelas (PRD Q3); riset pinout & protokolnya | ⬜ |
| 5.2 | Ekstensi kit sebagai lapisan di atas driver board (motor, sensor garis, ultrasonik, LED kit) | ⬜ |
| 5.3 | Pelatih model gambar & suara di browser (TensorFlow.js); model disimpan di proyek | ⬜ |
| 5.4 | Blok ML: "label kamera", "keyakinan", bisa dipadukan dengan board (mis. robot ikuti gestur) | ⬜ |
| 5.5 | (P2) Pose/wajah di browser | ⬜ |

## Fase 6 — Konten & komunitas kelas

Modul pelajaran buatan guru, tutorial interaktif, paket materi (10 panggung + 10 micro:bit), galeri kelas,
tautan orang tua, editor gambar kostum, impor sebagian `.sb3`, bahasa Inggris, asisten AI (opsional, PRD Q7).

---

## Cara memakai roadmap ini

1. Ambil butir paling atas yang belum selesai di fase aktif. Satu butir = satu branch/PR (pecah jika > 3 hari kerja).
2. Butir berlabel **Spike** dibatasi waktu; hasilnya catatan + keputusan (ADR bila mengubah arsitektur), bukan fitur jadi.
3. Ubah status di tabel ini dalam PR yang menyelesaikan butir tersebut.
4. Butir baru masuk lewat PRD dulu (ID + prioritas), lalu ditempatkan di fase.
