/**
 * Isolated Render Worker (child process).
 * Menjalankan audio mix → webpack bundle → Chromium/WebGL render → thumbnail
 * di luar proses Express agar crash browser / OOM / unhandled rejection dari library
 * TIDAK PERNAH mematikan server dashboard & data project pengguna.
 *
 * Dipanggil oleh server/renderQueue.mjs via child_process.fork dengan IPC.
 */
import "dotenv/config";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  PUBLIC_DIR,
  ROOT,
  TMP_DIR,
  projectOutDir,
  projectPublicDir,
} from "../server/paths.mjs";
import { getProject, saveProject, serializeProject } from "../server/store.mjs";
import { buildProjectMix } from "../server/audio.mjs";
import {
  findSystemChrome,
  getChromiumOptions,
  humanizeRenderError,
} from "../server/browser.mjs";

const payloadRaw = process.env.RENDER_JOB_PAYLOAD;
if (!payloadRaw) {
  console.error("RENDER_JOB_PAYLOAD tidak diberikan.");
  process.exit(2);
}
const spec = JSON.parse(payloadRaw);
const { jobId, projectId, variants, scale } = spec;

let finished = false;
let stagingDir = path.join(TMP_DIR, `pub-${jobId}`);
let bundleDir = path.join(TMP_DIR, `bundle-${jobId}`);

function send(msg) {
  if (typeof process.send === "function" && process.connected) {
    try {
      process.send(msg);
    } catch {
      // parent sudah pergi
    }
  }
}

function cleanupDirs() {
  for (const d of [stagingDir, bundleDir]) {
    if (!d) continue;
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      // di Windows file kadang terkunci sesaat; coba sekali lagi async
      setTimeout(() => {
        try {
          fs.rmSync(d, { recursive: true, force: true });
        } catch {
          // abaikan
        }
      }, 1500).unref();
    }
  }
}

function failAndExit(rawError) {
  if (finished) return;
  finished = true;
  const friendly = humanizeRenderError(rawError?.stack || rawError?.message || String(rawError));
  send({ type: "error", error: friendly });
  cleanupDirs();
  // Beri waktu IPC flush sebelum exit
  setTimeout(() => process.exit(1), 120);
}

process.on("unhandledRejection", (reason) => {
  failAndExit(reason instanceof Error ? reason : new Error(String(reason)));
});
process.on("uncaughtException", (err) => {
  failAndExit(err);
});
process.on("SIGTERM", () => {
  cleanupDirs();
  process.exit(143);
});
process.on("SIGINT", () => {
  cleanupDirs();
  process.exit(130);
});
process.on("disconnect", () => {
  // Parent mati / dibatalkan
  cleanupDirs();
  process.exit(143);
});

async function prepareProjectPublicStaging(pid, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const srcProj = projectPublicDir(pid);
  if (fs.existsSync(srcProj)) {
    fs.cpSync(srcProj, path.join(dir, "projects", pid), { recursive: true });
  }
  for (const f of ["demo_vo.mp3", "saham_vo.mp3", "demo_mix.wav", "saham_mix.wav"]) {
    const s = path.join(PUBLIC_DIR, f);
    if (fs.existsSync(s)) fs.copyFileSync(s, path.join(dir, f));
  }
}

