import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import express from "express";
import multer from "multer";
import {
  DATA_DIR,
  OUT_DIR,
  PUBLIC_DIR,
  PUBLIC_PROJECTS_DIR,
  ROOT,
  TMP_DIR,
  WEB_DIST_DIR,
  assertSafeId,
  ensureDirs,
  projectPublicDir,
  runCmd,
  runPythonScript,
} from "./paths.mjs";
import { loadShared } from "./shared.mjs";
import {
  createProject,
  deleteProject,
  duplicateProject,
  getProject,
  listProjects,
  saveProject,
  serializeProject,
  updateProject,
} from "./store.mjs";
import {
  ensureVoicePreview,
  generateNarration,
  listVoices,
  registerUploadedNarration,
} from "./tts.mjs";
import { buildProjectMix } from "./audio.mjs";
import {
  cancelJob,
  enqueueRender,
  ensureQueueStarted,
  getJob,
  isRenderBusy,
  listJobs,
  renderEvents,
  shutdownActiveRenders,
} from "./renderQueue.mjs";
import {
  applyUpdate,
  checkForUpdates,
  setUpdateBusyChecker,
} from "./gitUpdate.mjs";
import { getSystemHealth } from "./system.mjs";
import { getPublicSettings, savePublicSettings } from "./settings.mjs";
import { seedExampleProject } from "./exampleProject.mjs";

ensureDirs();
ensureQueueStarted();
setUpdateBusyChecker(isRenderBusy);

// Safety net: jangan biarkan unhandled rejection dari library pihak ketiga mematikan server
process.on("unhandledRejection", (reason) => {
  console.error("[UnhandledRejection]", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[UncaughtException]", err);
});
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    shutdownActiveRenders();
    setTimeout(() => process.exit(0), 400);
  });
}

const isDev = process.argv.includes("--dev") || process.env.NODE_ENV === "development";
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true, limit: "20mb" }));

// Izinkan preview Arena / akses lokal lintas-origin tanpa membatasi host
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// Static media dengan dukungan HTTP Range (penting untuk <video> & <audio> seek)
app.use(
  "/outputs",
  express.static(OUT_DIR, {
    fallthrough: true,
    setHeaders(res) {
      res.setHeader("Cache-Control", "no-cache");
    },
  }),
);
app.use(
  "/projects",
  express.static(PUBLIC_PROJECTS_DIR, {
    fallthrough: true,
    maxAge: "5m",
  }),
);
app.use(
  express.static(PUBLIC_DIR, {
    index: false,
    fallthrough: true,
  }),
);

