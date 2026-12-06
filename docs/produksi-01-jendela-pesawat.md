# ✈️ Paket Produksi Video #01 — "Kenapa Jendela Pesawat Tidak Boleh Kotak?"

**Target:** YouTube Shorts (9:16, 1080×1920, 30 FPS) • **Estimasi durasi:** ~50–54 detik (139 kata, Edge Ardi `+8%`)
**Genre:** Fakta Sains/Sejarah + Komedi Deadpan (format terbukti paling kuat untuk *rewatch* & *share* lintas negara)
**Kisah nyata:** de Havilland Comet (1952), investigasi tangki air Farnborough (1954), konsentrasi tegangan (*stress concentration*) di sudut tajam jendela akibat siklus tekanan kabin → semua pesawat modern memakai jendela oval.

---

## 1. Kenapa Konsep Ini Berpotensi Jutaan Views

1. **Hook 1,5 detik pertama memicu *curiosity gap* ekstrem:** benda raksasa canggih dihancurkan oleh hal sepele yang dilihat semua penumpang pesawat ("jendela kotak"). Penonton sulit *swipe* sebelum tahu alasannya.
2. **Progresi misteri setiap 4 detik:** bangga → patah misterius → insinyur panik → eksperimen tangki air → "KREK!" di angka 3057. Tidak ada kalimat pengantar yang bertele-tele.
3. **Analogi biskuit yang bisa dibayangkan semua orang:** penonton langsung "ohh!" tanpa perlu rumus fisika — ini pemicu tombol **Share** ("coba lihat ini, ternyata kayak biskuit!").
4. **Angka & tanda seru otomatis memicu *camera kick* + SFX** di mesin Studio Produksi (`1952`, `3057`, `panik!`, `Sudut kotak?`), menjaga mata penonton tidak bosan.
5. **Seamless Loop Ending:** kalimat terakhir sengaja digantung (*"...bisa menjatuhkan..."*) lalu nyambung ke kalimat pertama (*"Pesawat jet paling canggih di masanya..."*). Saat Shorts berputar ulang tanpa terasa, **Average Percentage Viewed bisa menembus >100%** — sinyal algoritma terkuat untuk didorong ke jutaan penonton.
6. **Aman monetisasi:** tanpa adegan korban/kekerasan; kegagalan pesawat divisualisasikan secara komik (baut melompat, kaca retak kartun, reaksi kaget).

---

## 2. Paket Upload YouTube Shorts

- **Judul utama:** `Kenapa Jendela Pesawat TIDAK BOLEH Kotak? ✈️😱`
- **Alternatif judul A/B:** `Kesalahan Desain Kecil yang Menghancurkan Jet Pertama di Dunia`
- **Teks di Cover/Thumbnail (maks 3 kata):** `JENDELA KOTAK?!`
- **Deskripsi:**
  ```
  Tahun 1952, de Havilland Comet jadi pesawat jet penumpang pertama di dunia. Mewah, cepat... tapi punya satu cacat desain mematikan: jendela berbentuk kotak. Begini cara sudut tajam menumpuk tekanan kabin sampai logamnya retak — persis seperti biskuit! 🍪✈️

  #shorts #faktapenerbangan #sains #fisika #pesawat #faktaunik #edukasi
  ```
- **Pinned Comment (pancing interaksi):**
  `Tim jendela kotak biar estetik 😎 atau tim oval biar selamat? 😂 Tulis di komentar kalau kamu baru sadar jendela pesawat nggak ada yang kotak!`

---

## 3. Ciri Karakter (Character Bible — Wajib Konsisten)

Pakai deskripsi ini di kolom **Deskripsi Konsistensi Karakter** di Studio & awal prompt Google Flow:

- **BIMO (tokoh utama — teknisi muda yang percaya diri berlebihan lalu kapok):**
  > `Bimo: a cute flat 2D bean-head cartoon young male engineer with round cream skin head, short neat black side-parted hair with one playful cowlick tuft on top, thick round black glasses, bright yellow safety hard hat, light blue rolled-sleeve technician shirt, slightly crooked red necktie, charcoal grey trousers, brown shoes, big expressive oval eyes and simple comic mouth.`
