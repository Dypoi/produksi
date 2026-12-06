import {
  AudioConfig,
  CaptionConfig,
  HostCharacter,
  LightKey,
  MotionPreset,
  Project,
  SfxKind,
  TransitionKind,
  VoiceConfig,
} from "./types";

export const DEFAULT_VOICE: VoiceConfig = {
  provider: "edge",
  voiceId: "id-ID-ArdiNeural",
  language: "id-ID",
  rate: "+0%",
  pitch: "+0Hz",
  audioUrl: null,
  durationSec: 0,
  generatedAt: null,
  scriptHash: null,
  engineLabel: "Microsoft Edge Neural",
};

export const DEFAULT_CAPTIONS: CaptionConfig = {
  enabled: true,
  style: "comic-stroke",
  position: "bottom",
  fontSize: 68,
  wordsPerChunk: 2,
  highlightColor: "#ffd43b",
  textColor: "#ffffff",
  uppercase: false,
};

export const DEFAULT_AUDIO: AudioConfig = {
  sfxEnabled: true,
  sfxVolumeDb: -5.5,
  musicEnabled: true,
  musicVolumeDb: -17,
  musicMood: "upbeat",
  voiceVolumeDb: 0,
  targetLufs: -15,
  mixUrl: null,
  mixHash: null,
};

export const LIGHT_CYCLE: LightKey[] = ["golden", "day", "night", "space"];
export const MOTION_CYCLE: MotionPreset[] = [
  "push-in",
  "orbit",
  "dutch-tilt",
  "pan-right",
  "crane",
  "pan-left",
  "pull-out",
];
export const SFX_CYCLE: SfxKind[] = ["whoosh", "impact", "pop", "beep", "chime"];
export const TRANSITION_CYCLE: TransitionKind[] = ["cut", "crossfade", "cut", "flash", "whip"];

export const HOST_LABELS: Record<HostCharacter, string> = {
  none: "Tanpa Karakter Pemandu",
  budi: "Pak Budi — Kemeja Biru (Edukatif)",
  kevin: "Bro Kevin — Hoodie Ungu & Topi (Santai)",
  darma: "Pak Darma — Berkacamata & Kumis (Formal)",
  nik: "Bang Nik — Jaket Merah & Headphone (Enerjik)",
};

export const LIGHT_LABELS: Record<LightKey, string> = {
  golden: "Golden Hour — Hangat & Sinematik",
  day: "Daylight — Terang & Jernih",
  night: "Cyber Night — Indigo & Neon",
  space: "Storm Space — Violet & Dramatis",
};

export const MOTION_LABELS: Record<MotionPreset, string> = {
  "push-in": "Dolly Push-In (Mendekat Dramatis)",
  "pull-out": "Dolly Pull-Out (Menjauh / Reveal)",
  "pan-left": "Pan Kiri (Geser Parallax)",
  "pan-right": "Pan Kanan (Geser Parallax)",
  orbit: "3D Orbit Arc (Sudut Melengkung)",
  "dutch-tilt": "Dutch Tilt (Miring Sinematik)",
  crane: "High Crane (Turun dari Atas)",
  float: "Floating Glide (Melayang Halus)",
};

export const SFX_LABELS: Record<SfxKind, string> = {
  whoosh: "Camera Whoosh",
  impact: "Sub Impact / Thud",
  pop: "Comic Pop",
  chime: "Bell Chime",
  cash: "Cash Register Ka-Ching",
  beep: "Cyber Telemetry Beep",
  flash: "Flash Swell + Boom",
  none: "Tanpa SFX",
};

export const TRANSITION_LABELS: Record<TransitionKind, string> = {
  cut: "Hard Cut (Potong Tegas)",
  crossfade: "Crossfade 3D (Lembut)",
  flash: "White Flash (Kilat Putih 4-frame)",
  whip: "Whip Pan Cepat",
};

export const STYLE_PRESETS: { id: string; label: string; flowStyle: string }[] = [
  {
    id: "comic-2d3d",
    label: "2D-in-3D Comic (Gaya Channel)",
    flowStyle:
      "vibrant 2D-in-3D comic storybook style, hand-painted saturated 3D environment with clean dark plum ink outlines (#241726), flat 2D bean-head cartoon characters integrated into a lit 3D stage, soft painted textures, warm rim lighting, cinematic depth of field, rich colours, no text, no watermark",
  },
  {
    id: "pixar-diorama",
    label: "3D Diorama Miniatur (Pixar-like)",
    flowStyle:
      "stylized 3D miniature diorama render, soft global illumination, tactile clay and painted wood materials, expressive stylized characters, warm key light with cool fill, shallow depth of field, vibrant cinematic color palette, clean composition, no text, no watermark",
  },
  {
    id: "anime-background",
    label: "Anime Cinematic Painted",
    flowStyle:
      "high quality anime background art, Makoto Shinkai inspired painted clouds and dramatic lighting, crisp cel-shaded anime characters, lush detailed environment, golden hour volumetric light rays, vivid colors, no text, no watermark",
  },
  {
    id: "flat-infographic",
    label: "Modern Flat Motion-Graphic 3D",
    flowStyle:
      "modern isometric 2.5D flat vector illustration in a clean 3D space, bold geometric shapes, soft studio shadows, pastel-meets-vibrant corporate palette, minimalist props, clear focal point, no text, no letters, no watermark",
  },
];

export function createDefaultProject(id: string, title: string, now: string): Project {
  return {
    id,
    slug: id,
    title: title || "Project Tanpa Judul",
    description: "",
    createdAt: now,
    updatedAt: now,
    status: "draft",
    aspect: "portrait",
    fps: 30,
    durationMode: "voice",
    customDurationSec: 30,
    tailPaddingSec: 0.6,
    stylePreset: "comic-2d3d",
    characterConsistency: "",
    stageMode: "diorama",
    hostCharacter: "none",
    defaultLight: "golden",
    defaultMotion: "push-in",
    defaultTransition: "cut",
    script: "",
    scenes: [],
    images: [],
    voice: { ...DEFAULT_VOICE },
    words: [],
    captions: { ...DEFAULT_CAPTIONS },
    audio: { ...DEFAULT_AUDIO },
    post: {
      ink: true,
      dof: true,
      bloom: true,
      grade: true,
      gradeStrength: 0.35,
    },
    lastRender: null,
  };
}
