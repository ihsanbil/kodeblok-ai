# Arsitektur KodeBlok

> Arsitektur **target** beserta kondisi saat ini. Keputusan besar dicatat sebagai ADR di [`docs/adr/`](adr/).
> Bila kode menyimpang dari dokumen ini, perbaiki salah satunya dalam PR yang sama.

## 1. Kondisi saat ini (Desember 2026)

Setelah Fase 0:
- Vite + TypeScript (`strict`), titik masuk `src/main.ts`. Blockly 13.5.1 + `@blockly/field-colour` dari npm. Aset di-host sendiri; PWA (vite-plugin-pwa/Workbox).
- Modul TypeScript: `src/project/` (validasi `cleanDef`, format v2 + migrasi v1, `.kbk`, codec XML↔JSON Blockly),
  `src/content/missions.ts` (+ `content/missions/*.json`), `src/ai/text.ts`, `src/storage/local.ts`.
- **Belum dipecah:** runtime, panggung, dan UI masih di `src/app/legacy.js` (JS, ±870 baris, pindahan `js/app.js`),
  `src/app/blocks.js`, `src/app/lib.js`, berbagi objek `KB` (`src/app/kb.js`). Pemecahan ke `editor/`, `runtime/`,
  `codegen/`, `blocks/` sesuai §3 dilanjutkan bertahap (ROADMAP 0.3).
- Di memori, kode blok tiap target masih berupa XML; di penyimpanan/berkas memakai JSON Blockly (format v2, §5).
  Konversi dilakukan oleh `src/project/blockly-codec.ts`.
- Kode blok dikompilasi menjadi `AsyncFunction` yang memanggil objek `api` per sprite (lihat `makeApi`).
- Tes: Vitest (`tests/unit`) + @playwright/test (`tests/e2e`, terhadap `vite preview`, desktop & ponsel), lewat `npm test` dan GitHub Actions.

## 2. Gambaran target

```
┌──────────────────────────── Browser (Chrome/Edge) ─────────────────────────────┐
│  UI (app shell, editor, panggung, board manager, dasbor guru)                  │
│      │                                                                          │
│  editor/ (Blockly, palet, generator)   runtime/ (penjadwal skrip, sprite, render)│
│      │              │                          │                                 │
│      │        codegen: js | micropython | cpp  │ api hardware (mode Live)        │
│      │                                         ▼                                 │
│  project/ (format v2, validasi, migrasi)   hardware/ core ── drivers ── transports│
│      │                                         │ WebUSB / Web Serial / Web Bluetooth
│  storage/ (IndexedDB lokal + antrian sinkron)  ▼                                 │
└──────┼─────────────────────────────────── micro:bit · ESP32 · Arduino · kit ───┘
       │ HTTPS
┌──────▼───────────── Supabase ──────────────┐     ┌── Layanan opsional ──────────┐
│ Auth · Postgres + RLS · Storage · Edge Fn  │     │ Server kompilasi Arduino     │
│ (login siswa, undangan, ekspor nilai)      │     │ (arduino-cli, kontainer)     │
└────────────────────────────────────────────┘     │ Proksi LLM (Fase 6, opsional)│
                                                   └──────────────────────────────┘
```

Prinsip:
1. **Local-first.** Editor, runtime, dan hardware berjalan penuh di browser. Cloud hanya untuk akun, sinkron, dan kelas.
2. **Hardware dipisah dari editor.** Board baru = driver + ekstensi blok baru, tanpa mengubah editor/runtime.
3. **Satu sumber kebenaran per blok.** Definisi blok, generator untuk tiap target, dan mode yang didukung ditulis berdampingan.
4. **Teknologi membosankan.** TypeScript, Vite, Blockly, Supabase, Playwright. Tambahan teknologi butuh ADR.

## 3. Struktur folder target (Fase 0)

```
src/
  app/            # shell aplikasi, routing sederhana, layout, tema
  editor/         # injeksi Blockly, tema, palet dinamis, pengaturan workspace
  blocks/         # definisi blok per kategori: definisi + generator + metadata mode
    core/         # gerak, tampilan, suara, kontrol, sensor, operator, variabel
    ext/          # pena, musik, bicara, ai-teks, robot virtual, bentuk, skor, fisika
  runtime/        # compile(), penjadwal skrip, makeApi, render panggung, input
  codegen/        # generator target: js-runtime, micropython, arduino-cpp
  hardware/
    core/         # Transport, BoardDriver, HardwareExtension, registry, KSP client
    transports/   # webusb.ts, webserial.ts, webbluetooth.ts, mock.ts
    boards/       # microbit/, esp32/, arduino-uno/, pico/  (driver + firmware + blok)
    kits/         # ekstensi robot kit di atas board
  project/        # skema v2, validasi, migrasi, impor/ekspor .kbk
  storage/        # IndexedDB, antrian sinkron, autosave
  cloud/          # klien Supabase, repositori (projects, classes, assignments)
  content/        # misi, contoh proyek, pelajaran (data JSON)
  ai/             # AI teks berbasis aturan, pelatih ML (Fase 5)
  i18n/           # teks UI (id, en)
  assets/         # sprite SVG, latar, suara sintetis
firmware/         # sumber firmware board (MicroPython main.py, sketsa Arduino) + skrip build
supabase/         # migrations/*.sql, functions/*, tests RLS
tests/
  unit/           # Vitest
  e2e/            # Playwright
docs/
```