- **PAK DARMA (insinyur senior — tenang, kumis tebal, sarkastis):**
  > `Pak Darma: a flat 2D bean-head cartoon senior male engineer with a slightly taller oval cream head, thick bushy black handlebar mustache, balding grey hair on the sides, small rectangular spectacles, white lab coat over a dark green sweater, dark brown trousers, black shoes, usually holding a wooden clipboard and yellow pencil, calm deadpan expression.`

**Tips di Google Flow / Whisk / ImageFX:**
- Buat **1 gambar referensi Bimo** dan **1 gambar referensi Pak Darma** terlebih dahulu, lalu gunakan fitur **Ingredients / Reference Image** di Google Flow pada setiap prompt berikutnya agar wajah, helm kuning, dan kacamata tidak berubah-ubah.
- Tulis prompt visual di Flow dalam **Bahasa Inggris** (hasil jauh lebih akurat & konsisten daripada prompt Indonesia), sementara narasi video tetap **Bahasa Indonesia**.
- Selalu pilih rasio **9:16 (Portrait / Vertical)** di Flow.

---

## 4. Blok Prompt Dasar (Tempel di Semua Prompt)

```text
VISUAL STYLE: vibrant 2D-in-3D comic storybook style, hand-painted saturated 3D environment with clean dark plum ink outlines (#241726), flat 2D bean-head cartoon characters integrated into a lit 3D stage, soft painted textures, warm rim lighting, cinematic depth of field, rich colours, no text, no watermark.
ASPECT RATIO: 9:16 vertical portrait composition (1080x1920).
COMPOSITION RULE: keep the main action inside the central 65% of the frame; keep the bottom 22% relatively clean, simple and slightly darker floor/table/ground so video captions stay readable. No text, no letters, no speech bubbles, no subtitles, no watermark, no gore, no fire injuries.
```

**Negative prompt (jika tersedia kolomnya):**
`text, letters, words, logo, watermark, signature, subtitles, blurry face, extra fingers, deformed hands, gore, blood, realistic photo, 3d realistic human face`

---

## 5. Naskah per Scene + Pengaturan Studio + Prompt Google Flow

> Total **14 gambar**: 12 gambar utama (1 per scene) + 2 gambar *macro insert* tambahan untuk Scene 7 & Scene 9 (Studio otomatis memotong ke close-up di tengah scene bila 1 scene punya 2 gambar latar).
> Nama file disarankan: `comet_01.png` … `comet_12.png`, `comet_07b_insert.png`, `comet_09b_insert.png` agar urutan upload otomatis rapi.

### Scene 1 — HOOK (±4,5 dtk)
- **Narasi:** `Pesawat jet paling canggih di masanya, hancur cuma gara-gara jendelanya kotak!`
- **Studio:** Light `golden` • Motion `push-in` • Transition `cut` • SFX `flash`
- **Prompt (`comet_01.png`):**
```text
9:16 vertical portrait composition. Dramatic cinematic shot of a sleek silver 1950s vintage jet airliner flying high above golden sunset clouds, its passenger windows are distinctly SQUARE-shaped, one square window on the fuselage has a glowing comic crack line radiating from its sharp corner. In the foreground left edge, a fluffy cloud layer frames the shot for parallax depth. Warm golden hour sunlight from the side, long soft shadows, amber rim light, peach and violet sky gradient. Vibrant 2D-in-3D comic storybook style, hand-painted saturated 3D clouds and metal skin with clean dark plum ink outlines (#241726), cinematic depth of field. Keep bottom 22% clean darker clouds. No text, no watermark.
```

### Scene 2 — KEBANGGAAN 1952 (±4,5 dtk)
- **Narasi:** `Tahun 1952, Comet jadi jet penumpang pertama. Super cepat, mewah, berjendela kotak elegan.`
- **Studio:** Light `day` • Motion `pull-out` • Transition `whip` • SFX `chime`
- **Prompt (`comet_02.png`):**
```text
9:16 vertical portrait composition. Wide establishing shot of a sunny 1950s airport tarmac with a proud brand-new shiny silver vintage Comet jet airliner parked at center, sparkling comic star glints on its square passenger windows. Bimo (flat 2D bean-head cartoon young male engineer, round cream head, short black side-parted hair with one cowlick tuft, thick round black glasses, bright yellow hard hat, light blue rolled-sleeve shirt, crooked red necktie, charcoal trousers, brown shoes) stands proudly in front of the plane nose giving a thumbs up, chest puffed out. Vintage fuel cart and suitcase props at far left/right edges. Bright cheerful daylight, crisp sky blue gradient with fluffy painted clouds, clean soft shadows on the tarmac floor. Vibrant 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean tarmac. No text, no watermark.
```

