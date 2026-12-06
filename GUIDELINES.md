# Panduan Mutu Visual & Arsitektur — Studio Produksi 2D-in-3D

Dokumen ini adalah panduan teknis dan artistik untuk menjaga kualitas video yang dihasilkan **Studio Produksi** (Remotion 4 + Three.js + gambar Google Flow + TTS + DSP Audio).

> **Kebutuhan produk utama:** setiap video final mendukung **caption kinetik + narasi (voiceover) + SFX/musik**, format **landscape 16:9 (1920×1080)** maupun **potret 9:16 (1080×1920)**, bahasa **Indonesia** (serta bahasa lain sesuai pilihan pengguna), dan alur aset dari **Google Flow** dengan banyak gambar per project.

---

## 1. Empat Kaidah Emas Visual (The 4 Golden Rules)

1. **Grounding Fisik (Anti-Melayang & Anti-Clipping)**
   - Gambar full-frame ditempatkan sebagai **backdrop frustum-cover** di belakang panggung (`z = -4.3`) yang diproyeksikan tepat ke pusat sinar pandang kamera agar seluruh layar tertutup tanpa pinggiran kosong.
   - PNG transparan ditempatkan sebagai **billboard 2.5D** yang berpijak di lantai panggung (`floorY`), memiliki **bayangan kontak elips** (`blob shadow`), dan ikut menerima/membayangkan cahaya directional.
   - Jaga ukuran karakter/properti proporsional terhadap skala manusia & meja/panggung.

2. **Motivated Lighting (Pencahayaan Berdasar Sumber Nyata)**
   - Setiap scene memakai preset cahaya di `src/videos/*/lights.ts` (`golden`, `night`, `neon`, `daylight`, `dramatic`, dll.) dengan HemisphereLight + DirectionalLight bercahaya bayangan + rim separation agar karakter 2D terpisah jelas dari latar 3D.
   - Pertahankan warna asli gambar Google Flow: `post.gradeStrength` default rendah (`0.35`) agar color grading tidak merusak konsistensi warna antar-gambar Flow.

3. **Konsistensi Karakter & Aset Google Flow**
   - Selalu isi **deskripsi konsistensi karakter** (`characterConsistency`) di Langkah 2 sebelum menyalin prompt ke Google Flow.
   - Gunakan prompt **latar full-frame** untuk ruang/lingkungan dan prompt **subjek PNG transparan** untuk karakter/properti yang butuh parallax & bayangan 2.5D.
   - Jangan mengubah palet warna atau gaya garis antar-scene dalam satu project.

4. **Kamera Engaging & Dinamis**
   - Kamera tidak statis: gunakan preset di `src/project/camera.ts` (`push-in`, `pull-out`, `orbit`, `crane`, `whip-pan`, `macro-insert`, dll.).
   - Timeline otomatis memecah adegan panjang menjadi **sub-shot**, memberi **camera kick 7 frame** pada punchline/angka penting, dan **flash transition** saat pergantian kontras.
   - Jaga caption dalam safe area bawah potret (tidak tertutup UI TikTok/Reels/Shorts).

---

## 2. Arsitektur Kode Aktif

- **`src/project/timeline.ts`** — `buildTimeline(project)`, pembagian scene & sub-shot, pemetaan gambar otomatis (`assignImagesToScenes`), timing kata → `captionChunks`, jadwal `sfxEvents`, ekspor `buildSrt`.
- **`src/project/prompts.ts`** — pembangun blok gaya visual, blok konsistensi karakter, dan prompt per scene untuk Google Flow.
- **`src/project/camera.ts`** — koreografi kamera prosedural per sub-shot untuk 16:9 & 9:16.
- **`src/project/ImageWorld.ts`** — panggung 3D, sky dome, pencahayaan, backdrop frustum-cover, cutout 2.5D + bayangan kontak, foreground parallax, comic host opsional.
- **`src/project/ProjectVideo.tsx`** — komposisi utama (`ThreeCanvas` → Ink → LensBlur/DoF → Bloom → ToneMapping → Color Grade), flash overlay, audio (`mixUrl ?? voice.audioUrl`), dan `ProjectCaptions`.
- **`src/videos/`** — pustaka shader & material prosedural (`ink`, `lensblur`, `grade`, `cardshade`, `lights`, `world`, `toon`).
- **`scripts/build_mix.py`** — DSP SFX + musik prosedural + sidechain ducking + normalisasi loudness EBU R128 (`-15 LUFS`, True Peak aman di bawah `-1.5 dBTP`).
- **`scripts/tts_engine.py`** — TTS Edge/ElevenLabs/OpenAI/Google/lokal + word boundary timings.
- **`server/` & `scripts/render-worker.mjs`** — REST API, antrean render terisolasi via child process, Cek Pembaruan (`git pull`), dan kesehatan sistem.
- **`web/`** — Dashboard React + Tailwind berbahasa Indonesia (6 langkah Studio + Live Preview).

---

## 3. Standar Audio & Caption

- **Caption wajib sinkron ke timing kata** bila provider TTS memberi word boundaries (Edge/ElevenLabs/Google); untuk rekaman upload/OpenAI, timing kata diestimasi merata mengikuti durasi audio.
- **Chunk caption** 1–2 kata (dapat diatur 1–4), gaya default **Comic Stroke** Poppins 900 putih dengan outline hitam tegas + micro-pop, atau **Highlight Kata Aktif** (`#ffd43b`).
- **Selalu ekspor `captions.srt`** di samping MP4 final.
- **SFX** ditempatkan tepat pada frame transisi/kick/sub-shot; **musik di-ducking -7 dB** dan **SFX -2 dB** ketika narasi aktif.
- **Master akhir** stereo 48 kHz 24-bit WAV → AAC 192 kbps di MP4, target default **-15 LUFS**.

---

## 4. Keamanan Data & Render

- Data pengguna HANYA disimpan di `data/`, `public/projects/`, `out/`, dan `.env` — semuanya **wajib tetap ada di `.gitignore`** agar `git pull` (Cek Pembaruan) tidak pernah menghapus project pengguna.
- Render berat dijalankan di `scripts/render-worker.mjs` (child process) — jangan menjalankan bundling/Chromium langsung di event loop utama Express.
- Selalu bersihkan folder `.remotion-tmp/pub-<jobId>` dan `.remotion-tmp/bundle-<jobId>` setelah render selesai, gagal, atau dibatalkan.
- Jangan meng-hardcode path Windows (`D:/...`, `C:/Program Files/...`); gunakan helper lintas-platform di `server/paths.mjs` & `server/browser.mjs`.
