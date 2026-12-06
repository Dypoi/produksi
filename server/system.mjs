import fs from "node:fs";
import path from "node:path";
import {
  DATA_DIR,
  OUT_DIR,
  PUBLIC_PROJECTS_DIR,
  ROOT,
  hostInfo,
  pythonBin,
  runCmd,
  runPythonScript,
} from "./paths.mjs";
import { getPublicSettings } from "./settings.mjs";
import { isRenderBusy } from "./renderQueue.mjs";
import { getBrowserAvailability } from "./browser.mjs";

function dirSizeBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) {
        try {
          total += fs.statSync(p).size;
        } catch {
          // ignore
        }
      }
    }
  }
  return total;
}

export async function getSystemHealth() {
  const host = hostInfo();
  const pyBin = pythonBin();
  const pyCheck = await runCmd(
    pyBin,
    [
      "-c",
      "import json,sys,importlib; mods={};\n"
      + "for m in ['numpy','scipy','PIL','mutagen','edge_tts','imageio_ffmpeg']:\n"
      + "  try: importlib.import_module(m); mods[m]=True\n"
      + "  except Exception: mods[m]=False\n"
      + "ff=None\n"
      + "try:\n"
      + "  import imageio_ffmpeg; ff=imageio_ffmpeg.get_ffmpeg_exe()\n"
      + "except Exception: pass\n"
      + "print(json.dumps({'version':sys.version.split()[0],'packages':mods,'portableFfmpeg':ff,'usingVenv':'.venv' in sys.executable or 'venv' in sys.executable}))",
    ],
    { timeout: 20000 },
  );
  let python = { bin: pyBin, ok: false };
  if (pyCheck.ok) {
    try {
      python = { bin: pyBin, ok: true, ...JSON.parse(pyCheck.stdout.trim()) };
    } catch {
      python = { bin: pyBin, ok: false, error: pyCheck.stdout };
    }
  } else {
    python = { bin: pyBin, ok: false, error: pyCheck.stderr || pyCheck.error };
  }

  const sysFfmpeg = await runCmd("ffmpeg", ["-version"], { timeout: 8000 });
  const gitIgnoreCheck = await runCmd(
    "git",
    ["check-ignore", "data/projects/x.json", "public/projects/x/a.png", ".env", "out/x/final.mp4"],
    { cwd: ROOT, timeout: 8000 },
  );
  const ignoredLines = gitIgnoreCheck.ok
    ? gitIgnoreCheck.stdout.split("\n").map((s) => s.trim()).filter(Boolean)
    : [];

  const browser = await getBrowserAvailability(ROOT);

  return {
    host,
    python,
    ffmpeg: {
      systemAvailable: sysFfmpeg.ok,
      portablePath: python.portableFfmpeg || null,
      ready: sysFfmpeg.ok || Boolean(python.portableFfmpeg),
    },
    browser,
    remotionBrowserCached: browser.remotionBrowserCached,
    dataProtection: {
      protectedCount: ignoredLines.length,
      allProtected: ignoredLines.length >= 4,
      ignored: ignoredLines,
    },
    storage: {
      dataMb: Math.round((dirSizeBytes(DATA_DIR) / 1024 ** 2) * 10) / 10,
      projectsMediaMb: Math.round((dirSizeBytes(PUBLIC_PROJECTS_DIR) / 1024 ** 2) * 10) / 10,
      outputsMb: Math.round((dirSizeBytes(OUT_DIR) / 1024 ** 2) * 10) / 10,
    },
    renderBusy: isRenderBusy(),
    settings: getPublicSettings(),
  };
}
