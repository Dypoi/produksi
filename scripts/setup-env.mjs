#!/usr/bin/env node
/**
 * Setup otomatis lingkungan Python (.venv) & verifikasi dependensi Studio Produksi.
 * Lintas-platform: Windows (py/python), macOS & Linux (python3).
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";
const venvDir = path.join(ROOT, ".venv");
const venvPython = isWin
  ? path.join(venvDir, "Scripts", "python.exe")
  : path.join(venvDir, "bin", "python");

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: false,
    ...opts,
  });
  return r.status === 0;
}

function findBasePython() {
  const candidates = isWin
    ? [["py", ["-3"]], ["python", []], ["python3", []]]
    : [["python3", []], ["python", []]];
  for (const [cmd, prefix] of candidates) {
    const r = spawnSync(cmd, [...prefix, "--version"], { stdio: "ignore", shell: false });
    if (r.status === 0) return { cmd, prefix };
  }
  return null;
}

console.log("🔧 Menyiapkan Studio Produksi 2D-in-3D...");

if (!fs.existsSync(path.join(ROOT, "node_modules"))) {
  console.log("📦 Menginstal dependensi Node.js (npm install)...");
  const npmCmd = isWin ? "npm.cmd" : "npm";
  if (!run(npmCmd, ["install", "--no-audit", "--no-fund"])) {
    console.error("❌ npm install gagal.");
    process.exit(1);
  }
}

if (!fs.existsSync(venvPython)) {
  const base = findBasePython();
  if (!base) {
    console.error(
      "❌ Python 3.10+ tidak ditemukan di PATH. Instal Python dari https://www.python.org/downloads/ (centang 'Add python.exe to PATH' di Windows), lalu jalankan ulang: npm run setup",
    );
    process.exit(1);
  }
  console.log(`🐍 Membuat virtual environment Python (.venv) memakai ${base.cmd}...`);
  if (!run(base.cmd, [...base.prefix, "-m", "venv", venvDir])) {
    console.error("❌ Gagal membuat .venv. Di Ubuntu/Debian instal dulu: sudo apt install python3-venv");
    process.exit(1);
  }
}

console.log("📥 Menginstal dependensi Python (requirements.txt)...");
const pipUpgrade = run(venvPython, ["-m", "pip", "install", "--upgrade", "pip"]);
if (!pipUpgrade) {
  console.error("❌ Gagal memperbarui pip di .venv.");
  process.exit(1);
}
if (!run(venvPython, ["-m", "pip", "install", "-r", path.join(ROOT, "requirements.txt")])) {
  console.error("❌ Gagal menginstal requirements.txt.");
  process.exit(1);
}

console.log("🌐 Memastikan browser untuk Remotion (jika Chrome belum terinstal, Remotion akan mengunduh Chrome Headless Shell saat render pertama)...");
console.log("\n✅ Setup selesai! Jalankan:");
console.log("   npm run dev      → mode pengembangan (hot-reload dashboard)");
console.log("   npm start        → jalankan Studio Produksi");
console.log("   Lalu buka http://localhost:3000\n");
