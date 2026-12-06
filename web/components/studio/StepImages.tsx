import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Info,
  Layers,
  Settings2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { assignImagesToScenes, syncScenesWithScript } from "@engine/project/timeline";
import type { ImageRole, UploadedImage } from "@engine/project/types";
import { api, assetUrl } from "../../api";
import { ConfirmDialog, Spinner, useToast } from "../ui";
import type { StepProps } from "./types";

export const StepImages: React.FC<StepProps> = ({ project, onPatch, flushSave, setProject, onSeekScene }) => {
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [filterScene, setFilterScene] = useState<string>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const scenes = useMemo(
    () => assignImagesToScenes(syncScenesWithScript(project.script, project.scenes, project), project.images),
    [project.script, project.scenes, project.images],
  );

  const imageSceneMap = useMemo(() => {
    const m = new Map<string, number>();
    scenes.forEach((s, idx) => s.imageIds.forEach((id) => m.set(id, idx)));
    return m;
  }, [scenes]);

  const sortedImages = useMemo(() => [...project.images].sort((a, b) => a.order - b.order), [project.images]);
  const visibleImages = useMemo(() => {
    if (filterScene === "all") return sortedImages;
    const idx = Number(filterScene);
    return sortedImages.filter((im) => imageSceneMap.get(im.id) === idx);
  }, [sortedImages, filterScene, imageSceneMap]);

  const doUpload = async (files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    const arr = Array.from(files).filter((f) => /^image\//.test(f.type));
    if (!arr.length) {
      notify("Pilih file gambar PNG / JPG / WebP.", "error");
      return;
    }
    setUploadPct(0);
    try {
      await flushSave();
      const r = await api.uploadImages(project.id, arr, setUploadPct);
      setProject(r.project);
      if (r.rejected.length) {
        notify(`${r.added.length} gambar ditambahkan, ${r.rejected.length} dilewati: ${r.rejected[0].reason}`, "info");
      } else {
        const cutouts = r.added.filter((a) => a.hasAlpha).length;
        notify(
          `${r.added.length} gambar berhasil diupload!${cutouts ? ` (${cutouts} PNG transparan terdeteksi sebagai layer 2.5D)` : ""}`,
          "success",
        );
      }
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setUploadPct(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const patchImage = (id: string, patch: Partial<UploadedImage>) => {
    const next = project.images.map((im) => (im.id === id ? { ...im, ...patch } : im));
    onPatch({ images: next });
  };

  const moveImage = (id: string, dir: -1 | 1) => {
    const idx = sortedImages.findIndex((im) => im.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sortedImages.length) return;
    const copy = [...sortedImages];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    onPatch({ images: copy.map((im, i) => ({ ...im, order: i })) });
  };

  const setAllRoles = (role: ImageRole) => {
    onPatch({ images: project.images.map((im) => ({ ...im, role })) });
    notify("Peran layer semua gambar diperbarui.", "success");
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const r = await api.deleteImage(project.id, deleteId);
      setProject(r.project);
      notify("Gambar dihapus dari project.", "success");
      setDeleteId(null);
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const alphaCount = project.images.filter((im) => im.hasAlpha).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Upload Gambar Google Flow</h2>
          <p className="mt-1 text-sm text-slate-400">
            Upload sebanyak yang Anda mau dalam 1 project. Sistem membagi gambar ke scene secara otomatis & merakit parallax 3D.
          </p>
        </div>
        <div className="flex gap-2 text-[11px]">
          <span className="badge bg-white/[0.06] text-slate-200">{project.images.length} gambar</span>
          <span className="badge bg-emerald-500/15 text-emerald-300">{alphaCount} PNG transparan</span>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          doUpload(e.dataTransfer.files);
        }}
        onClick={() => uploadPct === null && fileRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
          dragging ? "border-amber-400 bg-amber-400/10" : "border-violet-400/30 bg-violet-500/[0.04] hover:border-violet-400/60 hover:bg-violet-500/[0.08]"
        }`}
      >
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => doUpload(e.target.files)}
        />
        {uploadPct !== null ? (
          <div className="mx-auto max-w-sm py-2">
            <Spinner label="Mengupload & menganalisis alpha channel gambar..." className="text-sm font-semibold text-violet-200" />
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-studio-950">
              <div className="h-full bg-gradient-to-r from-violet-500 to-amber-400 transition-all" style={{ width: `${uploadPct}%` }} />
            </div>
            <div className="mt-1.5 font-mono text-xs text-slate-400">{uploadPct}%</div>
          </div>
        ) : (
          <>
            <UploadCloud className="mx-auto h-11 w-11 text-violet-300" />
            <div className="mt-3 font-display text-base font-bold text-white">
              Seret & lepas semua gambar Google Flow ke sini
            </div>
            <div className="mt-1 text-xs text-slate-400">
              atau <span className="font-semibold text-amber-300 underline">klik untuk memilih banyak file</span> • PNG, JPG, WebP (bisa puluhan sekaligus)
            </div>
          </>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-sky-400/20 bg-sky-500/[0.06] p-3.5 text-[11px] leading-relaxed text-sky-100/90">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
        <div>
          <strong>Otomatis 2D-in-3D:</strong> Gambar <strong>full-frame</strong> ditempatkan sebagai latar panggung 3D (otomatis <em>frustum-cover</em> tanpa terpotong pinggir). Gambar <strong>PNG transparan</strong> (karakter/properti tanpa background) otomatis berdiri sebagai <strong>billboard 2.5D</strong> di lantai 3D lengkap dengan bayangan kontak & pencahayaan scene.
        </div>
      </div>

      {project.images.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-studio-950/50 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">Filter:</span>
              <select className="input !w-auto !py-1.5 !text-xs" value={filterScene} onChange={(e) => setFilterScene(e.target.value)}>
                <option value="all">Semua Gambar ({project.images.length})</option>
                {scenes.map((s, i) => (
                  <option key={s.id} value={i}>Scene {i + 1} ({s.imageIds.length} gambar)</option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] text-slate-500">Atur semua layer:</span>
              <button type="button" onClick={() => setAllRoles("auto")} className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10">Auto</button>
              <button type="button" onClick={() => setAllRoles("background")} className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10">Background</button>
              <button type="button" onClick={() => setAllRoles("subject")} className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10">Subjek 2.5D</button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visibleImages.map((im) => {
              const globalIdx = sortedImages.findIndex((x) => x.id === im.id);
              const sceneIdx = imageSceneMap.get(im.id);
              const expanded = expandedId === im.id;
              const roleLabel =
                im.role === "auto" ? `Auto (${im.hasAlpha ? "Subjek 2.5D" : "Background"})` : im.role === "background" ? "Background (Latar)" : im.role === "subject" ? "Subjek / Karakter 2.5D" : "Foreground (Parallax Depan)";
              return (
                <div key={im.id} className="overflow-hidden rounded-2xl border border-white/[0.08] bg-studio-950/60">
                  <div className="checkerboard relative flex h-44 items-center justify-center overflow-hidden">
                    <img src={assetUrl(im.url)} alt={im.originalName} className="max-h-full max-w-full object-contain" />
                    <div className="absolute left-2 top-2 flex gap-1">
                      {im.hasAlpha ? (
                        <span className="badge bg-emerald-500/85 text-studio-950">PNG 2.5D</span>
                      ) : (
                        <span className="badge bg-sky-500/85 text-studio-950">Full Frame</span>
                      )}
                    </div>
                    <div className="absolute right-2 top-2 flex gap-1">
                      <button
                        type="button"
                        disabled={globalIdx <= 0}
                        onClick={() => moveImage(im.id, -1)}
                        className="rounded-md bg-black/60 p-1 text-white hover:bg-black/80 disabled:opacity-30"
                        title="Geser urutan ke atas"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={globalIdx >= sortedImages.length - 1}
                        onClick={() => moveImage(im.id, 1)}
                        className="rounded-md bg-black/60 p-1 text-white hover:bg-black/80 disabled:opacity-30"
                        title="Geser urutan ke bawah"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteId(im.id)}
                      className="absolute bottom-2 right-2 rounded-lg bg-black/70 p-1.5 text-rose-300 hover:bg-rose-600 hover:text-white"
                      title="Hapus gambar"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2.5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-200" title={im.originalName}>{im.originalName}</span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">{im.width}×{im.height}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase text-slate-500">Layer</div>
                        <select className="input !px-2 !py-1.5 !text-[11px]" value={im.role} onChange={(e) => patchImage(im.id, { role: e.target.value as ImageRole })}>
                          <option value="auto">{roleLabel}</option>
                          {im.role !== "auto" && <option value="auto">Auto</option>}
                          <option value="background">Background</option>
                          <option value="subject">Subjek 2.5D</option>
                          <option value="foreground">Foreground</option>
                        </select>
                      </div>
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase text-slate-500">Penempatan Scene</div>
                        <select
                          className="input !px-2 !py-1.5 !text-[11px]"
                          value={im.sceneIndex === null ? "auto" : String(im.sceneIndex)}
                          onChange={(e) => {
                            const v = e.target.value;
                            const scIdx = v === "auto" ? null : Number(v);
                            patchImage(im.id, { sceneIndex: scIdx });
                            // Bersihkan pin lama di scenes agar sceneIndex manual dipatuhi
                            const cleanedScenes = project.scenes.map((s) => ({
                              ...s,
                              imageIds: (s.imageIds || []).filter((id) => id !== im.id),
                            }));
                            onPatch({
                              images: project.images.map((x) => (x.id === im.id ? { ...x, sceneIndex: scIdx } : x)),
                              scenes: cleanedScenes,
                            });
                            if (scIdx !== null) onSeekScene(scIdx);
                          }}
                        >
                          <option value="auto">Otomatis {sceneIdx !== undefined ? `(→ Scene ${sceneIdx + 1})` : ""}</option>
                          {scenes.map((_, i) => (
                            <option key={i} value={i}>Scene {i + 1}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400">
                        <span>Skala</span>
                        <span className="font-mono text-amber-300">{(im.scale ?? 1).toFixed(2)}×</span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        value={im.scale ?? 1}
                        onChange={(e) => patchImage(im.id, { scale: Number(e.target.value) })}
                        className="mt-1 w-full accent-amber-400"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : im.id)}
                      className="flex w-full items-center justify-center gap-1 rounded-lg bg-white/[0.03] py-1 text-[10px] font-semibold text-slate-400 hover:bg-white/[0.07] hover:text-white"
                    >
                      <Settings2 className="h-3 w-3" /> {expanded ? "Tutup Posisi" : "Atur Posisi X / Y"}
                    </button>

                    {expanded && (
                      <div className="grid grid-cols-2 gap-3 rounded-xl bg-black/25 p-2.5 animate-fade-up">
                        <div>
                          <div className="flex justify-between text-[10px] text-slate-400"><span>Geser X</span><span className="font-mono">{(im.offsetX ?? 0).toFixed(2)}</span></div>
                          <input type="range" min={-1} max={1} step={0.05} value={im.offsetX ?? 0} onChange={(e) => patchImage(im.id, { offsetX: Number(e.target.value) })} className="w-full accent-violet-400" />
                        </div>
                        <div>
                          <div className="flex justify-between text-[10px] text-slate-400"><span>Geser Y</span><span className="font-mono">{(im.offsetY ?? 0).toFixed(2)}</span></div>
                          <input type="range" min={-1} max={1} step={0.05} value={im.offsetY ?? 0} onChange={(e) => patchImage(im.id, { offsetY: Number(e.target.value) })} className="w-full accent-violet-400" />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {visibleImages.length === 0 && (
            <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-500">
              <Layers className="mx-auto mb-2 h-6 w-6 text-slate-600" />
              Belum ada gambar yang terpetakan ke scene ini.
            </div>
          )}
        </>
      )}

      {project.images.length === 0 && uploadPct === null && (
        <div className="rounded-xl border border-white/[0.06] bg-studio-950/40 p-5 text-center text-xs text-slate-500">
          <ImageIcon className="mx-auto mb-2 h-6 w-6 text-slate-600" />
          Belum ada gambar. Butuh prompt? Buka <strong>Langkah 2 → tab Prompt Google Flow</strong>, salin semua prompt, generate di Flow, lalu upload hasilnya di sini.
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Hapus Gambar?"
        description="File gambar ini akan dihapus dari project."
        confirmLabel={deleting ? "Menghapus..." : "Hapus Gambar"}
        danger
        onCancel={() => setDeleteId(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
};