Aturan dependensi antar-modul (diperiksa lint): `blocks` → `runtime`/`codegen` antarmuka saja; `hardware/boards/*` tidak boleh
mengimpor `editor`/`app`; `runtime` tidak tahu Supabase; `cloud` tidak tahu Blockly.

## 4. Model eksekusi

### 4.1 Mode panggung / Live (sudah ada, diperluas)
- Setiap skrip berawal dari blok topi (event) dan dikompilasi menjadi `AsyncFunction(api, V)`.
- Penjadwal: loop menunggu frame hanya bila ada perubahan visual (`dirty`), selain itu jalan cepat sampai anggaran 12 ms.
- Blok hardware mode Live memanggil `api.hw.<board>.<perintah>()`, yang meneruskan ke driver board aktif.
- **Sensor dibaca dari cache.** Driver berlangganan data sensor dan menyimpan nilai terakhir. Blok reporter membaca cache (tanpa menunggu), sehingga loop game tidak tersendat latensi USB/BLE.
- Event dari board (tombol, guncang) memicu blok topi seperti event keyboard.

### 4.2 Mode Upload
- Workspace yang sama dikompilasi oleh generator target (`micropython` / `arduino-cpp`).
- Setiap blok mendeklarasikan target yang didukungnya; palet menyembunyikan blok yang tidak didukung target aktif, dan kompilasi menolak blok tidak didukung dengan pesan per blok.
- Hasil kompilasi ditampilkan di panel Kode, lalu diserahkan ke `driver.upload(program)`.

### 4.3 Metadata blok (contoh)
```ts
defineBlock({
  type: 'mb_led_show',
  category: 'microbit',
  message: 'tampilkan gambar %1',
  args: [{ type: 'field_dropdown', name: 'IMG', options: IMAGES }],
  modes: { live: true, upload: true },
  gen: {
    js:         b => `await api.hw.microbit.ledShow(${q(b.IMG)});`,
    micropython: b => `display.show(Image.${b.IMG})`,
  },
});
```

## 5. Lapisan hardware

### 5.1 Antarmuka inti
```ts
interface Transport {                       // satu koneksi fisik
  kind: 'webusb' | 'webserial' | 'webbluetooth' | 'mock';
  open(): Promise<void>;
  close(): Promise<void>;
  write(data: Uint8Array): Promise<void>;
  onData(cb: (chunk: Uint8Array) => void): () => void;
  onDisconnect(cb: () => void): () => void;
}

interface BoardDriver {
  id: string;                               // 'microbit', 'esp32', 'arduino-uno'
  name: string;
  transports: Transport['kind'][];          // urutan preferensi
  capabilities: { live: boolean; upload: boolean; firmware: boolean };
  connect(opts?: { transport?: Transport['kind'] }): Promise<Connection>;
}

interface Connection {
  state: 'connecting' | 'ready' | 'needs-firmware' | 'disconnected' | 'error';
  info: { board: string; firmwareVersion?: string; hardwareVersion?: string };
  installFirmware(onProgress: (p: number) => void): Promise<void>;
  call(cmd: string, ...args: (string | number)[]): Promise<string>;   // mode Live
  subscribe(sensor: string, periodMs: number): void;
  on(event: string, cb: (...a: string[]) => void): () => void;
  upload(program: CompiledProgram, onProgress: (p: number) => void): Promise<void>;
  disconnect(): Promise<void>;
}
```
Ekstensi kit (`hardware/kits/*`) hanya menambah blok dan memetakan ke perintah board (pin, I2C) —
tidak membuat transport sendiri, kecuali kit memakai firmware khusus (dibahas per kit di HARDWARE.md).

### 5.2 Protokol Live: KSP (KodeBlok Serial Protocol) — draf v1
Dipakai oleh firmware KodeBlok berbasis MicroPython (micro:bit, ESP32, Pico). Arduino memakai **Firmata** standar.

