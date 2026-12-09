# ADR-0002: Supabase untuk akun, database, dan penyimpanan

- Status: Diterima (disetujui pemilik produk 2026-12-09)
- Tanggal: 2026-12-09

## Konteks
PRD membutuhkan akun guru & siswa (siswa tanpa email), kelas, tugas, penilaian, dan penyimpanan proyek cloud,
dengan anggaran kecil dan satu pengembang.

## Pilihan yang dipertimbangkan
1. **Supabase** (Postgres + Auth + Storage + Edge Functions, RLS).
2. Firebase (Firestore + Auth + Storage).
3. Server sendiri (mis. Node/Express + Postgres) di VPS.

## Keputusan
Pilih **Supabase**: Postgres relasional cocok dengan data kelas/tugas/nilai; RLS memaksa aturan akses di database
sehingga bug di klien tidak membocorkan data siswa; ada paket gratis untuk mulai; bisa dijalankan lokal (`supabase start`);
data bisa dipindah karena standar Postgres. Pemilik sudah punya akses Supabase.

## Konsekuensi
- Setiap tabel wajib RLS + tes RLS; tidak ada tabel tanpa kebijakan.
- Login siswa tanpa email butuh Edge Function khusus (lihat ARCHITECTURE §6.3) dan tinjauan keamanan.
- Aplikasi tetap local-first: tanpa koneksi, editor jalan; Supabase hanya untuk akun & sinkron.
- Pilih region terdekat (Singapura) untuk latensi; catat lokasi data di kebijakan privasi.
