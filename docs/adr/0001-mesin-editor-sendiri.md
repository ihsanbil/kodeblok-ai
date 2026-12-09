# ADR-0001: Mesin editor sendiri di atas Blockly, bukan fork Scratch

- Status: Diusulkan (menunggu persetujuan pemilik produk)
- Tanggal: 2026-12-09

## Konteks
KodeBlok ingin terasa familiar bagi siswa Scratch/PictoBlox dan mendukung banyak board. Ada dua jalan:
melanjutkan mesin sendiri (Blockly 13 + runtime panggung buatan sendiri, sudah berjalan) atau mem-fork editor Scratch 3
seperti yang dilakukan beberapa produk lain.

Fakta yang dicek 2026-12-09 di npm: `scratch-gui`, `@scratch/scratch-gui`, dan `scratch-vm` berlisensi **AGPL-3.0-only**.

## Pilihan yang dipertimbangkan

| | A. Mesin sendiri (Blockly) | B. Fork editor Scratch 3 |
| --- | --- | --- |
| Lisensi | Bebas memilih (Blockly Apache-2.0) | AGPL-3.0: seluruh kode situs (termasuk modifikasi) wajib dibuka ke pengguna |
| Kompatibilitas `.sb3` | Tidak, kecuali impor sebagian (P2) | Penuh |
| Fitur awal | Lebih sedikit, harus dibangun | Sangat lengkap |
| Ukuran & kerumitan kode | Kecil, dipahami penuh | Sangat besar, banyak lapisan lama |
| Identitas & merek | Bebas | Tampilan mirip Scratch; harus mengganti merek dan aset Scratch |
| Integrasi hardware & kelas | Dirancang sejak awal | Harus menyesuaikan arsitektur ekstensi Scratch |

## Keputusan (usulan)
Pilih **A**: lanjutkan mesin sendiri di atas Blockly. Jangan menyalin kode, aset (gambar, suara, kostum), atau
tampilan khas Scratch/PictoBlox. Kebutuhan memakai proyek Scratch lama dipenuhi lewat impor sebagian `.sb3` (PRD A7).

## Konsekuensi
- Kontrol penuh atas lisensi, merek, performa, dan integrasi kelas/hardware.
- Fitur standar Scratch (prosedur, klon, editor gambar, dll.) harus dibangun sendiri → masuk roadmap.
- Siswa tidak bisa membuka proyek Scratch secara utuh.
- Bila pemilik produk memilih B, ADR ini ditolak dan Fase 0 di roadmap harus ditulis ulang.
