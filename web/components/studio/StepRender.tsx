import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clapperboard,
  Download,
  FileText,
  Film,
  Loader2,
  Terminal,
  XCircle,
} from "lucide-react";
import type { RenderJob } from "@engine/project/types";
import { api, formatDuration } from "../../api";
import { useToast } from "../ui";
import type { StepProps } from "./types";

const ACTIVE_STATUSES = new Set(["queued", "preparing", "audio", "bundling", "rendering"]);

export const StepRender: React.FC<StepProps> = ({ project, flushSave, setProject }) => {
  const { notify } = useToast();
  const [clean, setClean] = useState(false);
  const [webm, setWebm] = useState(false);
  const [scale, setScale] = useState(1);
  const [starting, setStarting] = useState(false);
  const [job, setJob] = useState<RenderJob | null>(null);
  const [showLogs, setShowLogs] = useState(true);
  const esRef = useRef<EventSource | null>(null);

  const tl = project.computed.timeline;
  const isActive = Boolean(job && ACTIVE_STATUSES.has(job.status));
  const rendered = project.lastRender?.finalUrl ? project.lastRender : null;

  // Saat masuk ke tab ini, cek apakah ada job aktif / terbaru untuk project ini
  useEffect(() => {
    let mounted = true;
    api.listJobs()
      .then((jobs) => {
        if (!mounted) return;
        const mine = jobs.find((j) => j.projectId === project.id && ACTIVE_STATUSES.has(j.status))
          || jobs.find((j) => j.projectId === project.id && (j.status === "done" || j.status === "error") && !project.lastRender);
        if (mine) setJob(mine);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [project.id, project.lastRender]);

  // Subscribe SSE saat job aktif
  useEffect(() => {
    if (!job || !ACTIVE_STATUSES.has(job.status)) return;
    let poll: ReturnType<typeof setInterval> | null = null;
    let closed = false;

    const handleUpdate = (j: RenderJob) => {
      if (closed) return;
      setJob(j);
      if (!ACTIVE_STATUSES.has(j.status)) {
        esRef.current?.close();
        esRef.current = null;
        if (poll) clearInterval(poll);
        if (j.status === "done") {
          notify(`Video "${project.title}" selesai dirender!`, "success");
          api.getProject(project.id).then(setProject).catch(() => {});
        } else if (j.status === "error") {
          notify("Render gagal: " + (j.error || "lihat log"), "error");
          api.getProject(project.id).then(setProject).catch(() => {});
        }
      }
    };

    try {
      const es = new EventSource(`/api/jobs/${encodeURIComponent(job.id)}/events`);
      esRef.current = es;
      es.onmessage = (ev) => {
        try {
          handleUpdate(JSON.parse(ev.data));
        } catch {
          // ignore
        }
      };
      es.onerror = () => {
        // Fallback polling bila SSE terputus proxy
        es.close();
        if (!poll && !closed) {
          poll = setInterval(() => {
            api.getJob(job.id).then(handleUpdate).catch(() => {});
          }, 1800);
        }
      };
    } catch {
      poll = setInterval(() => {
        api.getJob(job.id).then(handleUpdate).catch(() => {});
      }, 1800);
    }

    return () => {
      closed = true;
      esRef.current?.close();
      esRef.current = null;
      if (poll) clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, job?.status]);

  const startRender = async () => {
    setStarting(true);
    try {
      await flushSave();
      const variants = ["final", ...(clean ? ["clean"] : []), ...(webm ? ["webm"] : [])];
      const j = await api.startRender(project.id, { variants, scale });
      setJob(j);
      notify("Render dimulai! Anda boleh berpindah halaman — proses tetap berjalan di latar belakang.", "info");
    } catch (e: any) {
      notify(e.message, "error");
      if (e.jobId) {
        const j = await api.getJob(e.jobId).catch(() => null);
        if (j) setJob(j);
      }
    } finally {
      setStarting(false);
    }
  };

  const cancelRender = async () => {
    if (!job) return;
    try {
      await api.cancelJob(job.id);
      notify("Permintaan pembatalan dikirim.", "info");
    } catch (e: any) {
      notify(e.message, "error");
    }
  };

  const checks = [
    { ok: project.title.trim().length > 0, label: "Judul video terisi", fix: 0 },
    { ok: project.script.trim().length > 0, label: "Naskah narasi terisi", fix: 1, soft: true },
    { ok: project.images.length > 0, label: `Gambar Google Flow (${project.images.length} terupload)`, fix: 3 },
    {
      ok: Boolean(project.voice.audioUrl),
      label: project.voice.audioUrl
        ? project.computed.voiceStale
          ? "Narasi ada (naskah berubah — disarankan generate ulang)"
          : `Narasi siap (${formatDuration(project.voice.durationSec)})`
        : "Tanpa narasi (video memakai musik + SFX saja)",
      fix: 2,
      soft: true,
    },
    { ok: true, label: `Format ${project.aspect === "landscape" ? "16:9 Landscape" : "9:16 Potret"} • ${formatDuration(tl.totalSec)} • ${tl.fps} FPS`, fix: 0 },
  ];

  const canRender = project.images.length > 0 && project.title.trim().length > 0 && !isActive;
  const outputs = job?.status === "done" && job.outputs ? job.outputs : rendered;
  const portrait = project.aspect !== "landscape";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white">Buat Video 3D</h2>
        <p className="mt-1 text-sm text-slate-400">
          Render akhir menggabungkan panggung 3D + gambar Google Flow + caption kinetik + narasi + SFX & musik ternormalisasi -15 LUFS.
        </p>
      </div>

      {/* Checklist */}
      <div className="rounded-2xl border border-white/[0.07] bg-studio-950/50 p-5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Checklist Kesiapan Project</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {checks.map((c) => (
            <div key={c.label} className="flex items-center justify-between gap-2 rounded-xl bg-black/20 px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-slate-200">
                {c.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : c.soft ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                )}
                {c.label}
              </span>
              {!c.ok && (
                <a href={`#/studio/${encodeURIComponent(project.id)}/${c.fix}`} className="shrink-0 font-semibold text-violet-300 hover:underline">
                  Atur →
                </a>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Output & quality options */}
      {!isActive && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.07] bg-studio-950/50 p-5">
            <h3 className="font-display text-sm font-bold text-white">Varian Output Video</h3>
            <div className="mt-3 space-y-2.5">
              <label className="flex cursor-not-allowed items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-3">
                <input type="checkbox" checked readOnly className="mt-0.5 h-4 w-4 accent-amber-400" />
                <div>
                  <div className="text-xs font-bold text-white">MP4 Final — Caption + Narasi + SFX <span className="text-amber-300">(Utama)</span></div>
                  <div className="text-[11px] text-slate-400">H.264 + AAC 192kbps, siap langsung upload ke sosial media.</div>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] p-3 hover:border-white/15">
                <input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} className="mt-0.5 h-4 w-4 accent-violet-400" />
                <div>
                  <div className="text-xs font-bold text-white">Juga render MP4 Bersih (Tanpa Caption)</div>
                  <div className="text-[11px] text-slate-400">Untuk editing lanjutan di CapCut/Premiere (bundle dipakai ulang).</div>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] p-3 hover:border-white/15">
                <input type="checkbox" checked={webm} onChange={(e) => setWebm(e.target.checked)} className="mt-0.5 h-4 w-4 accent-violet-400" />
                <div>
                  <div className="text-xs font-bold text-white">Juga render Overlay Caption Transparan (.webm)</div>
                  <div className="text-[11px] text-slate-400">VP8 alpha channel — proses lebih lama.</div>
                </div>
              </label>
              <div className="flex items-center gap-2 px-1 text-[11px] text-emerald-300/90">
                <Check className="h-3.5 w-3.5" /> File subtitle <code className="font-mono">captions.srt</code> selalu disertakan otomatis.
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-studio-950/50 p-5">
            <h3 className="font-display text-sm font-bold text-white">Resolusi & Kecepatan Render</h3>
            <div className="mt-3 space-y-2.5">
              {[
                { v: 0.5, t: "Draft Cepat (0.5×)", r: portrait ? "540 × 960" : "960 × 540", d: "3–4× lebih cepat — untuk cek hasil" },
                { v: 1, t: "Full HD 1080p (1×)", r: portrait ? "1080 × 1920" : "1920 × 1080", d: "Rekomendasi standar upload" },
                { v: 1.3333, t: "2K Ultra (1.33×)", r: portrait ? "1440 × 2560" : "2560 × 1440", d: "Paling tajam — render paling lama" },
              ].map((q) => (
                <button
                  key={q.v}
                  type="button"
                  onClick={() => setScale(q.v)}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                    scale === q.v ? "border-amber-400/60 bg-amber-400/10" : "border-white/[0.07] hover:border-white/20"
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-white">{q.t}</div>
                    <div className="text-[11px] text-slate-400">{q.d}</div>
                  </div>
                  <span className="font-mono text-[11px] text-violet-300">{q.r}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {!isActive && (
        <button
          type="button"
          onClick={startRender}
          disabled={!canRender || starting}
          className="btn-primary w-full !py-4 !text-base shadow-amber"
        >
          {starting ? (
            <><Loader2 className="h-5 w-5 animate-spin" /> Menyiapkan antrean render...</>
          ) : (
            <><Clapperboard className="h-5 w-5" strokeWidth={2.5} /> 🎬 Buat Video Sekarang</>
          )}
        </button>
      )}

      {/* Active / latest job progress */}
      {job && (isActive || job.status === "error" || job.status === "cancelled") && (
        <div className={`rounded-2xl border p-5 animate-fade-up ${job.status === "error" ? "border-rose-400/30 bg-rose-500/[0.06]" : "border-amber-400/30 bg-amber-500/[0.05]"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {isActive ? (
                <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
              ) : job.status === "error" ? (
                <XCircle className="h-5 w-5 text-rose-400" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-slate-400" />
              )}
              <div>
                <div className="font-display text-sm font-bold text-white">{job.stageLabel}</div>
                <div className="text-[11px] text-slate-400">
                  {job.renderedFrames > 0 && `Frame ${job.renderedFrames}/${job.totalFrames} • `}
                  Job <span className="font-mono">{job.id}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isActive && (
                <button type="button" onClick={cancelRender} className="btn-danger !py-1.5 !text-xs">Batalkan</button>
              )}
              <span className="font-mono text-lg font-extrabold text-amber-300">{Math.round(job.progress * 100)}%</span>
            </div>
          </div>

          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-black/40">
            <div
              className={`h-full rounded-full transition-all duration-300 ${job.status === "error" ? "bg-rose-500" : "bg-gradient-to-r from-amber-400 via-orange-400 to-violet-500"}`}
              style={{ width: `${Math.round(job.progress * 100)}%` }}
            />
          </div>

          {/* Stage steps */}
          <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[10px] font-semibold">
            {[
              { id: "audio", l: "1. Audio Mix" },
              { id: "bundling", l: "2. Bundle 3D" },
              { id: "rendering", l: "3. Render Frame" },
              { id: "done", l: "4. Selesai" },
            ].map((s) => {
              const order = ["queued", "preparing", "audio", "bundling", "rendering", "done"];
              const curIdx = order.indexOf(job.status);
              const sIdx = order.indexOf(s.id);
              const done = job.status === "done" || curIdx > sIdx;
              const cur = curIdx === sIdx;
              return (
                <div key={s.id} className={`rounded-lg py-1.5 ${done ? "bg-emerald-500/15 text-emerald-300" : cur ? "bg-amber-400/20 text-amber-200" : "bg-white/[0.03] text-slate-500"}`}>
                  {s.l}
                </div>
              );
            })}
          </div>

          {job.error && (
            <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl border border-rose-400/20 bg-black/40 p-3 text-[11px] text-rose-200">{job.error}</pre>
          )}

          <button type="button" onClick={() => setShowLogs((s) => !s)} className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-white">
            <Terminal className="h-3.5 w-3.5" /> {showLogs ? "Sembunyikan" : "Tampilkan"} Log Render ({job.logs.length})
          </button>
          {showLogs && (
            <pre className="mt-2 max-h-52 overflow-auto rounded-xl bg-black/60 p-3 font-mono text-[10px] leading-relaxed text-slate-300">
              {job.logs.join("\n") || "Menunggu log..."}
            </pre>
          )}
        </div>
      )}

      {/* Render result */}
      {outputs?.finalUrl && !isActive && (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.05] p-5 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-emerald-300">
              <CheckCircle2 className="h-5 w-5" /> Video Siap Ditonton & Diunduh!
            </h3>
            <span className="text-[11px] text-slate-400">
              {outputs.width}×{outputs.height} • {formatDuration(outputs.durationSec)}
              {outputs.renderSeconds ? ` • dirender dalam ${outputs.renderSeconds}s` : ""}
              {outputs.sizeBytes ? ` • ${(outputs.sizeBytes / 1024 / 1024).toFixed(1)} MB` : ""}
            </span>
          </div>

          <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-black" style={{ aspectRatio: portrait ? "9 / 16" : "16 / 9", maxHeight: portrait ? 520 : undefined, margin: portrait ? "0 auto" : undefined, width: "100%" }}>
              <video
                key={outputs.finalUrl + outputs.at}
                controls
                playsInline
                preload="metadata"
                src={`${outputs.finalUrl}?v=${encodeURIComponent(outputs.at || "")}`}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="space-y-2.5">
              <a href={outputs.finalUrl} download={`${project.slug}-final.mp4`} className="btn-primary w-full !justify-between">
                <span className="flex items-center gap-2"><Film className="h-4 w-4" /> Video Final.mp4</span>
                <Download className="h-4 w-4" />
              </a>
              {outputs.cleanUrl && (
                <a href={outputs.cleanUrl} download={`${project.slug}-clean.mp4`} className="btn-secondary w-full !justify-between">
                  <span className="flex items-center gap-2"><Film className="h-4 w-4" /> Versi Bersih.mp4</span>
                  <Download className="h-4 w-4" />
                </a>
              )}
              {outputs.srtUrl && (
                <a href={outputs.srtUrl} download={`${project.slug}.srt`} className="btn-secondary w-full !justify-between">
                  <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> Subtitle.srt</span>
                  <Download className="h-4 w-4" />
                </a>
              )}
              {outputs.webmUrl && (
                <a href={outputs.webmUrl} download={`${project.slug}-captions.webm`} className="btn-secondary w-full !justify-between">
                  <span className="flex items-center gap-2"><Film className="h-4 w-4" /> Caption Alpha.webm</span>
                  <Download className="h-4 w-4" />
                </a>
              )}
              <p className="pt-2 text-[11px] leading-relaxed text-slate-500">
                File tersimpan lokal di folder <code className="font-mono text-slate-400">out/{project.id}/</code>. Mengubah naskah/gambar lalu klik Buat Video lagi akan menimpa output project ini.
              </p>
            </div>
          </div>
        </div>
      )}

      {project.lastRender?.error && !outputs?.finalUrl && !isActive && job?.status !== "error" && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-4 text-xs text-rose-200">
          <strong>Render terakhir gagal:</strong> {project.lastRender.error}
        </div>
      )}
    </div>
  );
};
