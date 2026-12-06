import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  FileText,
  Image as ImageIcon,
  Mic,
  MonitorPlay,
  Save,
  SlidersHorizontal,
  Type,
} from "lucide-react";
import { syncScenesWithScript } from "@engine/project/timeline";
import { api, StudioProject } from "../api";
import { Spinner, useToast } from "../components/ui";
import { LivePreview } from "../components/studio/LivePreview";
import { StepBasic } from "../components/studio/StepBasic";
import { StepScript } from "../components/studio/StepScript";
import { StepVoice } from "../components/studio/StepVoice";
import { StepImages } from "../components/studio/StepImages";
import { StepStyleAudio } from "../components/studio/StepStyleAudio";
import { StepRender } from "../components/studio/StepRender";

const STEPS = [
  { id: 0, short: "Judul & Format", title: "Judul, Format & Durasi", icon: Type },
  { id: 1, short: "Naskah & Prompt", title: "Naskah & Prompt Flow", icon: FileText },
  { id: 2, short: "Pilih Voice", title: "Pilih Voice Narasi", icon: Mic },
  { id: 3, short: "Upload Gambar", title: "Upload Gambar Flow", icon: ImageIcon },
  { id: 4, short: "Caption & SFX", title: "Caption, SFX & Musik", icon: SlidersHorizontal },
  { id: 5, short: "Buat Video", title: "Preview & Buat Video 3D", icon: Clapperboard },
];

function goStep(id: string, step: number) {
  window.location.hash = `#/studio/${encodeURIComponent(id)}/${step}`;
}

