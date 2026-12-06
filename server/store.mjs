import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  PROJECTS_DB_DIR,
  assertSafeId,
  ensureDirs,
  hashString,
  projectOutDir,
  projectPublicDir,
} from "./paths.mjs";
import { loadShared } from "./shared.mjs";

export function slugify(text) {
  return (
    (text || "project")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 42) || "project"
  );
}

function dbPath(id) {
  assertSafeId(id);
  return path.join(PROJECTS_DB_DIR, `${id}.json`);
}

function writeJsonAtomic(file, data) {
  ensureDirs();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

export function normalizeProject(raw, shared) {
  const base = shared.createDefaultProject(
    raw.id,
    raw.title || "Project Tanpa Judul",
    raw.createdAt || new Date().toISOString(),
  );
  const merged = {
    ...base,
    ...raw,
    voice: { ...base.voice, ...(raw.voice || {}) },
    captions: { ...base.captions, ...(raw.captions || {}) },
    audio: { ...base.audio, ...(raw.audio || {}) },
    post: { ...base.post, ...(raw.post || {}) },
    scenes: Array.isArray(raw.scenes) ? raw.scenes : [],
    images: Array.isArray(raw.images) ? raw.images : [],
    words: Array.isArray(raw.words) ? raw.words : [],
  };
  if (merged.script?.trim() && merged.scenes.length === 0) {
    merged.scenes = shared.syncScenesWithScript(merged.script, [], merged);
  }
  return merged;
}

export function computeVoiceHash(project) {
  if (project.voice.provider === "upload") {
    return hashString(
      JSON.stringify({
        p: "upload",
        url: project.voice.audioUrl,
        at: project.voice.generatedAt,
        script: project.script.trim(),
      }),
    );
  }
  return hashString(
    JSON.stringify({
      p: project.voice.provider,
      v: project.voice.voiceId,
      r: project.voice.rate,
      pi: project.voice.pitch,
      l: project.voice.language,
      script: project.script.trim(),
    }),
  );
}

export function computeMixHash(project, shared) {
  const tl = shared.buildTimeline(project);
  const { mixUrl, mixHash, ...audioCfg } = project.audio;
  void mixUrl;
  void mixHash;
  return hashString(
    JSON.stringify({
      vh: computeVoiceHash(project),
      vAt: project.voice.generatedAt,
      totalSec: tl.totalSec,
      events: tl.sfxEvents,
      audio: audioCfg,
    }),
  );
}

export function saveProject(project) {
  project.updatedAt = new Date().toISOString();
  writeJsonAtomic(dbPath(project.id), project);
  return project;
}

export async function getProject(id) {
  const file = dbPath(id);
  if (!fs.existsSync(file)) {
    const err = new Error(`Project '${id}' tidak ditemukan.`);
    err.statusCode = 404;
    throw err;
  }
  const shared = await loadShared();
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  return normalizeProject(raw, shared);
}

export async function listProjects({ withDetails = false } = {}) {
  ensureDirs();
  const shared = await loadShared();
  const files = fs.readdirSync(PROJECTS_DB_DIR).filter((f) => f.endsWith(".json"));
  const projects = [];
  for (const f of files) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(PROJECTS_DB_DIR, f), "utf8"));
      const p = normalizeProject(raw, shared);
      projects.push(withDetails ? await serializeProject(p) : summarizeProject(p, shared));
    } catch (e) {
      console.warn(`Lewati file project rusak ${f}:`, e.message);
    }
  }
  projects.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return projects;
}

function summarizeProject(p, shared) {
  const tl = shared.buildTimeline(p);
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    status: p.status,
    aspect: p.aspect,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    imageCount: p.images.length,
    sceneCount: p.scenes.length || shared.splitScriptIntoScenes(p.script).length,
    wordCount: shared.countWords(p.script),
    hasVoice: Boolean(p.voice.audioUrl),
    voiceStale: Boolean(p.voice.audioUrl) && p.voice.scriptHash !== computeVoiceHash(p),
    durationSec: tl.totalSec,
    lastRender: p.lastRender,
  };
}

