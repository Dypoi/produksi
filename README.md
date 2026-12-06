# 🎬 Studio Produksi 2D-in-3D

Aplikasi web full-stack (Dashboard + Mesin Render) untuk membuat **video animasi 2D-in-3D** dari naskah + gambar **Google Flow**, lengkap dengan **narasi (TTS)**, **caption kinetik sinkron kata**, **SFX prosedural & musik auto-ducking**, serta **Cek Pembaruan otomatis (`git pull`)** yang aman untuk data project Anda.

Dibangun di atas mesin prosedural open-source [ancisaltylayty/2d-in-3d-animation-agent](https://github.com/ancisaltylayty/2d-in-3d-animation-agent) (MIT) — Remotion 4 + React 19 + Three.js — yang dikembangkan lebih lanjut oleh **Dypoi** menjadi studio produksi siap pakai.

---

## ✨ Fitur Utama

| Modul | Kemampuan |
|---|---|
| **📊 Dashboard Project** | Statistik project, thumbnail hasil render, status `draft / rendering / completed / error`, peringatan naskah berubah (`voiceStale`), duplikasi & hapus project, unduh MP4 langsung dari kartu. |
| **🧙 Wizard 6 Langkah** | 1) Judul & Format → 2) Naskah & Prompt Flow → 3) Pilih Voice → 4) Upload Gambar → 5) Caption & SFX → 6) Buat Video. Auto-save (debounce 800 ms) ke disk lokal. |
| **📐 Landscape & Potret** | **16:9 (1920×1080)** untuk YouTube/landscape & **9:16 (1080×1920)** untuk Shorts/Reels/TikTok @ 30 FPS. Durasi mengikuti panjang narasi atau **durasi kustom** (5–300 detik). |
| **🎨 Prompt Google Flow** | Generator paket prompt otomatis per scene (konsistensi gaya visual, blok konsistensi karakter, prompt latar full-frame & subjek PNG transparan, tombol **Salin Semua**). Mendukung puluhan/ratusan gambar per project. |
| **🖼️ Upload Multi-Gambar Cerdas** | Drag-and-drop banyak file sekaligus (maks 120 file × 250 MB per batch). Deteksi otomatis **alpha channel PNG**: PNG transparan → karakter billboard **2.5D berbayang & disinari**; gambar penuh → **latar 3D frustum-cover** (tidak terpotong pinggir). Pemetaan gambar ke scene otomatis atau manual. |
| **🗣️ Voice / TTS Multi-Provider** | **Microsoft Edge Neural (gratis, tanpa API key)** — `id-ID-ArdiNeural`, `id-ID-GadisNeural`, Jawa `jv-ID`, Sunda `su-ID`, Inggris `en-US`; **ElevenLabs**, **OpenAI TTS**, **Google Cloud TTS**, suara sistem lokal, atau **upload rekaman MP3/WAV** sendiri. Preview suara instan. |
| **💬 Caption Kinetik + SRT** | Gaya **Comic Stroke** (Poppins 900 + outline hitam), **Highlight Kata Aktif**, atau **Chip Gelap**. Sinkron ke timing kata asli TTS; selalu mengekspor `captions.srt`. |
| **🔊 SFX & Mastering -15 LUFS** | DSP Python 48 kHz stereo 24-bit: *whoosh* kamera, *impact* punchline, *pop*, *chime*, *flash swell* + musik orisinal prosedural (`upbeat / chill / dramatic`) dengan **auto-ducking -7 dB** saat narasi bicara. Dinormalisasi ke **-15 LUFS** (pilihan -14 / -15 / -16). |
| **🎥 Panggung & Kamera 3D** | Mode **Diorama 3D**, **Pop-up Storybook**, atau **Full-Frame 2.5D**; 8 gerak kamera (push-in, pull-out, orbit, crane, whip-pan, dsb.), *camera kick* 7 frame pada punchline & *flash transition*; Ink Outlines → Depth of Field → Bloom → Color Grading (kekuatan grading bisa diatur agar warna gambar Flow tetap akurat). |
| **▶️ Live Preview WebGL** | Preview Remotion Player langsung di sebelah editor dengan scrubber, tombol lompat per scene, dan penghitung sub-shot/caption/SFX. |
| **🛡️ Antrean Render Terisolasi** | Render berjalan di **child worker process** terpisah via IPC + SSE real-time. Crash Chromium/WebGL tidak pernah mematikan server; tombol **Batalkan** menghentikan pohon proses Chrome + FFmpeg; folder sementara selalu dibersihkan. |
| **🔄 Cek Pembaruan (Auto `git pull`)** | Deteksi otomatis commit baru di GitHub `origin` Anda saat dashboard dibuka (maks 1×/5 menit per sesi) + halaman **Cek Pembaruan**. Menjalankan `git fetch` → auto `git stash -u` bila ada perubahan lokal → `git pull --ff-only` (atau merge) → `npm install` / setup Python / `vite build` bila diperlukan → restart server 1 klik. |

