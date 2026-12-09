# Hardware di KodeBlok

> Rencana dukungan board & robot kit, batasan browser, dan cara menguji.
> Informasi bertanda **[spike]** belum dibuktikan di proyek ini dan wajib diuji sebelum dibangun.
> Hasil spike dicatat di §7.

## 1. Dukungan browser (Web API hardware)

| API | Chrome/Edge Windows | ChromeOS | Chrome Android | Firefox | Safari (Mac/iPad/iPhone) |
| --- | --- | --- | --- | --- | --- |
| WebUSB | ✅ | ✅ | ✅ (kabel OTG) [spike] | ❌ | ❌ |
| Web Serial | ✅ | ✅ | ⚠️ terbatas [spike] | ❌ | ❌ |
| Web Bluetooth | ✅ | ✅ | ✅ | ❌ | ❌ |

Konsekuensi:
- Perangkat kelas (Windows, Chromebook, Android) tercakup selama memakai **Chrome atau Edge**.
- Tablet Android: andalkan **Bluetooth** untuk micro:bit; USB dianggap bonus sampai terbukti.
- Browser lain: editor & panggung tetap jalan; tombol Hubungkan menampilkan penjelasan + tombol "Unduh .hex" bila board mendukung.
- Semua API ini hanya jalan di **HTTPS** atau `localhost`, dan dialog pilih perangkat harus dipicu klik pengguna.

## 2. Matriks board

| Board | Fase | Live | Upload | Transport | Firmware Live | Catatan |
| --- | --- | --- | --- | --- | --- | --- |
| micro:bit V2 | 1–2 | KSP | MicroPython | WebUSB (DAPLink), BLE | MicroPython + `main.py` KSP (USB); CODAL/MakeCode + UART BLE [spike] | Speaker, mikrofon, logo sentuh |
| micro:bit V1 | 1–2 | KSP | MicroPython | WebUSB | sama, versi hemat memori | RAM 16 KB: firmware harus kecil |
| ESP32 DevKit | 4 | KSP | MicroPython | Web Serial | MicroPython (dipasang via `esptool-js`) + `main.py` KSP | Windows mungkin butuh driver CP210x/CH340 |
| Arduino Uno/Nano | 4 | Firmata | C++ (server kompilasi) | Web Serial | StandardFirmata | Klon dengan CH340 butuh driver; bootloader Nano lama beda baud |
| Raspberry Pi Pico/W | 4 (opsional) | KSP | MicroPython | Web Serial | MicroPython (UF2 dipasang manual sekali) | Pasang UF2 tidak bisa dari browser: unduh + seret |

## 3. micro:bit (prioritas pertama)

**Live via USB (Fase 1)**
1. Siswa klik Hubungkan → dialog WebUSB → pilih "BBC micro:bit CMSIS-DAP".
2. Driver membaca versi board (V1/V2) dan mengirim `0 hello 1` lewat serial.
3. Tidak ada jawaban / versi lama → status `needs-firmware` → tawarkan pemasangan (flash `.hex` MicroPython + `main.py` KSP, ±10–20 dtk).
4. Setelah `ready`: berlangganan tombol & akselerometer, event diteruskan ke runtime.

**Upload (Fase 2):** generator MicroPython → `microbit-fs` merakit hex universal (V1+V2) → flash WebUSB, atau unduh `.hex`
untuk diseret ke drive `MICROBIT`. Pustaka resmi micro:bit Educational Foundation: `@microbit/microbit-connection`,
`@microbit/microbit-fs`, `@microbit/microbit-universal-hex` (cek lisensi `microbit-connection` saat spike: metadata npm tidak mencantumkannya).

**Bluetooth (Fase 2) [spike]:** MicroPython di micro:bit **tidak** mendukung Bluetooth. Jalur yang perlu diuji: firmware
berbasis MakeCode/CODAL dengan layanan UART Bluetooth yang memakai protokol KSP yang sama. Pemasangan firmware tetap lewat USB atau seret `.hex`.

