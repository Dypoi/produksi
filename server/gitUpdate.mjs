import fs from "node:fs";
import path from "node:path";
import { ROOT, pythonBin, runCmd } from "./paths.mjs";
import { getConfigValue } from "./settings.mjs";

const git = (args, timeout = 30000) => runCmd("git", args, { cwd: ROOT, timeout });

let busyChecker = () => false;
export function setUpdateBusyChecker(fn) {
  busyChecker = typeof fn === "function" ? fn : () => false;
}

async function resolveTarget() {
  const envRemote = getConfigValue("GIT_UPDATE_REMOTE");
  const envBranch = getConfigValue("GIT_UPDATE_BRANCH");

  const branchRes = await git(["rev-parse", "--abbrev-ref", "HEAD"]);
  const currentBranch = branchRes.ok ? branchRes.stdout.trim() : "main";

  let remote = envRemote || "origin";
  let branch = envBranch || "";

  if (!branch) {
    const up = await git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]);
    if (up.ok && up.stdout.includes("/")) {
      const s = up.stdout.trim();
      const slash = s.indexOf("/");
      if (!envRemote) remote = s.slice(0, slash);
      branch = s.slice(slash + 1);
    }
  }

  if (!branch) {
    // Jika sedang di branch lokal tanpa upstream, cek apakah branch yang sama ada di remote;
    // jika tidak, utamakan 'main' (sinkronisasi dengan repo GitHub utama pengguna).
    const remoteBranch = await git(["show-ref", "--verify", "--quiet", `refs/remotes/${remote}/${currentBranch}`]);
    if (remoteBranch.ok && currentBranch !== "HEAD") {
      branch = currentBranch;
    } else {
      const headRef = await git(["symbolic-ref", "refs/remotes/origin/HEAD"]);
      if (headRef.ok && headRef.stdout.includes("/")) {
        branch = headRef.stdout.trim().split("/").pop();
      } else {
        branch = "main";
      }
    }
  }

  return { remote, branch, currentBranch };
}