---

## 📦 Output yang Dihasilkan

Disimpan di `out/<project-id>/`:

- **`final.mp4`** — Video Final **3D + Caption + Narasi + SFX + Musik** (H.264 CRF 18 + AAC 192 kbps, siap upload).
- **`clean.mp4`** *(opsional)* — Versi bersih tanpa caption untuk editing lanjutan.
- **`captions_transparent.webm`** *(opsional)* — Overlay caption VP8 alpha channel.
- **`captions.srt`** — Subtitle terpisah (selalu dibuat).
- **`thumbnail.jpg`** — Thumbnail otomatis untuk kartu Dashboard.

Resolusi render dapat dipilih: **Draft 0.5×** (3–4× lebih cepat untuk cek hasil), **Full HD 1×** (1080p, rekomendasi), atau **2K 1.33×**.

---

## 🚀 Instalasi & Menjalankan

### Prasyarat
- **Node.js ≥ 20.19** (disarankan Node 22 LTS) — https://nodejs.org
- **Python ≥ 3.10** — https://www.python.org/downloads/ *(di Windows centang **Add python.exe to PATH**)*
- **Git** — https://git-scm.com
- **Google Chrome / Microsoft Edge** terpasang di komputer *(opsional tetapi sangat disarankan — dipakai langsung untuk render WebGL tanpa perlu mengunduh browser lagi)*. FFmpeg **tidak perlu** diinstal manual karena sudah dibundel lewat paket Python `imageio-ffmpeg`.

### Langkah Cepat (Windows / macOS / Linux)

```bash
# 1. Clone repo GitHub Anda
git clone https://github.com/Dypoi/produksi.git
cd produksi

# 2. Setup otomatis (npm install + buat .venv Python + install numpy/scipy/edge-tts/dll.)
npm run setup

# 3a. Jalankan mode pengembangan (Vite hot-reload + API di satu port)
npm run dev

# ATAU 3b. Jalankan mode produksi
npm run build:web
npm start
```

Buka browser ke **http://localhost:3000** (server di-bind ke `0.0.0.0`, port bisa diubah lewat `PORT=8080 npm start`).

> Di Ubuntu/Debian minimal/headless yang belum punya Chrome, pasang Chrome resmi atau library sistem Chromium:
> ```bash
> sudo apt-get update && sudo apt-get install -y python3-venv \
>   libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
>   libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libpango-1.0-0 libcairo2
> ```

---

## 🧭 Alur Kerja Produksi (dengan Google Flow)

1. **Dashboard → + Project Baru**: isi judul, pilih **16:9 Landscape** atau **9:16 Potret**, mode panggung 3D, dan tempel naskah awal bila sudah ada.
2. **Langkah 1 — Judul & Format**: pilih durasi (*Ikuti Narasi* atau *Durasi Kustom*), gaya preset pencahayaan, mode panggung (`Diorama 3D`, `Pop-up Storybook`, `Full-Frame 2.5D`), gerak kamera default, dan transisi.
3. **Langkah 2 — Naskah & Prompt Google Flow**:
   - Tulis naskah. Pisahkan scene dengan baris kosong atau awalan `Scene 1:`, `Scene 2:`, dst. Atur *lighting*, *gerak kamera*, *transisi*, dan *SFX* per scene.
   - Buka tab **Prompt Google Flow**, isi **deskripsi karakter** (baju, rambut, ciri khas) agar konsisten di semua gambar, lalu klik **Salin Semua Prompt** / salin per scene.
   - Generate sebanyak apa pun gambar yang dibutuhkan di **Google Flow** (latar full-frame + karakter/properti PNG transparan bila ada), lalu unduh semuanya.
