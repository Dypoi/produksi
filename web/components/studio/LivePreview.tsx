import React, { useMemo, useRef, useState } from "react";
import { Player, PlayerRef } from "@remotion/player";
import { Film, MonitorPlay, Smartphone, TriangleAlert } from "lucide-react";
import { ProjectVideo } from "@engine/project/ProjectVideo";
import { buildTimeline } from "@engine/project/timeline";
import type { Project } from "@engine/project/types";
import { formatDuration } from "../../api";

class PreviewBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean; message?: string }
> {
  state = { hasError: false, message: "" };
  static getDerivedStateFromError(err: any) {
    return { hasError: true, message: err?.message || "WebGL error" };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const LivePreview: React.FC<{
  project: Project;
  seekScene?: number | null;
  onSeekHandled?: () => void;
}> = ({ project, seekScene, onSeekHandled }) => {
  const playerRef = useRef<PlayerRef>(null);
  const [tick, setTick] = useState({ frame: 0, playing: false });
  const tl = useMemo(() => buildTimeline(project), [project]);
  const portrait = project.aspect !== "landscape";

  React.useEffect(() => {
    if (seekScene === null || seekScene === undefined) return;
    const bound = tl.sceneBounds[seekScene];
    if (bound && playerRef.current) {
      playerRef.current.seekTo(Math.max(0, bound.a));
    }
    onSeekHandled?.();
  }, [seekScene, tl, onSeekHandled]);

  React.useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const onFrame = (e: any) => setTick((prev) => ({ ...prev, frame: e.detail.frame }));
    const onPlay = () => setTick((prev) => ({ ...prev, playing: true }));
    const onPause = () => setTick((prev) => ({ ...prev, playing: false }));
    p.addEventListener("frameupdate", onFrame);
    p.addEventListener("play", onPlay);
    p.addEventListener("pause", onPause);
    return () => {
      p.removeEventListener("frameupdate", onFrame);
      p.removeEventListener("play", onPlay);
      p.removeEventListener("pause", onPause);
    };
  }, []);

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p) return;
    if (p.isPlaying()) p.pause();
    else p.play();
  };

  const fallback = (
    <div className="flex h-full flex-col items-center justify-center bg-studio-950 p-6 text-center">
      <TriangleAlert className="h-8 w-8 text-amber-400" />
      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        Live preview WebGL tidak dapat dibuka di browser ini. Hasil render MP4 di server tetap berjalan normal — lanjut ke langkah <strong>Buat Video</strong>.
      </p>
    </div>
  );

  return (
    <div className="card sticky top-6 overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <MonitorPlay className="h-4 w-4 text-violet-300" />
          Live Preview 3D
        </div>
        <span className="badge bg-white/[0.06] font-mono text-slate-300">
          {portrait ? "9:16" : "16:9"} • {formatDuration(tl.totalSec)}
        </span>
      </div>

      <div className="bg-black/40 p-3">
        <div
          className="mx-auto overflow-hidden rounded-xl border border-white/10 bg-studio-950 shadow-2xl"
          style={{
            aspectRatio: portrait ? "9 / 16" : "16 / 9",
            maxHeight: portrait ? "56vh" : "38vh",
            width: "100%",
          }}
        >
          <PreviewBoundary fallback={fallback}>
            <Player
              ref={playerRef}
              key={`${project.id}-${project.aspect}`}
              component={ProjectVideo as any}
              inputProps={{ project, withCaptions: true }}
              durationInFrames={Math.max(1, tl.totalFrames)}
              fps={tl.fps}
              compositionWidth={tl.width}
              compositionHeight={tl.height}
              style={{ width: "100%", height: "100%" }}
              controls={false}
              loop
              clickToPlay={false}
              doubleClickToFullscreen
              spaceKeyToPlayOrPause={false}
              acknowledgeRemotionLicense
            />
          </PreviewBoundary>
        </div>

        {/* Transport controls */}
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            className="btn-violet !rounded-full !px-4 !py-1.5 !text-xs"
          >
            {tick.playing ? "❚❚ Jeda" : "▶ Putar"}
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(1, tl.totalFrames - 1)}
            value={Math.min(tick.frame, tl.totalFrames - 1)}
            onChange={(e) => playerRef.current?.seekTo(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer accent-amber-400"
          />
          <span className="w-20 text-right font-mono text-[11px] text-slate-400">
            {formatDuration(tick.frame / tl.fps)} / {formatDuration(tl.totalSec)}
          </span>
        </div>

        {/* Scene chips */}
        {tl.sceneBounds.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-3">
            {tl.sceneBounds.map((b, i) => {
              const active = tick.frame >= b.a && tick.frame < b.b;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => playerRef.current?.seekTo(b.a)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                    active
                      ? "bg-amber-400 text-studio-950"
                      : "bg-white/[0.05] text-slate-400 hover:bg-white/10 hover:text-white"
                  }`}
                  title={`${formatDuration(b.startSec)} – ${formatDuration(b.endSec)}`}
                >
                  Scene {i + 1}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 divide-x divide-white/[0.06] border-t border-white/[0.06] bg-studio-950/40 py-2.5 text-center">
        <div>
          <div className="font-display text-sm font-bold text-white">{tl.subShots.length}</div>
          <div className="text-[10px] text-slate-500">Sub-shot Kamera</div>
        </div>
        <div>
          <div className="font-display text-sm font-bold text-white">{tl.captionChunks.length}</div>
          <div className="text-[10px] text-slate-500">Potongan Caption</div>
        </div>
        <div>
          <div className="font-display text-sm font-bold text-white">{tl.sfxEvents.length}</div>
          <div className="text-[10px] text-slate-500">Event SFX</div>
        </div>
      </div>

      {!project.images.length && (
        <div className="flex items-center gap-2 border-t border-white/[0.06] px-4 py-2.5 text-[11px] text-amber-200/80">
          <Film className="h-3.5 w-3.5 shrink-0" />
          Upload gambar Google Flow di langkah 4 untuk melihat panggung 3D terisi.
        </div>
      )}
      {portrait && <Smartphone className="hidden" />}
    </div>
  );
};