export async function checkForUpdates({ fetch = true } = {}) {
  if (!fs.existsSync(path.join(ROOT, ".git"))) {
    return {
      isGitRepo: false,
      updateAvailable: false,
      message:
        "Folder instalasi ini bukan repository Git (.git tidak ditemukan). Clone dari GitHub Anda agar fitur Cek Pembaruan / git pull berfungsi.",
    };
  }

  const inside = await git(["rev-parse", "--is-inside-work-tree"]);
  if (!inside.ok) {
    return { isGitRepo: false, updateAvailable: false, message: inside.stderr || "Bukan repository Git." };
  }

  const { remote, branch, currentBranch } = await resolveTarget();
  let remoteUrl = "";
  const urlRes = await git(["remote", "get-url", remote]);
  if (urlRes.ok) remoteUrl = urlRes.stdout.trim();

  const headRes = await git(["log", "-1", "--format=%H%x1f%h%x1f%ci%x1f%s"]);
  const [headFull = "", headShort = "", headDate = "", headMsg = ""] = headRes.ok
    ? headRes.stdout.trim().split("\x1f")
    : ["", "", "", ""];

  let fetchError = null;
  let fetchedAt = null;
  if (fetch) {
    const f = await git(["fetch", remote, "--prune"], 35000);
    if (f.ok) {
      fetchedAt = new Date().toISOString();
    } else {
      fetchError = (f.stderr || f.error || "Gagal git fetch").trim().split("\n").slice(-3).join(" ");
    }
  }

  const remoteRef = `${remote}/${branch}`;
  const hasRemoteRef = await git(["show-ref", "--verify", "--quiet", `refs/remotes/${remoteRef}`]);
  if (!hasRemoteRef.ok) {
    // Coba fetch ref eksplisit dari remote
    const f2 = await git(["fetch", remote, `${branch}:refs/remotes/${remoteRef}`], 35000);
    if (!f2.ok) {
      return {
        isGitRepo: true,
        updateAvailable: false,
        remote,
        branch,
        currentBranch,
        remoteUrl,
        currentCommit: { hash: headFull, short: headShort, date: headDate, message: headMsg },
        fetchError:
          fetchError ||
          `Branch '${remoteRef}' tidak ditemukan di remote. Atur GIT_UPDATE_BRANCH di Pengaturan jika branch utama berbeda.`,
        checkedAt: new Date().toISOString(),
        renderBusy: Boolean(busyChecker()),
      };
    }
    fetchedAt = new Date().toISOString();
  }

  const counts = await git(["rev-list", "--left-right", "--count", `HEAD...${remoteRef}`]);
  let ahead = 0;
  let behind = 0;
  if (counts.ok) {
    const parts = counts.stdout.trim().split(/\s+/);
    ahead = parseInt(parts[0] || "0", 10) || 0;
    behind = parseInt(parts[1] || "0", 10) || 0;
  }

  const commits = [];
  let changedFiles = [];
  let remoteHead = null;
  if (behind > 0) {
    const logRes = await git([
      "log",
      "-n",
      "50",
      "--format=%H%x1f%h%x1f%an%x1f%ci%x1f%s%x1e",
      `HEAD..${remoteRef}`,
    ]);
    if (logRes.ok) {
      for (const rec of logRes.stdout.split("\x1e")) {
        const t = rec.trim();
        if (!t) continue;
        const [hash, short, author, date, message] = t.split("\x1f");
        commits.push({ hash, short, author, date, message });
      }
    }
    const diffRes = await git(["diff", "--name-only", `HEAD..${remoteRef}`]);
    if (diffRes.ok) changedFiles = diffRes.stdout.split("\n").map((s) => s.trim()).filter(Boolean);
    const rh = await git(["log", "-1", "--format=%H%x1f%h%x1f%ci%x1f%s", remoteRef]);
    if (rh.ok) {
      const [hash, short, date, message] = rh.stdout.trim().split("\x1f");
      remoteHead = { hash, short, date, message };
    }
  }

  const statusRes = await git(["status", "--porcelain"]);
  const dirtyFiles = statusRes.ok
    ? statusRes.stdout.split("\n").map((s) => s.trimEnd()).filter(Boolean)
    : [];

  return {
    isGitRepo: true,
    updateAvailable: behind > 0,
    diverged: ahead > 0 && behind > 0,
    ahead,
    behind,
    remote,
    branch,
    currentBranch,
    remoteUrl,
    currentCommit: { hash: headFull, short: headShort, date: headDate, message: headMsg },
    remoteCommit: remoteHead,
    incomingCommits: commits,
    changedFilesCount: changedFiles.length,
    packageChanged: changedFiles.some((f) => f === "package.json" || f === "package-lock.json"),
    pythonChanged: changedFiles.some((f) => f === "requirements.txt"),
    webChanged: changedFiles.some((f) =>
      /^(web\/|src\/|index\.html$|vite\.config\.|tailwind\.config\.|postcss\.config\.|tsconfig\.json$)/.test(f),
    ),
    serverChanged: changedFiles.some((f) => f.startsWith("server/") || f.startsWith("scripts/") || f.startsWith("web/")),
    dirtyCount: dirtyFiles.length,
    dirtySample: dirtyFiles.slice(0, 10),
    fetchError,
    fetchedAt,
    checkedAt: new Date().toISOString(),
    renderBusy: Boolean(busyChecker()),
  };
}

