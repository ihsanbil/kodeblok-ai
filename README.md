# KodeBlok AI

Editor coding blok ala Scratch dan Pictoblox untuk siswa dan umum.

- Blockly 10 (CDN), tanpa build step — **butuh internet** saat dibuka
- Buka `index.html` di browser, atau jalankan server lokal (lihat bawah)
- Sprite, latar, suara, ekstensi, dan misi bawaan

## Menjalankan di Termux / lokal

Script `tools/kb-serve` (atau alias `kb-serve` / `serve` / `kb` di Termux)
menyajikan folder ini di `http://127.0.0.1:8080` dan **auto-refresh** browser
saat file berubah:

```bash
./tools/kb-serve          # atau: kb-serve
termux-open-url http://127.0.0.1:8080
```

Tanpa auto-refresh:

```bash
python3 -m http.server 8080 --bind 0.0.0.0
```

## Berkas

| File | Isi |
|---|---|
| `index.html` | UI + script Blockly dari CDN (dengan SRI) |
| `css/app.css` | tema terang/gelap, layout responsif |
| `js/lib.js` | pustaka sprite (SVG), latar (canvas), suara (WebAudio) |
| `js/blocks.js` | definisi blok, generator JS, toolbox, ekstensi |
| `js/app.js` | runtime, panggung, sprite, misi, contoh, impor/ekspor |
| `tools/kb-serve` | server lokal + auto-reload (tidak mengubah file project) |

Proyek disimpan otomatis di `localStorage`. Untuk cadangan: **Berkas → Salin proyek**,
lalu simpan teksnya; pulihkan lewat **Berkas → Impor proyek**.
