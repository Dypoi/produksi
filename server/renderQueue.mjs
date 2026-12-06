import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn, fork } from "node:child_process";
import { EventEmitter } from "node:events";
import { JOBS_DB_DIR, ROOT, TMP_DIR, ensureDirs } from "./paths.mjs";
import { getProject, saveProject } from "./store.mjs";

export const renderEvents = new EventEmitter();
renderEvents.setMaxListeners(100);

const ACTIVE_STATUSES = new Set(["queued", "preparing", "audio", "bundling", "rendering"]);
const jobs = new Map();
const activeChildren = new Map(); // jobId -> ChildProcess
const cancelledJobs = new Set();
let activeJobId = null;

function persistJob(job) {
  ensureDirs();
  const tmp = path.join(JOBS_DB_DIR, `${job.id}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(job, null, 2), "utf8");
  fs.renameSync(tmp, path.join(JOBS_DB_DIR, `${job.id}.json`));
  renderEvents.emit("update", job);
}

function addLog(job, line) {
  const stamped = `[${new Date().toLocaleTimeString("id-ID", { hour12: false })}] ${line}`;
  job.logs.push(stamped);
  if (job.logs.length > 300) job.logs = job.logs.slice(-300);
}

function setStage(job, status, stageLabel, progress) {
  job.status = status;
  if (stageLabel) job.stageLabel = stageLabel;
  if (typeof progress === "number") job.progress = Math.max(0, Math.min(1, progress));
  persistJob(job);
}

export function isRenderBusy() {
  if (activeJobId) return true;
  for (const j of jobs.values()) {
    if (ACTIVE_STATUSES.has(j.status)) return true;
  }
  return false;
}

export function listJobs(limit = 30) {
  ensureDirs();
  const mem = Array.from(jobs.values());
  const disk = [];
  for (const f of fs.readdirSync(JOBS_DB_DIR).filter((x) => x.endsWith(".json"))) {
    const id = f.replace(/\.json$/, "");
    if (jobs.has(id)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(JOBS_DB_DIR, f), "utf8"));
      if (ACTIVE_STATUSES.has(j.status)) {
        j.status = "error";
        j.error = "Proses terhenti karena server dimulai ulang.";
        j.stageLabel = "Terhenti (server restart)";
      }
      disk.push(j);
    } catch {
      // abaikan file rusak
    }
  }
  return [...mem, ...disk]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, limit);
}

export function getJob(id) {
  if (jobs.has(id)) return jobs.get(id);
  const f = path.join(JOBS_DB_DIR, `${id}.json`);
  if (fs.existsSync(f)) {
    try {
      const j = JSON.parse(fs.readFileSync(f, "utf8"));
      if (ACTIVE_STATUSES.has(j.status)) {
        j.status = "error";
        j.error = "Proses terhenti karena server dimulai ulang.";
        j.stageLabel = "Terhenti (server restart)";
      }
      return j;
    } catch {
      return null;
    }
  }
  return null;
}

function killChildTree(child) {
  if (!child || child.killed || child.exitCode !== null) return;
  try {
    child.send?.({ type: "cancel" });
  } catch {
    // abaikan
  }
  if (process.platform === "win32") {
    const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
    killer.on("error", () => {});
  } else {
    try {
      // Worker dibuat sebagai process group leader agar Chromium & FFmpeg ikut berhenti
      process.kill(-child.pid, "SIGTERM");
    } catch {
      try {
        child.kill("SIGTERM");
      } catch {
        // abaikan
      }
    }
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          // sudah mati
        }
      }
    }, 3500).unref();
  }
}

export function cancelJob(id) {
  const job = getJob(id);
  if (!job) return { ok: false, message: "Job tidak ditemukan" };
  if (job.status === "queued") {
    cancelledJobs.add(id);
    job.status = "cancelled";
    job.stageLabel = "Dibatalkan sebelum mulai";
    job.finishedAt = new Date().toISOString();
    persistJob(job);
    return { ok: true };
  }
  const child = activeChildren.get(id);
  if (child && ACTIVE_STATUSES.has(job.status)) {
    cancelledJobs.add(id);
    addLog(job, "Permintaan pembatalan dikirim — menghentikan browser & encoder...");
    setStage(job, job.status, "Membatalkan render...", job.progress);
    killChildTree(child);
    return { ok: true };
  }
  return { ok: false, message: "Job tidak sedang berjalan" };
}

export function enqueueRender(project, options = {}) {
  ensureDirs();
  for (const j of jobs.values()) {
    if (j.projectId === project.id && ACTIVE_STATUSES.has(j.status)) {
      const err = new Error("Project ini sudah memiliki proses render yang sedang berjalan/antre.");
      err.statusCode = 409;
      err.jobId = j.id;
      throw err;
    }
  }

  const requested = Array.isArray(options.variants) ? options.variants : ["final"];
  const variants = ["final", "clean", "webm"].filter((v) => requested.includes(v));
  if (!variants.length) variants.push("final");
  const scale = [0.5, 0.75, 1, 1.3333].includes(Number(options.scale)) ? Number(options.scale) : 1;

  const job = {
    id: `job-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
    projectId: project.id,
    projectTitle: project.title,
    variants,
    scale,
    status: "queued",
    stageLabel: "Menunggu antrean render...",
    progress: 0,
    renderedFrames: 0,
    totalFrames: project.computed?.timeline?.totalFrames || 0,
    currentVariant: null,
    logs: [],
    createdAt: new Date().toISOString(),
  };
  addLog(job, `Antrean dibuat untuk "${project.title}" (${variants.join(", ")}, skala ${scale}x).`);
  jobs.set(job.id, job);
  persistJob(job);
  setImmediate(pumpQueue);
  return job;
}