export async function applyUpdate({ stash = true, strategy = "ff-only" } = {}) {
  if (busyChecker()) {
    const err = new Error(
      "Masih ada proses render video yang berjalan. Tunggu hingga selesai (atau batalkan) sebelum melakukan git pull.",
    );
    err.statusCode = 409;
    throw err;
  }

  const status = await checkForUpdates({ fetch: true });
  if (!status.isGitRepo) {
    const err = new Error(status.message || "Bukan repository Git.");
    err.statusCode = 400;
    throw err;
  }
  if (status.fetchError && !status.remoteCommit) {
    const err = new Error("Tidak dapat mengakses GitHub: " + status.fetchError);
    err.statusCode = 502;
    throw err;
  }
  if (!status.updateAvailable) {
    return {
      updated: false,
      message: status.ahead > 0
        ? `Sudah versi terbaru dari GitHub (lokal lebih maju ${status.ahead} commit).`
        : "Sistem sudah versi terbaru — tidak ada pembaruan di GitHub.",
      status,
      logs: [],
    };
  }

  const logs = [];
  const log = (s) => logs.push(s);

  let stashed = false;
  if (status.dirtyCount > 0) {
    if (!stash) {
      const err = new Error(
        `Ada ${status.dirtyCount} perubahan lokal yang belum di-commit. Aktifkan opsi simpan sementara (git stash) atau commit perubahan Anda terlebih dahulu.`,
      );
      err.statusCode = 409;
      throw err;
    }
    log(`Menyimpan sementara ${status.dirtyCount} perubahan lokal (git stash)...`);
    const st = await git(["stash", "push", "-u", "-m", `studio-autostash-${new Date().toISOString()}`], 60000);
    if (st.ok) {
      stashed = true;
      log(st.stdout.trim() || "Perubahan lokal disimpan ke stash.");
    } else {
      log("Peringatan stash: " + (st.stderr || st.error));
    }
  }

  const pullArgs =
    strategy === "merge"
      ? ["pull", "--no-rebase", status.remote, status.branch]
      : ["pull", "--ff-only", status.remote, status.branch];
  log(`Menjalankan: git ${pullArgs.join(" ")}`);
  const pull = await git(pullArgs, 120000);
  log((pull.stdout || "").trim());
  if (pull.stderr?.trim()) log(pull.stderr.trim());

  if (!pull.ok) {
    const err = new Error(
      "git pull gagal: " +
        (pull.stderr || pull.error || "unknown error") +
        (status.diverged
          ? "\nBranch lokal dan GitHub sama-sama punya commit berbeda (diverged). Coba strategi 'Merge' atau selesaikan konflik lewat terminal."
          : ""),
    );
    err.statusCode = 409;
    err.logs = logs;
    throw err;
  }

  let npmInstalled = false;
  let pipInstalled = false;
  let webRebuilt = false;
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

  if (status.packageChanged) {
    log("package.json berubah → menjalankan npm install...");
    const ni = await runCmd(npmCmd, ["install", "--no-audit", "--no-fund"], { cwd: ROOT, timeout: 600000 });
    log(ni.stdout.trim());
    if (!ni.ok) log("Peringatan npm install: " + (ni.stderr || ni.error));
    else npmInstalled = true;
  }

  if (status.pythonChanged) {
    log("requirements.txt berubah → memperbarui dependensi Python...");
    const pi = await runCmd(npmCmd, ["run", "setup"], { cwd: ROOT, timeout: 600000 });
    log(pi.stdout.trim());
    if (!pi.ok) log("Peringatan setup Python: " + (pi.stderr || pi.error));
    else pipInstalled = true;
  }

  // Rebuild dashboard produksi bila file UI/engine berubah & server berjalan dari web-dist
  const servingBuiltWeb =
    fs.existsSync(path.join(ROOT, "web-dist", "index.html")) && process.env.NODE_ENV !== "development";
  if ((status.webChanged || status.packageChanged) && servingBuiltWeb) {
    log("File antarmuka (web/src) berubah → membangun ulang dashboard (npm run build:web)...");
    const wb = await runCmd(npmCmd, ["run", "build:web"], { cwd: ROOT, timeout: 600000 });
    log(wb.stdout.trim());
    if (!wb.ok) log("Peringatan build dashboard: " + (wb.stderr || wb.error));
    else webRebuilt = true;
  }

  const after = await checkForUpdates({ fetch: false });
  log("✅ Sinkronisasi selesai. Commit aktif sekarang: " + (after.currentCommit?.short || ""));

  return {
    updated: true,
    pulledCommits: status.incomingCommits,
    stashed,
    npmInstalled,
    pipInstalled,
    webRebuilt,
    restartRecommended: Boolean(status.serverChanged || status.packageChanged || status.pythonChanged),
    status: after,
    logs: logs.filter(Boolean),
  };
}
