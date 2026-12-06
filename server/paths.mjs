import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_DIR = path.join(ROOT, "data");
export const PROJECTS_DB_DIR = path.join(DATA_DIR, "projects");
export const JOBS_DB_DIR = path.join(DATA_DIR, "jobs");
export const PUBLIC_DIR = path.join(ROOT, "public");
export const PUBLIC_PROJECTS_DIR = path.join(PUBLIC_DIR, "projects");
export const OUT_DIR = path.join(ROOT, "out");
export const TMP_DIR = process.env.REMOTION_TMP
  ? path.resolve(process.env.REMOTION_TMP)
  : path.join(ROOT, ".remotion-tmp");
export const WEB_DIST_DIR = path.join(ROOT, "web-dist");

export function ensureDirs() {
  for (const d of [
    DATA_DIR,
    PROJECTS_DB_DIR,
    JOBS_DB_DIR,
    PUBLIC_DIR,
    PUBLIC_PROJECTS_DIR,
    OUT_DIR,
    TMP_DIR,
    path.join(DATA_DIR, "voice-previews"),
  ]) {
    fs.mkdirSync(d, { recursive: true });
  }
}

export function assertSafeId(id) {
  if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-_]{0,64}$/.test(id)) {
    const err = new Error("ID project tidak valid.");
    err.statusCode = 400;
    throw err;
  }
  return id;
}

export function projectPublicDir(id) {
  assertSafeId(id);
  return path.join(PUBLIC_PROJECTS_DIR, id);
}

export function projectOutDir(id) {
  assertSafeId(id);
  return path.join(OUT_DIR, id);
}

export function publicFileToAbs(relUrl) {
  if (typeof relUrl !== "string") return null;
  const clean = relUrl.replace(/^\/+/, "");
  const abs = path.resolve(PUBLIC_DIR, clean);
  if (!abs.startsWith(path.resolve(PUBLIC_DIR) + path.sep)) return null;
  return abs;
}

let cachedPython = null;
export function pythonBin() {
  if (process.env.PYTHON_BIN && fs.existsSync(process.env.PYTHON_BIN)) return process.env.PYTHON_BIN;
  if (cachedPython) return cachedPython;
  const candidates =
    process.platform === "win32"
      ? [path.join(ROOT, ".venv", "Scripts", "python.exe"), path.join(ROOT, "venv", "Scripts", "python.exe"), "python"]
      : [path.join(ROOT, ".venv", "bin", "python"), path.join(ROOT, "venv", "bin", "python"), "python3", "python"];
  for (const c of candidates) {
    if (c.includes(path.sep) ? fs.existsSync(c) : true) {
      cachedPython = c;
      return c;
    }
  }
  return "python3";
}

export function runCmd(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const { timeout = 60000, cwd = ROOT, env = process.env, maxBuffer = 32 * 1024 * 1024 } = opts;
    execFile(
      cmd,
      args,
      { cwd, env, timeout, maxBuffer, windowsHide: true, shell: false },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error?.code ?? 0,
          stdout: (stdout || "").toString(),
          stderr: (stderr || "").toString(),
          error: error ? error.message : null,
        });
      },
    );
  });
}

export async function runPythonScript(scriptName, args, opts = {}) {
  const py = pythonBin();
  const scriptPath = path.join(ROOT, "scripts", scriptName);
  const res = await runCmd(py, [scriptPath, ...args], opts);
  if (!res.ok && /No module named|ModuleNotFoundError/.test(res.stderr)) {
    res.stderr +=
      "\n💡 Dependensi Python belum lengkap. Jalankan: npm run setup";
  }
  return res;
}

export function hashString(str) {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

export function hostInfo() {
  return {
    platform: process.platform,
    arch: process.arch,
    node: process.version,
    cpus: os.cpus()?.length ?? 1,
    totalMemGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
  };
}
