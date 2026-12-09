# PRD — KodeBlok

> Product Requirements Document. Dokumen hidup: perbarui setiap kali ada keputusan produk.
> Status: **Draf v0.1** · Pemilik produk: pengajar Scratch & PictoBlox (pemilik repo) · Terakhir diubah: 2026-12-09

Dokumen terkait: [ROADMAP](ROADMAP.md) · [ARCHITECTURE](ARCHITECTURE.md) · [HARDWARE](HARDWARE.md) · [ADR](adr/) · [AGENTS.md](../AGENTS.md)

---

## 1. Ringkasan

KodeBlok adalah studio coding blok berbasis web untuk kelas coding anak dan remaja di Indonesia.
Guru dan siswa bisa membuat animasi, game, cerita interaktif, dan proyek **perangkat keras**
(micro:bit, lalu ESP32, Arduino, dan robot kit) dari satu website, dalam Bahasa Indonesia.
Website ini juga punya akun guru dan siswa, kelas, tugas, dan penyimpanan cloud.

Kondisi saat ini: editor blok + panggung + ekstensi dasar sudah jalan sebagai aplikasi statis
(Blockly 13, tanpa backend, tanpa hardware). Lihat README.

## 2. Latar belakang & masalah

Guru mengajar dengan beberapa alat sekaligus, dan tiap alat punya kekurangan:

| Alat | Kelebihan | Masalah di kelas |
| --- | --- | --- |
| Scratch | Familiar, komunitas besar | Hardware terbatas (micro:bit hanya mode live, butuh Scratch Link di beberapa OS); tidak ada manajemen kelas yang cocok untuk kursus |
| PictoBlox | Banyak board & AI/ML | Aplikasi desktop harus diinstal; fitur penting berbayar; tidak bisa disesuaikan dengan kurikulum guru |
| MakeCode (micro:bit) | Upload ke micro:bit sangat baik | Tidak ada panggung/sprite; beda tampilan dengan Scratch sehingga siswa harus belajar ulang |

Masalah utama yang ingin diselesaikan:
1. Guru tidak punya **satu tempat** untuk materi, proyek siswa, dan hardware.
2. Guru tidak bisa **melihat dan menilai pekerjaan siswa** dengan mudah (proyek tersebar di laptop siswa).
3. Siswa harus **berpindah alat** saat masuk ke materi hardware.
4. Instalasi aplikasi desktop di lab sekolah sering tidak diizinkan atau lama.

## 3. Visi

> "Buka browser, login dengan kode kelas, colok micro:bit, mulai coding — dalam Bahasa Indonesia."

## 4. Tujuan & bukan-tujuan

**Tujuan**
- G1. Siswa bisa membuat proyek panggung (sprite) dan proyek hardware di editor yang sama.
- G2. micro:bit V1/V2 bisa dipakai dalam **mode Live** dan **mode Upload** tanpa instal aplikasi (Chrome/Edge).
- G3. Guru bisa membuat kelas, membagikan tugas, melihat proyek siswa, dan memberi nilai/umpan balik.
- G4. Arsitektur hardware siap menerima board dan robot kit baru tanpa merombak editor.
- G5. Tetap bisa dipakai saat internet kelas lambat atau putus (editor offline, sinkron saat online).

**Bukan tujuan (untuk saat ini)**
- N1. Menjadi komunitas publik seperti scratch.mit.edu (berbagi bebas ke internet, komentar publik).
- N2. Kompatibilitas penuh dengan file Scratch `.sb3` (impor sebagian bisa dipertimbangkan di P2).
- N3. Dukungan iPad/iPhone untuk koneksi hardware (browser Safari tidak mendukung WebUSB/Web Bluetooth/Web Serial).
- N4. Multi-sekolah dengan billing (platform publik). Data model disiapkan, fitur tidak dibangun.
- N5. Meniru tampilan, nama, atau aset Scratch/PictoBlox. Produk harus punya identitas sendiri.