- Teks ASCII per baris, diakhiri `\n`, 115200 baud (USB). Mudah dibaca di serial monitor saat debugging.
- Permintaan: `<id> <perintah> <arg>...` → jawaban `<id> ok [nilai]` atau `<id> err <kode> [pesan]`.
- Event dari board: `! <nama> <arg>...` (mis. `! btn A down`, `! gesture shake`).
- Data langganan: `~ <sensor> <nilai>...` (mis. `~ accel -120 40 1010`).
- Jabat tangan: `0 hello 1` → `0 ok kodeblok <board> <versi-firmware> <versi-hw>`. Versi protokol tidak cocok → tawarkan perbarui firmware.
- Argumen berisi spasi dikutip dengan `"` dan escape `\"`.

Contoh: `12 led.show HEART` · `13 pin.write 0 1` · `14 sub accel 50` · `15 sound.play GIGGLE`.
Spesifikasi lengkap ditulis di `firmware/PROTOCOL.md` saat Fase 1.

### 5.3 Upload
| Board | Bahasa | Cara | Pustaka |
| --- | --- | --- | --- |
| micro:bit | MicroPython | Rakit `.hex` universal (MicroPython + `main.py`) → flash WebUSB (DAPLink) atau unduh | `@microbit/microbit-fs`, `@microbit/microbit-connection` |
| ESP32 / Pico | MicroPython | Tulis `main.py` lewat raw REPL (Web Serial); firmware MicroPython dipasang sekali | `esptool-js` (pasang firmware ESP32) |
| Arduino Uno/Nano | C++ | Kompilasi di server (`arduino-cli`) → flash STK500 lewat Web Serial atau unduh `.hex` | spike Fase 4 |

## 6. Data & backend (Supabase, Fase 3)

### 6.1 Skema (sketsa — migrasi final di `supabase/migrations/`)
```sql
profiles      (id uuid pk = auth.users.id, role text check (role in ('teacher','student')),
               display_name text not null, username text, created_at timestamptz default now())
classes       (id uuid pk, teacher_id uuid fk profiles, name text not null,
               join_code text unique not null, archived_at timestamptz)
class_members (class_id fk, student_id fk profiles, primary key (class_id, student_id))
student_credentials (student_id pk fk, class_id fk, pin_hash text not null,
               failed_attempts int default 0, locked_until timestamptz)       -- tidak bisa dibaca klien
projects      (id uuid pk, owner_id fk profiles, title text not null, board text,
               revision int not null default 1, data_path text not null,     -- JSON di Storage
               thumbnail_path text, updated_at timestamptz, deleted_at timestamptz)
project_versions (id pk, project_id fk, revision int, data_path text, created_at)
assignments   (id pk, class_id fk, title text, instructions text, template_project_id fk,
               due_at timestamptz, created_at)
submissions   (id pk, assignment_id fk, student_id fk, project_id fk, submitted_at,
               score numeric, feedback text, graded_at, unique (assignment_id, student_id))
```
Indeks untuk setiap foreign key yang dipakai filter (`projects.owner_id`, `class_members.student_id`, `submissions.assignment_id`).

### 6.2 Aturan akses (RLS) — ringkas
- Siswa: hanya membaca/mengubah proyek miliknya; membaca kelas & tugas dari kelas yang ia ikuti; membuat/mengubah submission miliknya sebelum dinilai.
- Guru: membaca proyek siswa **hanya** lewat submission/kelasnya; mengelola kelas, tugas, nilai miliknya.
- `student_credentials` tidak punya kebijakan untuk klien (hanya Edge Function dengan service role).
- Setiap kebijakan punya tes otomatis (`supabase/tests`).

### 6.3 Login siswa tanpa email
1. Guru membuat siswa → Edge Function membuat user Auth dengan email sintetis `<uuid>@siswa.invalid` dan kata sandi acak kuat yang **tidak disimpan**, plus `pin_hash` (argon2/bcrypt).
2. Siswa memasukkan kode kelas + username + PIN → Edge Function `student-login` memeriksa PIN, membatasi percobaan (kunci 15 menit setelah 5 gagal), lalu membuat sesi untuk user tersebut dan mengembalikan token.
3. Detail mekanisme pembuatan sesi diverifikasi saat spike Fase 3 dan wajib ditinjau keamanan.

### 6.4 Sinkronisasi
- Sumber kerja utama adalah IndexedDB lokal. Simpan lokal ≤ 2 dtk setelah perubahan; antrian unggah saat online.
- Unggah memakai **optimistic concurrency**: `update ... where revision = :expected`. Gagal → simpan sebagai salinan "(konflik dd/mm hh:mm)" dan beri tahu pengguna. **Tidak pernah menimpa diam-diam.**
- Setiap unggah ke-N atau tiap 10 menit membuat `project_versions`.