export const ProjectStudio: React.FC<{
  id: string;
  step: number;
  onChanged?: () => void;
}> = ({ id, step, onChanged }) => {
  const { notify } = useToast();
  const [project, setProjectState] = useState<StudioProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [seekScene, setSeekScene] = useState<number | null>(null);
  const [mobilePreview, setMobilePreview] = useState(false);

  const draftRef = useRef<StudioProject | null>(null);
  const editVersion = useRef(0);
  const savedVersion = useRef(0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingPromise = useRef<Promise<StudioProject> | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.getProject(id)
      .then((p) => {
        if (!alive) return;
        setProjectState(p);
        draftRef.current = p;
        setSaveState("saved");
      })
      .catch((e) => {
        notify(e.message, "error");
        window.location.hash = "#/dashboard";
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const doSave = useCallback(async (): Promise<StudioProject> => {
    if (savingPromise.current) {
      await savingPromise.current.catch(() => {});
    }
    const current = draftRef.current;
    if (!current) throw new Error("Project belum dimuat");
    if (savedVersion.current === editVersion.current) return current;
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }

    const versionAtStart = editVersion.current;
    setSaveState("saving");
    const promise = api.updateProject(id, current);
    savingPromise.current = promise;
    try {
      const saved = await promise;
      savedVersion.current = Math.max(savedVersion.current, versionAtStart);
      const latest = draftRef.current;
      if (latest && editVersion.current !== versionAtStart) {
        // Pengguna mengetik lagi selama request berjalan: gabungkan computed saja
        const merged = { ...latest, computed: saved.computed, updatedAt: saved.updatedAt, status: saved.status };
        draftRef.current = merged;
        setProjectState(merged);
        setSaveState("dirty");
        saveTimer.current = setTimeout(() => doSave().catch(() => {}), 900);
        return merged;
      }
      draftRef.current = saved;
      setProjectState(saved);
      setSaveState("saved");
      onChanged?.();
      return saved;
    } catch (e: any) {
      setSaveState("error");
      notify("Gagal menyimpan otomatis: " + e.message, "error");
      throw e;
    } finally {
      if (savingPromise.current === promise) savingPromise.current = null;
    }
  }, [id, notify, onChanged]);

  const onPatch = useCallback(
    (patch: Partial<StudioProject>) => {
      const cur = draftRef.current;
      if (!cur) return;
      let next: StudioProject = { ...cur, ...patch };
      if (typeof patch.script === "string" && !patch.scenes) {
        next.scenes = syncScenesWithScript(patch.script, cur.scenes, next);
      }
      editVersion.current += 1;
      draftRef.current = next;
      setProjectState(next);
      setSaveState("dirty");
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        doSave().catch(() => {});
      }, 800);
    },
    [doSave],
  );

  const setProject = useCallback((p: StudioProject) => {
    // Dipanggil setelah aksi server eksplisit (upload gambar, generate TTS, mix, render selesai)
    editVersion.current += 1;
    savedVersion.current = editVersion.current;
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    draftRef.current = p;
    setProjectState(p);
    setSaveState("saved");
  }, []);

  const onSeekScene = useCallback((idx: number) => {
    setSeekScene(idx);
    if (window.innerWidth < 1280) setMobilePreview(true);
  }, []);

  // Simpan saat berpindah langkah
  useEffect(() => {
    if (draftRef.current && savedVersion.current !== editVersion.current) {
      doSave().catch(() => {});
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const stepProps = useMemo(() => {
    if (!project) return null;
    return { project, onPatch, flushSave: doSave, setProject, onSeekScene };
  }, [project, onPatch, doSave, setProject, onSeekScene]);

  if (loading || !project || !stepProps) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner label="Memuat Studio Project..." className="text-sm text-slate-300" />
      </div>
    );
  }

  const isStepDone = (idx: number) => {
    switch (idx) {
      case 0:
        return project.title.trim().length > 0;
      case 1:
        return project.script.trim().length > 0;
      case 2:
        return Boolean(project.voice.audioUrl);
      case 3:
        return project.images.length > 0;
      case 4:
        return project.captions.enabled || project.audio.sfxEnabled || project.audio.musicEnabled;
      case 5:
        return Boolean(project.lastRender?.finalUrl);
      default:
        return false;
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Studio top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <a href="#/projects" className="btn-secondary !rounded-xl !px-2.5 !py-2" title="Kembali ke daftar project">
            <ArrowLeft className="h-4 w-4" />
          </a>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span>Studio Project</span>
              <span>•</span>
              <span className="font-mono">{project.id}</span>
            </div>
            <h1 className="truncate font-display text-xl font-extrabold text-white sm:text-2xl">{project.title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`badge ${
              saveState === "saved"
                ? "bg-emerald-500/10 text-emerald-300"
                : saveState === "error"
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-white/[0.06] text-slate-300"
            }`}
          >
            {saveState === "saving" ? (
              <><Spinner /> Menyimpan...</>
            ) : saveState === "dirty" ? (
              "Perubahan belum disimpan..."
            ) : saveState === "error" ? (
              "Gagal menyimpan"
            ) : (
              <><Check className="h-3 w-3" /> Tersimpan otomatis</>
            )}
          </span>
          <button className="btn-secondary !py-1.5 !text-xs" onClick={() => doSave().then(() => notify("Project tersimpan.", "success")).catch(() => {})}>
            <Save className="h-3.5 w-3.5" /> Simpan
          </button>
          <button className="btn-secondary !py-1.5 !text-xs xl:hidden" onClick={() => setMobilePreview((v) => !v)}>
            <MonitorPlay className="h-3.5 w-3.5" /> Preview {mobilePreview ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* Stepper */}
      <div className="card overflow-x-auto p-2">
        <div className="flex min-w-[720px] items-center">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const active = step === i;
            const done = isStepDone(i);
            return (
              <React.Fragment key={s.id}>
                {i > 0 && <div className={`h-px flex-1 ${step >= i ? "bg-violet-400/50" : "bg-white/10"}`} />}
                <a
                  href={`#/studio/${encodeURIComponent(id)}/${i}`}
                  className={`relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 transition ${
                    active ? "bg-gradient-to-r from-violet-500/25 to-amber-400/10 text-white ring-1 ring-violet-400/30" : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold ${
                      active ? "bg-amber-400 text-studio-950" : done ? "bg-emerald-500/20 text-emerald-300" : "bg-white/[0.06] text-slate-400"
                    }`}
                  >
                    {!active && done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                  </span>
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-wider opacity-70">Langkah {i + 1}</div>
                    <div className="text-xs font-bold">{s.short}</div>
                  </div>
                </a>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Mobile collapsible preview */}
      {mobilePreview && (
        <div className="xl:hidden">
          <LivePreview project={project} seekScene={seekScene} onSeekHandled={() => setSeekScene(null)} />
        </div>
      )}

      {/* Content + Preview */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="card p-5 sm:p-7">
          {step === 0 && <StepBasic {...stepProps} />}
          {step === 1 && <StepScript {...stepProps} />}
          {step === 2 && <StepVoice {...stepProps} />}
          {step === 3 && <StepImages {...stepProps} />}
          {step === 4 && <StepStyleAudio {...stepProps} />}
          {step === 5 && <StepRender {...stepProps} />}

          {/* Bottom navigation */}
          <div className="mt-8 flex items-center justify-between border-t border-white/[0.07] pt-5">
            {step > 0 ? (
              <a href={`#/studio/${encodeURIComponent(id)}/${step - 1}`} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" /> {STEPS[step - 1].short}
              </a>
            ) : (
              <a href="#/dashboard" className="btn-secondary">
                <ArrowLeft className="h-4 w-4" /> Dashboard
              </a>
            )}

            {step < 5 ? (
              <a href={`#/studio/${encodeURIComponent(id)}/${step + 1}`} className="btn-primary">
                Lanjut: {STEPS[step + 1].short} <ArrowRight className="h-4 w-4" />
              </a>
            ) : (
              <a href="#/projects" className="btn-secondary">
                Selesai & Kembali ke Project <Check className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>

        <div className="hidden xl:block">
          <LivePreview project={project} seekScene={seekScene} onSeekHandled={() => setSeekScene(null)} />
        </div>
      </div>
    </div>
  );
};
