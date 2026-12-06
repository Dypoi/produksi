import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileAudio,
  Mic,
  Play,
  Square,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import type { TtsProvider } from "@engine/project/types";
import { api, assetUrl, formatDuration, VoiceCatalog } from "../../api";
import { Spinner, useToast } from "../ui";
import type { StepProps } from "./types";

const PROVIDERS: { id: TtsProvider; label: string; note: string; needsKey?: "elevenlabs" | "openai" | "google" }[] = [
  { id: "edge", label: "Edge Neural (Gratis)", note: "Tanpa API key • Timing kata presisi" },
  { id: "upload", label: "Upload Rekaman", note: "MP3 / WAV narasi sendiri" },
  { id: "elevenlabs", label: "ElevenLabs", note: "Ultra realistis • Butuh API key", needsKey: "elevenlabs" },
  { id: "openai", label: "OpenAI TTS", note: "gpt-4o-mini-tts • Butuh API key", needsKey: "openai" },
  { id: "google", label: "Google Cloud TTS", note: "Wavenet / Chirp3 HD • Butuh API key", needsKey: "google" },
  { id: "local", label: "Offline Sistem", note: "Windows SAPI / espeak-ng" },
];

export const StepVoice: React.FC<StepProps> = ({ project, onPatch, flushSave, setProject }) => {
  const { notify } = useToast();
  const [catalog, setCatalog] = useState<VoiceCatalog | null>(null);
  const [langFilter, setLangFilter] = useState("id");
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.listVoices().then(setCatalog).catch((e) => notify(e.message, "error"));
    return () => {
      audioPreviewRef.current?.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const provider = project.voice.provider;
  const providerMeta = PROVIDERS.find((p) => p.id === provider);
  const missingKey = Boolean(providerMeta?.needsKey && catalog && !catalog.keys[providerMeta.needsKey]);

  const voices = useMemo(() => {
    if (!catalog) return [];
    return catalog.voices.filter((v) => {
      if (v.provider !== provider) return false;
      if (provider === "edge") {
        if (langFilter === "id") return v.lang === "id-ID";
        if (langFilter === "local-lang") return v.lang === "jv-ID" || v.lang === "su-ID";
        if (langFilter === "en") return v.lang.startsWith("en-");
      }
      return true;
    });
  }, [catalog, provider, langFilter]);

  const selectProvider = (p: TtsProvider) => {
    if (!catalog) {
      onPatch({ voice: { ...project.voice, provider: p } });
      return;
    }
    const first = catalog.voices.find((v) => v.provider === p && (p !== "edge" || v.lang === "id-ID"))
      || catalog.voices.find((v) => v.provider === p);
    onPatch({
      voice: {
        ...project.voice,
        provider: p,
        voiceId: p === "upload" ? project.voice.voiceId : first?.id || project.voice.voiceId,
        language: first?.lang || "id-ID",
      },
    });
  };

  const stopPreview = () => {
    audioPreviewRef.current?.pause();
    audioPreviewRef.current = null;
    setPlayingId(null);
  };

  const preview = async (voiceId: string) => {
    if (playingId === voiceId) {
      stopPreview();
      return;
    }
    stopPreview();
    setPreviewingId(voiceId);
    try {
      const r = await api.previewVoice({
        provider,
        voiceId,
        rate: project.voice.rate,
        pitch: project.voice.pitch,
      });
      const a = new Audio(r.url);
      audioPreviewRef.current = a;
      a.onended = () => setPlayingId(null);
      a.onerror = () => setPlayingId(null);
      setPlayingId(voiceId);
      await a.play();
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setPreviewingId(null);
    }
  };

  const generate = async () => {
    if (!project.script.trim()) {
      notify("Isi naskah terlebih dahulu di Langkah 2 sebelum membuat narasi.", "error");
      return;
    }
    stopPreview();
    setGenerating(true);
    try {
      await flushSave();
      const r = await api.generateNarration(project.id);
      setProject(r.project);
      notify(
        `Narasi berhasil dibuat (${formatDuration(r.result.durationSec)}, ${r.result.wordCount} kata ${r.result.exactTimings ? "sinkron presisi" : "terestimasi"}). Audio mix akan diperbarui otomatis.`,
        "success",
      );
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleUpload = async (file?: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      await flushSave();
      const r = await api.uploadNarration(project.id, file);
      setProject(r.project);
      notify(`Rekaman "${file.name}" terpasang (${formatDuration(r.result.durationSec)}). Timing caption disebar sesuai naskah.`, "success");
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const rateNum = parseInt(project.voice.rate || "0", 10) || 0;
  const pitchNum = parseInt(project.voice.pitch || "0", 10) || 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-white">Pilih Voice Narasi</h2>
        <p className="mt-1 text-sm text-slate-400">
          Suara narasi otomatis dianalisis per kata untuk menyinkronkan <strong>caption</strong>, <strong>pergantian scene</strong>, dan <strong>SFX</strong>.
        </p>
      </div>

      {/* Provider tabs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PROVIDERS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => selectProvider(p.id)}
            className={`rounded-xl border p-3 text-left transition ${
              provider === p.id ? "border-amber-400/60 bg-amber-400/10" : "border-white/10 bg-studio-950/50 hover:border-white/20"
            }`}
          >
            <div className="text-xs font-bold text-white">{p.label}</div>
            <div className="mt-0.5 text-[10px] text-slate-400">{p.note}</div>
          </button>
        ))}
      </div>

      {missingKey && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div>
            API key {providerMeta?.label} belum diisi. Tambahkan di{" "}
            <a href="#/settings" className="font-bold underline">Pengaturan & API</a>, atau gunakan <strong>Edge Neural (Gratis)</strong>.
          </div>
        </div>
      )}

      {provider === "upload" ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleUpload(e.dataTransfer.files?.[0]);
          }}
          className="rounded-2xl border-2 border-dashed border-violet-400/30 bg-violet-500/[0.04] p-8 text-center"
        >
          <FileAudio className="mx-auto h-10 w-10 text-violet-300" />
          <h3 className="mt-3 font-display font-bold text-white">Upload File Narasi Anda</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            Mendukung MP3, WAV, M4A, OGG. Pastikan rekaman membaca naskah yang sama agar caption sinkron dengan ucapan.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
          <button type="button" className="btn-primary mt-4" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            {uploading ? <Spinner label="Memproses audio..." /> : (<><Upload className="h-4 w-4" /> Pilih File Audio</>)}
          </button>
        </div>
      ) : (
        <>
          {provider === "edge" && (
            <div className="flex flex-wrap gap-2">
              {[
                { id: "id", label: "🇮🇩 Bahasa Indonesia" },
                { id: "local-lang", label: "Jawa & Sunda" },
                { id: "en", label: "🇺🇸 English (US)" },
                { id: "all", label: "Semua Suara Edge" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLangFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    langFilter === f.id ? "bg-violet-500 text-white" : "bg-white/[0.05] text-slate-400 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2">
            {voices.map((v) => {
              const selected = project.voice.voiceId === v.id;
              return (
                <div
                  key={v.id}
                  onClick={() => onPatch({ voice: { ...project.voice, voiceId: v.id, language: v.lang } })}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                    selected ? "border-amber-400/60 bg-amber-400/10" : "border-white/[0.08] bg-studio-950/50 hover:border-white/20"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${v.gender === "female" ? "bg-fuchsia-500/15 text-fuchsia-300" : "bg-sky-500/15 text-sky-300"}`}>
                      <Mic className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">{v.name}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-500">{v.lang} • {v.id}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      preview(v.id);
                    }}
                    disabled={previewingId === v.id}
                    className="btn-secondary shrink-0 !rounded-full !px-3 !py-1.5 !text-[11px]"
                  >
                    {previewingId === v.id ? (
                      <Spinner />
                    ) : playingId === v.id ? (
                      <><Square className="h-3 w-3" /> Stop</>
                    ) : (
                      <><Play className="h-3 w-3" /> Coba</>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {(provider === "edge" || provider === "local") && (
            <div className="grid gap-4 rounded-2xl border border-white/[0.07] bg-studio-950/50 p-4 sm:grid-cols-2">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-300">Kecepatan Bicara</span>
                  <span className="font-mono text-amber-300">{rateNum > 0 ? `+${rateNum}%` : `${rateNum}%`}</span>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={35}
                  step={5}
                  value={rateNum}
                  onChange={(e) => onPatch({ voice: { ...project.voice, rate: `${e.target.value}%` } })}
                  className="mt-2 w-full accent-amber-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-300">Nada Suara (Pitch)</span>
                  <span className="font-mono text-amber-300">{pitchNum > 0 ? `+${pitchNum}Hz` : `${pitchNum}Hz`}</span>
                </div>
                <input
                  type="range"
                  min={-20}
                  max={20}
                  step={2}
                  value={pitchNum}
                  onChange={(e) => onPatch({ voice: { ...project.voice, pitch: `${e.target.value}Hz` } })}
                  className="mt-2 w-full accent-amber-400"
                />
              </div>
            </div>
          )}

          <button type="button" onClick={generate} className="btn-violet w-full !py-3.5" disabled={generating || !project.script.trim()}>
            {generating ? (
              <Spinner label="Menyintesis narasi & menyinkronkan kata..." />
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                {project.voice.audioUrl ? "Buat Ulang Narasi dengan Pengaturan Ini" : "Buat Narasi & Timing Kata Otomatis"}
              </>
            )}
          </button>
        </>
      )}

      {/* Current narration */}
      {project.voice.audioUrl ? (
        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> Narasi Aktif
            </div>
            <div className="flex gap-1.5 text-[11px]">
              <span className="badge bg-emerald-500/15 text-emerald-200">{formatDuration(project.voice.durationSec)}</span>
              <span className="badge bg-white/[0.06] text-slate-300">{project.words.length} kata</span>
              <span className="badge bg-white/[0.06] text-slate-300">{project.voice.engineLabel}</span>
            </div>
          </div>
          <audio controls preload="metadata" src={assetUrl(project.voice.audioUrl)} className="mt-3 h-10 w-full" />
          {project.computed.voiceStale && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-[11px] text-amber-100">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Naskah atau pengaturan suara berubah setelah narasi ini dibuat. Generate ulang narasi agar timing caption & scene akurat (atau biarkan jika Anda memakai rekaman upload manual).
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-studio-950/40 p-3.5 text-xs text-slate-400">
          <Volume2 className="h-4 w-4 text-slate-500" />
          Belum ada narasi. Anda tetap bisa membuat video tanpa suara (musik + SFX + caption), atau buat narasi di atas untuk hasil terbaik.
        </div>
      )}
    </div>
  );
};
