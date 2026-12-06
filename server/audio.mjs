import fs from "node:fs";
import path from "node:path";
import {
  OUT_DIR,
  projectOutDir,
  projectPublicDir,
  publicFileToAbs,
  runPythonScript,
} from "./paths.mjs";
import { loadShared } from "./shared.mjs";
import { computeMixHash, saveProject } from "./store.mjs";

export async function buildProjectMix(project, { force = false } = {}) {
  const shared = await loadShared();
  const tl = shared.buildTimeline(project);
  const audioDir = path.join(projectPublicDir(project.id), "audio");
  const outDir = projectOutDir(project.id);
  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });
  void OUT_DIR;

  // Selalu tulis file SRT terbaru
  const srtPath = path.join(outDir, "captions.srt");
  fs.writeFileSync(srtPath, shared.buildSrt(tl.captionChunks), "utf8");

  const mixPath = path.join(audioDir, "mix.wav");
  const expectedHash = computeMixHash(project, shared);
  if (
    !force &&
    project.audio.mixUrl &&
    project.audio.mixHash === expectedHash &&
    fs.existsSync(mixPath)
  ) {
    const statsFile = path.join(audioDir, "mix_stats.json");
    const stats = fs.existsSync(statsFile) ? JSON.parse(fs.readFileSync(statsFile, "utf8")) : null;
    return { cached: true, stats, srtPath };
  }

  const voiceAbs = project.voice.audioUrl ? publicFileToAbs(project.voice.audioUrl) : null;
  const specPath = path.join(audioDir, "mix_spec.json");
  const resPath = path.join(audioDir, "mix_stats.json");
  const spec = {
    voicePath: voiceAbs && fs.existsSync(voiceAbs) ? voiceAbs : null,
    outPath: mixPath,
    totalSec: tl.totalSec,
    fps: tl.fps,
    sfxEnabled: project.audio.sfxEnabled,
    sfxVolumeDb: project.audio.sfxVolumeDb,
    musicEnabled: project.audio.musicEnabled,
    musicVolumeDb: project.audio.musicVolumeDb,
    musicMood: project.audio.musicMood,
    voiceVolumeDb: project.audio.voiceVolumeDb,
    targetLufs: project.audio.targetLufs,
    events: tl.sfxEvents,
  };
  fs.writeFileSync(specPath, JSON.stringify(spec, null, 2), "utf8");
  fs.rmSync(resPath, { force: true });

  const res = await runPythonScript("build_mix.py", ["--spec", specPath, "--result", resPath], {
    timeout: 300000,
  });
  if (!res.ok || !fs.existsSync(resPath)) {
    const msg = (res.stderr || res.error || "Gagal melakukan mixing audio.").trim().split("\n").pop();
    const err = new Error(msg);
    err.statusCode = 500;
    throw err;
  }

  project.audio.mixUrl = `projects/${project.id}/audio/mix.wav`;
  project.audio.mixHash = computeMixHash(project, shared);
  saveProject(project);
  const stats = JSON.parse(fs.readFileSync(resPath, "utf8"));
  return { cached: false, stats, srtPath };
}
