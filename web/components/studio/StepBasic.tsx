import React from "react";
import { Box, Clapperboard, Clock, Monitor, Smartphone, User } from "lucide-react";
import {
  HOST_LABELS,
  LIGHT_LABELS,
  STYLE_PRESETS,
} from "@engine/project/defaults";
import { estimateSpeechSeconds, countWords } from "@engine/project/timeline";
import type { AspectRatio, HostCharacter, LightKey, StageMode } from "@engine/project/types";
import { formatDuration } from "../../api";
import type { StepProps } from "./types";

const STAGE_MODES: { id: StageMode; title: string; desc: string }[] = [
  {
    id: "diorama",
    title: "3D Diorama Stage",
    desc: "Gambar jadi latar panggung teater 3D dengan lantai bertekstur, props depan, lampu & parallax nyata.",
  },
  {
    id: "popup",
    title: "Pop-up Storybook 3D",
    desc: "Setiap gambar tampil sebagai panel komik 3D tebal berbingkai tinta yang disapu kamera sinematik.",
  },
  {
    id: "fullframe",
    title: "Full-Frame Cinema + 3D",
    desc: "Gambar memenuhi layar penuh dengan foreground 3D, partikel, dan gerak kamera dolly/pan.",
  },
];

export const StepBasic: React.FC<StepProps> = ({ project, onPatch }) => {
  const estSec = estimateSpeechSeconds(project.script);
  const words = countWords(project.script);
  const effectiveDur =
    project.durationMode === "custom"
      ? project.customDurationSec
      : (project.voice.audioUrl && project.voice.durationSec > 0
          ? project.voice.durationSec
          : estSec) + project.tailPaddingSec;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white">Judul, Format & Panggung 3D</h2>
        <p className="mt-1 text-sm text-slate-400">Tentukan identitas video, orientasi landscape/potret, serta gaya panggung 3D Anda.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Judul Video *</label>
          <input
            className="input !py-3 !text-base font-semibold"
            value={project.title}
            onChange={(e) => onPatch({ title: e.target.value })}
            placeholder="Judul video Anda..."
          />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Deskripsi / Catatan Produksi (Opsional)</label>
          <input
            className="input"
            value={project.description}
            onChange={(e) => onPatch({ description: e.target.value })}
            placeholder="Catatan singkat untuk deskripsi YouTube/TikTok atau referensi tim..."
          />
        </div>
      </div>

      <div>
        <label className="label">Orientasi Video (Landscape / Potret)</label>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              { id: "portrait", icon: Smartphone, title: "Potret 9:16", res: "1080 × 1920 px", desc: "TikTok, Instagram Reels, YouTube Shorts" },
              { id: "landscape", icon: Monitor, title: "Landscape 16:9", res: "1920 × 1080 px", desc: "YouTube utama, Website, Presentasi" },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = project.aspect === (opt.id as AspectRatio);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPatch({ aspect: opt.id })}
                className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition ${
                  active ? "border-amber-400/60 bg-amber-400/10 ring-2 ring-amber-400/15" : "border-white/10 bg-studio-950/50 hover:border-white/20"
                }`}
              >
                <Icon className={`h-8 w-8 shrink-0 ${active ? "text-amber-300" : "text-slate-500"}`} />
                <div>
                  <div className="font-display font-bold text-white">{opt.title}</div>
                  <div className="font-mono text-[11px] text-violet-300">{opt.res}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{opt.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="label flex items-center gap-1.5"><Box className="h-3.5 w-3.5" /> Mode Panggung 3D</label>
        <div className="grid gap-3 md:grid-cols-3">
          {STAGE_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onPatch({ stageMode: m.id })}
              className={`rounded-2xl border p-4 text-left transition ${
                project.stageMode === m.id
                  ? "border-violet-400/60 bg-violet-500/15"
                  : "border-white/10 bg-studio-950/50 hover:border-white/20"
              }`}
            >
              <div className="font-display text-sm font-bold text-white">{m.title}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{m.desc}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label flex items-center gap-1.5"><User className="h-3.5 w-3.5" /> Karakter Pemandu 2.5D (Maskot Prosedural)</label>
          <select
            className="input"
            value={project.hostCharacter}
            onChange={(e) => onPatch({ hostCharacter: e.target.value as HostCharacter })}
          >
            {Object.entries(HOST_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-slate-500">Karakter komik 2.5D berkedip & bergestur di atas panggung 3D dengan bayangan nyata.</p>
        </div>
        <div>
          <label className="label">Pencahayaan Awal (Scene 1)</label>
          <select
            className="input"
            value={project.defaultLight}
            onChange={(e) => onPatch({ defaultLight: e.target.value as LightKey })}
          >
            {Object.entries(LIGHT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Durasi */}
      <div className="rounded-2xl border border-white/[0.07] bg-studio-950/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm font-bold text-white">
            <Clock className="h-4 w-4 text-amber-300" /> Tentukan Durasi Video
          </label>
          <span className="badge bg-amber-400/15 px-3 py-1 font-mono text-amber-200">
            Estimasi Output: {formatDuration(effectiveDur)} ({Math.ceil(effectiveDur * project.fps)} frame)
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onPatch({ durationMode: "voice" })}
            className={`rounded-xl border p-3.5 text-left transition ${
              project.durationMode === "voice" ? "border-amber-400/50 bg-amber-400/10" : "border-white/10 hover:border-white/20"
            }`}
          >
            <div className="text-sm font-semibold text-white">Ikuti Durasi Narasi (Otomatis)</div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {project.voice.audioUrl
                ? `Audio narasi: ${project.voice.durationSec.toFixed(2)} detik`
                : `Estimasi dari ${words} kata naskah: ~${estSec.toFixed(1)} detik`}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onPatch({ durationMode: "custom" })}
            className={`rounded-xl border p-3.5 text-left transition ${
              project.durationMode === "custom" ? "border-amber-400/50 bg-amber-400/10" : "border-white/10 hover:border-white/20"
            }`}
          >
            <div className="text-sm font-semibold text-white">Durasi Kustom (Tetap)</div>
            <div className="mt-0.5 text-[11px] text-slate-400">Tentukan sendiri panjang video (mis. 15 / 30 / 60 detik)</div>
          </button>
        </div>

        {project.durationMode === "custom" && (
          <div className="mt-4 animate-fade-up">
            <div className="mb-2 flex flex-wrap gap-2">
              {[15, 30, 45, 60, 90].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onPatch({ customDurationSec: s })}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${project.customDurationSec === s ? "bg-amber-400 text-studio-950" : "bg-white/[0.06] text-slate-300 hover:bg-white/10"}`}
                >
                  {s}s
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4">
              <input
                type="range"
                min={3}
                max={180}
                step={1}
                value={project.customDurationSec}
                onChange={(e) => onPatch({ customDurationSec: Number(e.target.value) })}
                className="flex-1 accent-amber-400"
              />
              <input
                type="number"
                min={3}
                max={900}
                value={project.customDurationSec}
                onChange={(e) => onPatch({ customDurationSec: Number(e.target.value) })}
                className="input !w-24 text-center font-mono"
              />
              <span className="text-xs text-slate-400">detik</span>
            </div>
            {project.voice.durationSec > project.customDurationSec && (
              <p className="mt-2 text-[11px] text-amber-300">
                ⚠️ Durasi kustom lebih pendek dari audio narasi ({project.voice.durationSec.toFixed(1)}s) — suara akan terpotong di akhir video.
              </p>
            )}
          </div>
        )}

        {project.durationMode === "voice" && (
          <div className="mt-4 flex items-center gap-3">
            <span className="text-xs text-slate-400">Jeda penutup setelah narasi selesai:</span>
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={project.tailPaddingSec}
              onChange={(e) => onPatch({ tailPaddingSec: Number(e.target.value) })}
              className="input !w-20 !py-1 text-center font-mono !text-xs"
            />
            <span className="text-xs text-slate-400">detik</span>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label flex items-center gap-1.5"><Clapperboard className="h-3.5 w-3.5" /> Gaya Prompt Google Flow</label>
          <select className="input" value={project.stylePreset} onChange={(e) => onPatch({ stylePreset: e.target.value })}>
            {STYLE_PRESETS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Frame Rate (FPS)</label>
          <select className="input" value={project.fps} onChange={(e) => onPatch({ fps: Number(e.target.value) })}>
            <option value={30}>30 FPS (Standar Shorts/Reels)</option>
            <option value={24}>24 FPS (Nuansa Film)</option>
            <option value={60}>60 FPS (Ultra Halus — render 2× lebih lama)</option>
          </select>
        </div>
      </div>
    </div>
  );
};
