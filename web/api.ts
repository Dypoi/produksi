import type {
  Project,
  RenderJob,
  SceneDraft,
  Timeline,
  UploadedImage,
  VoiceConfig,
} from "@engine/project/types";
import type { FlowPromptItem } from "@engine/project/prompts";

export interface ProjectSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: Project["status"];
  aspect: Project["aspect"];
  createdAt: string;
  updatedAt: string;
  imageCount: number;
  sceneCount: number;
  wordCount: number;
  hasVoice: boolean;
  voiceStale: boolean;
  durationSec: number;
  lastRender: Project["lastRender"];
}

export interface StudioProject extends Project {
  computed: {
    voiceHash: string;
    mixHash: string;
    voiceStale: boolean;
    mixStale: boolean;
    mixStats: {
      durationSec: number;
      lufsAfter: number | null;
      truePeakDbtp: number;
      sfxEventsPlaced: number;
      hasVoice: boolean;
      sizeBytes: number;
    } | null;
    timeline: {
      fps: number;
      width: number;
      height: number;
      totalSec: number;
      totalFrames: number;
      voiceDurationSec: number;
      estimatedVoiceSec: number;
      subShotCount: number;
      sfxEventCount: number;
      captionCount: number;
      sceneBounds: { startSec: number; endSec: number; a: number; b: number }[];
    };
  };
}

export interface GitCommitInfo {
  hash: string;
  short: string;
  author?: string;
  date: string;
  message: string;
}

export interface UpdateStatus {
  isGitRepo: boolean;
  updateAvailable: boolean;
  message?: string;
  diverged?: boolean;
  ahead?: number;
  behind?: number;
  remote?: string;
  branch?: string;
  currentBranch?: string;
  remoteUrl?: string;
  currentCommit?: GitCommitInfo;
  remoteCommit?: GitCommitInfo | null;
  incomingCommits?: GitCommitInfo[];
  changedFilesCount?: number;
  packageChanged?: boolean;
  pythonChanged?: boolean;
  webChanged?: boolean;
  serverChanged?: boolean;
  dirtyCount?: number;
  dirtySample?: string[];
  fetchError?: string | null;
  fetchedAt?: string | null;
  checkedAt?: string;
  renderBusy?: boolean;
}

export interface UpdateApplyResult {
  updated: boolean;
  message?: string;
  pulledCommits?: GitCommitInfo[];
  stashed?: boolean;
  npmInstalled?: boolean;
  pipInstalled?: boolean;
  webRebuilt?: boolean;
  restartRecommended?: boolean;
  status: UpdateStatus;
  logs: string[];
}

export interface DashboardSummary {
  projects: ProjectSummary[];
  stats: {
    totalProjects: number;
    completed: number;
    rendering: number;
    totalImages: number;
    withVoice: number;
  };
  jobs: RenderJob[];
  update: UpdateStatus;
  renderBusy: boolean;
}

export interface VoiceInfo {
  provider: VoiceConfig["provider"];
  id: string;
  name: string;
  lang: string;
  gender: string;
}

export interface VoiceCatalog {
  voices: VoiceInfo[];
  localAvailable: boolean;
  pythonError?: string;
  keys: { elevenlabs: boolean; openai: boolean; google: boolean };
}

export interface SystemHealth {
  host: { platform: string; arch: string; node: string; cpus: number; totalMemGb: number };
  python: {
    bin: string;
    ok: boolean;
    version?: string;
    packages?: Record<string, boolean>;
    portableFfmpeg?: string | null;
    usingVenv?: boolean;
    error?: string;
  };
  ffmpeg: { systemAvailable: boolean; portablePath: string | null; ready: boolean };
  browser?: {
    ready: boolean;
    source: "system" | "remotion-cache" | "none";
    systemChrome: string | null;
    remotionBrowserCached: boolean;
    cachedPath: string | null;
    chromiumOptions: { gl: string };
  };
  remotionBrowserCached: boolean;
  dataProtection: { protectedCount: number; allProtected: boolean; ignored: string[] };
  storage: { dataMb: number; projectsMediaMb: number; outputsMb: number };
  renderBusy: boolean;
  settings: Record<string, { set: boolean; masked: string }>;
}

export interface PromptBundle {
  consistencyBlock: string;
  styleBlock: string;
  items: (FlowPromptItem & { subjectPrompt?: string })[];
  batchText: string;
}

export class ApiError extends Error {
  status: number;
  logs?: string[];
  jobId?: string;
  constructor(message: string, status: number, extra?: { logs?: string[]; jobId?: string }) {
    super(message);
    this.status = status;
    this.logs = extra?.logs;
    this.jobId = extra?.jobId;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text?.slice(0, 300) || `HTTP ${res.status}` };
  }
  if (!res.ok) {
    throw new ApiError(data?.error || `Permintaan gagal (HTTP ${res.status})`, res.status, data);
  }
  return data as T;
}

