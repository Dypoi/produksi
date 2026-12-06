import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { CaptionChunk, CaptionConfig } from "./types";

export const ProjectCaptions: React.FC<{
  chunks: CaptionChunk[];
  config: CaptionConfig;
  fps?: number;
  bg?: string;
}> = ({ chunks, config, fps: fpsProp, bg }) => {
  const frame = useCurrentFrame();
  const { fps: videoFps, width, height } = useVideoConfig();
  const fps = fpsProp || videoFps || 30;
  const time = frame / fps;

  if (!config.enabled && !bg) return null;

  const active = chunks.find((c) => time >= c.start && time < c.end + 0.04);
  const scale = Math.min(width, height) / 1080;
  const fontSize = Math.round((config.fontSize || 68) * scale);
  const strokePx = Math.max(3, Math.round(fontSize * 0.1));

  const portrait = height >= width;
  const justifyContent =
    config.position === "top"
      ? "flex-start"
      : config.position === "lower-middle"
        ? "center"
        : "flex-end";
  const padBottom =
    config.position === "bottom"
      ? Math.round(height * (portrait ? 0.21 : 0.09))
      : config.position === "lower-middle"
        ? Math.round(height * 0.08)
        : 0;
  const padTop =
    config.position === "top" ? Math.round(height * (portrait ? 0.14 : 0.08)) : 0;

  const elapsed = active ? Math.max(0, time - active.start) : 0;
  const popProgress = Math.min(1, elapsed / 0.08);
  const popScale = 1 + 0.12 * Math.pow(1 - popProgress, 2);

  const textColor = config.textColor || "#ffffff";
  const highlight = config.highlightColor || "#ffd43b";
  const fmt = (s: string) => (config.uppercase ? s.toUpperCase() : s);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bg || "transparent",
        justifyContent,
        alignItems: "center",
        paddingBottom: padBottom,
        paddingTop: padTop,
        paddingLeft: Math.round(width * 0.06),
        paddingRight: Math.round(width * 0.06),
        pointerEvents: "none",
        zIndex: 999,
      }}
    >
      {active && (
        <div
          style={{
            transform: `scale(${popScale.toFixed(3)})`,
            transformOrigin: "center center",
            maxWidth: "92%",
            textAlign: "center",
            backgroundColor:
              config.style === "box" ? "rgba(12, 10, 24, 0.72)" : "transparent",
            borderRadius: config.style === "box" ? Math.round(18 * scale) : 0,
            padding:
              config.style === "box"
                ? `${Math.round(12 * scale)}px ${Math.round(24 * scale)}px`
                : 0,
            boxShadow:
              config.style === "box" ? "0 8px 30px rgba(0,0,0,0.35)" : undefined,
          }}
        >
          {config.style === "active-word" && active.words?.length ? (
            active.words.map((w, idx) => {
              const isActive = time >= w.start - 0.02 && time < w.end + 0.08;
              const passed = time >= w.end + 0.08;
              return (
                <span
                  key={`${idx}-${w.text}`}
                  style={{
                    fontFamily:
                      "'Poppins', 'Montserrat', 'Segoe UI', 'Arial Black', sans-serif",
                    fontWeight: 900,
                    fontSize,
                    lineHeight: 1.18,
                    color: isActive ? highlight : textColor,
                    opacity: passed ? 0.96 : 1,
                    WebkitTextStroke: `${strokePx}px #000000`,
                    paintOrder: "stroke fill",
                    textShadow: `0 ${Math.round(5 * scale)}px ${Math.round(14 * scale)}px rgba(0,0,0,0.6)`,
                    letterSpacing: "0.4px",
                    display: "inline-block",
                    marginRight: `${Math.round(fontSize * 0.24)}px`,
                    transform: isActive ? "scale(1.12) translateY(-2px)" : "scale(1)",
                    transition: "none",
                  }}
                >
                  {fmt(w.text)}
                </span>
              );
            })
          ) : (
            <span
              style={{
                fontFamily:
                  "'Poppins', 'Montserrat', 'Segoe UI', 'Arial Black', sans-serif",
                fontWeight: 900,
                fontSize,
                lineHeight: 1.16,
                color: textColor,
                WebkitTextStroke:
                  config.style === "box" ? `${Math.round(strokePx * 0.5)}px #000000` : `${strokePx}px #000000`,
                paintOrder: "stroke fill",
                textShadow: `0 ${Math.round(6 * scale)}px ${Math.round(16 * scale)}px rgba(0,0,0,0.65)`,
                letterSpacing: "0.5px",
                display: "inline-block",
              }}
            >
              {fmt(active.text)}
            </span>
          )}
        </div>
      )}
    </AbsoluteFill>
  );
};
