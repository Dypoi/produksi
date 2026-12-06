export type AspectRatio = "portrait" | "landscape";
export type LightKey = "golden" | "day" | "night" | "space";
export type ImageRole = "auto" | "background" | "subject" | "foreground";
export type MotionPreset =
  | "push-in"
  | "pull-out"
  | "pan-left"
  | "pan-right"
  | "orbit"
  | "dutch-tilt"
  | "crane"
  | "float";
export type SfxKind =
  | "whoosh"
  | "impact"
  | "pop"
  | "chime"
  | "cash"
  | "beep"
  | "flash"
  | "none";
export type TransitionKind = "cut" | "crossfade" | "flash" | "whip";
export type StageMode = "diorama" | "popup" | "fullframe";
export type HostCharacter = "none" | "budi" | "kevin" | "darma" | "nik";
export type TtsProvider =
  | "edge"
  | "elevenlabs"
  | "openai"
  | "google"
  | "upload"
  | "local";
export type ProjectStatus =
  | "draft"
  | "ready"
  | "rendering"
  | "completed"
  | "error";

export interface UploadedImage {
  id: string;
  filename: string;
  originalName: string;
  /** Path relatif terhadap public/ — dipakai staticFile() & URL browser */
  url: string;
  width: number;
  height: number;
  hasAlpha: boolean;
  size: number;
  role: ImageRole;
  order: number;
  sceneIndex: number | null;
  motion?: MotionPreset;
  scale: number;
  offsetX: number;
  offsetY: number;
  prompt?: string;
}

export interface SceneDraft {
  id: string;
  index: number;
  text: string;
  imageIds: string[];
  light: LightKey;
  motion: MotionPreset;
  transition: TransitionKind;
  sfx: SfxKind;
  stageMode?: StageMode;
  prompt?: string;
}

export interface WordTiming {
  text: string;
  start: number;
  end: number;
}

export interface CaptionChunk {
  text: string;
  start: number;
  end: number;
  words?: WordTiming[];
}

export interface VoiceConfig {
  provider: TtsProvider;
  voiceId: string;
  language: string;
  rate: string;
  pitch: string;
  audioUrl: string | null;
  durationSec: number;
  generatedAt: string | null;
  scriptHash: string | null;
  engineLabel?: string;
}

export interface CaptionConfig {
  enabled: boolean;
  style: "comic-stroke" | "active-word" | "box";
  position: "bottom" | "lower-middle" | "top";
  fontSize: number;
  wordsPerChunk: number;
  highlightColor: string;
  textColor: string;
  uppercase: boolean;
}

export interface AudioConfig {
  sfxEnabled: boolean;
  sfxVolumeDb: number;
  musicEnabled: boolean;
  musicVolumeDb: number;
  musicMood: "upbeat" | "chill" | "dramatic";
  voiceVolumeDb: number;
  targetLufs: number;
  mixUrl: string | null;
  mixHash: string | null;
}

export interface RenderOutput {
  at: string;
  finalUrl?: string;
  cleanUrl?: string;
  srtUrl?: string;
  webmUrl?: string;
  thumbnailUrl?: string;
  durationSec: number;
  width: number;
  height: number;
  sizeBytes?: number;
  renderSeconds?: number;
  error?: string;
}

export interface Project {
  id: string;
  slug: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  status: ProjectStatus;
  aspect: AspectRatio;
  fps: number;
  durationMode: "voice" | "custom";
  customDurationSec: number;
  tailPaddingSec: number;
  stylePreset: string;
  characterConsistency: string;
  stageMode: StageMode;
  hostCharacter: HostCharacter;
  defaultLight: LightKey;
  defaultMotion: MotionPreset;
  defaultTransition: TransitionKind;
  script: string;
  scenes: SceneDraft[];
  images: UploadedImage[];
  voice: VoiceConfig;
  words: WordTiming[];
  captions: CaptionConfig;
  audio: AudioConfig;
  post: {
    ink: boolean;
    dof: boolean;
    bloom: boolean;
    grade: boolean;
    gradeStrength: number;
  };
  lastRender: RenderOutput | null;
}

export interface SubShot {
  id: string;
  sceneIndex: number;
  subIndex: number;
  a: number;
  b: number;
  light: LightKey;
  motion: MotionPreset;
  stageMode: StageMode;
  transition: TransitionKind;
  xfadeFrames: number;
  flash: boolean;
  backgroundId: string | null;
  subjectIds: string[];
  foregroundIds: string[];
  primaryImageId: string | null;
  kickFrames: number[];
  cInf: number;
  rollDeg: number;
}

export interface Timeline {
  fps: number;
  width: number;
  height: number;
  voiceDurationSec: number;
  estimatedVoiceSec: number;
  totalSec: number;
  totalFrames: number;
  sceneBounds: { startSec: number; endSec: number; a: number; b: number }[];
  subShots: SubShot[];
  flashFrames: number[];
  kickFrames: number[];
  sfxEvents: { timeSec: number; kind: SfxKind; pan?: number; gainDb?: number }[];
  captionChunks: CaptionChunk[];
}

export interface RenderJob {
  id: string;
  projectId: string;
  projectTitle: string;
  variants: ("final" | "clean" | "webm")[];
  scale: number;
  status: "queued" | "preparing" | "audio" | "bundling" | "rendering" | "done" | "error" | "cancelled";
  stageLabel: string;
  progress: number;
  renderedFrames: number;
  totalFrames: number;
  currentVariant?: string;
  logs: string[];
  error?: string;
  outputs?: RenderOutput;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
}
