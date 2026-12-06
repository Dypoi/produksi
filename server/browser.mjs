import "dotenv/config";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getConfigValue } from "./settings.mjs";

/**
 * Menyiapkan folder temporary render secara cross-platform (tanpa hardcode D:/remotion-tmp).
 */
export function setupRenderTempEnv(fallbackDir) {
  const remTmp = process.env.REMOTION_TMP
    ? path.resolve(process.env.REMOTION_TMP)
    : fallbackDir || path.join(os.tmpdir(), "remotion-produksi-tmp");
  fs.mkdirSync(remTmp, { recursive: true });
  process.env.REMOTION_TMP = remTmp;
  if (process.platform !== "win32") {
    // Di Linux/macOS jangan menimpa TMPDIR sistem secara paksa
    process.env.TMPDIR = process.env.TMPDIR || remTmp;
  } else {
    process.env.TEMP = process.env.TEMP || remTmp;
    process.env.TMP = process.env.TMP || remTmp;
  }
  return remTmp;
}

export function findSystemChrome() {
  const configured =
    getConfigValue("CHROME_EXECUTABLE") ||
    getConfigValue("REMOTION_BROWSER_EXECUTABLE") ||
    process.env.CHROME_PATH ||
    process.env.PUPPETEER_EXECUTABLE_PATH;
  if (configured && fs.existsSync(configured)) return configured;

  const candidates = [];
  if (process.platform === "win32") {
    const pf = process.env.PROGRAMFILES || "C:\\Program Files";
    const pf86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
    const lad = process.env.LOCALAPPDATA || "";
    candidates.push(
      path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
      lad ? path.join(lad, "Google", "Chrome", "Application", "chrome.exe") : "",
      path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/microsoft-edge",
      "/snap/bin/chromium",
      "/var/lib/flatpak/exports/bin/com.google.Chrome",
    );
  }
  // Cek PATH
  const pathDirs = String(process.env.PATH || "").split(path.delimiter);
  const binNames =
    process.platform === "win32"
      ? ["chrome.exe", "msedge.exe"]
      : ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"];
  for (const dir of pathDirs) {
    if (!dir) continue;
    for (const b of binNames) candidates.push(path.join(dir, b));
  }
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

export function getChromiumOptions() {
  const gl = getConfigValue("REMOTION_GL") || (process.platform === "linux" ? "swangle" : "angle");
  return { gl };
}

function findRemotionCachedBrowser(rootDir) {
  const base = path.join(rootDir, "node_modules", ".remotion", "chrome-headless-shell");
  if (!fs.existsSync(base)) return null;
  const binName = process.platform === "win32" ? "chrome-headless-shell.exe" : "chrome-headless-shell";
  for (const ver of fs.readdirSync(base)) {
    const vDir = path.join(base, ver);
    if (!fs.existsSync(path.join(vDir, "VERSION"))) continue;
    const subdirs = [
      "chrome-headless-shell-win64",
      "chrome-headless-shell-linux64",
      "chrome-headless-shell-mac-x64",
      "chrome-headless-shell-mac-arm64",
      "chromium-headless-shell-amazon-linux2023-x64",
      "chromium-headless-shell-amazon-linux2023-arm64",
      "chrome-linux",
    ];
    for (const sub of subdirs) {
      const cand = path.join(vDir, sub, binName);
      if (fs.existsSync(cand)) return cand;
      const candChrome = path.join(vDir, sub, "chrome");
      if (fs.existsSync(candChrome)) return candChrome;
    }
  }
  return null;
}

export async function getBrowserAvailability(rootDir = process.cwd()) {
  const systemChrome = findSystemChrome();
  const cachedPath = findRemotionCachedBrowser(rootDir);
  const remotionBrowserCached = Boolean(cachedPath);
  return {
    ready: Boolean(systemChrome || remotionBrowserCached),
    source: systemChrome ? "system" : remotionBrowserCached ? "remotion-cache" : "none",
    systemChrome,
    remotionBrowserCached,
    cachedPath,
    chromiumOptions: getChromiumOptions(),
  };
}

/**
 * Menerjemahkan error teknis Chromium/Remotion menjadi panduan tindakan berbahasa Indonesia.
 */
export function humanizeRenderError(raw) {
  const msg = String(raw || "");
  if (/Could not download Chrome|remotion\.media|ECONNRESET|ENOTFOUND|ETIMEDOUT|network socket disconnected/i.test(msg)) {
    return (
      "Gagal mengunduh Chrome Headless Shell Remotion (koneksi ke server unduhan browser terputus/diblokir).\n" +
      "Solusi: (1) Pasang Google Chrome / Microsoft Edge di komputer ini lalu coba lagi — Studio otomatis memakai Chrome yang terpasang tanpa unduhan; " +
      "atau (2) isi CHROME_EXECUTABLE di menu Pengaturan dengan lokasi chrome.exe / google-chrome; " +
      "atau (3) jalankan `npx remotion browser ensure` saat koneksi internet penuh."
    );
  }
  if (/error while loading shared libraries|libnss3|libnspr4|libatk|libgbm/i.test(msg)) {
    const missing = (msg.match(/[\w.-]+\.so[\w.]*(?=: cannot open)/g) || []).join(", ");
    return (
      `Browser Chromium tidak bisa dijalankan karena library sistem Linux belum lengkap${missing ? ` (${missing})` : ""}.\n` +
      "Solusi Ubuntu/Debian: sudo apt-get update && sudo apt-get install -y libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libpango-1.0-0 libcairo2\n" +
      "Atau pasang Google Chrome resmi (`sudo apt install ./google-chrome-stable_current_amd64.deb`) yang otomatis memasang semua dependensinya."
    );
  }
  if (/No usable sandbox|Running as root without --no-sandbox|zygote_host/i.test(msg)) {
    return (
      "Chromium membutuhkan konfigurasi sandbox. Jika menjalankan sebagai root di container Linux, pasang Google Chrome sistem atau jalankan server sebagai user biasa (non-root)."
    );
  }
  return msg;
}
