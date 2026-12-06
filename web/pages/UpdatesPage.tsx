import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitCommit,
  GitPullRequest,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Terminal,
} from "lucide-react";
import { api, UpdateApplyResult, UpdateStatus } from "../api";
import { useToast } from "../components/ui";

// Fallback aman jika FileCode2/GitCommit tidak diekspor oleh versi lucide tertentu
const CommitIcon = GitCommit as React.ComponentType<{ className?: string }>;
const FileIcon = FileCode2 as React.ComponentType<{ className?: string }>;

export const UpdatesPage: React.FC<{
  initial: UpdateStatus | null;
  onUpdated: (s: UpdateStatus) => void;
}> = ({ initial, onUpdated }) => {
  const { notify } = useToast();
  const [status, setStatus] = useState<UpdateStatus | null>(initial);
  const [checking, setChecking] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [stash, setStash] = useState(true);
  const [strategy, setStrategy] = useState<"ff-only" | "merge">("ff-only");
  const [result, setResult] = useState<UpdateApplyResult | null>(null);
  const [errorLogs, setErrorLogs] = useState<string[] | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [restartCountdown, setRestartCountdown] = useState<number | null>(null);

  const check = async (silent = false) => {
    setChecking(true);
    try {
      const s = await api.checkUpdates(true);
      setStatus(s);
      onUpdated(s);
      if (!silent) {
        if (s.updateAvailable) notify(`${s.behind} commit baru ditemukan di GitHub.`, "info");
        else notify("Sistem lokal sudah sinkron dengan GitHub.", "success");
      }
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (!status?.checkedAt) check(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pull = async () => {
    setPulling(true);
    setResult(null);
    setErrorLogs(null);
    try {
      const r = await api.applyUpdate({ stash, strategy });
      setResult(r);
      setStatus(r.status);
      onUpdated(r.status);
      if (r.updated) {
        notify("Pembaruan berhasil ditarik dari GitHub! Sistem lokal kini sinkron.", "success");
      } else {
        notify(r.message || "Sudah versi terbaru.", "info");
      }
    } catch (e: any) {
      if (e.logs) setErrorLogs(e.logs);
      notify(e.message, "error");
    } finally {
      setPulling(false);
    }
  };

  const restart = async () => {
    setRestarting(true);
    try {
      await api.restartServer();
      setRestartCountdown(12);
    } catch (e: any) {
      notify(e.message, "error");
      setRestarting(false);
    }
  };

  useEffect(() => {
    if (restartCountdown === null) return;
    if (restartCountdown <= 0) {
      window.location.reload();
      return;
    }
    const t = setTimeout(() => setRestartCountdown((c) => (c ?? 1) - 1), 1000);
    return () => clearTimeout(t);
  }, [restartCountdown]);

  const logs = errorLogs || result?.logs || [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-300">
            <GitPullRequest className="h-3.5 w-3.5" /> Sinkronisasi GitHub
          </div>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-white sm:text-3xl">Cek Pembaruan Sistem</h1>
          <p className="mt-1 text-sm text-slate-400">
            Otomatis menjalankan <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">git pull</code> agar sistem lokal selalu sama dengan perubahan fitur di GitHub Anda.
          </p>
        </div>
        <button className="btn-secondary" onClick={() => check(false)} disabled={checking || pulling}>
          <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
          {checking ? "Mengecek GitHub..." : "Cek Pembaruan Sekarang"}
        </button>
      </div>

      {/* Connection & commits */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-5">
          <div className="label">Versi Lokal Saat Ini</div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-violet-500/15 p-2.5 text-violet-300">
              <GitBranch className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-white">{status?.currentCommit?.short || "—"}</span>
                <span className="badge bg-white/[0.06] text-slate-300">{status?.currentBranch || "main"}</span>
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-400">{status?.currentCommit?.message || "Memuat..."}</div>
            </div>
          </div>
          <div className="mt-4 border-t border-white/[0.06] pt-3 text-xs text-slate-400">
            Remote:{" "}
            {status?.remoteUrl ? (
              <span className="break-all font-mono text-slate-300">{status.remoteUrl}</span>
            ) : (
              "—"
            )}
          </div>
        </div>

        <div className="card p-5">
          <div className="label">Versi di GitHub ({status?.remote || "origin"}/{status?.branch || "main"})</div>
          <div className="flex items-center gap-3">
            <div className={`rounded-xl p-2.5 ${status?.updateAvailable ? "bg-amber-400/15 text-amber-300" : "bg-emerald-500/15 text-emerald-300"}`}>
              <CommitIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-white">{status?.remoteCommit?.short || status?.currentCommit?.short || "—"}</span>
                {status?.updateAvailable ? (
                  <span className="badge bg-amber-400/15 text-amber-300">{status.behind} commit lebih baru</span>
                ) : (
                  <span className="badge bg-emerald-500/15 text-emerald-300">Sinkron</span>
                )}
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-400">
                {status?.remoteCommit?.message || status?.currentCommit?.message || "—"}
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px] text-slate-500">
            <span>Terakhir dicek: {status?.checkedAt ? new Date(status.checkedAt).toLocaleTimeString("id-ID") : "—"}</span>
            {status?.remoteUrl?.startsWith("http") && (
              <a href={status.remoteUrl.replace(/\.git$/, "")} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-violet-300 hover:underline">
                Buka GitHub <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {status?.fetchError && (
        <div className="card flex items-start gap-3 border-amber-400/25 bg-amber-500/10 p-4 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div>
            <strong>Peringatan koneksi GitHub:</strong> {status.fetchError}
            <div className="mt-1 text-amber-200/70">Perbandingan di atas memakai referensi remote terakhir yang tersimpan di lokal.</div>
          </div>
        </div>
      )}

      {/* Action Panel */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] p-5">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              {status?.updateAvailable ? "Pembaruan Siap Ditarik" : "Status Sinkronisasi"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Folder <code className="font-mono text-slate-300">data/</code>, <code className="font-mono text-slate-300">public/projects/</code>, <code className="font-mono text-slate-300">out/</code>, dan <code className="font-mono text-slate-300">.env</code> diabaikan Git — project, gambar, video & API key Anda tidak akan terhapus.
            </p>
          </div>
          {status?.updateAvailable ? (
            <button className="btn-primary" onClick={pull} disabled={pulling || status.renderBusy}>
              {pulling ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Menarik pembaruan...
                </>
              ) : (
                <>
                  <GitPullRequest className="h-4 w-4" /> Tarik Pembaruan (git pull)
                </>
              )}
            </button>
          ) : (
            <span className="badge bg-emerald-500/15 px-3 py-1 text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> Sudah versi terbaru
            </span>
          )}
        </div>

        <div className="space-y-4 p-5">
          {status?.renderBusy && (
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
              ⏳ Pembaruan dikunci sementara karena ada proses render video yang sedang berjalan. Tunggu render selesai terlebih dahulu.
            </div>
          )}

          {status?.updateAvailable && (
            <>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="badge bg-white/[0.06] text-slate-200">
                  <FileIcon className="h-3 w-3" /> {status.changedFilesCount} file berubah
                </span>
                {status.packageChanged && (
                  <span className="badge bg-violet-500/15 text-violet-200">
                    <Package className="h-3 w-3" /> Otomatis npm install
                  </span>
                )}
                {status.pythonChanged && (
                  <span className="badge bg-sky-500/15 text-sky-200">
                    <Package className="h-3 w-3" /> Otomatis update Python
                  </span>
                )}
                {!!status.ahead && (
                  <span className="badge bg-amber-500/15 text-amber-200">Lokal lebih maju {status.ahead} commit</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={stash}
                    onChange={(e) => setStash(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-400"
                  />
                  Simpan sementara perubahan lokal bila ada (<code className="font-mono">git stash</code>)
                  {!!status.dirtyCount && <span className="text-amber-300">({status.dirtyCount} file berubah)</span>}
                </label>
                {status.diverged && (
                  <select className="input !w-auto !py-1.5 !text-xs" value={strategy} onChange={(e) => setStrategy(e.target.value as any)}>
                    <option value="ff-only">Fast-forward saja (aman, gagal jika bercabang)</option>
                    <option value="merge">Gabungkan (git merge)</option>
                  </select>
                )}
              </div>

              <div>
                <div className="label">Daftar Commit yang Akan Ditarik ({status.incomingCommits?.length || 0})</div>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {(status.incomingCommits || []).map((c) => (
                    <div key={c.hash} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-studio-950/60 p-3">
                      <span className="mt-0.5 rounded-md bg-violet-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-violet-300">
                        {c.short}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-100">{c.message}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {c.author} • {c.date ? new Date(c.date).toLocaleString("id-ID") : ""}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {result?.updated && result.restartRecommended && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4">
              <div className="text-xs text-emerald-100">
                <strong className="block text-sm text-emerald-300">Pembaruan berhasil diterapkan!</strong>
                File server/dependensi berubah. Mulai ulang server agar fitur baru langsung aktif.
                {result.stashed && <div className="mt-1 text-emerald-200/80">Perubahan lokal Anda tersimpan di git stash (bisa dikembalikan dengan <code className="font-mono">git stash pop</code>).</div>}
              </div>
              <button className="btn-primary" onClick={restart} disabled={restarting}>
                <RotateCcw className={`h-4 w-4 ${restarting ? "animate-spin" : ""}`} />
                {restartCountdown !== null ? `Memuat ulang dalam ${restartCountdown}s...` : "Restart Server Sekarang"}
              </button>
            </div>
          )}

          {logs.length > 0 && (
            <div>
              <div className="label flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Log Proses Git</div>
              <pre className="max-h-64 overflow-auto rounded-xl border border-white/10 bg-black/60 p-4 font-mono text-[11px] leading-relaxed text-emerald-300/90">
                {logs.join("\n")}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
