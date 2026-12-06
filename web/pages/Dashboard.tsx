import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  CopyPlus,
  Download,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mic,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { RenderJob } from "@engine/project/types";
import { api, formatDuration, ProjectSummary, UpdateStatus } from "../api";
import { ConfirmDialog, StatusBadge, useToast } from "../components/ui";

const timeAgo = (iso?: string) => {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.floor(h / 24)} hari lalu`;
};

interface Props {
  projects: ProjectSummary[];
  jobs: RenderJob[];
  update: UpdateStatus | null;
  stats: { totalProjects: number; completed: number; rendering: number; totalImages: number; withVoice: number };
  loading?: boolean;
  showAll?: boolean;
  onRefresh: () => void;
}

export const Dashboard: React.FC<Props> = ({
  projects,
  jobs,
  update,
  stats,
  loading,
  showAll,
  onRefresh,
}) => {
  const { notify } = useToast();
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const handleSeedExample = async () => {
    setSeeding(true);
    try {
      const p = await api.seedExampleProject();
      notify(`Project contoh "${p.title}" berhasil dimuat!`, "success");
      onRefresh();
      window.location.hash = `#/studio/${encodeURIComponent(p.id)}/1`;
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setSeeding(false);
    }
  };

  const activeJobs = jobs.filter((j) =>
    ["queued", "preparing", "audio", "bundling", "rendering"].includes(j.status),
  );
  const visibleProjects = showAll ? projects : projects.slice(0, 8);

  const handleDuplicate = async (p: ProjectSummary) => {
    setBusyId(p.id);
    try {
      await api.duplicateProject(p.id);
      notify(`Project "${p.title}" berhasil diduplikasi.`, "success");
      onRefresh();
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await api.deleteProject(deleteTarget.id);
      notify(`Project "${deleteTarget.title}" dihapus.`, "success");
      setDeleteTarget(null);
      onRefresh();
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const statCards = [
    { label: "Total Project", value: stats.totalProjects, icon: FolderOpen, color: "text-violet-300", bg: "from-violet-500/20 to-violet-500/5" },
    { label: "Video Selesai", value: stats.completed, icon: CheckCircle2, color: "text-emerald-300", bg: "from-emerald-500/20 to-emerald-500/5" },
    { label: "Gambar Project", value: stats.totalImages, icon: ImageIcon, color: "text-amber-300", bg: "from-amber-500/20 to-amber-500/5" },
    { label: "Antrean Render", value: activeJobs.length, icon: Clapperboard, color: "text-sky-300", bg: "from-sky-500/20 to-sky-500/5" },
  ];

  return (
    <div className="space-y-8 animate-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            {showAll ? "Arsip Produksi" : "Studio Produksi 2D-in-3D"}
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {showAll ? "Semua Project Video" : "Selamat datang di Dashboard"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Ubah naskah + gambar Google Flow menjadi video 3D lengkap dengan caption, narasi, dan SFX sinematik.
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Segarkan
          </button>
          <a href="#/new" className="btn-primary">
            <Plus className="h-4 w-4" strokeWidth={2.8} />
            Buat Project Baru
          </a>
        </div>
      </div>

      {/* Stats */}
      {!showAll && (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {statCards.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="card card-hover relative overflow-hidden p-5">
                <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${s.bg} opacity-60`} />
                <div className="relative flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-400">{s.label}</div>
                    <div className="mt-1.5 font-display text-3xl font-extrabold text-white">{s.value}</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-studio-950/50 p-3">
                    <Icon className={`h-6 w-6 ${s.color}`} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Update card (jika ada update di GitHub) */}
      {update?.updateAvailable && (
        <div className="card flex flex-wrap items-center justify-between gap-4 border-amber-400/25 bg-gradient-to-r from-amber-500/10 to-violet-500/10 p-5">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-amber-400/15 p-2.5 text-amber-300">
              <RefreshCw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-white">
                {update.behind} pembaruan fitur tersedia di GitHub Anda
              </h3>
              <p className="mt-0.5 text-xs text-slate-300/80">
                Commit terbaru: <span className="font-mono text-amber-200">{update.remoteCommit?.short}</span> —{" "}
                {update.remoteCommit?.message || "Pembaruan sistem"}. Data project & gambar lokal Anda tetap aman.
              </p>
            </div>
          </div>
          <a href="#/updates" className="btn-primary">
            Sinkronkan (git pull)
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      )}

      {/* Active render jobs */}
      {activeJobs.length > 0 && (
        <div className="space-y-3">
          {activeJobs.map((j) => (
            <a
              key={j.id}
              href={`#/studio/${encodeURIComponent(j.projectId)}/5`}
              className="card card-hover block border-amber-400/25 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                  <div>
                    <div className="font-display font-bold text-white">{j.projectTitle}</div>
                    <div className="text-xs text-slate-400">{j.stageLabel}</div>
                  </div>
                </div>
                <div className="font-mono text-sm font-bold text-amber-300">
                  {Math.round(j.progress * 100)}%
                </div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-studio-950">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-violet-500 transition-all duration-500"
                  style={{ width: `${Math.round(j.progress * 100)}%` }}
                />
              </div>
            </a>
          ))}
        </div>
      )}

      {/* Workflow guide strip */}
      {!showAll && projects.length > 0 && (
        <div className="card flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5 text-xs text-slate-400">
          <span className="font-semibold text-violet-300">Alur Produksi:</span>
          {["Judul & Format", "Naskah + Prompt Flow", "Pilih Voice", "Upload Gambar", "Caption & SFX", "Buat Video 3D"].map(
            (step, i) => (
              <React.Fragment key={step}>
                {i > 0 && <ArrowRight className="h-3 w-3 text-slate-600" />}
                <span className="flex items-center gap-1.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-violet-500/20 text-[10px] font-bold text-violet-200">
                    {i + 1}
                  </span>
                  {step}
                </span>
              </React.Fragment>
            ),
          )}
        </div>
      )}

      {/* Project list */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            {showAll ? `Daftar Project (${projects.length})` : "Project Terbaru"}
          </h2>
          {!showAll && projects.length > 8 && (
            <a href="#/projects" className="text-xs font-semibold text-violet-300 hover:underline">
              Lihat semua ({projects.length}) →
            </a>
          )}
        </div>

        {visibleProjects.length === 0 ? (
          <div className="card relative overflow-hidden p-8 text-center sm:p-12">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-violet-600/10 via-transparent to-amber-500/10" />
            <div className="relative mx-auto max-w-2xl">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-violet-500 shadow-glow">
                <Film className="h-8 w-8 text-studio-950" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-extrabold text-white">
                Mulai Project Video 2D-in-3D Pertama Anda
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Belum ada project. Buat judul, tulis naskah, minta prompt Google Flow, upload gambar sebanyak yang Anda mau,
                pilih suara narasi, lalu render MP4 3D siap upload!
              </p>
              <div className="mt-8 grid gap-3 text-left sm:grid-cols-3">
                {[
                  { n: "1", t: "Tulis Naskah & Judul", d: "Sistem memecah naskah jadi scene sinematik otomatis." },
                  { n: "2", t: "Prompt → Google Flow", d: "Salin prompt konsisten per scene, generate gambar di Flow, lalu upload." },
                  { n: "3", t: "Voice + Render 3D", d: "Pilih suara neural, caption & SFX otomatis dirakit jadi MP4." },
                ].map((s) => (
                  <div key={s.n} className="rounded-2xl border border-white/[0.07] bg-studio-950/60 p-4">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/20 font-display text-sm font-bold text-violet-200">
                      {s.n}
                    </div>
                    <div className="mt-2.5 font-semibold text-white">{s.t}</div>
                    <div className="mt-1 text-xs leading-relaxed text-slate-400">{s.d}</div>
                  </div>
                ))}
              </div>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <a href="#/new" className="btn-primary !px-6 !py-3">
                  <Plus className="h-4 w-4" strokeWidth={3} />
                  Buat Project Video Baru
                </a>
                <button type="button" onClick={handleSeedExample} disabled={seeding} className="btn-violet !px-5 !py-3">
                  {seeding ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Memuat contoh...</>
                  ) : (
                    <><Sparkles className="h-4 w-4" /> Muat Project Contoh #01</>
                  )}
                </button>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Project Contoh #01: <em>"Kenapa Jendela Pesawat Tidak Boleh Kotak?"</em> — naskah 12 scene + prompt Google Flow siap pakai.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {visibleProjects.map((p) => (
              <div key={p.id} className="card card-hover group flex flex-col overflow-hidden">
                <a href={`#/studio/${encodeURIComponent(p.id)}/0`} className="relative block aspect-[16/10] overflow-hidden bg-studio-950">
                  {p.lastRender?.thumbnailUrl ? (
                    <img
                      src={`${p.lastRender.thumbnailUrl}?v=${encodeURIComponent(p.lastRender.at || "")}`}
                      alt={p.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-studio-800 via-studio-900 to-violet-950/60">
                      {p.aspect === "landscape" ? (
                        <Monitor className="h-10 w-10 text-violet-400/50" />
                      ) : (
                        <Smartphone className="h-10 w-10 text-violet-400/50" />
                      )}
                      <span className="mt-2 px-4 text-center font-display text-xs font-semibold text-slate-500">
                        {p.imageCount > 0 ? `${p.imageCount} gambar siap — belum dirender` : "Belum ada gambar"}
                      </span>
                    </div>
                  )}
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    <span className="badge border border-white/15 bg-black/60 text-white backdrop-blur">
                      {p.aspect === "landscape" ? "16:9" : "9:16"}
                    </span>
                    <span className="badge border border-white/15 bg-black/60 font-mono text-white backdrop-blur">
                      {formatDuration(p.durationSec)}
                    </span>
                  </div>
                  <div className="absolute right-3 top-3">
                    <StatusBadge status={p.status} />
                  </div>
                </a>

                <div className="flex flex-1 flex-col p-4">
                  <a
                    href={`#/studio/${encodeURIComponent(p.id)}/0`}
                    className="line-clamp-2 font-display text-base font-bold leading-snug text-white transition group-hover:text-amber-300"
                  >
                    {p.title}
                  </a>
                  <div className="mt-1.5 text-[11px] text-slate-500">Diubah {timeAgo(p.updatedAt)}</div>

                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="badge bg-white/[0.05] text-slate-300">
                      <ImageIcon className="h-3 w-3" /> {p.imageCount} gambar
                    </span>
                    <span className="badge bg-white/[0.05] text-slate-300">
                      <Layers className="h-3 w-3" /> {p.sceneCount} scene
                    </span>
                    {p.hasVoice ? (
                      p.voiceStale ? (
                        <span className="badge bg-amber-500/15 text-amber-300">
                          <Mic className="h-3 w-3" /> Narasi berubah
                        </span>
                      ) : (
                        <span className="badge bg-emerald-500/10 text-emerald-300">
                          <Mic className="h-3 w-3" /> Voice siap
                        </span>
                      )
                    ) : (
                      <span className="badge bg-white/[0.05] text-slate-400">
                        <Mic className="h-3 w-3" /> Tanpa voice
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                    <a href={`#/studio/${encodeURIComponent(p.id)}/0`} className="btn-secondary !px-3 !py-1.5 !text-xs">
                      Buka Studio
                    </a>
                    <div className="flex items-center gap-1">
                      {p.lastRender?.finalUrl && (
                        <a
                          href={p.lastRender.finalUrl}
                          download
                          title="Unduh MP4 Final"
                          className="rounded-lg p-2 text-emerald-300 transition hover:bg-emerald-500/10"
                        >
                          <Download className="h-4 w-4" />
                        </a>
                      )}
                      <a
                        href={`#/studio/${encodeURIComponent(p.id)}/5`}
                        title="Buat / Render Video"
                        className="rounded-lg p-2 text-amber-300 transition hover:bg-amber-500/10"
                      >
                        <Clapperboard className="h-4 w-4" />
                      </a>
                      <button
                        onClick={() => handleDuplicate(p)}
                        disabled={busyId === p.id}
                        title="Duplikasi Project"
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
                      >
                        <CopyPlus className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(p)}
                        title="Hapus Project"
                        className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Project?"
        description={`Project "${deleteTarget?.title}" beserta seluruh gambar, audio narasi, dan hasil render MP4-nya akan dihapus permanen dari komputer ini. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus Permanen"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
