# ADR-0004: Vite + TypeScript, migrasi bertahap dari skrip statis

- Status: Diterima (disetujui pemilik produk 2026-12-09)
- Tanggal: 2026-12-09

## Konteks
Kode sekarang adalah tiga berkas JavaScript global tanpa build (±1.900 baris), dengan Blockly di `vendor/`.
Rencana ke depan (Supabase, pustaka hardware dari npm, banyak modul, tim/agen AI) butuh modul, tipe, dan bundling.

## Keputusan
- **Vite** sebagai build tool, **TypeScript `strict`**, Blockly & pustaka dari npm (hapus `vendor/` Blockly setelah migrasi; font tetap di-host sendiri).
- UI tetap **tanpa framework** di Fase 0 (DOM + modul TS). Evaluasi framework ringan (Preact/Lit) lewat ADR baru
  saat membangun dasbor guru di Fase 3, bila kebutuhan UI sudah jelas.
- Migrasi per modul: setiap langkah menjaga tes e2e tetap hijau; tidak ada "tulis ulang besar".

## Konsekuensi
- Perlu langkah build (`npm run build`) dan hosting statis untuk hasil build; tidak lagi cukup membuka `index.html`.
  Untuk kelas offline, hasil build tetap bisa dibuka lewat PWA atau server lokal.
- Tipe membantu agen AI dan pengembang menghindari kesalahan antarmodul.