## 5. Pengguna

| Persona | Deskripsi | Kebutuhan utama |
| --- | --- | --- |
| **Guru** (pemilik, juga admin) | Mengajar beberapa kelas/kursus, mengelola board fisik | Buat kelas & akun siswa cepat, bagikan tugas/template, lihat & nilai proyek, materi siap pakai |
| **Siswa SD** (8–12 th) | Baru mengenal coding, membaca masih lambat | Login tanpa email, blok besar dan jelas, panduan langkah demi langkah, hasil cepat terlihat |
| **Siswa SMP/SMA** (12–17 th) | Sudah bisa Scratch dasar | Hardware, game kompleks, melihat kode Python asli, tantangan |
| **Orang tua** (pasif) | Ingin melihat hasil anak | Tautan lihat-saja ke proyek anak (P2) |

Lingkungan kelas (dari guru): **Laptop/PC Windows, Chromebook, tablet Android**; browser Chrome/Edge;
internet kelas tidak selalu stabil; satu board dipakai bergantian oleh beberapa siswa.

## 6. Prinsip produk

1. **Anak dulu.** Setiap layar harus bisa dipahami siswa SD tanpa dibacakan guru.
2. **Tidak pernah kehilangan pekerjaan.** Simpan otomatis lokal + cloud; konflik tidak boleh menghapus data.
3. **Hardware harus terasa ajaib, bukan menakutkan.** Satu tombol "Hubungkan", pesan error yang menjelaskan langkah berikutnya.
4. **Privasi anak.** Data seminimal mungkin, tanpa iklan/pelacak, sesuai UU PDP No. 27/2022.
5. **Bertahap.** Rilis fitur kecil yang selesai, bukan banyak fitur setengah jadi.

## 7. Ruang lingkup fitur

Prioritas: **P0** = wajib untuk rilis fase terkait, **P1** = penting, **P2** = nanti.
Kolom Fase merujuk ke [ROADMAP](ROADMAP.md).

### A. Editor & runtime panggung (sudah ada, ditingkatkan)
| ID | Kebutuhan | Prio | Fase |
| --- | --- | --- | --- |
| A1 | Editor blok, panggung 480×360, sprite, kostum, latar, suara, ekstensi (sudah ada) | P0 | ✅ |
| A2 | Kode dipecah ke modul TypeScript + build Vite, tanpa mengubah perilaku | P0 | 0 |
| A3 | Format proyek v2 berversi + migrasi otomatis dari format lama | P0 | 0 |
| A4 | PWA: editor bisa dibuka offline setelah kunjungan pertama | P1 | 0 |
| A5 | Blok "Fungsi saya" (custom block/prosedur) dan klon sprite | P1 | 2 |
| A6 | Editor gambar kostum sederhana (paint) | P2 | 6 |
| A7 | Impor sebagian proyek Scratch `.sb3` (sprite, kostum, suara; blok yang didukung saja) | P2 | 6 |

### B. Hardware — umum
| ID | Kebutuhan | Prio | Fase |
| --- | --- | --- | --- |
| B1 | **Board Manager**: pilih board, tombol Hubungkan/Putuskan, status koneksi yang jelas | P0 | 1 |
| B2 | Kategori blok hardware muncul otomatis sesuai board yang dipilih | P0 | 1 |
| B3 | **Mode Live**: program jalan di browser, board sebagai sensor/aktuator, bisa berinteraksi dengan sprite | P0 | 1 |
| B4 | **Mode Upload**: program diterjemahkan ke kode board dan ditanam, board jalan tanpa komputer | P0 | 2 |
| B5 | Panel **Kode** menampilkan kode Python/C++ hasil terjemahan (baca saja; edit teks P2) | P1 | 2 |
| B6 | Simulator board di layar (bisa coba tanpa board fisik) | P1 | 2 |
| B7 | Panduan pemecahan masalah koneksi (kabel data vs kabel charger, driver, izin browser) | P0 | 1 |
| B8 | Pemasangan firmware otomatis saat board belum berfirmware KodeBlok | P0 | 1 |