function cleanJobTempDirs(jobId) {
  for (const d of [path.join(TMP_DIR, `pub-${jobId}`), path.join(TMP_DIR, `bundle-${jobId}`)]) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      // abaikan
    }
  }
}

function pumpQueue() {
  if (activeJobId) return;
  const next = Array.from(jobs.values())
    .filter((j) => j.status === "queued")
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0];
  if (!next) return;
  activeJobId = next.id;
  runJobInWorker(next)
    .catch((e) => console.error("[RenderQueue] Worker error:", e))
    .finally(() => {
      if (activeJobId === next.id) activeJobId = null;
      activeChildren.delete(next.id);
      cleanJobTempDirs(next.id);
      setImmediate(pumpQueue);
    });
}

async function runJobInWorker(job) {
  let workerError = null;
  let workerDone = null;
  let lastPersist = 0;

  const markProjectFailed = async (msg) => {
    try {
      const p = await getProject(job.projectId);
      if (p.status === "rendering") {
        p.status = "error";
        p.lastRender = {
          ...(p.lastRender?.finalUrl ? p.lastRender : {}),
          at: new Date().toISOString(),
          durationSec: p.computed?.timeline?.totalSec || 0,
          width: p.aspect === "landscape" ? 1920 : 1080,
          height: p.aspect === "landscape" ? 1080 : 1920,
          error: String(msg).slice(0, 600),
        };
        saveProject(p);
      }
    } catch {
      // project mungkin sudah dihapus pengguna
    }
  };

  await new Promise((resolve) => {
    const payload = JSON.stringify({
      jobId: job.id,
      projectId: job.projectId,
      variants: job.variants,
      scale: job.scale,
    });

    const child = fork(path.join(ROOT, "scripts", "render-worker.mjs"), [], {
      cwd: ROOT,
      detached: process.platform !== "win32",
      env: { ...process.env, RENDER_JOB_PAYLOAD: payload, NODE_ENV: "production" },
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    activeChildren.set(job.id, child);
    let stderrBuf = "";

    const persistThrottled = (force = false) => {
      const now = Date.now();
      if (force || now - lastPersist > 500) {
        lastPersist = now;
        persistJob(job);
      } else {
        renderEvents.emit("update", job);
      }
    };

    child.on("message", (m) => {
      if (!m || typeof m !== "object") return;
      if (m.type === "stage") {
        job.status = m.status || job.status;
        job.stageLabel = m.stageLabel || job.stageLabel;
        if (typeof m.progress === "number") job.progress = m.progress;
        if (m.currentVariant) job.currentVariant = m.currentVariant;
        if (!job.startedAt) job.startedAt = new Date().toISOString();
        persistThrottled(true);
      } else if (m.type === "progress") {
        if (typeof m.progress === "number") job.progress = m.progress;
        if (typeof m.renderedFrames === "number") job.renderedFrames = m.renderedFrames;
        if (typeof m.totalFrames === "number") job.totalFrames = m.totalFrames;
        persistThrottled(false);
      } else if (m.type === "log") {
        addLog(job, m.line);
        persistThrottled(false);
      } else if (m.type === "error") {
        workerError = m.error || "Render gagal pada proses worker.";
      } else if (m.type === "done") {
        workerDone = m.outputs;
      }
    });

    child.stdout?.on("data", (buf) => {
      const lines = String(buf).split("\n").map((s) => s.trim()).filter(Boolean);
      for (const l of lines.slice(-4)) addLog(job, l.slice(0, 300));
      if (lines.length) persistThrottled(false);
    });
    child.stderr?.on("data", (buf) => {
      stderrBuf = (stderrBuf + String(buf)).slice(-8000);
    });

    child.on("error", (err) => {
      workerError = workerError || `Gagal menjalankan proses render: ${err.message}`;
    });

    child.on("exit", async (code, signal) => {
      activeChildren.delete(job.id);
      job.finishedAt = new Date().toISOString();
      const wasCancelled = cancelledJobs.has(job.id) || signal === "SIGTERM" || signal === "SIGKILL";

      if (workerDone && !wasCancelled && code === 0) {
        job.outputs = workerDone;
        job.renderedFrames = job.totalFrames;
        setStage(job, "done", `Render selesai dalam ${workerDone.renderSeconds ?? "?"} detik!`, 1);
        addLog(job, "🎉 Semua output video berhasil dibuat.");
        persistJob(job);
      } else if (wasCancelled) {
        job.error = undefined;
        setStage(job, "cancelled", "Render dibatalkan oleh pengguna.", job.progress);
        addLog(job, "Render dibatalkan & proses browser dibersihkan.");
        persistJob(job);
        await markProjectFailed("Render dibatalkan oleh pengguna.");
      } else {
        const msg =
          workerError ||
          (stderrBuf.trim()
            ? stderrBuf.trim().split("\n").slice(-8).join("\n")
            : `Proses render berhenti tak terduga (kode ${code ?? signal}).`);
        job.error = String(msg).slice(0, 2000);
        setStage(job, "error", "Render gagal: " + String(msg).split("\n")[0].slice(0, 110), job.progress);
        addLog(job, "ERROR: " + msg);
        persistJob(job);
        await markProjectFailed(msg);
      }
      resolve();
    });
  });
}

export function ensureQueueStarted() {
  // Bersihkan sisa staging job yang tertinggal dari crash/restart sebelumnya
  try {
    if (fs.existsSync(TMP_DIR)) {
      for (const name of fs.readdirSync(TMP_DIR)) {
        if (/^(pub|bundle)-job-/.test(name)) {
          fs.rmSync(path.join(TMP_DIR, name), { recursive: true, force: true });
        }
      }
    }
  } catch {
    // abaikan
  }
}

export function shutdownActiveRenders() {
  for (const child of activeChildren.values()) killChildTree(child);
}