4. **Langkah 3 — Pilih Voice**: klik **Coba** untuk mendengar sampel suara, atur kecepatan/nada, lalu klik **Buat Narasi & Timing Kata Otomatis** (atau upload rekaman sendiri).
5. **Langkah 4 — Upload Gambar**: seret semua hasil Google Flow sekaligus ke kotak upload. Sistem otomatis membaginya ke scene & memilih layer (Background / Subjek 2.5D / Foreground). Urutan, skala, posisi X/Y, dan scene bisa diubah per kartu sambil melihat Live Preview.
6. **Langkah 5 — Caption & SFX**: pilih gaya/posisi/ukuran/warna caption, nyalakan SFX & musik latar, atur post-processing 3D. Klik **Buat & Dengarkan Mix Sekarang** bila ingin mengecek audio (-15 LUFS) sebelum render.
7. **Langkah 6 — Buat Video**: periksa checklist kesiapan, pilih varian output & resolusi, lalu klik **🎬 Buat Video Sekarang**. Progres frame & log tampil real-time; Anda boleh berpindah halaman selama render berjalan. Setelah selesai, tonton langsung dan unduh hasilnya.

---

## 🔄 Cek Pembaruan & Keamanan Data Project

Menu **Cek Pembaruan** menyinkronkan instalasi lokal dengan repository GitHub Anda (`origin`):

- Otomatis menjalankan `git fetch origin --prune` saat dashboard dibuka (maksimal 1× tiap 5 menit per sesi browser) dan menampilkan banner bila ada commit baru.
- Klik **Tarik Pembaruan (`git pull`)** untuk menerapkan update. Jika ada perubahan kode lokal yang belum di-commit, Studio dapat menyimpannya dulu dengan `git stash push -u` secara otomatis.
- Bila `package.json`, `requirements.txt`, atau `web/`/`src/` berubah, Studio otomatis menjalankan `npm install`, `npm run setup`, dan/atau `npm run build:web` sesuai kebutuhan.
- Render yang sedang berjalan **dilindungi**: update ditolak sementara (HTTP 409) sampai render selesai/dibatalkan agar file video tidak rusak.

**Data Anda tidak akan pernah terhapus oleh `git pull`** karena sudah dikecualikan di `.gitignore`:

| Lokasi | Isi |
|---|---|
| `data/projects/<id>.json` | Naskah, pengaturan scene, timeline, kata, metadata project |
| `public/projects/<id>/images/` & `audio/` | Gambar upload Google Flow, narasi TTS, master mix |
| `out/<id>/` | Video MP4/WebM, SRT, thumbnail hasil render |
| `.env` | API key & konfigurasi lokal |

Status proteksi ini diverifikasi otomatis lewat `git check-ignore` dan ditampilkan di menu **Pengaturan** (`Aman 4/4`).

---

## 🔑 Konfigurasi `.env` (Menu Pengaturan)

Semua kunci dapat diisi langsung dari UI **Pengaturan & API** (tersimpan di `.env` lokal, nilai rahasia disamarkan saat dibaca kembali):

```env
# Server
PORT=3000
# PYTHON_BIN=/path/ke/python            # opsional, default otomatis memakai .venv

# TTS berbayar (opsional — Edge Neural Bahasa Indonesia gratis tanpa key)
ELEVENLABS_API_KEY=
OPENAI_API_KEY=
GOOGLE_TTS_API_KEY=

# Render Chromium / WebGL (opsional)
CHROME_EXECUTABLE=                      # contoh Windows: C:\Program Files\Google\Chrome\Application\chrome.exe
REMOTION_BROWSER_EXECUTABLE=            # alias yang juga didukung
REMOTION_GL=                            # default: angle (Windows/macOS) atau swangle (Linux)
REMOTION_TMP=                           # folder sementara bundle/staging (default: .remotion-tmp/)

# Cek Pembaruan Git (opsional)
GIT_UPDATE_REMOTE=origin
GIT_UPDATE_BRANCH=                      # kosongkan = ikuti upstream branch aktif / main
```

---

## 🏛️ Struktur Proyek