export async function serializeProject(p) {
  const shared = await loadShared();
  const tl = shared.buildTimeline(p);
  const voiceHash = computeVoiceHash(p);
  const mixHash = computeMixHash(p, shared);
  const voiceFile = p.voice.audioUrl
    ? path.join(projectPublicDir(p.id), "audio", path.basename(p.voice.audioUrl))
    : null;
  const mixFile = p.audio.mixUrl
    ? path.join(projectPublicDir(p.id), "audio", path.basename(p.audio.mixUrl))
    : null;
  const statsFile = path.join(projectPublicDir(p.id), "audio", "mix_stats.json");
  let mixStats = null;
  if (fs.existsSync(statsFile)) {
    try {
      mixStats = JSON.parse(fs.readFileSync(statsFile, "utf8"));
    } catch {
      mixStats = null;
    }
  }
  return {
    ...p,
    voice: {
      ...p.voice,
      audioUrl: p.voice.audioUrl && voiceFile && fs.existsSync(voiceFile) ? p.voice.audioUrl : null,
    },
    audio: {
      ...p.audio,
      mixUrl: p.audio.mixUrl && mixFile && fs.existsSync(mixFile) ? p.audio.mixUrl : null,
    },
    computed: {
      voiceHash,
      mixHash,
      voiceStale: Boolean(p.voice.audioUrl) && p.voice.scriptHash !== voiceHash,
      mixStale: Boolean(p.audio.mixUrl) && p.audio.mixHash !== mixHash,
      mixStats,
      timeline: {
        fps: tl.fps,
        width: tl.width,
        height: tl.height,
        totalSec: tl.totalSec,
        totalFrames: tl.totalFrames,
        voiceDurationSec: tl.voiceDurationSec,
        estimatedVoiceSec: tl.estimatedVoiceSec,
        subShotCount: tl.subShots.length,
        sfxEventCount: tl.sfxEvents.length,
        captionCount: tl.captionChunks.length,
        sceneBounds: tl.sceneBounds,
      },
    },
  };
}

export async function createProject(input = {}) {
  ensureDirs();
  const shared = await loadShared();
  const title = String(input.title || "Project Tanpa Judul").trim().slice(0, 160);
  let baseId = slugify(input.slug || title);
  let id = baseId;
  if (fs.existsSync(dbPath(id))) {
    id = `${baseId}-${crypto.randomBytes(2).toString("hex")}`;
  }
  const now = new Date().toISOString();
  const p = shared.createDefaultProject(id, title, now);
  p.slug = id;
  if (input.aspect === "landscape") p.aspect = "landscape";
  if (input.description) p.description = String(input.description).slice(0, 1000);
  if (input.stylePreset) p.stylePreset = String(input.stylePreset);
  if (input.stageMode && ["diorama", "popup", "fullframe"].includes(input.stageMode)) p.stageMode = input.stageMode;
  if (input.hostCharacter) p.hostCharacter = input.hostCharacter;
  if (input.durationMode === "custom") {
    p.durationMode = "custom";
    p.customDurationSec = Math.max(1, Math.min(600, Number(input.customDurationSec) || 30));
  }
  if (input.script) {
    p.script = String(input.script);
    p.scenes = shared.syncScenesWithScript(p.script, [], p);
  }
  for (const d of [projectPublicDir(id), path.join(projectPublicDir(id), "images"), path.join(projectPublicDir(id), "audio"), projectOutDir(id)]) {
    fs.mkdirSync(d, { recursive: true });
  }
  saveProject(p);
  return serializeProject(p);
}

const EDITABLE_TOP = new Set([
  "title",
  "description",
  "aspect",
  "fps",
  "durationMode",
  "customDurationSec",
  "tailPaddingSec",
  "stylePreset",
  "characterConsistency",
  "stageMode",
  "hostCharacter",
  "defaultLight",
  "defaultMotion",
  "defaultTransition",
  "script",
  "scenes",
  "images",
  "captions",
  "post",
  "audio",
]);