### Scene 3 — MASALAH DI LANGIT (±4,5 dtk)
- **Narasi:** `Tapi mendadak, badan pesawatnya patah di langit. Padahal mesinnya baik-baik saja!`
- **Studio:** Light `space` • Motion `dutch-tilt` • Transition `flash` • SFX `impact`
- **Prompt (`comet_03.png`):**
```text
9:16 vertical portrait composition. Dynamic dramatic dutch-tilt angle of the silver vintage jet airliner jolting in dark turbulent violet storm clouds high in the sky, the fuselage metal near a square window bending and splitting with a comic zigzag fracture, harmless shiny rivets and bolts popping out like comic popcorn with motion lines, the engines still glowing normally. No people visible outside, no gore, purely stylized mechanical comic breakup. Dramatic cosmic magenta-violet storm lighting, electric rim light, high contrast. Vibrant 2D-in-3D comic storybook style, hand-painted 3D clouds, dark plum ink outlines (#241726). Keep bottom 22% dark simple storm clouds. No text, no watermark.
```

### Scene 4 — INSINYUR PANIK (±4,5 dtk)
- **Narasi:** `Para insinyur panik! Tak ada bom, tak ada badai. Pelakunya menghilang!`
- **Studio:** Light `night` • Motion `pan-left` • Transition `cut` • SFX `pop`
- **Prompt (`comet_04.png`):**
```text
9:16 vertical portrait composition. Inside a moody 1950s aircraft design office at night, large blank blue blueprint sheets (no readable text, only simple white airplane line drawings) pinned on a cork board in the 3D background. Bimo (yellow hard hat, round black glasses, light blue shirt, crooked red tie) holds his head with both hands in exaggerated comic panic, sweat drops flying. Next to him Pak Darma (taller oval bean-head, thick bushy black handlebar mustache, balding grey side hair, small rectangular spectacles, white lab coat over dark green sweater, holding wooden clipboard) squints suspiciously through a magnifying glass at a blank radar screen. Warm incandescent desk lamp glow with cyan monitor accents, dramatic chiaroscuro. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean dark wooden desk surface. No text, no watermark.
```

### Scene 5 — UJI TANGKI AIR RAKSASA (±4,5 dtk)
- **Narasi:** `Mereka merendam badan pesawat di tangki air raksasa, lalu memompanya ribuan kali.`
- **Studio:** Light `night` • Motion `crane` • Transition `whip` • SFX `whoosh`
- **Prompt (`comet_05.png`):**
```text
9:16 vertical portrait composition. High-angle crane view inside a huge cavernous industrial test hangar, a full silver airplane fuselage with square windows submerged inside a gigantic rectangular concrete water tank filled with glowing turquoise water, giant brass pressure pipes and valves connected to the hull. Tiny Bimo in yellow hard hat stands on a metal catwalk platform turning a huge red valve wheel. Moody indigo-violet shadows with warm hanging work lamps and cyan water glow, strong rim lighting, painted water caustics. 2D-in-3D comic storybook style, hand-painted 3D concrete and steel, dark plum ink outlines (#241726). Keep bottom 22% clean dark catwalk floor. No text, no watermark.
```

### Scene 6 — KREK! DI PERCOBAAN 3057 (±4,5 dtk)
- **Narasi:** `Di percobaan ke-3057, krek! Muncul retakan tepat di sudut tajam jendelanya!`
- **Studio:** Light `space` • Motion `push-in` • Transition `cut` • SFX `impact`
- **Prompt (`comet_06.png`):**
```text
9:16 vertical portrait composition. Close-up dramatic shot through turquoise water onto the silver metal airplane fuselage around ONE square window, a sharp bright white-and-violet fatigue crack bursting outward from the top-right 90-degree corner of the square window frame with comic impact star lines and tiny air bubbles rushing out. Rivets around the window clearly visible, painted brushed aluminum texture. Dramatic magenta-violet and cyan underwater lighting, glowing bubbles. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean darker metal/water. No text, no watermark.
```

