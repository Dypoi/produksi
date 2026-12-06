import { LIGHT_LABELS, STYLE_PRESETS } from "./defaults";
import { assignImagesToScenes } from "./timeline";
import { LightKey, MotionPreset, Project, SceneDraft } from "./types";

const LIGHT_PROMPT: Record<LightKey, string> = {
  golden:
    "warm golden hour sunlight streaming from the side, long soft shadows, warm amber rim light separating characters from background, peach and violet sky gradient",
  day: "bright cheerful daylight, crisp sky blue gradient with fluffy painted clouds, clean soft shadows, vibrant natural colours",
  night:
    "moody indigo-violet night, glowing warm incandescent desk lamp and cyan neon accents, dramatic chiaroscuro contrast, strong warm rim light",
  space:
    "dramatic cosmic magenta-violet storm lighting, glowing particles and electric rim light, high contrast cinematic atmosphere",
};

const CAMERA_PROMPT: Record<MotionPreset, string> = {
  "push-in": "medium-wide cinematic shot with clear central subject and uncluttered lower area",
  "pull-out": "wide establishing shot showing the full environment and scale",
  "pan-left": "wide lateral composition with layered foreground, midground and background depth",
  "pan-right": "wide lateral composition with strong parallax layers and leading lines",
  orbit: "three-quarter dynamic angle showing spatial depth around the main subject",
  "dutch-tilt": "slightly low heroic angle, dramatic perspective, expressive reaction",
  crane: "high-angle crane view looking down at the stage and characters",
  float: "eye-level balanced cinematic framing with dreamy depth",
};

export interface FlowPromptItem {
  sceneIndex: number;
  sceneId: string;
  title: string;
  narration: string;
  kind: "background" | "subject";
  aspectLabel: string;
  prompt: string;
  suggestedFilename: string;
}

export function getStyleBlock(project: Project): string {
  return (
    STYLE_PRESETS.find((s) => s.id === project.stylePreset)?.flowStyle ??
    STYLE_PRESETS[0].flowStyle
  );
}

export function getConsistencyBlock(project: Project): string {
  const parts: string[] = [];
  if (project.characterConsistency?.trim()) {
    parts.push(`CHARACTER CONSISTENCY (keep identical in every image): ${project.characterConsistency.trim()}`);
  }
  parts.push(`VISUAL STYLE: ${getStyleBlock(project)}`);
  parts.push(
    project.aspect === "landscape"
      ? "ASPECT RATIO: 16:9 horizontal landscape (1920x1080)."
      : "ASPECT RATIO: 9:16 vertical portrait (1080x1920).",
  );
  return parts.join("\n");
}

export function buildSceneFlowPrompt(
  project: Project,
  scene: SceneDraft,
  kind: "background" | "subject" = "background",
): string {
  const style = getStyleBlock(project);
  const char = project.characterConsistency.trim();
  const aspect =
    project.aspect === "landscape"
      ? "16:9 landscape horizontal composition, 1920x1080"
      : "9:16 vertical portrait composition, 1080x1920";
  const light = LIGHT_PROMPT[scene.light ?? project.defaultLight] ?? LIGHT_PROMPT.golden;
  const cam = CAMERA_PROMPT[scene.motion ?? project.defaultMotion] ?? CAMERA_PROMPT["push-in"];

  if (kind === "subject") {
    return [
      `Full-body isolated 2D cartoon cutout sprite for a 2.5D parallax animation.`,
      char ? `Character: ${char}.` : `Main subject based on: "${scene.text}".`,
      `Action/expression matching this moment: "${scene.text}".`,
      `Style: ${style}.`,
      `Framing: entire body visible from top of head to bottom of shoes, centered, facing 3/4 toward camera, clean crisp silhouette.`,
      `Background: isolated on a plain solid pure white background, no environment, no ground plane, no drop shadow outside the shoes.`,
      `Output: PNG cutout, no text, no labels, no watermark.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    `${aspect}. ${cam}.`,
    `Scene narrative: ${scene.text}`,
    char ? `Consistent main character: ${char}.` : "",
    `Environment & mood: build a specific physical 3D stage for this moment (floor/ground grounding, props the character interacts with, foreground framing elements on the far left/right edges for depth). ${light}.`,
    `Art direction: ${style}.`,
    `Composition rule: keep the main action in the central 65% of the frame; keep the bottom 22% relatively clean and darker/simple so video captions stay readable. No text, no speech bubbles, no subtitles, no watermark.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildProjectFlowPrompts(project: Project): FlowPromptItem[] {
  const scenes = assignImagesToScenes(
    project.scenes?.length ? project.scenes : [],
    project.images,
  );
  const aspectLabel = project.aspect === "landscape" ? "16:9" : "9:16";
  return scenes.map((sc, i) => ({
    sceneIndex: i,
    sceneId: sc.id,
    title: `Scene ${i + 1} — ${LIGHT_LABELS[sc.light]?.split(" — ")[0] ?? "Shot"}`,
    narration: sc.text,
    kind: "background",
    aspectLabel,
    prompt: sc.prompt?.trim() || buildSceneFlowPrompt(project, sc, "background"),
    suggestedFilename: `${project.slug || "project"}_scene_${String(i + 1).padStart(2, "0")}.png`,
  }));
}

export function buildBatchPromptText(project: Project): string {
  const items = buildProjectFlowPrompts(project);
  const header = [
    `PROJECT: ${project.title}`,
    `FORMAT: ${project.aspect === "landscape" ? "16:9 Landscape" : "9:16 Portrait"} | TOTAL PROMPT: ${items.length} gambar`,
    "",
    getConsistencyBlock(project),
    "",
    "────────────────────────────────────────",
    "",
  ].join("\n");

  const body = items
    .map(
      (it) =>
        `[GAMBAR ${String(it.sceneIndex + 1).padStart(2, "0")}] (${it.aspectLabel}) — Narasi: "${it.narration}"\n${it.prompt}`,
    )
    .join("\n\n────────────────────────────────────────\n\n");
  return header + body;
}
