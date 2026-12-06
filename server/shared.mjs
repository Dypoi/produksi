import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, TMP_DIR, ensureDirs, hashString } from "./paths.mjs";

let cachedMod = null;
let cachedHash = null;

/**
 * Kompilasi modul bersama TypeScript (timeline, defaults, prompts) memakai esbuild
 * agar server Node memakai logika yang 100% identik dengan browser & Remotion renderer.
 * Cache otomatis invalid jika file src/project/*.ts berubah (mis. setelah git pull).
 */
export async function loadShared() {
  ensureDirs();
  const projDir = path.join(ROOT, "src", "project");
  const files = fs
    .readdirSync(projDir)
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".tsx"))
    .sort();
  const fingerprint = files
    .map((f) => fs.readFileSync(path.join(projDir, f), "utf8"))
    .join("\n/* --- */\n");
  const h = hashString(fingerprint);
  if (cachedMod && cachedHash === h) return cachedMod;

  const esbuild = await import("esbuild");
  const outfile = path.join(TMP_DIR, `shared-${h}.mjs`);
  if (!fs.existsSync(outfile)) {
    await esbuild.build({
      entryPoints: [path.join(projDir, "sharedNode.ts")],
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node18",
      outfile,
      logLevel: "silent",
    });
  }
  cachedMod = await import(pathToFileURL(outfile).href + `?v=${h}`);
  cachedHash = h;
  return cachedMod;
}