## 7. Format proyek v2

Diterapkan di Fase 0 (`src/project/format.ts`). Bentuk yang disimpan di `localStorage` (`kb3-project`) dan di dalam `.kbk`:

```jsonc
{
  "schemaVersion": 2,
  "app": "kodeblok",
  "name": "Proyekku",
  "extensions": ["pn", "sc"],
  "pristine": false,              // true = contoh yang belum diubah (misi tidak dihitung)
  "current": 0,                   // target yang terbuka; -1 = panggung
  "stage": { "backdrop": "putih", "backdrops": ["putih"], "sounds": [], "blocks": { /* JSON Blockly */ } },
  "sprites": [ { "name": "Blip", "costumes": ["blip"], "sounds": [], "home": { "x": 0, "y": 0, "dir": 90, "size": 100, "show": true, "costume": "blip" }, "blocks": null } ],
  "assets": { "u1a2b": { "name": "foto", "type": "image/png", "data": "data:image/png;base64,..." } }
}
```
- `blocks` = serialisasi JSON Blockly (semua variabel ikut, termasuk yang belum dipakai blok). Bila konversi gagal,
  kode disimpan apa adanya sebagai `{ "legacyXml": "..." }` supaya tidak ada pekerjaan yang hilang.
- Format v1 (tanpa `schemaVersion`, kode XML) dibaca dan dimigrasi otomatis; salinan asli v1 di `localStorage`
  disimpan sekali di `kb3-project-v1-backup`. Proyek dengan `schemaVersion` lebih baru ditolak dengan pesan
  "muat ulang untuk memperbarui" dan tidak ditimpa (disalin ke `kb3-project-unreadable`).
- Satu pintu validasi: `readProject()` → v2 diubah ke bentuk internal → `cleanDef()` (ID aset, data URI PNG,
  katalog latar/suara/ekstensi, batas angka & ukuran, nama unik).
- Berkas `.kbk` = ZIP (`fflate`) berisi `project.json` (seperti di atas, tetapi aset berupa
  `"file": "assets/<id>.png"`) + `assets/<id>.png`. Batas: berkas ≤ 20 MB, tiap isi ≤ 10 MB, total isi ≤ 40 MB;
  hanya `project.json` dan `assets/u*.png` yang dibaca.
- Field opsional baru (mis. `hardware` di Fase 1) tidak menaikkan `schemaVersion`; perubahan yang tidak kompatibel menaikkannya
  disertai fungsi migrasi dan tes.
- Status misi disimpan di `kb3-missions` sebagai daftar ID misi (nomor urut lama dimigrasi).

## 8. Keamanan & privasi

- Tidak ada rahasia di klien. Kunci `anon` Supabase boleh publik **hanya** karena RLS aktif di semua tabel.
- Proyek adalah input tak tepercaya: validasi skema, batas ukuran, tidak pernah memasukkan teks proyek ke `innerHTML` tanpa escape, kode hanya dibangkitkan oleh generator (bukan dari teks proyek).
- Content Security Policy ketat (tanpa `unsafe-inline` untuk skrip; `unsafe-eval` dibutuhkan runtime — evaluasi pengganti di Fase 0).
- Server kompilasi Arduino: kontainer tanpa jaringan keluar, batas CPU/waktu/ukuran, kode hanya dari generator + validasi.
- Data siswa minimal (nama tampilan + username). Log tanpa data pribadi. Hapus akun = hapus proyek & submission.

## 9. Lingkungan & rilis

| Lingkungan | Frontend | Backend |
| --- | --- | --- |
| Lokal | `npm run dev` | Supabase lokal (`supabase start`) |
| Staging | Preview per branch (Cloudflare Pages/Netlify) | Proyek Supabase `kodeblok-dev` |
| Produksi | Dari `main` | Proyek Supabase `kodeblok-prod` |

Migrasi database hanya lewat berkas di `supabase/migrations/` yang ditinjau; tidak ada perubahan skema manual di produksi.

## 10. Strategi pengujian

| Lapisan | Alat | Wajib untuk |
| --- | --- | --- |
| Unit | Vitest | runtime, codegen (snapshot kode yang dihasilkan + uji sintaks Python), validasi/migrasi proyek, KSP parser |
| Driver | Vitest + `MockTransport` | alur connect/firmware/putus/upload tiap board |
| E2E | Playwright (offline) | alur pengguna utama, contoh proyek, regresi |
| RLS | Tes SQL Supabase | setiap tabel & peran |
| Hardware nyata | Checklist manual (HARDWARE.md §6) | setiap rilis yang menyentuh driver/firmware |