### C. Board & robot kit (bertahap — lihat [HARDWARE](HARDWARE.md))
| ID | Board / kit | Live | Upload | Prio | Fase |
| --- | --- | --- | --- | --- | --- |
| C1 | micro:bit V2 & V1 (USB) | ✅ | ✅ MicroPython | P0 | 1–2 |
| C2 | micro:bit via Bluetooth (untuk tablet Android) | ✅ | – | P1 | 2 |
| C3 | ESP32 (DevKit umum) | ✅ | ✅ MicroPython | P1 | 4 |
| C4 | Arduino Uno / Nano | ✅ Firmata | ✅ C++ (butuh server kompilasi) | P1 | 4 |
| C5 | Raspberry Pi Pico / Pico W | ✅ | ✅ MicroPython | P2 | 4 |
| C6 | Robot kit berbasis micro:bit (2 kit pertama dipilih guru) | ✅ | ✅ | P1 | 5 |
| C7 | Robot kit berbasis ESP32/Arduino (dipilih guru) | ✅ | ✅ | P2 | 5 |

### D. Akun, kelas, dan tugas
| ID | Kebutuhan | Prio | Fase |
| --- | --- | --- | --- |
| D1 | Guru daftar/login (email + kata sandi atau Google) | P0 | 3 |
| D2 | Guru membuat kelas; sistem membuat **kode kelas** | P0 | 3 |
| D3 | Guru membuat akun siswa massal (nama → username + PIN/kata sandi gambar), cetak kartu login | P0 | 3 |
| D4 | Siswa login dengan kode kelas + username + PIN, **tanpa email** | P0 | 3 |
| D5 | Proyek tersimpan di cloud, sinkron otomatis, tetap bisa dikerjakan offline | P0 | 3 |
| D6 | Guru membuat **tugas** dari template proyek, dengan tenggat | P0 | 3 |
| D7 | Siswa mengumpulkan tugas; guru membuka proyek siswa (baca saja), memberi nilai & komentar | P0 | 3 |
| D8 | Riwayat versi proyek (pulihkan versi sebelumnya) | P1 | 3 |
| D9 | Galeri kelas (hanya anggota kelas yang bisa melihat) | P1 | 6 |
| D10 | Tautan lihat-saja untuk orang tua | P2 | 6 |
| D11 | Ekspor nilai ke CSV/Excel | P1 | 3 |

### E. Kurikulum & misi
| ID | Kebutuhan | Prio | Fase |
| --- | --- | --- | --- |
| E1 | Misi bawaan (sudah ada) dipindah ke data, bukan kode | P1 | 0 |
| E2 | Guru menyusun **modul pelajaran**: langkah-langkah dengan teks, gambar, dan proyek awal | P1 | 6 |
| E3 | Tutorial interaktif di dalam editor (sorot blok, cek otomatis per langkah) | P1 | 6 |
| E4 | Paket materi siap pakai: 10 pelajaran panggung + 10 pelajaran micro:bit | P1 | 6 |

### F. AI & ML
| ID | Kebutuhan | Prio | Fase |
| --- | --- | --- | --- |
| F1 | AI Teks berbasis aturan (sudah ada, diberi label jujur) | P0 | ✅ |
| F2 | **Pelatih model gambar/suara** di browser (kamera/mikrofon, data tidak keluar dari perangkat) | P1 | 5 |
| F3 | Blok pengenalan pose/wajah di browser | P2 | 5 |
| F4 | Asisten AI berbasis LLM untuk siswa, lewat server dengan filter keamanan & kuota; bisa dimatikan guru | P2 | 6 |

## 8. User story utama & kriteria penerimaan