**Blok micro:bit (Fase 1–2):** tombol A/B/A+B · LED (gambar bawaan, teks berjalan, piksel, kecerahan) · gerakan (guncang, miring, jatuh)
· akselerometer x/y/z · kompas · suhu · cahaya · pin digital/analog/PWM · sentuh pin · speaker & melodi (V2) · logo sentuh (V2)
· level suara mikrofon (V2) · radio (Upload).

## 4. Board lain (Fase 4)

- **ESP32:** pasang MicroPython sekali lewat `esptool-js` (resmi Espressif, Apache-2.0). Live: `main.py` KSP. Upload: tulis `main.py` via raw REPL. Blok: GPIO, PWM/servo, ADC, sentuh kapasitif, NeoPixel, Wi-Fi dasar (P2).
- **Arduino Uno/Nano:** Live memakai **Firmata** (protokol standar, sketsa StandardFirmata). Upload butuh kompilasi C++ di **server** (`arduino-cli`), lalu flash STK500 dari browser. Pustaka JS yang ada (`stk500`, `avrgirl-arduino`, `firmata-io`) terakhir diperbarui 2022 dan berorientasi Node.js → **[spike]** wajib; cadangan: unduh `.hex` + petunjuk.
- **Pico:** memakai ulang driver MicroPython (KSP + raw REPL); pemasangan MicroPython lewat unduh UF2.

## 5. Robot kit (Fase 5)

Kit dibangun sebagai **ekstensi blok di atas driver board**, bukan driver baru, kecuali kit memakai firmware tertutup.
Urutan ditentukan oleh kit yang **dimiliki kelas** (PRD Q3).

| Kandidat | Board dasar | Kelayakan awal | Catatan |
| --- | --- | --- | --- |
| Kit mobil berbasis micro:bit (mis. Maqueen, Cutebot) | micro:bit | Tinggi | Motor & sensor lewat pin/I2C; ekstensi MakeCode sumber terbuka bisa jadi rujukan pinout |
| Kit berbasis ESP32/Arduino generik | ESP32/Arduino | Sedang | Tergantung modul motor driver |
| Kit dengan firmware/protokol khusus pabrikan | beragam | Rendah–tidak pasti | Perlu dokumentasi protokol resmi; jangan rekayasa balik firmware tertutup |

Sebut nama kit/merek hanya untuk menyatakan kompatibilitas ("kompatibel dengan …"), jangan dipakai sebagai nama fitur/produk.
Ikuti pedoman merek micro:bit Educational Foundation saat menyebut "micro:bit".

## 6. Checklist uji hardware manual (wajib sebelum rilis yang menyentuh driver/firmware)

Jalankan di: Windows 10/11 + Chrome, Windows + Edge, Chromebook, tablet Android (Bluetooth). Catat hasil di PR.

- [ ] Hubungkan board baru (tanpa firmware) → pemasangan firmware berhasil, bilah progres akurat.
- [ ] Hubungkan board dengan firmware versi lama → ditawari pembaruan.
- [ ] Semua blok sensor mengembalikan nilai masuk akal; semua blok aktuator bekerja.
- [ ] Event (tombol, guncang) memicu blok topi ≤ 100 ms terasa instan.
- [ ] Cabut kabel saat program berjalan → status "Terputus", tidak ada error tak tertangani; colok lagi → sambung ulang.
- [ ] Dua tab membuka board yang sama → pesan jelas, bukan crash.
- [ ] Upload program contoh → board jalan setelah dicabut (pakai baterai).
- [ ] Kabel hanya-daya (bukan kabel data) → pesan bantuan yang benar.
- [ ] Browser tidak didukung (Firefox) → penjelasan + alternatif.

## 7. Catatan hasil spike

| Tanggal | Spike | Hasil | Keputusan |
| --- | --- | --- | --- |
| – | – | – | – |