async function main() {
  const t0 = Date.now();
  send({ type: "stage", status: "preparing", stageLabel: "Memuat data project...", progress: 0.02 });
  let project = await getProject(projectId);
  project.status = "rendering";
  saveProject(project);

  // 1. Master Audio Mix
  send({ type: "stage", status: "audio", stageLabel: "Meracik narasi + SFX + musik (-15 LUFS)...", progress: 0.05 });
  send({ type: "log", line: "Membangun master audio (narasi, SFX prosedural, musik ducking)..." });
  const mix = await buildProjectMix(project, { force: false });
  if (mix.stats) {
    send({
      type: "log",
      line: `Audio siap: ${mix.stats.durationSec}s | ${mix.stats.lufsAfter} LUFS | TP ${mix.stats.truePeakDbtp} dBTP | ${mix.stats.sfxEventsPlaced} SFX.`,
    });
  }

  project = await getProject(projectId);
  const serialized = await serializeProject(project);

  // 2. Webpack Bundle Remotion
  send({ type: "stage", status: "bundling", stageLabel: "Mengompilasi komposisi 3D (webpack bundle)...", progress: 0.1 });
  send({ type: "log", line: "Menyiapkan staging aset & webpack bundle Remotion..." });
  await prepareProjectPublicStaging(project.id, stagingDir);

  const { bundle } = await import("@remotion/bundler");
  const { renderMedia, renderStill, selectComposition, ensureBrowser, makeCancelSignal } =
    await import("@remotion/renderer");
  const { cancelSignal, cancel } = makeCancelSignal();
  process.on("message", (m) => {
    if (m?.type === "cancel") cancel();
  });

  let lastBundleSent = 0;
  const serveUrl = await bundle({
    entryPoint: path.join(ROOT, "src", "index.ts"),
    publicDir: stagingDir,
    outDir: bundleDir,
    onProgress: (p) => {
      const now = Date.now();
      if (now - lastBundleSent > 400 || p >= 100) {
        lastBundleSent = now;
        send({ type: "progress", progress: 0.1 + (p / 100) * 0.12 });
      }
    },
  });
  send({ type: "log", line: "Bundle selesai." });

  // 3. Browser
  let browserExecutable = findSystemChrome();
  if (!browserExecutable) {
    send({ type: "log", line: "Chrome sistem tidak ditemukan → memeriksa/mengunduh Chrome Headless Shell Remotion (hanya sekali)..." });
    await ensureBrowser({
      onBrowserDownload: () => ({
        onProgress: ({ percent }) => {
          if (typeof percent === "number") {
            send({
              type: "stage",
              status: "bundling",
              stageLabel: `Mengunduh Chrome Headless Shell (${Math.round(percent * 100)}%)...`,
              progress: 0.2,
            });
          }
        },
      }),
    });
    send({ type: "log", line: "Chrome Headless Shell siap." });
  } else {
    send({ type: "log", line: `Menggunakan browser: ${browserExecutable}` });
  }

  const chromiumOptions = getChromiumOptions();
  const concurrency = Math.max(1, Math.min(4, Math.floor((os.availableParallelism?.() || os.cpus()?.length || 2) / 2)));
  const outDir = projectOutDir(project.id);
  fs.mkdirSync(outDir, { recursive: true });

  const variantMap = {
    final: { comp: "ProjectVideo", file: "final.mp4", label: "Video Final (Caption + Narasi + SFX)", codec: "h264" },
    clean: { comp: "ProjectVideoClean", file: "clean.mp4", label: "Video Bersih (Tanpa Caption)", codec: "h264" },
    webm: { comp: "ProjectCaptionsAlpha", file: "captions_transparent.webm", label: "Overlay Caption Transparan", codec: "vp8" },
  };

  const nVar = variants.length;
  const width = Math.round(serialized.computed.timeline.width * scale);
  const height = Math.round(serialized.computed.timeline.height * scale);
  const outputs = {
    at: new Date().toISOString(),
    durationSec: serialized.computed.timeline.totalSec,
    width: width - (width % 2),
    height: height - (height % 2),
    srtUrl: `/outputs/${project.id}/captions.srt`,
  };

  for (let vi = 0; vi < nVar; vi++) {
    const v = variants[vi];
    const cfg = variantMap[v];
    if (!cfg) continue;
    const baseProgress = 0.22 + (vi / nVar) * 0.74;
    const spanProgress = 0.74 / nVar;
    send({ type: "stage", status: "rendering", stageLabel: `Render ${cfg.label}...`, progress: baseProgress, currentVariant: v });
    send({ type: "log", line: `Memilih komposisi ${cfg.comp}...` });

    const inputProps = { project, withCaptions: v !== "clean" };
    const composition = await selectComposition({
      serveUrl,
      id: cfg.comp,
      inputProps,
      ...(browserExecutable ? { browserExecutable } : {}),
      chromiumOptions,
      cancelSignal,
    });

    const outputLocation = path.join(outDir, cfg.file);
    let lastSent = 0;
    await renderMedia({
      composition,
      serveUrl,
      inputProps,
      codec: cfg.codec,
      ...(v === "webm"
        ? { imageFormat: "png", pixelFormat: "yuva420p" }
        : { crf: 18, audioCodec: "aac", audioBitrate: "192k" }),
      outputLocation,
      scale: v === "webm" ? Math.min(1, scale) : scale,
      concurrency,
      ...(browserExecutable ? { browserExecutable } : {}),
      chromiumOptions,
      cancelSignal,
      timeoutInMilliseconds: 900000,
      onProgress: ({ renderedFrames, progress }) => {
        const now = Date.now();
        if (now - lastSent > 400 || progress >= 1) {
          lastSent = now;
          send({
            type: "progress",
            progress: baseProgress + progress * spanProgress,
            renderedFrames,
            totalFrames: composition.durationInFrames,
          });
        }
      },
    });

    const sizeBytes = fs.existsSync(outputLocation) ? fs.statSync(outputLocation).size : 0;
    send({ type: "log", line: `Selesai ${cfg.file} (${(sizeBytes / 1024 / 1024).toFixed(1)} MB).` });
    if (v === "final") {
      outputs.finalUrl = `/outputs/${project.id}/final.mp4`;
      outputs.sizeBytes = sizeBytes;
    } else if (v === "clean") {
      outputs.cleanUrl = `/outputs/${project.id}/clean.mp4`;
    } else if (v === "webm") {
      outputs.webmUrl = `/outputs/${project.id}/captions_transparent.webm`;
    }
  }

  // 4. Thumbnail dashboard
  if (outputs.finalUrl) {
    try {
      send({ type: "stage", status: "rendering", stageLabel: "Membuat thumbnail dashboard...", progress: 0.98 });
      const inputProps = { project, withCaptions: true };
      const thumbComp = await selectComposition({
        serveUrl,
        id: "ProjectVideo",
        inputProps,
        ...(browserExecutable ? { browserExecutable } : {}),
        chromiumOptions,
        cancelSignal,
      });
      const thumbFrame = Math.max(0, Math.min(thumbComp.durationInFrames - 1, Math.round(thumbComp.fps * 0.8)));
      await renderStill({
        composition: thumbComp,
        serveUrl,
        inputProps,
        frame: thumbFrame,
        output: path.join(outDir, "thumbnail.jpg"),
        imageFormat: "jpeg",
        jpegQuality: 85,
        scale: 0.35,
        ...(browserExecutable ? { browserExecutable } : {}),
        chromiumOptions,
        cancelSignal,
      });
      outputs.thumbnailUrl = `/outputs/${project.id}/thumbnail.jpg`;
    } catch (e) {
      send({ type: "log", line: "Catatan: thumbnail dilewati (" + (e?.message || e) + ")" });
    }
  }

  outputs.renderSeconds = Math.round((Date.now() - t0) / 1000);
  // Muat ulang dari disk agar editan terbaru pengguna selama render tidak tertimpa
  const fresh = await getProject(project.id);
  fresh.status = "completed";
  fresh.lastRender = outputs;
  saveProject(fresh);

  finished = true;
  send({ type: "done", outputs });
  cleanupDirs();
  setTimeout(() => process.exit(0), 150);
}

main().catch((e) => {
  failAndExit(e);
});