**US-1 (micro:bit Live).** Sebagai siswa, saya menekan "Hubungkan micro:bit", memilih board di dialog browser,
lalu blok "saat tombol A ditekan" menggerakkan sprite.
- Dari board tercolok sampai sprite bergerak ≤ 30 detik, termasuk pemasangan firmware pertama kali.
- Bila board belum berfirmware, aplikasi menawarkan pemasangan dengan bilah progres.
- Bila kabel dicabut, status berubah jadi "Terputus" dalam ≤ 2 detik dan program tidak crash.
- Bekerja di Chrome & Edge (Windows, ChromeOS). Di browser yang tidak mendukung, muncul penjelasan dan saran.

**US-2 (micro:bit Upload).** Sebagai siswa, saya menyusun program micro:bit lalu menekan "Upload";
setelah kabel dicabut dan board diberi baterai, program tetap jalan.
- Panel Kode menampilkan MicroPython yang setara.
- Bila WebUSB tidak tersedia, tersedia tombol "Unduh .hex" + petunjuk seret ke drive MICROBIT.
- Blok yang tidak didukung mode Upload (mis. blok sprite) ditandai dan menghalangi upload dengan pesan jelas.

**US-3 (kelas).** Sebagai guru, saya membuat kelas "Robotik Sabtu", mengetik 20 nama siswa, lalu mencetak kartu login.
- Selesai ≤ 3 menit. Kartu berisi kode kelas, username, PIN, dan QR.
- Siswa tidak membutuhkan email. Guru bisa mengatur ulang PIN.

**US-4 (tugas).** Sebagai guru, saya membagikan tugas dari proyek template; saya melihat siapa yang sudah mengumpulkan,
membuka proyeknya, menjalankannya, lalu memberi nilai dan komentar.
- Proyek siswa terbuka baca-saja (perubahan guru tidak menimpa milik siswa).
- Siswa melihat nilai & komentar di proyeknya.

**US-5 (offline).** Sebagai siswa, saat Wi-Fi putus saya tetap bisa bekerja; saat tersambung lagi, pekerjaan tersinkron tanpa kehilangan data.

## 9. Kebutuhan non-fungsional

| Area | Kebutuhan |
| --- | --- |
| Browser | Chrome & Edge versi terbaru di Windows/ChromeOS/Android: semua fitur. Firefox/Safari: editor jalan, hardware tidak (dengan pesan penjelas). |
| Performa | Editor siap dipakai ≤ 3 dtk di laptop sekolah (4 GB RAM) pada kunjungan kedua; panggung 60 fps untuk ≤ 12 sprite. |
| Offline | Editor & proyek lokal berfungsi tanpa internet (PWA). Tidak ada CDN pihak ketiga. |
| Keandalan | Simpan otomatis ≤ 2 dtk setelah perubahan; tidak ada kehilangan data saat tab ditutup/koneksi putus. |
| Keamanan | Semua data berbasis akun dilindungi Row Level Security; validasi semua proyek yang dimuat; tidak ada rahasia di kode klien. |
| Privasi | Akun siswa tanpa email; hanya nama tampilan + username. Tanpa iklan/analitik pihak ketiga. Persetujuan orang tua/wali untuk siswa di bawah umur sesuai UU PDP No. 27/2022. Guru bisa menghapus akun & data siswa. |
| Aksesibilitas | Kontras WCAG AA, navigasi keyboard untuk UI utama, ukuran target sentuh ≥ 40 px. |
| Bahasa | Bahasa Indonesia (utama). Struktur i18n disiapkan untuk Inggris (P2). |
| Biaya | Fase awal muat dalam paket gratis/rendah Supabase + hosting statis gratis. |
| Kualitas | Setiap fitur punya tes otomatis; driver hardware diuji dengan transport tiruan + daftar uji manual pada board nyata. |

## 10. Metrik keberhasilan