export async function updateProject(id, patch = {}) {
  const shared = await loadShared();
  const p = await getProject(id);
  if (p.status === "rendering") {
    // Tetap izinkan edit metadata, tapi beri catatan jika sedang render
  }
  const scriptChanged =
    typeof patch.script === "string" && patch.script !== p.script;

  for (const key of EDITABLE_TOP) {
    if (!(key in patch)) continue;
    if (key === "captions") {
      p.captions = { ...p.captions, ...sanitizeCaptions(patch.captions, p.captions) };
    } else if (key === "post") {
      p.post = { ...p.post, ...patch.post };
      p.post.gradeStrength = Math.max(0, Math.min(1, Number(p.post.gradeStrength) || 0));
    } else if (key === "audio") {
      const { mixUrl, mixHash, ...rest } = patch.audio || {};
      void mixUrl;
      void mixHash;
      p.audio = { ...p.audio, ...rest };
    } else if (key === "scenes" && Array.isArray(patch.scenes)) {
      p.scenes = patch.scenes.map((s, i) => ({
        ...s,
        index: i,
        id: String(s.id || `scene-${i}`),
        imageIds: Array.isArray(s.imageIds) ? s.imageIds.map(String) : [],
      }));
    } else if (key === "images" && Array.isArray(patch.images)) {
      // Hanya update atribut gambar yang sudah terdaftar di project (keamanan path)
      const existing = new Map(p.images.map((im) => [im.id, im]));
      p.images = patch.images
        .filter((im) => existing.has(im.id))
        .map((im, idx) => {
          const orig = existing.get(im.id);
          return {
            ...orig,
            role: ["auto", "background", "subject", "foreground"].includes(im.role) ? im.role : orig.role,
            order: Number.isFinite(im.order) ? im.order : idx,
            sceneIndex:
              im.sceneIndex === null || im.sceneIndex === undefined
                ? null
                : Math.max(0, Math.min(500, Math.round(Number(im.sceneIndex)))),
            motion: im.motion || undefined,
            scale: Math.max(0.3, Math.min(3, Number(im.scale) || 1)),
            offsetX: Math.max(-1.5, Math.min(1.5, Number(im.offsetX) || 0)),
            offsetY: Math.max(-1.5, Math.min(1.5, Number(im.offsetY) || 0)),
            prompt: typeof im.prompt === "string" ? im.prompt.slice(0, 4000) : orig.prompt,
          };
        });
    } else if (key === "customDurationSec") {
      p.customDurationSec = Math.max(1, Math.min(900, Number(patch.customDurationSec) || 30));
    } else if (key === "tailPaddingSec") {
      p.tailPaddingSec = Math.max(0, Math.min(10, Number(patch.tailPaddingSec) || 0));
    } else if (key === "fps") {
      p.fps = [24, 25, 30, 60].includes(Number(patch.fps)) ? Number(patch.fps) : 30;
    } else if (key === "title") {
      p.title = String(patch.title || "Project Tanpa Judul").trim().slice(0, 160);
    } else if (key === "script") {
      p.script = String(patch.script ?? "").slice(0, 50000);
    } else {
      p[key] = patch[key];
    }
  }

  if (typeof patch.voice === "object" && patch.voice) {
    const { audioUrl, durationSec, generatedAt, scriptHash, ...voiceEditable } = patch.voice;
    void audioUrl;
    void durationSec;
    void generatedAt;
    void scriptHash;
    p.voice = { ...p.voice, ...voiceEditable };
  }

  // Sinkronkan scenes dari naskah jika naskah berubah dan scenes tidak dikirim eksplisit
  if (scriptChanged && !Array.isArray(patch.scenes)) {
    p.scenes = shared.syncScenesWithScript(p.script, p.scenes, p);
  }

  if (p.status === "error" || p.status === "draft") {
    p.status = p.images.length > 0 || p.script.trim() ? "ready" : "draft";
  }

  saveProject(p);
  return serializeProject(p);
}

function sanitizeCaptions(input = {}, prev) {
  const out = { ...prev };
  if (typeof input.enabled === "boolean") out.enabled = input.enabled;
  if (["comic-stroke", "active-word", "box"].includes(input.style)) out.style = input.style;
  if (["bottom", "lower-middle", "top"].includes(input.position)) out.position = input.position;
  if (Number.isFinite(Number(input.fontSize))) out.fontSize = Math.max(28, Math.min(140, Math.round(Number(input.fontSize))));
  if (Number.isFinite(Number(input.wordsPerChunk))) out.wordsPerChunk = Math.max(1, Math.min(5, Math.round(Number(input.wordsPerChunk))));
  if (typeof input.highlightColor === "string" && /^#[0-9a-fA-F]{6}$/.test(input.highlightColor)) out.highlightColor = input.highlightColor;
  if (typeof input.textColor === "string" && /^#[0-9a-fA-F]{6}$/.test(input.textColor)) out.textColor = input.textColor;
  if (typeof input.uppercase === "boolean") out.uppercase = input.uppercase;
  return out;
}

export async function deleteProject(id) {
  await getProject(id); // pastikan ada & id valid
  fs.rmSync(dbPath(id), { force: true });
  fs.rmSync(projectPublicDir(id), { recursive: true, force: true });
  fs.rmSync(projectOutDir(id), { recursive: true, force: true });
  return { ok: true, id };
}

export async function duplicateProject(id) {
  const src = await getProject(id);
  const shared = await loadShared();
  void shared;
  const newId = `${slugify(src.title).slice(0, 32)}-copy-${crypto.randomBytes(2).toString("hex")}`;
  const now = new Date().toISOString();
  const copy = JSON.parse(JSON.stringify(src));
  copy.id = newId;
  copy.slug = newId;
  copy.title = `${src.title} (Salinan)`.slice(0, 160);
  copy.createdAt = now;
  copy.updatedAt = now;
  copy.status = "ready";
  copy.lastRender = null;

  const rewrite = (url) =>
    typeof url === "string" ? url.replace(`projects/${src.id}/`, `projects/${newId}/`) : url;
  copy.images = copy.images.map((im) => ({ ...im, url: rewrite(im.url) }));
  copy.voice.audioUrl = rewrite(copy.voice.audioUrl);
  copy.audio.mixUrl = null;
  copy.audio.mixHash = null;

  if (fs.existsSync(projectPublicDir(src.id))) {
    fs.cpSync(projectPublicDir(src.id), projectPublicDir(newId), { recursive: true });
  }
  fs.mkdirSync(projectOutDir(newId), { recursive: true });
  saveProject(copy);
  return serializeProject(copy);
}
