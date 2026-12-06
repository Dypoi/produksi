import { clamp01, glide, lerp } from "./timeline";
import { AspectRatio, SubShot } from "./types";

export type V3 = [number, number, number];
export interface CamPose {
  pos: V3;
  look: V3;
  fov: number;
  roll: number;
}

/**
 * Koreografi kamera 3D per sub-shot:
 * - Continuous push-in / creep (tidak pernah freeze)
 * - Smootherstep glide 3D
 * - 7-frame sign-flipping impact kick pada punchline
 * - Whip-in swing 8 frame saat transisi 'whip'
 */
export function cameraForShot(
  shot: SubShot,
  frame: number,
  aspect: AspectRatio,
): CamPose {
  const span = Math.max(1, shot.b - shot.a);
  const local = frame - shot.a;
  const u = clamp01(local / span);
  const g = glide(u);
  // Campuran 82% smootherstep + 18% linear agar di awal/akhir glide tetap ada gerak creep
  const e = 0.82 * g + 0.18 * u;

  const portrait = aspect === "portrait";
  const D = portrait ? 5.35 : 4.55;
  const baseFov = portrait ? 36 : 34;
  const side = shot.sceneIndex % 2 === 0 ? 1 : -1;

  let pos: V3 = [0, 1.5, D];
  let look: V3 = [0, 1.22, -0.4];
  let fov = baseFov;
  let roll = 0;

  switch (shot.motion) {
    case "push-in":
      pos = [lerp(0.16 * side, 0.02 * side, e), lerp(1.56, 1.38, e), lerp(D + 0.6, D - 0.7, e)];
      look = [lerp(0.04 * side, 0, e), lerp(1.2, 1.26, e), lerp(-0.5, -0.8, e)];
      fov = lerp(baseFov + 1, baseFov - 1.2, e);
      break;
    case "pull-out":
      pos = [lerp(-0.08 * side, 0.14 * side, e), lerp(1.38, 1.66, e), lerp(D - 0.55, D + 0.9, e)];
      look = [0, lerp(1.24, 1.14, e), lerp(-0.6, -0.9, e)];
      fov = lerp(baseFov - 1, baseFov + 1.8, e);
      break;
    case "pan-left":
      pos = [lerp(0.85, -0.85, e), lerp(1.48, 1.44, e), lerp(D + 0.15, D - 0.15, e)];
      look = [lerp(0.22, -0.28, e), 1.2, -0.8];
      break;
    case "pan-right":
      pos = [lerp(-0.85, 0.85, e), lerp(1.48, 1.44, e), lerp(D + 0.15, D - 0.15, e)];
      look = [lerp(-0.22, 0.28, e), 1.2, -0.8];
      break;
    case "orbit": {
      const th = lerp(-0.2 * side, 0.2 * side, e);
      const r = lerp(D + 0.25, D - 0.25, e);
      pos = [Math.sin(th) * r, lerp(1.52, 1.4, e), Math.cos(th) * r];
      look = [0, 1.22, -0.5];
      fov = lerp(baseFov + 0.5, baseFov - 0.8, e);
      break;
    }
    case "dutch-tilt":
      pos = [lerp(-0.18 * side, 0.12 * side, e), lerp(0.82, 1.02, e), lerp(D - 0.3, D - 0.95, e)];
      look = [0, lerp(1.32, 1.38, e), -0.6];
      fov = lerp(baseFov + 0.5, baseFov - 1, e);
      roll = ((shot.rollDeg || 4.2) * Math.PI) / 180 * lerp(0.85, 1.12, e);
      break;
    case "crane":
      pos = [lerp(0.35 * side, 0.1 * side, e), lerp(3.45, 2.05, e), lerp(D + 0.5, D - 0.25, e)];
      look = [0, lerp(0.85, 1.12, e), lerp(-0.9, -0.6, e)];
      fov = baseFov + 0.5;
      break;
    case "float":
      pos = [
        Math.sin(u * Math.PI * 1.3) * 0.38,
        1.55 + Math.sin(u * Math.PI * 2) * 0.1,
        lerp(D + 0.3, D - 0.25, e),
      ];
      look = [Math.sin(u * Math.PI) * 0.06, 1.24, -0.6];
      break;
  }

  // Whip-in transition (8 frame pertama)
  if (shot.transition === "whip" && local >= 0 && local < 8) {
    const w = 1 - glide(local / 8);
    pos[0] += w * 1.35 * side;
    roll += w * 0.08 * side;
    fov += w * 4;
  }

  // 7-frame impact kicks (sign-flip tiap frame, decay linier)
  for (const kf of shot.kickFrames) {
    const d = frame - kf;
    if (d >= 0 && d < 7) {
      const decay = 1 - d / 7;
      const sgn = d % 2 === 0 ? 1 : -1;
      const amp = (portrait ? 0.065 : 0.05) * decay;
      pos[0] += sgn * amp;
      pos[1] -= sgn * amp * 0.55;
      roll += sgn * 0.012 * decay;
    }
  }

  return { pos, look, fov, roll };
}
