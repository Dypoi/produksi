import React, { useMemo, useState } from "react";
import {
  Camera,
  Download,
  FileText,
  Lightbulb,
  Play,
  Scissors,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  LIGHT_LABELS,
  MOTION_LABELS,
  SFX_LABELS,
  TRANSITION_LABELS,
} from "@engine/project/defaults";
import {
  buildBatchPromptText,
  buildProjectFlowPrompts,
  buildSceneFlowPrompt,
  getConsistencyBlock,
} from "@engine/project/prompts";
import {
  assignImagesToScenes,
  buildTimeline,
  countWords,
  estimateSpeechSeconds,
  syncScenesWithScript,
} from "@engine/project/timeline";
import type { LightKey, MotionPreset, SceneDraft, SfxKind, TransitionKind } from "@engine/project/types";
import { formatDuration } from "../../api";
import { CopyButton } from "../ui";
import type { StepProps } from "./types";

const EXAMPLE_CHAR =
  "Pak Budi, Indonesian man in his mid-30s, flat 2D bean-head cartoon proportions (3.5 heads tall), neat black hair, warm friendly expression, wearing a navy blue button-up shirt with rolled sleeves, dark grey trousers, dark plum ink outlines";

export const StepScript: React.FC<StepProps> = ({ project, onPatch, onSeekScene }) => {
  const [tab, setTab] = useState<"script" | "prompts">("script");
  const [promptKind, setPromptKind] = useState<"background" | "subject">("background");

  const scenes = useMemo(() => {
    const synced = syncScenesWithScript(project.script, project.scenes, project);
    return assignImagesToScenes(synced, project.images);
  }, [project.script, project.scenes, project.images, project.defaultLight, project.defaultMotion, project.defaultTransition]);

  const tl = useMemo(() => buildTimeline({ ...project, scenes }), [project, scenes]);
  const flowItems = useMemo(() => buildProjectFlowPrompts({ ...project, scenes }), [project, scenes]);
  const consistency = useMemo(() => getConsistencyBlock(project), [project]);
  const batchText = useMemo(() => buildBatchPromptText({ ...project, scenes }), [project, scenes]);

  const words = countWords(project.script);
  const est = estimateSpeechSeconds(project.script);

  const updateScene = (idx: number, patch: Partial<SceneDraft>) => {
    const next = scenes.map((s, i) => {
      const { imageIds: _drop, ...rest } = s;
      void _drop;
      return i === idx ? { ...rest, ...patch, imageIds: [] } : { ...rest, imageIds: [] };
    });
    // Jika teks scene diedit, gabungkan kembali ke naskah utama
    if (typeof patch.text === "string") {
      const newScript = next.map((s) => s.text.trim()).filter(Boolean).join("\n\n");
      onPatch({ script: newScript, scenes: next });
    } else {
      onPatch({ scenes: next });
    }
  };

  const downloadTxt = () => {
    const blob = new Blob([batchText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.slug || "prompts"}-google-flow.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Naskah & Prompt Google Flow</h2>
          <p className="mt-1 text-sm text-slate-400">
            Tulis naskah narasi, lalu salin prompt gambar per scene untuk digenerate sebanyak yang Anda mau di Google Flow.
          </p>
        </div>
        <div className="flex rounded-xl border border-white/10 bg-studio-950/70 p-1">
          <button
            type="button"
            onClick={() => setTab("script")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${tab === "script" ? "bg-violet-500 text-white" : "text-slate-400 hover:text-white"}`}
          >
            <FileText className="mr-1.5 inline h-3.5 w-3.5" />
            Naskah & Scene ({scenes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("prompts")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${tab === "prompts" ? "bg-amber-400 text-studio-950" : "text-slate-400 hover:text-white"}`}
          >
            <Sparkles className="mr-1.5 inline h-3.5 w-3.5" />
            Prompt Google Flow
          </button>
        </div>
      </div>

      {tab === "script" ? (
        <>
          <div className="rounded-2xl border border-white/[0.07] bg-studio-950/50 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="label !mb-0">Naskah Narasi (Bahasa Indonesia / Inggris)</label>
              <div className="flex gap-2 text-[11px] text-slate-400">
                <span className="badge bg-white/[0.05]">{words} kata</span>
                <span className="badge bg-white/[0.05]">~{formatDuration(est)} dibaca</span>
                <span className="badge bg-violet-500/15 text-violet-200">{scenes.length} scene</span>
              </div>
            </div>
            <textarea
              className="input min-h-[220px] font-sans !text-[15px] leading-relaxed"
              value={project.script}
              onChange={(e) => onPatch({ script: e.target.value })}
              placeholder={
                "Contoh:\n\nPernah kepikiran kenapa bisnis kos-kosan sering rugi, padahal kamarnya penuh?\n\nBanyak orang cuma lihat omzet masuk tiap bulan, tanpa ngitung cicilan bank dan biaya perawatan!\n\nTulis tiap adegan di paragraf terpisah (beri 1 baris kosong) agar tiap paragraf jadi 1 scene."
              }
            />
            <p className="mt-2 text-[11px] text-slate-500">
              💡 Tips: beri <strong>1 baris kosong</strong> antar-adegan untuk menentukan batas scene sendiri. Tanpa baris kosong, sistem otomatis mengelompokkan kalimat tiap ~3–5 detik.
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-studio-950/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="label !mb-0">Konsistensi Karakter untuk Semua Prompt Google Flow</label>
              <button
                type="button"
                onClick={() => onPatch({ characterConsistency: EXAMPLE_CHAR })}
                className="text-[11px] font-semibold text-violet-300 hover:underline"
              >
                <Wand2 className="mr-1 inline h-3 w-3" /> Isi contoh karakter
              </button>
            </div>
            <textarea
              className="input mt-2 min-h-[68px] !text-xs"
              value={project.characterConsistency}
              onChange={(e) => onPatch({ characterConsistency: e.target.value })}
              placeholder="Deskripsikan tokoh utama secara detail (usia, rambut, pakaian, proporsi) agar wajah & kostum konsisten di semua gambar Google Flow..."
            />
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">Rincian Scene & Koreografi Kamera</h3>
              <span className="text-[11px] text-slate-500">Timing otomatis mengikuti narasi setelah voice dibuat</span>
            </div>
            {scenes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-500">
                Isi naskah di atas untuk melihat pembagian scene otomatis.
              </div>
            ) : (
              <div className="space-y-3">
                {scenes.map((sc, i) => {
                  const b = tl.sceneBounds[i];
                  return (
                    <div key={sc.id} className="rounded-2xl border border-white/[0.07] bg-studio-950/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-500/20 font-display text-xs font-bold text-violet-200">
                            {i + 1}
                          </span>
                          <span className="font-display text-sm font-bold text-white">Scene {i + 1}</span>
                          {b && (
                            <span className="font-mono text-[11px] text-slate-500">
                              {formatDuration(b.startSec)} – {formatDuration(b.endSec)}
                            </span>
                          )}
                          {sc.imageIds.length > 0 && (
                            <span className="badge bg-emerald-500/10 text-emerald-300">{sc.imageIds.length} gambar</span>
                          )}
                        </div>
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => onSeekScene(i)} className="btn-secondary !px-2.5 !py-1 !text-[11px]">
                            <Play className="h-3 w-3" /> Lihat
                          </button>
                          <CopyButton
                            text={() => sc.prompt?.trim() || buildSceneFlowPrompt(project, sc, "background")}
                            label="Prompt Flow"
                            className="btn-secondary !px-2.5 !py-1 !text-[11px] !text-amber-300"
                          />
                        </div>
                      </div>
                      <textarea
                        className="input mt-3 min-h-[56px] !py-2 !text-xs leading-relaxed"
                        value={sc.text}
                        onChange={(e) => updateScene(i, { text: e.target.value })}
                      />
                      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                        <div>
                          <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500"><Lightbulb className="h-3 w-3" /> Cahaya</div>
                          <select className="input !px-2 !py-1.5 !text-[11px]" value={sc.light} onChange={(e) => updateScene(i, { light: e.target.value as LightKey })}>
                            {Object.entries(LIGHT_LABELS).map(([k, v]) => <option key={k} value={k}>{v.split(" — ")[0]}</option>)}
                          </select>
                        </div>
                        <div>
                          <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500"><Camera className="h-3 w-3" /> Kamera</div>
                          <select className="input !px-2 !py-1.5 !text-[11px]" value={sc.motion} onChange={(e) => updateScene(i, { motion: e.target.value as MotionPreset })}>
                            {Object.entries(MOTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                        </div>
                        <div>
                          <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500"><Scissors className="h-3 w-3" /> Transisi</div>
                          <select className="input !px-2 !py-1.5 !text-[11px]" value={sc.transition} onChange={(e) => updateScene(i, { transition: e.target.value as TransitionKind })} disabled={i === 0}>
                            {Object.entries(TRANSITION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                        </div>
                        <div>
                          <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500"><Sparkles className="h-3 w-3" /> SFX Masuk</div>
                          <select className="input !px-2 !py-1.5 !text-[11px]" value={sc.sfx} onChange={(e) => updateScene(i, { sfx: e.target.value as SfxKind })}>
                            {Object.entries(SFX_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-4 animate-fade-up">
          <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-500/10 to-violet-500/10 p-5">
            <h3 className="font-display text-sm font-bold text-amber-200">Cara Generate Gambar di Google Flow (Konsisten 1 Project)</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-200/90">
              <li>Buka <strong>Google Flow</strong> → buat project baru → pilih <strong>{project.aspect === "landscape" ? "16:9 Landscape" : "9:16 Portrait"}</strong>.</li>
              <li>Salin <strong>Blok Konsistensi</strong> di bawah sekali di awal (atau jadikan referensi/ingredients karakter).</li>
              <li>Salin prompt <strong>Scene 1, 2, 3, dst.</strong> — Anda bisa generate beberapa variasi per scene sebanyak yang diinginkan!</li>
              <li>Unduh semua PNG/JPG hasilnya, lalu masuk ke <strong>Langkah 4: Upload Gambar</strong> dan seret semuanya sekaligus ke sini.</li>
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              <CopyButton text={() => batchText} label={`Salin Semua ${flowItems.length} Prompt`} className="btn-primary" />
              <button type="button" onClick={downloadTxt} className="btn-secondary">
                <Download className="h-4 w-4" /> Unduh .txt
              </button>
              <div className="ml-auto flex rounded-xl border border-white/10 bg-studio-950/60 p-1">
                <button type="button" onClick={() => setPromptKind("background")} className={`rounded-lg px-3 py-1 text-[11px] font-semibold ${promptKind === "background" ? "bg-violet-500 text-white" : "text-slate-400"}`}>
                  Full Scene (Latar)
                </button>
                <button type="button" onClick={() => setPromptKind("subject")} className={`rounded-lg px-3 py-1 text-[11px] font-semibold ${promptKind === "subject" ? "bg-violet-500 text-white" : "text-slate-400"}`}>
                  Cutout 2.5D (Karakter)
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-violet-400/25 bg-studio-950/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-violet-300">Blok Konsistensi Global</span>
              <CopyButton text={consistency} label="Salin Blok" className="btn-secondary !px-2.5 !py-1 !text-[11px]" />
            </div>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-300">{consistency}</pre>
          </div>

          {flowItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-500">
              Isi naskah terlebih dahulu di tab <strong>Naskah & Scene</strong> agar prompt per scene otomatis dibuat.
            </div>
          ) : (
            flowItems.map((item) => {
              const sc = scenes[item.sceneIndex];
              const text =
                promptKind === "subject"
                  ? buildSceneFlowPrompt(project, sc, "subject")
                  : item.prompt;
              return (
                <div key={item.sceneId} className="rounded-2xl border border-white/[0.08] bg-studio-950/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display text-sm font-bold text-white">Gambar {String(item.sceneIndex + 1).padStart(2, "0")}</span>
                      <span className="ml-2 badge bg-white/[0.06] text-slate-300">{item.aspectLabel}</span>
                      <span className="ml-1 badge bg-white/[0.06] text-slate-400">{promptKind === "background" ? "Background" : "Cutout PNG"}</span>
                      <div className="mt-1 text-[11px] italic text-slate-400">Narasi: “{item.narration}”</div>
                    </div>
                    <CopyButton text={text} label="Salin Prompt" className="btn-primary !px-3 !py-1.5 !text-xs" />
                  </div>
                  {promptKind === "background" && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[11px] text-violet-300 hover:underline">Edit prompt khusus scene ini (opsional)</summary>
                      <textarea
                        className="input mt-2 min-h-[90px] !text-xs"
                        value={sc.prompt ?? text}
                        onChange={(e) => updateScene(item.sceneIndex, { prompt: e.target.value })}
                      />
                    </details>
                  )}
                  <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-black/30 p-3 font-mono text-[11px] leading-relaxed text-slate-300">{text}</pre>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