### Scene 7 — KABIN MENGEMBANG SEPERTI BALON (±4,5 dtk — 2 gambar)
- **Narasi:** `Setiap terbang tinggi, kabin mengembang seperti balon, menekan kulit logam ribuan kali.`
- **Studio:** Light `day` • Motion `orbit` • Transition `cut` • SFX `pop`
- **Prompt Utama (`comet_07.png`):**
```text
9:16 vertical portrait composition. Playful educational 3D cutaway view of a vintage airplane fuselage floating above painted clouds, half of the fuselage sliced open like a dollhouse showing the cabin swelling up round like a giant shiny red party balloon inflating inside, pressing outward against the thin silver metal skin around a square window. Small comic curved force arrows (no text) pointing outward on the metal. Bright cheerful sky daylight, fluffy clouds, soft shadows. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean soft clouds. No text, no watermark.
```
- **Prompt Insert Makro (`comet_07b_insert.png`):**
```text
9:16 vertical portrait composition. Extreme macro close-up of brushed silver airplane aluminum skin with a single steel rivet next to the sharp 90-degree corner of a square window frame, glowing orange-red stress lines converging tightly at that corner while the surrounding metal stays cool blue, a microscopic hairline crack forming at the rivet hole. Tactile painted metal texture, shallow depth of field. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean dark metal. No text, no watermark.
```

### Scene 8 — BULAT vs KOTAK (±4,2 dtk)
- **Narasi:** `Lengkungan bulat membagi tekanan merata. Sudut kotak menumpuknya di satu titik!`
- **Studio:** Light `night` • Motion `pan-right` • Transition `whip` • SFX `beep`
- **Prompt (`comet_08.png`):**
```text
9:16 vertical portrait composition. Clean split-comparison 3D tabletop diorama on a dark indigo engineer workbench: on the left a glowing smooth OVAL metal window frame with calm cyan light streams flowing smoothly around its curve; on the right a SQUARE metal window frame where fiery red-orange light streams crash and bunch up intensely into one glowing hot corner with tiny sparks. Pak Darma's white lab coat sleeve and hand point a yellow pencil at the square corner from the right edge. Moody indigo lighting with warm rim light. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean dark workbench. No text, no watermark.
```

### Scene 9 — ANALOGI BISKUIT! (±4,7 dtk — 2 gambar)
- **Narasi:** `Seperti biskuit! Patahkan dari pinggir itu susah, tapi beri takik kotak... langsung patah!`
- **Studio:** Light `golden` • Motion `dutch-tilt` • Transition `flash` • SFX `impact`
- **Prompt Utama (`comet_09.png`):**
```text
9:16 vertical portrait composition. Warm sunlit workshop table, Pak Darma (taller oval bean-head, thick bushy black handlebar mustache, balding grey side hair, white lab coat over dark green sweater) calmly holds up a large round golden crispy cracker biscuit that has a small square notch cut into its edge, while Bimo (yellow hard hat, round black glasses, light blue shirt, red tie) leans in wide-eyed with an open mouth of sudden realization, a comic glowing lightbulb above Bimo's helmet. Ceramic tea mug and metal airplane model props on the wooden table. Warm golden hour sunlight from side window, soft shadows. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean warm wooden table. No text, no watermark.
```
- **Prompt Insert Makro (`comet_09b_insert.png`):**
```text
9:16 vertical portrait composition. Extreme macro close-up of cartoon hands in a white lab coat sleeve snapping a crispy golden cracker biscuit right from a small square notch at its edge, the cracker splitting cleanly in two with dramatic comic snap lines and crunchy golden crumbs flying in slow motion, warm golden backlight glow through the crumbs, dark warm blurred background. Tactile baked texture. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean dark warm table. No text, no watermark.
```

### Scene 10 — ATURAN BARU DUNIA (±4,4 dtk)
- **Narasi:** `Sejak itu, semua jendela pesawat dibuat oval. Sudut tajam dilarang total!`
- **Studio:** Light `day` • Motion `pan-right` • Transition `crossfade` • SFX `chime`
- **Prompt (`comet_10.png`):**
```text
9:16 vertical portrait composition. Bright modern airplane cabin interior in 3D perspective looking down a row of smooth rounded OVAL airplane windows with double curved frames, clear blue sky and fluffy clouds visible through the glass, sunlight streaming softly across comfortable navy-blue passenger seats. A vintage square window frame crossed out inside a small red comic prohibition symbol badge held by Pak Darma's hand at the far right edge (pure icon, no text). Crisp cheerful daylight, clean soft shadows. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean dark cabin seat/floor. No text, no watermark.
```