const uploadDir = path.join(TMP_DIR, "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 250 * 1024 * 1024, files: 120 },
});

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function sanitizeFilename(name) {
  const ext = (path.extname(name || "") || ".png").toLowerCase().replace(/[^.a-z0-9]/g, "");
  const base = path
    .basename(name || "image", path.extname(name || ""))
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "gambar"}${ext || ".png"}`;
}

// ---------------------------------------------------------------- Dashboard
app.get(
  "/api/dashboard/summary",
  asyncRoute(async (req, res) => {
    const projects = await listProjects();
    const jobs = listJobs(8);
    const shouldFetch = req.query.checkUpdates === "1";
    const update = await checkForUpdates({ fetch: shouldFetch });
    const stats = {
      totalProjects: projects.length,
      completed: projects.filter((p) => p.status === "completed").length,
      rendering: jobs.filter((j) => ["queued", "preparing", "audio", "bundling", "rendering"].includes(j.status)).length,
      totalImages: projects.reduce((a, p) => a + (p.imageCount || 0), 0),
      withVoice: projects.filter((p) => p.hasVoice).length,
    };
    res.json({ projects, stats, jobs, update, renderBusy: isRenderBusy() });
  }),
);

// ---------------------------------------------------------------- Projects CRUD
app.get("/api/projects", asyncRoute(async (_req, res) => res.json(await listProjects())));
app.post("/api/projects", asyncRoute(async (req, res) => res.status(201).json(await createProject(req.body || {}))));
app.post(
  "/api/projects/seed-example",
  asyncRoute(async (_req, res) => res.status(201).json(await seedExampleProject())),
);
app.get("/api/projects/:id", asyncRoute(async (req, res) => res.json(await serializeProject(await getProject(req.params.id)))));
app.patch("/api/projects/:id", asyncRoute(async (req, res) => res.json(await updateProject(req.params.id, req.body || {}))));
app.post("/api/projects/:id/duplicate", asyncRoute(async (req, res) => res.status(201).json(await duplicateProject(req.params.id))));
app.delete(
  "/api/projects/:id",
  asyncRoute(async (req, res) => {
    const active = listJobs(50).find(
      (j) => j.projectId === req.params.id && ["queued", "preparing", "audio", "bundling", "rendering"].includes(j.status),
    );
    if (active) {
      const err = new Error("Tidak bisa menghapus project yang sedang dirender. Batalkan render terlebih dahulu.");
      err.statusCode = 409;
      throw err;
    }
    res.json(await deleteProject(req.params.id));
  }),
);

app.get(
  "/api/projects/:id/timeline",
  asyncRoute(async (req, res) => {
    const shared = await loadShared();
    const p = await getProject(req.params.id);
    const scenes = shared.assignImagesToScenes(p.scenes, p.images);
    res.json({ timeline: shared.buildTimeline(p), scenes });
  }),
);

app.get(
  "/api/projects/:id/prompts",
  asyncRoute(async (req, res) => {
    const shared = await loadShared();
    const p = await getProject(req.params.id);
    const items = shared.buildProjectFlowPrompts(p);
    if (req.query.kind === "subject") {
      const scenes = p.scenes.length ? p.scenes : shared.syncScenesWithScript(p.script, [], p);
      for (const it of items) {
        const sc = scenes[it.sceneIndex];
        if (sc) it.subjectPrompt = shared.buildSceneFlowPrompt(p, sc, "subject");
      }
    }
    res.json({
      consistencyBlock: shared.getConsistencyBlock(p),
      styleBlock: shared.getStyleBlock(p),
      items,
      batchText: shared.buildBatchPromptText(p),
    });
  }),
);

// ---------------------------------------------------------------- Images Upload (Google Flow)
app.post(
  "/api/projects/:id/images",
  upload.array("files", 120),
  asyncRoute(async (req, res) => {
    const shared = await loadShared();
    const p = await getProject(req.params.id);
    const files = req.files || [];
    if (!files.length) {
      const err = new Error("Tidak ada file gambar yang dikirim.");
      err.statusCode = 400;
      throw err;
    }
    const imgDir = path.join(projectPublicDir(p.id), "images");
    fs.mkdirSync(imgDir, { recursive: true });

    const accepted = [];
    const rejected = [];
    const usedNames = new Set(p.images.map((im) => im.filename));
    let maxOrder = p.images.reduce((m, im) => Math.max(m, im.order ?? 0), -1);

    for (const f of files) {
      const okMime = /^image\/(png|jpeg|jpg|webp|gif|bmp)$/i.test(f.mimetype || "");
      if (!okMime) {
        rejected.push({ name: f.originalname, reason: "Format harus PNG / JPG / WebP" });
        fs.rmSync(f.path, { force: true });
        continue;
      }
      let baseName = sanitizeFilename(f.originalname);
      if (usedNames.has(baseName)) {
        const ext = path.extname(baseName);
        baseName = `${path.basename(baseName, ext)}-${crypto.randomBytes(2).toString("hex")}${ext}`;
      }
      usedNames.add(baseName);
      const dest = path.join(imgDir, baseName);
      fs.renameSync(f.path, dest);
      accepted.push({ file: f, dest, filename: baseName });
    }

    let infos = [];
    if (accepted.length) {
      const probe = await runPythonScript("media_info.py", ["--images", ...accepted.map((a) => a.dest)], {
        timeout: 120000,
      });
      if (probe.ok) {
        try {
          infos = JSON.parse(probe.stdout.trim());
        } catch {
          infos = [];
        }
      }
    }

    const added = [];
    accepted.forEach((a, idx) => {
      const info = infos[idx];
      if (!info || info.error) {
        rejected.push({ name: a.file.originalname, reason: info?.error || "Gagal membaca gambar (jalankan npm run setup)" });
        fs.rmSync(a.dest, { force: true });
        return;
      }
      const id = `img-${crypto.randomBytes(4).toString("hex")}`;
      maxOrder += 1;
      const entry = {
        id,
        filename: a.filename,
        originalName: a.file.originalname,
        url: `projects/${p.id}/images/${a.filename}`,
        width: info.width,
        height: info.height,
        hasAlpha: Boolean(info.hasAlpha),
        size: a.file.size,
        role: "auto",
        order: maxOrder,
        sceneIndex: null,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
      };
      p.images.push(entry);
      added.push(entry);
    });

    // Perbarui scenes.imageIds gabungan agar UI timeline langsung sinkron
    p.scenes = shared.assignImagesToScenes(p.scenes, p.images);
    if (p.status === "draft" && p.images.length) p.status = "ready";
    saveProject(p);
    res.status(201).json({ added, rejected, project: await serializeProject(p) });
  }),
);

app.delete(
  "/api/projects/:id/images/:imageId",
  asyncRoute(async (req, res) => {
    const p = await getProject(req.params.id);
    const img = p.images.find((im) => im.id === req.params.imageId);
    if (!img) {
      const err = new Error("Gambar tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    p.images = p.images.filter((im) => im.id !== img.id);
    for (const sc of p.scenes) {
      sc.imageIds = (sc.imageIds || []).filter((id) => id !== img.id);
    }
    const abs = path.join(projectPublicDir(p.id), "images", path.basename(img.filename));
    fs.rmSync(abs, { force: true });
    saveProject(p);
    res.json({ ok: true, project: await serializeProject(p) });
  }),
);

// ---------------------------------------------------------------- TTS & Narration
app.get("/api/tts/voices", asyncRoute(async (_req, res) => res.json(await listVoices())));
app.post(
  "/api/tts/preview",
  asyncRoute(async (req, res) => {
    const { provider, voiceId, rate, pitch } = req.body || {};
    const r = await ensureVoicePreview({ provider, voiceId, rate, pitch });
    res.json({ url: r.url, cached: r.cached });
  }),
);
app.get("/api/tts/preview-audio/:file", (req, res) => {
  const f = req.params.file;
  if (!/^[a-f0-9]{16}\.mp3$/.test(f)) return res.sendStatus(400);
  const abs = path.join(DATA_DIR, "voice-previews", f);
  if (!fs.existsSync(abs)) return res.sendStatus(404);
  res.sendFile(abs);
});

app.post(
  "/api/projects/:id/narration",
  asyncRoute(async (req, res) => {
    let p = await getProject(req.params.id);
    if (req.body?.voice) {
      p = await updateProject(p.id, { voice: req.body.voice, script: req.body.script ?? p.script });
    }
    const result = await generateNarration(p);
    res.json({ result, project: await serializeProject(await getProject(p.id)) });
  }),
);

app.post(
  "/api/projects/:id/voice-upload",
  upload.single("file"),
  asyncRoute(async (req, res) => {
    const p = await getProject(req.params.id);
    if (!req.file) {
      const err = new Error("File audio tidak ditemukan.");
      err.statusCode = 400;
      throw err;
    }
    const result = await registerUploadedNarration(p, req.file.path, req.file.originalname);
    res.json({ result, project: await serializeProject(p) });
  }),
);

app.post(
  "/api/projects/:id/mix",
  asyncRoute(async (req, res) => {
    const p = await getProject(req.params.id);
    const mix = await buildProjectMix(p, { force: true });
    res.json({ mix, project: await serializeProject(await getProject(p.id)) });
  }),
);

// ---------------------------------------------------------------- Render Jobs
app.post(
  "/api/projects/:id/render",
  asyncRoute(async (req, res) => {
    const serialized = await serializeProject(await getProject(req.params.id));
    if (!serialized.images.length) {
      const err = new Error("Upload minimal 1 gambar hasil Google Flow sebelum membuat video.");
      err.statusCode = 400;
      throw err;
    }
    const job = enqueueRender(serialized, req.body || {});
    res.status(202).json(job);
  }),
);
app.get("/api/jobs", (_req, res) => res.json(listJobs(30)));
app.get("/api/jobs/:id", (req, res) => {
  const j = getJob(req.params.id);
  if (!j) return res.status(404).json({ error: "Job tidak ditemukan" });
  res.json(j);
});
app.post("/api/jobs/:id/cancel", (req, res) => res.json(cancelJob(req.params.id)));
app.get("/api/jobs/:id/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write(": connected\n\n");
  const send = (j) => {
    if (j.id === req.params.id) res.write(`data: ${JSON.stringify(j)}\n\n`);
  };
  const cur = getJob(req.params.id);
  if (cur) send(cur);
  renderEvents.on("update", send);
  const ping = setInterval(() => res.write(": ping\n\n"), 15000);
  req.on("close", () => {
    clearInterval(ping);
    renderEvents.off("update", send);
  });
});

// ---------------------------------------------------------------- Cek Pembaruan (Git Pull)
app.get(
  "/api/system/updates",
  asyncRoute(async (req, res) => {
    const fetchRemote = req.query.fetch !== "0";
    res.json(await checkForUpdates({ fetch: fetchRemote }));
  }),
);
app.post(
  "/api/system/updates/apply",
  asyncRoute(async (req, res) => {
    const { stash = true, strategy = "ff-only" } = req.body || {};
    res.json(await applyUpdate({ stash, strategy }));
  }),
);

// ---------------------------------------------------------------- System & Settings
app.get("/api/system/health", asyncRoute(async (_req, res) => res.json(await getSystemHealth())));
app.get("/api/system/settings", (_req, res) => res.json(getPublicSettings()));
app.post("/api/system/settings", (req, res) => res.json(savePublicSettings(req.body || {})));
app.post(
  "/api/system/setup",
  asyncRoute(async (_req, res) => {
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    const r = await runCmd(npmCmd, ["run", "setup"], { cwd: ROOT, timeout: 900000 });
    if (!r.ok) {
      const err = new Error("Setup gagal: " + (r.stderr || r.stdout).split("\n").slice(-8).join("\n"));
      err.statusCode = 500;
      throw err;
    }
    res.json({ ok: true, output: r.stdout.split("\n").slice(-15).join("\n"), health: await getSystemHealth() });
  }),
);
app.post("/api/system/restart", (_req, res) => {
  if (isRenderBusy()) {
    return res.status(409).json({
      error: "Masih ada proses render video yang berjalan. Tunggu hingga selesai sebelum me-restart server.",
    });
  }
  res.json({ ok: true, message: "Server akan dimulai ulang dalam 1 detik..." });
  setTimeout(() => {
    const args = [
      path.join(ROOT, "scripts", "respawn.mjs"),
      "--pid",
      String(process.pid),
      "--port",
      String(PORT),
      ...(isDev ? ["--dev"] : []),
    ];
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
    setTimeout(() => process.exit(0), 250);
  }, 600);
});

// ---------------------------------------------------------------- Error Handler API
app.use("/api", (err, _req, res, _next) => {
  void _next;
  const status = err.statusCode || (err instanceof multer.MulterError ? 400 : 500);
  if (status >= 500) console.error("[API Error]", err);
  res.status(status).json({
    error: err.message || "Terjadi kesalahan pada server.",
    logs: err.logs,
    jobId: err.jobId,
  });
});
app.use("/api", (_req, res) => res.status(404).json({ error: "Endpoint API tidak ditemukan." }));

// ---------------------------------------------------------------- Frontend (Vite middleware / Static build)
const hasBuiltWeb = fs.existsSync(path.join(WEB_DIST_DIR, "index.html"));
if (isDev || !hasBuiltWeb) {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    root: ROOT,
    configFile: path.join(ROOT, "vite.config.ts"),
    server: {
      middlewareMode: true,
      hmr: true,
      allowedHosts: true,
    },
    appType: "spa",
  });
  app.use(vite.middlewares);
  console.log(`⚡ Vite middleware aktif (hot-reload dashboard)`);
} else {
  app.use(express.static(WEB_DIST_DIR, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    res.sendFile(path.join(WEB_DIST_DIR, "index.html"));
  });
}

app.use((err, _req, res, _next) => {
  void _next;
  console.error("[Server Error]", err);
  res.status(err.statusCode || 500).send(err.message || "Internal Server Error");
});

app.listen(PORT, HOST, () => {
  console.log(`\n🎬 Studio Produksi 2D-in-3D berjalan di http://localhost:${PORT} (bind ${HOST})`);
  console.log(`   Mode: ${isDev || !hasBuiltWeb ? "development (Vite HMR)" : "production (web-dist)"}`);
});