```text
produksi/
├── server/                      # Backend Express 5 (ESM)
│   ├── index.mjs                # API REST, upload multipart, SSE, static / Vite middleware
│   ├── store.mjs                # CRUD JSON atomik + whitelist patch + perhitungan staleness
│   ├── renderQueue.mjs          # Antrean render + pengelola child worker + kill process tree
│   ├── browser.mjs              # Deteksi Chrome lintas-OS, opsi WebGL, pesan error ramah
│   ├── tts.mjs / audio.mjs      # Orkestrasi TTS multi-provider & mastering mix
│   ├── gitUpdate.mjs            # Cek pembaruan, stash, git pull, install & rebuild otomatis
│   └── settings.mjs / system.mjs / shared.mjs / paths.mjs
├── scripts/
│   ├── render-worker.mjs        # Proses render terisolasi (audio → bundle → WebGL → MP4)
│   ├── tts_engine.py            # CLI TTS (Edge/ElevenLabs/OpenAI/Google/lokal) + word timings
│   ├── build_mix.py             # DSP SFX, musik prosedural, ducking, normalisasi LUFS & true-peak
│   ├── media_info.py            # Probe durasi audio & deteksi alpha-channel batch via Pillow
│   ├── setup-env.mjs            # Instalasi .venv & dependensi otomatis
│   └── respawn.mjs              # Restart server tanpa downtime port bentrok
├── src/
│   ├── project/                 # Domain Studio: timeline, prompt Flow, kamera, ImageWorld, captions
│   ├── videos/                  # Mesin 3D prosedural (bridge, toon, cardshade, ink, lensblur, grade, lights)
│   └── Root.tsx                 # Komposisi ProjectVideo / ProjectVideoClean / ProjectCaptionsAlpha + Demo
├── web/                         # Dashboard React 19 + Tailwind CSS + Vite (Bahasa Indonesia)
│   ├── pages/                   # Dashboard, NewProject, ProjectStudio, UpdatesPage, SettingsPage
│   └── components/              # Layout, UI primitives, LivePreview, 6 langkah Studio
├── data/                        # (git-ignored) Database project & riwayat job pengguna
├── public/projects/             # (git-ignored) Media upload & audio per project
└── out/                         # (git-ignored) Hasil render video pengguna
```

### Perintah Lain

```bash
npm run typecheck      # Typecheck seluruh engine (src/) & dashboard (web/)
npm run build:web      # Build dashboard produksi ke web-dist/
npm run studio         # Buka Remotion Studio klasik (opsional, untuk inspeksi komposisi)
npx remotion browser ensure   # Unduh Chrome Headless Shell Remotion lebih awal (opsional)
```

---

## 🛠️ Troubleshooting Singkat

- **Render gagal mengunduh Chrome Headless Shell**: pasang Google Chrome/Edge di komputer Anda (Studio otomatis memakainya), atau isi `CHROME_EXECUTABLE` di Pengaturan, atau jalankan `npx remotion browser ensure` saat koneksi penuh.
- **Linux: `libnss3.so` / `libnspr4.so` tidak ditemukan**: jalankan perintah `apt-get install` library Chromium pada bagian Instalasi di atas.
- **Suara TTS Edge gagal**: pastikan komputer terhubung ke internet; atau gunakan **Upload Rekaman** MP3/WAV sendiri.
- **Live Preview kosong/gelap**: pastikan browser mengizinkan WebGL (hardware acceleration aktif). Jika WebGL browser diblokir, pengeditan & render MP4 di server tetap dapat berjalan.
- **Port 3000 sudah dipakai**: jalankan `PORT=3001 npm start` (PowerShell: `$env:PORT=3001; npm start`).

---

## 📄 Lisensi & Atribusi

Dirilis di bawah lisensi **MIT** (lihat [LICENSE](LICENSE)).
Mesin render 2D-in-3D prosedural awal berasal dari [ancisaltylayty/2d-in-3d-animation-agent](https://github.com/ancisaltylayty/2d-in-3d-animation-agent) (MIT). Lapisan Studio Dashboard, workflow Google Flow, integrasi multi-TTS + mastering audio, antrean render terisolasi, dan sistem Cek Pembaruan dikembangkan untuk [Dypoi/produksi](https://github.com/Dypoi/produksi).

Penggunaan Remotion tunduk pada [Remotion License](https://www.remotion.dev/license) (gratis untuk individu & perusahaan kecil sesuai ketentuan Remotion).
