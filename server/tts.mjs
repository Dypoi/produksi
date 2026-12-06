import fs from "node:fs";
import path from "node:path";
import {
  DATA_DIR,
  hashString,
  projectPublicDir,
  runPythonScript,
} from "./paths.mjs";
import { getConfigValue } from "./settings.mjs";
import { loadShared } from "./shared.mjs";
import { computeVoiceHash, saveProject } from "./store.mjs";

let voicesCache = null;

export async function listVoices(force = false) {
  if (voicesCache && !force) return voicesCache;
  const res = await runPythonScript("tts_engine.py", ["--list-voices"], { timeout: 20000 });
  if (res.ok) {
    try {
      const data = JSON.parse(res.stdout.trim());
      voicesCache = {
        ...data,
        keys: {
          elevenlabs: Boolean(getConfigValue("ELEVENLABS_API_KEY")),
          openai: Boolean(getConfigValue("OPENAI_API_KEY")),
          google: Boolean(getConfigValue("GOOGLE_TTS_API_KEY")),
        },
      };
      return voicesCache;
    } catch {
      // fallthrough
    }
  }
  return {
    voices: [
      { provider: "edge", id: "id-ID-ArdiNeural", name: "Ardi — Pria Indonesia (Neural)", lang: "id-ID", gender: "male" },
      { provider: "edge", id: "id-ID-GadisNeural", name: "Gadis — Wanita Indonesia (Neural)", lang: "id-ID", gender: "female" },
      { provider: "local", id: "auto", name: "Suara Offline Sistem", lang: "id-ID", gender: "auto" },
    ],
    localAvailable: false,
    pythonError: res.stderr || res.error,
    keys: {
      elevenlabs: Boolean(getConfigValue("ELEVENLABS_API_KEY")),
      openai: Boolean(getConfigValue("OPENAI_API_KEY")),
      google: Boolean(getConfigValue("GOOGLE_TTS_API_KEY")),
    },
  };
}

function apiKeyFor(provider) {
  if (provider === "elevenlabs") return getConfigValue("ELEVENLABS_API_KEY");
  if (provider === "openai") return getConfigValue("OPENAI_API_KEY");
  if (provider === "google") return getConfigValue("GOOGLE_TTS_API_KEY");
  return "";
}

export async function generateNarration(project) {
  if (!project.script.trim()) {
    const err = new Error("Naskah masih kosong. Isi naskah terlebih dahulu.");
    err.statusCode = 400;
    throw err;
  }
  const audioDir = path.join(projectPublicDir(project.id), "audio");
  fs.mkdirSync(audioDir, { recursive: true });
  const outAudio = path.join(audioDir, "voice.mp3");
  const outWords = path.join(audioDir, "words.json");
  const jobFile = path.join(audioDir, "tts_job.json");
  const resFile = path.join(audioDir, "tts_result.json");

  const job = {
    provider: project.voice.provider === "upload" ? "edge" : project.voice.provider,
    text: project.script.trim(),
    voiceId: project.voice.voiceId || "id-ID-ArdiNeural",
    rate: project.voice.rate || "+0%",
    pitch: project.voice.pitch || "+0Hz",
    language: project.voice.language || "id-ID",
    apiKey: apiKeyFor(project.voice.provider),
    outAudio,
    outWords,
  };
  fs.writeFileSync(jobFile, JSON.stringify(job, null, 2), "utf8");
  fs.rmSync(resFile, { force: true });

  const res = await runPythonScript("tts_engine.py", ["--job", jobFile, "--result", resFile], {
    timeout: 300000,
  });

  if (!res.ok || !fs.existsSync(resFile)) {
    let msg = res.stderr || res.error || "Gagal membuat narasi TTS.";
    if (fs.existsSync(resFile)) {
      try {
        msg = JSON.parse(fs.readFileSync(resFile, "utf8")).error || msg;
      } catch {
        // ignore
      }
    }
    // Bersihkan prefix traceback python agar pesan mudah dibaca
    const lines = msg.trim().split("\n");
    const clean = lines[lines.length - 1] || msg;
    const err = new Error(clean.replace(/^RuntimeError:\s*/, ""));
    err.statusCode = 502;
    throw err;
  }

  const result = JSON.parse(fs.readFileSync(resFile, "utf8"));
  if (!result.ok) {
    const err = new Error(result.error || "Gagal membuat narasi.");
    err.statusCode = 502;
    throw err;
  }

  const words = JSON.parse(fs.readFileSync(outWords, "utf8"));
  project.voice = {
    ...project.voice,
    provider: job.provider,
    audioUrl: `projects/${project.id}/audio/voice.mp3`,
    durationSec: result.durationSec,
    generatedAt: new Date().toISOString(),
    scriptHash: computeVoiceHash(project),
    engineLabel:
      job.provider === "edge"
        ? "Microsoft Edge Neural"
        : job.provider === "elevenlabs"
          ? "ElevenLabs Multilingual v2"
          : job.provider === "google"
            ? "Google Cloud TTS"
            : job.provider === "openai"
              ? "OpenAI TTS"
              : "Suara Lokal Offline",
  };
  project.words = words;
  project.audio.mixHash = null;
  if (project.durationMode === "voice") {
    project.status = "ready";
  }
  saveProject(project);
  return result;
}

