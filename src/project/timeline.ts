import {
  DEFAULT_CAPTIONS,
  LIGHT_CYCLE,
  MOTION_CYCLE,
  SFX_CYCLE,
  TRANSITION_CYCLE,
} from "./defaults";
import {
  CaptionChunk,
  CaptionConfig,
  LightKey,
  MotionPreset,
  Project,
  SceneDraft,
  SfxKind,
  SubShot,
  Timeline,
  UploadedImage,
  WordTiming,
} from "./types";

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};
export const glide = (u: number) => {
  const x = clamp01(u);
  return x * x * x * (x * (6 * x - 15) + 10);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

export function resolutionFor(aspect: Project["aspect"]) {
  return aspect === "landscape"
    ? { width: 1920, height: 1080 }
    : { width: 1080, height: 1920 };
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** Estimasi durasi baca Bahasa Indonesia (~2.85 kata/detik, minimum 1.2 detik jika ada teks). */
export function estimateSpeechSeconds(text: string): number {
  const w = countWords(text);
  if (!w) return 0;
  const punctuationPauses = (text.match(/[.!?;:]/g) || []).length * 0.18;
  return Math.max(1.2, w / 2.85 + punctuationPauses);
}

const normWord = (w: string) =>
  w
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

let sceneUid = 0;
export function splitScriptIntoScenes(
  script: string,
  base?: Pick<
    Project,
    "defaultLight" | "defaultMotion" | "defaultTransition"
  >,
): Omit<SceneDraft, "index" | "imageIds">[] {
  const clean = (script || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [];

  // 1) Jika pengguna memisahkan adegan dengan baris kosong atau penanda [Scene] / Adegan X:
  let blocks = clean
    .split(/\n\s*\n+|^(?:\[(?:scene|adegan|shot)\s*\d*\]|(?:scene|adegan)\s*\d+\s*:)\s*/gim)
    .map((b) => b.trim())
    .filter(Boolean);

  // Jika hanya 1 blok panjang (banyak baris tunggal), pecah per baris jika barisnya pendek-pendek (format naskah per baris)
  if (blocks.length === 1 && blocks[0].includes("\n")) {
    const lines = blocks[0]
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 1 && lines.every((l) => countWords(l) <= 25)) {
      blocks = lines;
    }
  }

  // 2) Jika masih 1 blok besar, pecah berdasarkan kalimat dan kelompokkan ~8-16 kata (3-5.5 detik)
  if (blocks.length === 1) {
    const sentences = blocks[0]
      .match(/[^.!?]+[.!?]+["'”’)]*|[^.!?]+$/g)
      ?.map((s) => s.trim())
      .filter(Boolean) ?? [blocks[0]];
    const grouped: string[] = [];
    let cur = "";
    for (const s of sentences) {
      const next = cur ? `${cur} ${s}` : s;
      if (cur && (countWords(next) > 17 || estimateSpeechSeconds(next) > 5.6)) {
        grouped.push(cur);
        cur = s;
      } else {
        cur = next;
      }
    }
    if (cur) grouped.push(cur);
    blocks = grouped;
  }

  return blocks.map((text, i) => ({
    id: `scene-${Date.now().toString(36)}-${i}-${sceneUid++}`,
    text,
    light:
      i === 0
        ? base?.defaultLight ?? "golden"
        : LIGHT_CYCLE[(LIGHT_CYCLE.indexOf(base?.defaultLight ?? "golden") + i) % LIGHT_CYCLE.length],
    motion:
      i === 0
        ? base?.defaultMotion ?? "push-in"
        : MOTION_CYCLE[
            (MOTION_CYCLE.indexOf(base?.defaultMotion ?? "push-in") + i) %
              MOTION_CYCLE.length
          ],
    transition:
      i === 0
        ? "cut"
        : base?.defaultTransition && base.defaultTransition !== "cut"
          ? base.defaultTransition
          : TRANSITION_CYCLE[i % TRANSITION_CYCLE.length],
    sfx: i === 0 ? "whoosh" : SFX_CYCLE[i % SFX_CYCLE.length],
  }));
}

export function syncScenesWithScript(
  script: string,
  prev: SceneDraft[],
  base?: Pick<Project, "defaultLight" | "defaultMotion" | "defaultTransition">,
): SceneDraft[] {
  const drafts = splitScriptIntoScenes(script, base);
  const used = new Set<string>();
  return drafts.map((d, index) => {
    // Coba pertahankan pengaturan scene lama jika teksnya sama persis
    const exact = prev.find((p) => !used.has(p.id) && p.text.trim() === d.text.trim());
    if (exact) {
      used.add(exact.id);
      return { ...exact, index, id: exact.id };
    }
    // Atau berdasarkan posisi index jika jumlahnya sama
    if (prev.length === drafts.length && prev[index] && !used.has(prev[index].id)) {
      used.add(prev[index].id);
      return {
        ...prev[index],
        id: prev[index].id,
        index,
        text: d.text,
      };
    }
    return { ...d, index, imageIds: [] };
  });
}

export const effectiveRole = (img: UploadedImage): Exclude<UploadedImage["role"], "auto"> => {
  if (img.role !== "auto") return img.role;
  return img.hasAlpha ? "subject" : "background";
};

/**
 * Distribusikan gambar ke scene:
 * - Prioritas 1: scene.imageIds eksplisit / img.sceneIndex manual
 * - Prioritas 2: gambar 'subject'/'foreground' transparan melengkapi scene yang sudah punya background
 * - Prioritas 3: sisa gambar dibagi merata (round-robin per slot waktu) ke seluruh scene
 */
export function assignImagesToScenes(
  scenes: SceneDraft[],
  images: UploadedImage[],
): SceneDraft[] {
  const sorted = [...images].sort((a, b) => a.order - b.order);
  const byId = new Map(sorted.map((im) => [im.id, im]));
  const assigned = new Set<string>();
  const result: SceneDraft[] = scenes.map((s) => ({
    ...s,
    imageIds: [],
  }));
  if (result.length === 0 || sorted.length === 0) return result;

  // 1. Explicit scene.imageIds dari konfigurasi asli
  scenes.forEach((orig, idx) => {
    for (const id of orig.imageIds ?? []) {
      if (byId.has(id) && !assigned.has(id) && !result[idx].imageIds.includes(id)) {
        result[idx].imageIds.push(id);
        assigned.add(id);
      }
    }
  });

  // 2. Explicit img.sceneIndex
  for (const img of sorted) {
    if (assigned.has(img.id)) continue;
    if (
      img.sceneIndex !== null &&
      img.sceneIndex !== undefined &&
      img.sceneIndex >= 0 &&
      img.sceneIndex < result.length
    ) {
      result[img.sceneIndex].imageIds.push(img.id);
      assigned.add(img.id);
    }
  }

  // 3. Full-frame backgrounds -> isi scene yang masih kosong dulu secara merata
  const remaining = sorted.filter((im) => !assigned.has(im.id));
  const fullFrames = remaining.filter((im) => effectiveRole(im) === "background");
  const cutouts = remaining.filter((im) => effectiveRole(im) !== "background");

  let cursor = 0;
  for (const img of fullFrames) {
    // cari scene tanpa background
    let placed = false;
    for (let k = 0; k < result.length; k++) {
      const idx = (cursor + k) % result.length;
      const hasBg = result[idx].imageIds.some(
        (id) => byId.get(id) && effectiveRole(byId.get(id)!) === "background",
      );
      if (!hasBg) {
        result[idx].imageIds.push(img.id);
        assigned.add(img.id);
        cursor = (idx + 1) % result.length;
        placed = true;
        break;
      }
    }
    if (!placed) {
      // semua scene sudah punya bg -> tambahkan sebagai insert kedua di scene dengan gambar paling sedikit
      const counts = result.map((s) => s.imageIds.length);
      const min = Math.min(...counts);
      const idx = counts.indexOf(min);
      result[idx].imageIds.push(img.id);
      assigned.add(img.id);
    }
  }

  // 4. Cutout transparan -> sebarkan ke scene yang belum punya cutout sejenis
  for (const img of cutouts) {
    const role = effectiveRole(img);
    let bestIdx = 0;
    let bestScore = Infinity;
    for (let i = 0; i < result.length; i++) {
      const sameRole = result[i].imageIds.filter(
        (id) => byId.get(id) && effectiveRole(byId.get(id)!) === role,
      ).length;
      const score = sameRole * 10 + result[i].imageIds.length;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    result[bestIdx].imageIds.push(img.id);
    assigned.add(img.id);
  }

  // Urutkan dalam scene: background -> subject -> foreground
  const rank = { background: 0, subject: 1, foreground: 2 };
  for (const s of result) {
    s.imageIds.sort((a, b) => {
      const ia = byId.get(a)!;
      const ib = byId.get(b)!;
      const r = rank[effectiveRole(ia)] - rank[effectiveRole(ib)];
      return r !== 0 ? r : ia.order - ib.order;
    });
  }
  return result;
}

/** Buat timing kata heuristik dari naskah jika TTS belum dibuat (untuk live preview). */
export function estimateWordTimings(script: string, totalSec?: number): WordTiming[] {
  const tokens = script.trim() ? script.trim().split(/\s+/) : [];
  if (!tokens.length) return [];
  const weights = tokens.map((t) => {
    const clean = t.replace(/[^a-zA-Z0-9]/g, "");
    let w = Math.max(1.5, clean.length * 0.55);
    if (/[.!?]$/.test(t)) w += 2.2;
    else if (/[,;:]$/.test(t)) w += 1.1;
    return w;
  });
  const sumW = weights.reduce((a, b) => a + b, 0);
  const estTotal = totalSec && totalSec > 0 ? totalSec : Math.max(1.2, estimateSpeechSeconds(script) * 0.92);
  let cursor = 0.05;
  return tokens.map((text, i) => {
    const dur = (weights[i] / sumW) * Math.max(0.5, estTotal - 0.1);
    const start = cursor;
    const end = cursor + dur;
    cursor = end;
    return {
      text,
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
    };
  });
}

export function buildCaptionChunks(
  words: WordTiming[],
  cfg: Partial<CaptionConfig> = {},
): CaptionChunk[] {
  const perChunk = Math.max(1, Math.min(5, Math.round(cfg.wordsPerChunk ?? DEFAULT_CAPTIONS.wordsPerChunk)));
  const chunks: CaptionChunk[] = [];
  let i = 0;
  while (i < words.length) {
    const group: WordTiming[] = [words[i]];
    let j = i + 1;
    while (j < words.length && group.length < perChunk) {
      const prev = words[j - 1];
      const next = words[j];
      const gap = next.start - prev.end;
      const combinedLen = group.map((g) => g.text).join(" ").length + 1 + next.text.length;
      const terminal = /[.!?;:]$/.test(prev.text);
      if (terminal || gap > 0.32 || combinedLen > 22) break;
      group.push(next);
      j++;
    }
    const start = group[0].start;
    const last = group[group.length - 1];
    const nextStart = j < words.length ? words[j].start : last.end + 0.12;
    const end = Math.max(last.end + 0.04, Math.min(nextStart - 0.01, last.end + 0.35));
    chunks.push({
      text: group.map((g) => g.text).join(" "),
      start: Number(start.toFixed(3)),
      end: Number(Math.max(start + 0.12, end).toFixed(3)),
      words: group,
    });
    i = j;
  }
  return chunks;
}

const srtTime = (sec: number) => {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
};

export function buildSrt(chunks: CaptionChunk[]): string {
  return chunks
    .map(
      (c, i) =>
        `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`,
    )
    .join("\n");
}

const CONTRAST_MOTION: Record<MotionPreset, MotionPreset[]> = {
  "push-in": ["push-in", "dutch-tilt", "pan-right"],
  "pull-out": ["pull-out", "push-in", "orbit"],
  "pan-left": ["pan-left", "push-in", "crane"],
  "pan-right": ["pan-right", "dutch-tilt", "push-in"],
  orbit: ["orbit", "push-in", "dutch-tilt"],
  "dutch-tilt": ["dutch-tilt", "push-in", "orbit"],
  crane: ["crane", "push-in", "pan-left"],
  float: ["float", "push-in", "pan-right"],
};

export function getProjectWords(project: Project): WordTiming[] {
  if (project.words?.length) return project.words;
  return estimateWordTimings(project.script);
}

export function buildTimeline(project: Project): Timeline {
  const fps = project.fps || 30;
  const { width, height } = resolutionFor(project.aspect);
  const scenes = assignImagesToScenes(
    project.scenes?.length
      ? project.scenes
      : syncScenesWithScript(project.script, [], project),
    project.images ?? [],
  );
  const estimatedVoiceSec = estimateSpeechSeconds(project.script);
  const hasVoiceAudio = Boolean(project.voice?.audioUrl && project.voice?.durationSec > 0);
  const voiceDurationSec = hasVoiceAudio ? project.voice.durationSec : estimatedVoiceSec;
  const tail = Math.max(0, project.tailPaddingSec ?? 0.6);

  let totalSec: number;
  if (project.durationMode === "custom") {
    totalSec = Math.max(1, project.customDurationSec || 15);
  } else {
    const base = voiceDurationSec > 0 ? voiceDurationSec : Math.max(3, scenes.length * 3);
    totalSec = Math.max(1.5, base + (hasVoiceAudio || estimatedVoiceSec > 0 ? tail : 0));
  }
  const totalFrames = Math.max(1, Math.ceil(totalSec * fps));
  const exactTotalSec = totalFrames / fps;

  const words = getProjectWords(project);

  // ---- Align scene text ke timing kata narasi ----
  const sceneBounds: Timeline["sceneBounds"] = [];
  if (scenes.length === 0) {
    sceneBounds.push({
      startSec: 0,
      endSec: exactTotalSec,
      a: 0,
      b: totalFrames,
    });
  } else if (words.length > 0 && project.script.trim()) {
    const normWords = words.map((w) => ({ ...w, n: normWord(w.text) }));
    let searchFrom = 0;
    const matched: { start: number; end: number }[] = [];
    for (const sc of scenes) {
      const sceneTokens = sc.text.split(/\s+/).map(normWord).filter(Boolean);
      if (!sceneTokens.length) {
        matched.push({ start: -1, end: -1 });
        continue;
      }
      let firstIdx = -1;
      let lastIdx = -1;
      let ptr = searchFrom;
      let matchedCount = 0;
      for (const tok of sceneTokens) {
        let found = -1;
        const limit = Math.min(normWords.length, ptr + 25);
        for (let k = ptr; k < limit; k++) {
          if (normWords[k].n === tok) {
            found = k;
            break;
          }
        }
        if (found >= 0) {
          if (firstIdx < 0) firstIdx = found;
          lastIdx = found;
          ptr = found + 1;
          matchedCount++;
        }
      }
      if (firstIdx >= 0 && matchedCount >= Math.max(1, Math.ceil(sceneTokens.length * 0.35))) {
        matched.push({
          start: normWords[firstIdx].start,
          end: normWords[lastIdx].end,
        });
        searchFrom = lastIdx + 1;
      } else {
        matched.push({ start: -1, end: -1 });
      }
    }

    // Isi scene yang gagal match dengan interpolasi monoton
    const speechStart = words[0].start;
    const speechEnd = Math.min(exactTotalSec, words[words.length - 1].end);
    for (let i = 0; i < matched.length; i++) {
      if (matched[i].start < 0) {
        const prevEnd = i > 0 ? matched[i - 1].end : speechStart;
        let nextStart = speechEnd;
        for (let j = i + 1; j < matched.length; j++) {
          if (matched[j].start >= 0) {
            nextStart = matched[j].start;
            break;
          }
        }
        const w = estimateSpeechSeconds(scenes[i].text) || 1.5;
        const nextUnmatchedIdx = matched.findIndex(
          (m, k) => k > i && m.start >= 0,
        );
        const gapCount =
          nextUnmatchedIdx < 0 ? matched.length - i : nextUnmatchedIdx - i;
        const span = Math.max(0.3, nextStart - prevEnd);
        const dur = Math.min(span, Math.max(0.3, span / gapCount || w));
        matched[i] = {
          start: prevEnd >= 0 ? prevEnd : speechStart,
          end: (prevEnd >= 0 ? prevEnd : speechStart) + dur,
        };
      }
    }

    let runningStart = 0;
    for (let i = 0; i < scenes.length; i++) {
      const isLast = i === scenes.length - 1;
      const rawStart =
        i === 0 ? 0 : Math.max(runningStart + 0.1, matched[i].start - 0.06);
      let rawEnd = isLast
        ? exactTotalSec
        : Math.max(rawStart + 0.4, (matched[i].end + matched[i + 1].start) / 2);
      if (isLast && project.durationMode === "custom") rawEnd = exactTotalSec;
      rawEnd = Math.min(exactTotalSec, Math.max(rawStart + 1 / fps, rawEnd));
      const a = Math.min(totalFrames - 1, Math.max(0, Math.round(rawStart * fps)));
      const b = Math.max(a + 1, Math.min(totalFrames, Math.round(rawEnd * fps)));
      sceneBounds.push({
        startSec: a / fps,
        endSec: b / fps,
        a,
        b: isLast ? totalFrames : b,
      });
      runningStart = b / fps;
    }
  } else {
    // Tanpa narasi / tanpa kata: bagi proporsional terhadap jumlah kata tiap scene
    const weights = scenes.map((s) => Math.max(1, countWords(s.text)));
    const sum = weights.reduce((a, b) => a + b, 0);
    let acc = 0;
    scenes.forEach((s, i) => {
      const a = Math.round((acc / sum) * totalFrames);
      acc += weights[i];
      const b = i === scenes.length - 1 ? totalFrames : Math.round((acc / sum) * totalFrames);
      sceneBounds.push({
        startSec: a / fps,
        endSec: b / fps,
        a,
        b: Math.max(a + 1, b),
      });
    });
  }

  // ---- Pecah tiap scene menjadi 1-3 sub-shot sinematik ----
  const imgById = new Map(project.images.map((im) => [im.id, im]));
  const subShots: SubShot[] = [];
  const flashFrames: number[] = [];
  const kickFrames: number[] = [];
  const sfxEvents: Timeline["sfxEvents"] = [];

  scenes.forEach((sc, si) => {
    const bound = sceneBounds[si];
    const durFrames = Math.max(1, bound.b - bound.a);
    const durSec = durFrames / fps;
    const imgs = sc.imageIds.map((id) => imgById.get(id)).filter(Boolean) as UploadedImage[];
    const bgs = imgs.filter((im) => effectiveRole(im) === "background");
    const subjects = imgs.filter((im) => effectiveRole(im) === "subject");
    const fgs = imgs.filter((im) => effectiveRole(im) === "foreground");

    let parts = 1;
    if (bgs.length > 1) parts = Math.min(bgs.length, 3);
    else if (subjects.length > 1 && durSec > 3.2) parts = Math.min(subjects.length, 2);
    if (durSec > 4.2 && parts < 2) parts = 2;
    if (durSec > 8.5 && parts < 3) parts = 3;
    if (durSec < 1.4) parts = 1;

    const motions = CONTRAST_MOTION[sc.motion] ?? CONTRAST_MOTION["push-in"];
    const stageMode = sc.stageMode ?? project.stageMode ?? "diorama";

    // Camera kick pada kata berpuncak !/? atau kata kapital/angka di dalam scene ini
    const punchWords = words.filter(
      (w) =>
        w.start >= bound.startSec &&
        w.start < bound.endSec &&
        (/[!?]$/.test(w.text) || /\d/.test(w.text)),
    );

    for (let sub = 0; sub < parts; sub++) {
      const a = sub === 0 ? bound.a : Math.round(bound.a + (durFrames * sub) / parts);
      const b = sub === parts - 1 ? bound.b : Math.round(bound.a + (durFrames * (sub + 1)) / parts);
      if (b <= a) continue;
      const motion = sub === 0 ? sc.motion : motions[sub % motions.length];
      const isSceneStart = sub === 0;
      const transition = isSceneStart && si > 0 ? sc.transition : "cut";
      const xfadeFrames =
        transition === "crossfade" ? Math.min(8, Math.max(4, Math.round(fps * 0.2))) : 0;
      const flash =
        transition === "flash" ||
        (si === 1 && sub === 0 && project.defaultTransition === "flash");

      const primaryBg =
        bgs.length > 0 ? bgs[Math.min(sub, bgs.length - 1)].id : null;
      const shotSubjects =
        subjects.length > 1 && parts > 1
          ? [subjects[sub % subjects.length].id]
          : subjects.map((x) => x.id);

      const subKicks: number[] = [];
      // kick halus tepat setelah cut pada sub-shot kontras (bukan frame 0 video)
      if (a > 4 && (motion === "dutch-tilt" || transition === "cut" || transition === "whip")) {
        subKicks.push(Math.min(b - 2, a + 2));
      }
      for (const pw of punchWords) {
        const kf = Math.round(pw.start * fps) - 2; // reaksi visual 2 frame SEBELUM kata
        if (kf > a + 4 && kf < b - 8) subKicks.push(kf);
      }
      const uniqueKicks = Array.from(new Set(subKicks)).filter(
        (k, idx, arr) => idx === 0 || k - arr[idx - 1] >= Math.round(fps * 0.45),
      );
      kickFrames.push(...uniqueKicks);

      if (flash && a > 0) flashFrames.push(a);

      // SFX events (detik)
      const startSec = a / fps;
      const pan = ((si + sub) % 3 - 1) * 0.25;
      if (isSceneStart && sc.sfx && sc.sfx !== "none") {
        sfxEvents.push({ timeSec: startSec, kind: sc.sfx, pan, gainDb: -3 });
      } else if (sub > 0 || (si > 0 && sc.sfx === "none")) {
        sfxEvents.push({
          timeSec: Math.max(0, startSec - 0.06),
          kind: "whoosh",
          pan,
          gainDb: -7,
        });
      }
      if (transition === "whip") {
        sfxEvents.push({ timeSec: Math.max(0, startSec - 0.14), kind: "whoosh", pan, gainDb: -4 });
      }
      if (flash) {
        sfxEvents.push({ timeSec: Math.max(0, startSec - 0.42), kind: "flash", pan: 0, gainDb: -3.5 });
      }
      for (const kf of uniqueKicks) {
        sfxEvents.push({ timeSec: kf / fps, kind: "impact", pan: 0, gainDb: -5 });
      }

      subShots.push({
        id: `${sc.id}-sub${sub}`,
        sceneIndex: si,
        subIndex: sub,
        a,
        b,
        light: sc.light ?? ("golden" as LightKey),
        motion,
        stageMode,
        transition,
        xfadeFrames,
        flash,
        backgroundId: primaryBg,
        subjectIds: shotSubjects,
        foregroundIds: fgs.map((x) => x.id),
        primaryImageId: primaryBg ?? shotSubjects[0] ?? null,
        kickFrames: uniqueKicks,
        cInf:
          motion === "dutch-tilt" || motion === "push-in"
            ? 9
            : motion === "crane"
              ? 4
              : 6.5,
        rollDeg:
          motion === "dutch-tilt" ? (si % 2 === 0 ? -4.2 : 4.2) : 0,
      });
    }
  });

  if (subShots.length === 0) {
    subShots.push({
      id: "empty-0",
      sceneIndex: 0,
      subIndex: 0,
      a: 0,
      b: totalFrames,
      light: project.defaultLight ?? "golden",
      motion: project.defaultMotion ?? "push-in",
      stageMode: project.stageMode ?? "diorama",
      transition: "cut",
      xfadeFrames: 0,
      flash: false,
      backgroundId: null,
      subjectIds: [],
      foregroundIds: [],
      primaryImageId: null,
      kickFrames: [],
      cInf: 6,
      rollDeg: 0,
    });
  }

  subShots.sort((a, b) => a.a - b.a);
  sfxEvents.sort((a, b) => a.timeSec - b.timeSec);

  const captionChunks = buildCaptionChunks(words, project.captions ?? DEFAULT_CAPTIONS);

  return {
    fps,
    width,
    height,
    voiceDurationSec,
    estimatedVoiceSec,
    totalSec: exactTotalSec,
    totalFrames,
    sceneBounds,
    subShots,
    flashFrames: Array.from(new Set(flashFrames)).sort((a, b) => a - b),
    kickFrames: Array.from(new Set(kickFrames)).sort((a, b) => a - b),
    sfxEvents,
    captionChunks,
  };
}

export const subShotAt = (tl: Timeline, frame: number): SubShot => {
  for (let i = tl.subShots.length - 1; i >= 0; i--) {
    if (frame >= tl.subShots[i].a) return tl.subShots[i];
  }
  return tl.subShots[0];
};

export const subShotLayersAt = (
  tl: Timeline,
  frame: number,
): { shot: SubShot; alpha: number }[] => {
  const cur = subShotAt(tl, frame);
  const idx = tl.subShots.indexOf(cur);
  if (idx > 0 && cur.xfadeFrames > 0) {
    const prev = tl.subShots[idx - 1];
    const half = cur.xfadeFrames / 2;
    if (frame >= cur.a - half && frame < cur.a + half) {
      return [
        { shot: prev, alpha: 1 },
        { shot: cur, alpha: clamp01((frame - (cur.a - half) + 1) / (cur.xfadeFrames + 1)) },
      ];
    }
  }
  return [{ shot: cur, alpha: 1 }];
};