const jsonHeaders = { "Content-Type": "application/json" };

export const api = {
  dashboard: (checkUpdates = false) =>
    request<DashboardSummary>(`/api/dashboard/summary${checkUpdates ? "?checkUpdates=1" : ""}`),

  listProjects: () => request<ProjectSummary[]>("/api/projects"),
  createProject: (body: Partial<Project>) =>
    request<StudioProject>("/api/projects", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) }),
  getProject: (id: string) => request<StudioProject>(`/api/projects/${encodeURIComponent(id)}`),
  updateProject: (id: string, patch: Partial<StudioProject>) =>
    request<StudioProject>(`/api/projects/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(patch),
    }),
  deleteProject: (id: string) =>
    request<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, { method: "DELETE" }),
  duplicateProject: (id: string) =>
    request<StudioProject>(`/api/projects/${encodeURIComponent(id)}/duplicate`, { method: "POST" }),
  seedExampleProject: () =>
    request<StudioProject>("/api/projects/seed-example", { method: "POST" }),
  getTimeline: (id: string) =>
    request<{ timeline: Timeline; scenes: SceneDraft[] }>(`/api/projects/${encodeURIComponent(id)}/timeline`),
  getPrompts: (id: string, withSubject = false) =>
    request<PromptBundle>(`/api/projects/${encodeURIComponent(id)}/prompts${withSubject ? "?kind=subject" : ""}`),

  uploadImages: (
    id: string,
    files: File[],
    onProgress?: (pct: number) => void,
  ): Promise<{ added: UploadedImage[]; rejected: { name: string; reason: string }[]; project: StudioProject }> =>
    new Promise((resolve, reject) => {
      const fd = new FormData();
      for (const f of files) fd.append("files", f);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/api/projects/${encodeURIComponent(id)}/images`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300) resolve(data);
          else reject(new ApiError(data.error || "Upload gagal", xhr.status, data));
        } catch {
          reject(new ApiError("Respons upload tidak valid", xhr.status));
        }
      };
      xhr.onerror = () => reject(new ApiError("Koneksi terputus saat upload gambar.", 0));
      xhr.send(fd);
    }),
  deleteImage: (id: string, imageId: string) =>
    request<{ ok: boolean; project: StudioProject }>(
      `/api/projects/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}`,
      { method: "DELETE" },
    ),

  listVoices: () => request<VoiceCatalog>("/api/tts/voices"),
  previewVoice: (body: { provider: string; voiceId: string; rate?: string; pitch?: string }) =>
    request<{ url: string; cached: boolean }>("/api/tts/preview", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify(body),
    }),
  generateNarration: (id: string, body?: { voice?: Partial<VoiceConfig>; script?: string }) =>
    request<{ result: any; project: StudioProject }>(`/api/projects/${encodeURIComponent(id)}/narration`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify(body || {}),
    }),
  uploadNarration: (id: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ result: any; project: StudioProject }>(`/api/projects/${encodeURIComponent(id)}/voice-upload`, {
      method: "POST",
      body: fd,
    });
  },
  buildMix: (id: string) =>
    request<{ mix: any; project: StudioProject }>(`/api/projects/${encodeURIComponent(id)}/mix`, { method: "POST" }),

  startRender: (id: string, body: { variants: string[]; scale: number }) =>
    request<RenderJob>(`/api/projects/${encodeURIComponent(id)}/render`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify(body),
    }),
  listJobs: () => request<RenderJob[]>("/api/jobs"),
  getJob: (id: string) => request<RenderJob>(`/api/jobs/${encodeURIComponent(id)}`),
  cancelJob: (id: string) => request<{ ok: boolean; message?: string }>(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST" }),

  checkUpdates: (fetchRemote = true) =>
    request<UpdateStatus>(`/api/system/updates?fetch=${fetchRemote ? "1" : "0"}`),
  applyUpdate: (body: { stash: boolean; strategy: "ff-only" | "merge" }) =>
    request<UpdateApplyResult>("/api/system/updates/apply", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify(body),
    }),
  health: () => request<SystemHealth>("/api/system/health"),
  getSettings: () => request<Record<string, { set: boolean; masked: string }>>("/api/system/settings"),
  saveSettings: (patch: Record<string, string | null>) =>
    request<Record<string, { set: boolean; masked: string }>>("/api/system/settings", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify(patch),
    }),
  runSetup: () => request<{ ok: boolean; output: string; health: SystemHealth }>("/api/system/setup", { method: "POST" }),
  restartServer: () => request<{ ok: boolean; message: string }>("/api/system/restart", { method: "POST" }),
};

export function assetUrl(rel?: string | null): string | undefined {
  if (!rel) return undefined;
  if (/^(https?:|blob:|data:|\/)/.test(rel)) return rel;
  return `/${rel.replace(/^\/+/, "")}`;
}

export function formatDuration(sec?: number | null): string {
  if (!sec || !Number.isFinite(sec)) return "0:00";
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}
