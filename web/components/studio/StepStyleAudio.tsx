import React, { useState } from "react";
import {
  AudioLines,
  CheckCircle2,
  Music,
  SlidersHorizontal,
  Sparkles,
  Type,
  Volume2,
} from "lucide-react";
import type { AudioConfig, CaptionConfig } from "@engine/project/types";
import { api, assetUrl } from "../../api";
import { Spinner, useToast } from "../ui";
import type { StepProps } from "./types";

export const StepStyleAudio: React.FC<StepProps> = ({ project, onPatch, flushSave, setProject }) => {
  const { notify } = useToast();
  const [mixing, setMixing] = useState(false);

  const patchCaptions = (p: Partial<CaptionConfig>) => onPatch({ captions: { ...project.captions, ...p } });
  const patchAudio = (p: Partial<AudioConfig>) => onPatch({ audio: { ...project.audio, ...p } });

  const remix = async () => {
    setMixing(true);
    try {
      await flushSave();
      const r = await api.buildMix(project.id);
      setProject(r.project);
      notify(
        `Audio mix selesai: ${r.mix.stats?.lufsAfter ?? "-15"} LUFS, ${r.mix.stats?.sfxEventsPlaced ?? 0} SFX ditempatkan.`,
        "success",
      );
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setMixing(false);
    }
  };

  const stats = project.computed.mixStats;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white">Caption, SFX & Musik</h2>
        <p className="mt-1 text-sm text-slate-400">
          Sesuaikan tampilan subtitle kinetik dan tata suara sinematik. Semua perubahan langsung terlihat di Live Preview.
        </p>
      </div>

      {/* Caption settings */}
      <section className="rounded-2xl border border-white/[0.07] bg-studio-950/50 p-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Type className="h-4 w-4 text-amber-300" /> Caption / Subtitle Kinetik
          </h3>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-300">
            <input
              type="checkbox"
              checked={project.captions.enabled}
              onChange={(e) => patchCaptions({ enabled: e.target.checked })}
              className="h-4 w-4 accent-amber-400"
            />
            Tampilkan Caption
          </label>
        </div>

        {project.captions.enabled && (
          <div className="mt-4 space-y-4 animate-fade-up">
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  { id: "comic-stroke", title: "Comic Stroke", desc: "Poppins 900 putih + outline hitam tebal + micro-pop" },
                  { id: "active-word", title: "Highlight Kata Aktif", desc: "Kata yang sedang diucapkan menyala kuning & membesar" },
                  { id: "box", title: "Chip Gelap Modern", desc: "Teks putih di atas chip gelap membulat" },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => patchCaptions({ style: s.id })}
                  className={`rounded-xl border p-3 text-left transition ${
                    project.captions.style === s.id ? "border-amber-400/60 bg-amber-400/10" : "border-white/10 hover:border-white/20"
                  }`}
                >
                  <div className="text-xs font-bold text-white">{s.title}</div>
                  <div className="mt-1 text-[11px] leading-snug text-slate-400">{s.desc}</div>
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label">Posisi Caption</label>
                <select className="input" value={project.captions.position} onChange={(e) => patchCaptions({ position: e.target.value as any })}>
                  <option value="bottom">Bawah (Aman dari UI Reels/TikTok)</option>
                  <option value="lower-middle">Tengah-Bawah</option>
                  <option value="top">Atas</option>
                </select>
              </div>
              <div>
                <label className="label">Kata per Tampilan: {project.captions.wordsPerChunk}</label>
                <input type="range" min={1} max={4} step={1} value={project.captions.wordsPerChunk} onChange={(e) => patchCaptions({ wordsPerChunk: Number(e.target.value) })} className="mt-3 w-full accent-amber-400" />
              </div>
              <div>
                <label className="label">Ukuran Font: {project.captions.fontSize}px</label>
                <input type="range" min={40} max={110} step={2} value={project.captions.fontSize} onChange={(e) => patchCaptions({ fontSize: Number(e.target.value) })} className="mt-3 w-full accent-amber-400" />
              </div>
              <div>
                <label className="label">Warna Teks</label>
                <div className="flex gap-2">
                  <input type="color" value={project.captions.textColor} onChange={(e) => patchCaptions({ textColor: e.target.value })} className="h-10 w-14 cursor-pointer rounded-lg border border-white/10 bg-transparent" />
                  <input className="input font-mono" value={project.captions.textColor} onChange={(e) => patchCaptions({ textColor: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Warna Highlight Kata Aktif</label>
                <div className="flex gap-2">
                  <input type="color" value={project.captions.highlightColor} onChange={(e) => patchCaptions({ highlightColor: e.target.value })} className="h-10 w-14 cursor-pointer rounded-lg border border-white/10 bg-transparent" />
                  <input className="input font-mono" value={project.captions.highlightColor} onChange={(e) => patchCaptions({ highlightColor: e.target.value })} />
                </div>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-300">
                  <input type="checkbox" checked={project.captions.uppercase} onChange={(e) => patchCaptions({ uppercase: e.target.checked })} className="h-4 w-4 accent-amber-400" />
                  HURUF KAPITAL SEMUA
                </label>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Audio settings */}
      <section className="rounded-2xl border border-white/[0.07] bg-studio-950/50 p-5">
        <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <AudioLines className="h-4 w-4 text-violet-300" /> SFX Prosedural & Musik Latar
        </h3>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-white"><Sparkles className="h-4 w-4 text-amber-300" /> Efek Suara (SFX)</span>
              <input type="checkbox" checked={project.audio.sfxEnabled} onChange={(e) => patchAudio({ sfxEnabled: e.target.checked })} className="h-4 w-4 accent-amber-400" />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Whoosh kamera, sub-impact pada punchline, pop, chime & flash swell — tersinkron ke frame.</p>
            <div className="mt-4">
              <div className="flex justify-between text-xs text-slate-300"><span>Volume SFX</span><span className="font-mono text-amber-300">{project.audio.sfxVolumeDb} dB</span></div>
              <input type="range" min={-24} max={0} step={0.5} value={project.audio.sfxVolumeDb} onChange={(e) => patchAudio({ sfxVolumeDb: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" disabled={!project.audio.sfxEnabled} />
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-white"><Music className="h-4 w-4 text-fuchsia-300" /> Musik Latar (Auto-Ducking)</span>
              <input type="checkbox" checked={project.audio.musicEnabled} onChange={(e) => patchAudio({ musicEnabled: e.target.checked })} className="h-4 w-4 accent-amber-400" />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Musik orisinal prosedural (bebas klaim copyright), otomatis mengecil -7 dB saat narasi berbicara.</p>
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {(["upbeat", "chill", "dramatic"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => patchAudio({ musicMood: m })}
                  disabled={!project.audio.musicEnabled}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold capitalize transition ${project.audio.musicMood === m ? "bg-violet-500 text-white" : "bg-white/[0.05] text-slate-400 hover:text-white"}`}
                >
                  {m === "upbeat" ? "Upbeat Ceria" : m === "chill" ? "Chill Santai" : "Dramatis"}
                </button>
              ))}
            </div>
            <div className="mt-3">
              <div className="flex justify-between text-xs text-slate-300"><span>Volume Musik</span><span className="font-mono text-amber-300">{project.audio.musicVolumeDb} dB</span></div>
              <input type="range" min={-32} max={-6} step={1} value={project.audio.musicVolumeDb} onChange={(e) => patchAudio({ musicVolumeDb: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" disabled={!project.audio.musicEnabled} />
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <div className="flex justify-between text-xs text-slate-300"><span>Volume Narasi</span><span className="font-mono text-amber-300">{project.audio.voiceVolumeDb > 0 ? "+" : ""}{project.audio.voiceVolumeDb} dB</span></div>
            <input type="range" min={-12} max={6} step={0.5} value={project.audio.voiceVolumeDb} onChange={(e) => patchAudio({ voiceVolumeDb: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" />
          </div>
          <div>
            <label className="label">Target Loudness Siaran</label>
            <select className="input !py-2" value={project.audio.targetLufs} onChange={(e) => patchAudio({ targetLufs: Number(e.target.value) })}>
              <option value={-14}>-14 LUFS (YouTube / Spotify)</option>
              <option value={-15}>-15 LUFS (Rekomendasi Shorts/Reels/TikTok)</option>
              <option value={-16}>-16 LUFS (Lebih lembut)</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-400/20 bg-violet-500/[0.06] p-3.5">
          <div className="text-xs text-slate-300">
            {stats && !project.computed.mixStale ? (
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>Mix siap: <strong className="text-emerald-300">{stats.lufsAfter} LUFS</strong> • TP {stats.truePeakDbtp} dBTP • {stats.sfxEventsPlaced} SFX</span>
              </div>
            ) : (
              <span className="text-amber-200">Audio mix akan dibuat/diperbarui otomatis saat Anda klik <strong>Buat Video</strong>.</span>
            )}
          </div>
          <button type="button" onClick={remix} className="btn-secondary !py-1.5 !text-xs" disabled={mixing}>
            {mixing ? <Spinner label="Meracik audio..." /> : (<><Volume2 className="h-3.5 w-3.5" /> Buat & Dengarkan Mix Sekarang</>)}
          </button>
        </div>
        {project.audio.mixUrl && (
          <audio key={project.audio.mixUrl + (project.computed.mixHash || "")} controls preload="none" src={assetUrl(project.audio.mixUrl)} className="mt-3 h-10 w-full" />
        )}
      </section>

      {/* Post FX */}
      <section className="rounded-2xl border border-white/[0.07] bg-studio-950/50 p-5">
        <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <SlidersHorizontal className="h-4 w-4 text-sky-300" /> Post-Processing 3D
        </h3>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              { k: "ink", l: "Ink Outlines 3D", d: "Garis tinta komik pada panggung 3D" },
              { k: "dof", l: "Depth of Field", d: "Blur lensa sinematik (bokeh)" },
              { k: "bloom", l: "Bloom Glow", d: "Cahaya lembut pada lampu & neon" },
              { k: "grade", l: "Color Grading", d: "Kurva warna & vignette sinematik" },
            ] as const
          ).map((item) => (
            <label key={item.k} className="cursor-pointer rounded-xl border border-white/[0.07] bg-black/20 p-3 transition hover:border-white/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">{item.l}</span>
                <input type="checkbox" checked={project.post[item.k]} onChange={(e) => onPatch({ post: { ...project.post, [item.k]: e.target.checked } })} className="h-4 w-4 accent-violet-400" />
              </div>
              <p className="mt-1 text-[10px] text-slate-500">{item.d}</p>
            </label>
          ))}
        </div>
        {project.post.grade && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Kekuatan Color Grading (jaga warna asli gambar Flow tetap akurat)</span>
              <span className="font-mono text-violet-300">{Math.round(project.post.gradeStrength * 100)}%</span>
            </div>
            <input type="range" min={0} max={1} step={0.05} value={project.post.gradeStrength} onChange={(e) => onPatch({ post: { ...project.post, gradeStrength: Number(e.target.value) } })} className="mt-2 w-full accent-violet-400" />
          </div>
        )}
      </section>
    </div>
  );
};
