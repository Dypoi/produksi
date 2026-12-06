import React, { useState } from "react";
import {
  ArrowRight,
  FileText,
  Monitor,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { STYLE_PRESETS } from "@engine/project/defaults";
import type { AspectRatio, StageMode } from "@engine/project/types";
import { api } from "../api";
import { Spinner, useToast } from "../components/ui";

export const NewProject: React.FC<{ onCreated: () => void }> = ({ onCreated }) => {
  const { notify } = useToast();
  const [title, setTitle] = useState("");
  const [aspect, setAspect] = useState<AspectRatio>("portrait");
  const [stageMode, setStageMode] = useState<StageMode>("diorama");
  const [stylePreset, setStylePreset] = useState("comic-2d3d");
  const [script, setScript] = useState("");
  const [creating, setCreating] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify("Berikan judul project terlebih dahulu.", "error");
      return;
    }
    setCreating(true);
    try {
      const p = await api.createProject({ title: title.trim(), aspect, stageMode, stylePreset, script });
      notify(`Project "${p.title}" dibuat! Lanjutkan langkah berikutnya.`, "success");
      onCreated();
      window.location.hash = `#/studio/${encodeURIComponent(p.id)}/${script.trim() ? 2 : 0}`;
    } catch (err: any) {
      notify(err.message, "error");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl animate-fade-up">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-300">
          <Sparkles className="h-3.5 w-3.5" /> Langkah Awal
        </div>
        <h1 className="mt-1 font-display text-2xl font-extrabold text-white sm:text-3xl">Buat Project Video Baru</h1>
        <p className="mt-1 text-sm text-slate-400">
          Semua pengaturan ini masih bisa diubah kapan saja di dalam Studio.
        </p>
      </div>

      <form onSubmit={submit} className="card space-y-6 p-6 sm:p-8">
        <div>
          <label className="label" htmlFor="proj-title">Judul Project Video *</label>
          <input
            id="proj-title"
            autoFocus
            className="input !py-3 !text-base"
            placeholder="Contoh: Kenapa Bisnis Kos-Kosan Sering Rugi?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
          />
        </div>

        <div>
          <label className="label">Orientasi Video</label>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setAspect("portrait")}
              className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition ${
                aspect === "portrait"
                  ? "border-amber-400/60 bg-amber-400/10 ring-2 ring-amber-400/20"
                  : "border-white/10 bg-studio-950/50 hover:border-white/20"
              }`}
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-studio-800">
                <Smartphone className={`h-7 w-7 ${aspect === "portrait" ? "text-amber-300" : "text-slate-400"}`} />
              </div>
              <div>
                <div className="font-display font-bold text-white">Potret 9:16</div>
                <div className="text-xs text-slate-400">1080 × 1920 • TikTok, Reels, Shorts</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setAspect("landscape")}
              className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition ${
                aspect === "landscape"
                  ? "border-amber-400/60 bg-amber-400/10 ring-2 ring-amber-400/20"
                  : "border-white/10 bg-studio-950/50 hover:border-white/20"
              }`}
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-studio-800">
                <Monitor className={`h-7 w-7 ${aspect === "landscape" ? "text-amber-300" : "text-slate-400"}`} />
              </div>
              <div>
                <div className="font-display font-bold text-white">Landscape 16:9</div>
                <div className="text-xs text-slate-400">1920 × 1080 • YouTube, Presentasi</div>
              </div>
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Mode Panggung 3D</label>
            <select className="input" value={stageMode} onChange={(e) => setStageMode(e.target.value as StageMode)}>
              <option value="diorama">3D Diorama Stage (Rekomendasi)</option>
              <option value="popup">Pop-up Storybook (Panel 3D)</option>
              <option value="fullframe">Full-Frame Cinema + Foreground 3D</option>
            </select>
          </div>
          <div>
            <label className="label">Gaya Visual (untuk Prompt Google Flow)</label>
            <select className="input" value={stylePreset} onChange={(e) => setStylePreset(e.target.value)}>
              {STYLE_PRESETS.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="label flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" /> Naskah Narasi (Opsional sekarang — bisa diisi di langkah 2)
          </label>
          <textarea
            className="input min-h-[140px] leading-relaxed"
            placeholder={"Tulis atau tempel naskah di sini.\n\nPisahkan dengan baris kosong untuk menandai pergantian scene."}
            value={script}
            onChange={(e) => setScript(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.06] pt-5">
          <a href="#/dashboard" className="text-sm text-slate-400 hover:text-white">Batal</a>
          <button type="submit" className="btn-primary !px-6" disabled={creating}>
            {creating ? <Spinner label="Membuat..." /> : (
              <>
                Buat & Buka Studio <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