| Metrik | Target 3 bulan setelah Fase 3 |
| --- | --- |
| Siswa aktif mingguan di kelas guru | ≥ 80% siswa terdaftar |
| Waktu rata-rata "colok micro:bit → program jalan" | ≤ 30 detik |
| Sesi kelas tanpa kendala teknis yang menghentikan pelajaran | ≥ 90% |
| Proyek hilang yang dilaporkan | 0 |
| Waktu guru menilai satu tugas | ≤ 1 menit per siswa |

## 11. Risiko & mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Scope "banyak board + robot kit" terlalu besar | Tidak ada yang selesai | Fase ketat: micro:bit sampai matang dulu; board baru hanya setelah kriteria keluar fase terpenuhi |
| Pustaka JS untuk Arduino tidak terawat (update terakhir 2022) | Upload Arduino gagal/rapuh | Spike teknis sebelum Fase 4; opsi cadangan: server kompilasi + unduh file |
| Perbedaan driver USB di Windows lama | Board tidak terdeteksi | Panduan driver, uji di laptop sekolah nyata |
| Tablet Android tidak mendukung USB dengan baik | Siswa tablet tidak bisa hardware | Prioritaskan Bluetooth untuk micro:bit (C2) |
| Data anak bocor | Hukum & kepercayaan | RLS, audit keamanan per fase, data minimal |
| Fork/penyalinan kode Scratch (AGPL-3.0) | Seluruh situs wajib open source AGPL | Mesin sendiri di atas Blockly (ADR-0001); jangan menyalin kode/aset Scratch |
| Merek dagang (Scratch, PictoBlox, micro:bit, nama kit) | Teguran hukum | Gunakan nama hanya untuk menyebut kompatibilitas; ikuti pedoman merek micro:bit |
| Ketergantungan pada satu pengembang | Proyek berhenti | Dokumentasi (dokumen ini, AGENTS.md, ADR), tes otomatis, kode modular |

## 12. Keputusan terbuka (perlu jawaban pemilik produk)

| # | Pertanyaan | Dampak | Usulan |
| --- | --- | --- | --- |
| Q1 | Nama produk & domain final (tetap "KodeBlok AI"?) | Branding, domain, email | Cek ketersediaan domain & merek sebelum Fase 3 |
| Q2 | Lisensi kode KodeBlok (tertutup / MIT / AGPL) | Siapa boleh memakai ulang | Tertutup selama belum ada rencana komunitas |
| Q3 | Robot kit apa yang **dimiliki** guru sekarang? | Urutan Fase 5 | Mulai dari kit yang sudah ada di kelas |
| Q4 | Login siswa: PIN angka atau kata sandi gambar? | UX siswa SD | PIN 4–6 digit + opsi gambar untuk kelas kecil |
| Q5 | Berapa lama data siswa disimpan setelah kursus selesai? | Privasi | 12 bulan lalu dihapus, dengan peringatan ke guru |
| Q6 | Anggaran bulanan hosting/backend | Pilihan paket | ≤ Rp 500 rb/bulan sampai ≥ 200 siswa aktif |
| Q7 | Perlu asisten AI berbasis LLM? (biaya per pemakaian + risiko konten) | Fase 6 | Opsional, dimatikan default |

## 13. Glosarium

- **Mode Live**: program dijalankan oleh browser; board terhubung terus (USB/Bluetooth) sebagai sensor & aktuator.
- **Mode Upload**: program diterjemahkan ke bahasa board (MicroPython/C++) lalu ditanam ke board; board berjalan sendiri.
- **Firmware KodeBlok**: program kecil di board yang menerima perintah dari browser pada mode Live.
- **Driver board**: modul kode yang tahu cara terhubung, memasang firmware, dan mengunggah program ke satu jenis board.
- **Transport**: jalur komunikasi fisik (WebUSB, Web Serial, Web Bluetooth).
- **RLS**: Row Level Security di Postgres; aturan siapa boleh membaca/mengubah baris data.