### Scene 11 — GAG ROTI BULAT BIMO (±4,8 dtk)
- **Narasi:** `Sekarang Bimo cuma berani makan roti bulat. Katanya, takut meledak di ketinggian!`
- **Studio:** Light `golden` • Motion `push-in` • Transition `cut` • SFX `pop`
- **Prompt (`comet_11.png`):**
```text
9:16 vertical portrait composition. Cozy airport cafe corner by a huge oval terminal window overlooking a parked airplane on the sunny tarmac outside. Bimo (yellow hard hat on the table beside him, short black hair with one cowlick tuft, thick round black glasses, light blue rolled-sleeve shirt, crooked red necktie) sits at a small round cafe table nervously inspecting a perfectly ROUND bread bun with both hands like a bomb squad expert, sweating comically, while a square slice of toast sits rejected on a plate far away at the table edge. Pak Darma sips tea calmly in the background. Warm golden hour light. 2D-in-3D comic storybook style, dark plum ink outlines (#241726). Keep bottom 22% clean dark cafe table edge. No text, no watermark.
```

### Scene 12 — SEAMLESS LOOP BRIDGE (±3,5 dtk)
- **Narasi:** `Bahkan hal sekecil bentuk jendela... bisa menjatuhkan...`
- **Studio:** Light `golden` • Motion `pull-out` • Transition `cut` • SFX `whoosh`
- **Prompt (`comet_12.png`):**
```text
9:16 vertical portrait composition. View from inside an airplane looking through a large smooth OVAL passenger window in the foreground at center, outside the window a sleek silver vintage jet airliner flies alongside among golden sunset clouds identical in mood and color to the opening scene, camera pulling back smoothly. Warm golden hour sunlight, amber rim light around the oval window frame, peach and violet sky gradient, dreamy depth. 2D-in-3D comic storybook style, hand-painted 3D clouds, dark plum ink outlines (#241726). Keep bottom 22% clean dark interior cabin wall below the window. No text, no watermark.
```

---

## 6. Checklist Eksekusi di Studio Produksi

1. Buka project **"Kenapa Jendela Pesawat Tidak Boleh Kotak?"** di Dashboard (sudah disiapkan otomatis).
2. **Langkah 3 — Voice:** pilih `id-ID-ArdiNeural`, kecepatan `+8%`, pitch `+2Hz` → klik **Buat Narasi & Timing Kata Otomatis**. Dengarkan hasilnya; pastikan total durasi sekitar **48–55 detik**.
3. **Generate di Google Flow:** salin blok dasar + 14 prompt di atas (atau langsung dari tab **Prompt Google Flow** di Studio). Gunakan gambar referensi Bimo & Pak Darma agar konsisten.
4. **Langkah 4 — Upload Gambar:** upload `comet_01.png` s/d `comet_12.png` sekaligus. Lalu upload `comet_07b_insert.png` → set **Penempatan Scene: Scene 7** (Layer: Background); upload `comet_09b_insert.png` → set **Penempatan Scene: Scene 9** (Layer: Background). Kedua insert ini otomatis membuat potongan close-up di tengah scene!
5. **Langkah 5 — Caption & SFX:** sudah dipreset ke **Highlight Kata Aktif**, KAPITAL, 2 kata/chunk, ukuran 76px, posisi bawah, musik `upbeat` (-18 dB), SFX aktif, grading 25% agar warna Flow tetap asli. Klik **Buat & Dengarkan Mix Sekarang** untuk cek audio.
6. **Langkah 6 — Buat Video:** render **Draft Cepat (0.5×)** dulu untuk cek sinkronisasi & loop ending. Jika sudah mulus, klik **Buat Video Sekarang** pada **Full HD 1080p (1×)** → unduh `final.mp4` → upload ke YouTube Shorts sebagai video asli (bukan remix, tanpa musik tambahan dari library YouTube agar loop tidak terpotong).

> **Tips ekstra viral:** Upload pada jam istirahat/ pulang kerja penonton Indonesia (12.00–13.00 atau 19.00–21.00 WIB), balas 10 komentar pertama dengan pertanyaan ringan, dan jangan hapus video dalam 48 jam pertama — Shorts sering baru diuji algoritma ke audiens besar setelah 24–72 jam.
