import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.mjs";

const ENV_PATH = path.join(ROOT, ".env");
const MANAGED_KEYS = [
  "ELEVENLABS_API_KEY",
  "OPENAI_API_KEY",
  "GOOGLE_TTS_API_KEY",
  "CHROME_EXECUTABLE",
  "REMOTION_BROWSER_EXECUTABLE",
  "REMOTION_GL",
  "GIT_UPDATE_REMOTE",
  "GIT_UPDATE_BRANCH",
  "PORT",
];

function parseEnv(content) {
  const out = {};
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let val = m[2];
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[m[1]] = val;
  }
  return out;
}

export function readEnvFile() {
  if (!fs.existsSync(ENV_PATH)) return {};
  return parseEnv(fs.readFileSync(ENV_PATH, "utf8"));
}

export function getConfigValue(key) {
  if (process.env[key]) return process.env[key];
  return readEnvFile()[key] || "";
}

export function getPublicSettings() {
  const env = readEnvFile();
  const mask = (k) => {
    const v = process.env[k] || env[k] || "";
    if (!v) return { set: false, masked: "" };
    if (k.endsWith("_KEY")) {
      const masked = v.length > 8 ? `${v.slice(0, 4)}••••••••${v.slice(-4)}` : "••••••••";
      return { set: true, masked };
    }
    return { set: true, masked: v };
  };
  const res = {};
  for (const k of MANAGED_KEYS) res[k] = mask(k);
  return res;
}

export function savePublicSettings(patch = {}) {
  const current = readEnvFile();
  const existingLines = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, "utf8").split(/\r?\n/) : [];
  const preserved = existingLines.filter((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    return !m || !MANAGED_KEYS.includes(m[1]);
  });

  for (const k of MANAGED_KEYS) {
    if (!(k in patch)) continue;
    const val = patch[k];
    // null/undefined = jangan ubah; "" = hapus key
    if (val === null || val === undefined) continue;
    const s = String(val).trim();
    if (!s) delete current[k];
    else current[k] = s;
    if (s) process.env[k] = s;
    else delete process.env[k];
  }

  const body = [
    ...preserved.filter((l, i, arr) => !(l === "" && i === arr.length - 1)),
    "",
    "# Dikelola oleh Studio Produksi (jangan commit file .env)",
    ...MANAGED_KEYS.filter((k) => current[k]).map((k) => {
      const v = String(current[k]);
      return `${k}=${/[\s#"']/.test(v) ? JSON.stringify(v) : v}`;
    }),
    "",
  ].join("\n");
  fs.writeFileSync(ENV_PATH, body, "utf8");
  return getPublicSettings();
}
