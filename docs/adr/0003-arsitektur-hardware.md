# ADR-0003: Driver board + transport + protokol; MicroPython lebih dulu

- Status: Diterima (disetujui pemilik produk 2026-12-09)
- Tanggal: 2026-12-09

## Konteks
Pemilik produk ingin banyak board dan robot kit, dengan mode Live dan Upload. Tanpa arsitektur yang memisahkan
hal-hal ini, setiap board baru akan menyentuh editor, runtime, dan UI.

## Keputusan
1. Pisahkan tiga lapisan: **Transport** (WebUSB/Web Serial/Web Bluetooth), **BoardDriver** (koneksi, firmware, upload),
   dan **HardwareExtension** (blok + generator). Robot kit = ekstensi di atas driver board.
2. Mode Live memakai **KSP**, protokol teks sederhana buatan sendiri, untuk board yang menjalankan firmware MicroPython KodeBlok;
   Arduino memakai **Firmata** standar.
3. Mode Upload mengutamakan **MicroPython** (micro:bit, ESP32, Pico) karena tidak butuh kompilasi di server.
   C++ hanya untuk Arduino AVR, lewat server kompilasi.
4. Sensor di mode Live dibaca dari cache langganan, bukan permintaan per blok.
5. Setiap driver punya tes dengan `MockTransport`; board baru hanya tampil ke siswa setelah lulus checklist HARDWARE.md §6.

## Pilihan yang ditolak
- Satu protokol biner ringkas untuk semua board: lebih cepat tapi sulit di-debug dan tidak cocok untuk Arduino yang sudah punya Firmata.
- Menjalankan semua program di board (Upload saja): kehilangan interaksi board ↔ sprite yang jadi daya tarik utama.

## Konsekuensi
- Butuh firmware KodeBlok berversi untuk tiap board MicroPython, beserta alur pembaruan firmware.
- Bluetooth micro:bit memerlukan firmware berbeda (MicroPython micro:bit tidak mendukung BLE) — spike Fase 2.
- Server kompilasi Arduino menambah biaya & risiko keamanan; ditunda sampai Fase 4.