export async function registerUploadedNarration(project, tempFilePath, originalName) {
  const shared = await loadShared();
  const ext = (path.extname(originalName || tempFilePath) || ".mp3").toLowerCase().replace(/[^.a-z0-9]/g, "");
  const safeExt = [".mp3", ".wav", ".ogg", ".m4a", ".flac", ".aac"].includes(ext) ? ext : ".mp3";
  const audioDir = path.join(projectPublicDir(project.id), "audio");
  fs.mkdirSync(audioDir, { recursive: true });
  const destName = `voice_upload${safeExt}`;
  const dest = path.join(audioDir, destName);
  fs.copyFileSync(tempFilePath, dest);
  fs.rmSync(tempFilePath, { force: true });

  const probe = await runPythonScript("media_info.py", ["audio", dest], { timeout: 60000 });
  if (!probe.ok) {
    const err = new Error("Gagal membaca durasi file audio: " + (probe.stderr || probe.error));
    err.statusCode = 400;
    throw err;
  }
  const info = JSON.parse(probe.stdout.trim());
  const durationSec = Number(info.durationSec) || 0;
  if (durationSec <= 0) {
    const err = new Error("Durasi audio terbaca 0 detik — pastikan file audio valid.");
    err.statusCode = 400;
    throw err;
  }

  project.voice = {
    ...project.voice,
    provider: "upload",
    voiceId: originalName || destName,
    audioUrl: `projects/${project.id}/audio/${destName}`,
    durationSec,
    generatedAt: new Date().toISOString(),
    scriptHash: "",
    engineLabel: "Audio Upload Manual",
  };
  project.words = shared.estimateWordTimings(project.script, durationSec);
  project.voice.scriptHash = computeVoiceHash(project);
  project.audio.mixHash = null;
  project.status = "ready";
  saveProject(project);
  return { ok: true, durationSec, wordCount: project.words.length };
}

export async function ensureVoicePreview({ provider = "edge", voiceId = "id-ID-ArdiNeural", rate = "+0%", pitch = "+0Hz" }) {
  const sampleText = voiceId.startsWith("en-")
    ? "Hello! Welcome to your two D in three D animation studio. Let's make something amazing!"
    : "Halo! Selamat datang di Studio Produksi animasi dua di dalam tiga dimensi. Yuk, buat video keren!";
  const key = hashString(JSON.stringify({ provider, voiceId, rate, pitch, v: 1 }));
  const dir = path.join(DATA_DIR, "voice-previews");
  fs.mkdirSync(dir, { recursive: true });
  const outAudio = path.join(dir, `${key}.mp3`);
  if (fs.existsSync(outAudio)) return { file: outAudio, cached: true, url: `/api/tts/preview-audio/${key}.mp3` };

  const jobFile = path.join(dir, `${key}.job.json`);
  const outWords = path.join(dir, `${key}.words.json`);
  const resFile = path.join(dir, `${key}.res.json`);
  fs.writeFileSync(
    jobFile,
    JSON.stringify({
      provider,
      text: sampleText,
      voiceId,
      rate,
      pitch,
      language: voiceId.startsWith("en-") ? "en-US" : "id-ID",
      apiKey: apiKeyFor(provider),
      outAudio,
      outWords,
    }),
    "utf8",
  );
  const res = await runPythonScript("tts_engine.py", ["--job", jobFile, "--result", resFile], { timeout: 120000 });
  if (!res.ok || !fs.existsSync(outAudio)) {
    let msg = res.stderr || "Gagal membuat preview suara.";
    if (fs.existsSync(resFile)) {
      try {
        msg = JSON.parse(fs.readFileSync(resFile, "utf8")).error || msg;
      } catch {
        // ignore
      }
    }
    const err = new Error(msg.trim().split("\n").pop().replace(/^RuntimeError:\s*/, ""));
    err.statusCode = 502;
    throw err;
  }
  return { file: outAudio, cached: false, url: `/api/tts/preview-audio/${key}.mp3` };
}
