import React from "react";
import {
  Clapperboard,
  FolderOpen,
  GitBranch,
  LayoutDashboard,
  Loader2,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react";
import type { RenderJob } from "@engine/project/types";
import type { UpdateStatus } from "../api";

export type Route =
  | { name: "dashboard" }
  | { name: "projects" }
  | { name: "new" }
  | { name: "studio"; id: string; step: number }
  | { name: "updates" }
  | { name: "settings" };

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, "");
  const parts = clean.split("/").filter(Boolean);
  if (parts[0] === "new") return { name: "new" };
  if (parts[0] === "projects") return { name: "projects" };
  if (parts[0] === "updates") return { name: "updates" };
  if (parts[0] === "settings") return { name: "settings" };
  if (parts[0] === "studio" && parts[1]) {
    const step = parts[2] ? Math.max(0, Math.min(5, parseInt(parts[2], 10) || 0)) : 0;
    return { name: "studio", id: decodeURIComponent(parts[1]), step };
  }
  return { name: "dashboard" };
}

export function routeToHash(r: Route): string {
  switch (r.name) {
    case "new":
      return "#/new";
    case "projects":
      return "#/projects";
    case "updates":
      return "#/updates";
    case "settings":
      return "#/settings";
    case "studio":
      return `#/studio/${encodeURIComponent(r.id)}/${r.step}`;
    default:
      return "#/dashboard";
  }
}

export function navigate(hash: string) {
  window.location.hash = hash;
}

interface LayoutProps {
  route: Route;
  update: UpdateStatus | null;
  activeJobs: RenderJob[];
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ route, update, activeJobs, children }) => {
  const nav = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, hash: "#/dashboard", match: route.name === "dashboard" },
    { id: "projects", label: "Semua Project", icon: FolderOpen, hash: "#/projects", match: route.name === "projects" || route.name === "studio" },
    { id: "updates", label: "Cek Pembaruan", icon: RefreshCw, hash: "#/updates", match: route.name === "updates", badge: update?.updateAvailable ? update.behind : 0 },
    { id: "settings", label: "Pengaturan & API", icon: Settings, hash: "#/settings", match: route.name === "settings" },
  ];

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[0.06] bg-studio-950/85 backdrop-blur-xl lg:flex">
        <a href="#/dashboard" className="flex items-center gap-3 px-6 py-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-400 to-violet-500 shadow-glow">
            <Clapperboard className="h-6 w-6 text-studio-950" strokeWidth={2.5} />
          </div>
          <div>
            <div className="font-display text-base font-extrabold leading-tight tracking-tight text-white">
              Studio Produksi
            </div>
            <div className="text-[11px] font-medium tracking-wide text-violet-300/80">
              2D-in-3D Animation Agent
            </div>
          </div>
        </a>

        <div className="px-4">
          <a href="#/new" className="btn-primary w-full">
            <Plus className="h-4 w-4" strokeWidth={2.8} />
            Project Video Baru
          </a>
        </div>

        <nav className="mt-6 flex-1 space-y-1 px-3">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.id}
                href={item.hash}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  item.match
                    ? "bg-violet-500/15 text-white shadow-inner ring-1 ring-violet-400/25"
                    : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${item.match ? "text-violet-300" : ""}`} />
                  {item.label}
                </span>
                {!!item.badge && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-studio-950">
                    {item.badge}
                  </span>
                )}
              </a>
            );
          })}
        </nav>

        <div className="m-4 space-y-3">
          {activeJobs.length > 0 && (
            <a
              href={`#/studio/${encodeURIComponent(activeJobs[0].projectId)}/5`}
              className="block rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 transition hover:bg-amber-500/15"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Merender ({activeJobs.length})
              </div>
              <div className="mt-1 truncate text-[11px] text-amber-100/80">{activeJobs[0].projectTitle}</div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/30">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all"
                  style={{ width: `${Math.round(activeJobs[0].progress * 100)}%` }}
                />
              </div>
            </a>
          )}

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
              <GitBranch className="h-3.5 w-3.5" />
              <span className="truncate">{update?.remote ? `${update.remote}/${update.branch}` : "Belum tersambung Git"}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <span className="font-mono text-slate-500">{update?.currentCommit?.short || "—"}</span>
              {update?.updateAvailable ? (
                <a href="#/updates" className="font-semibold text-amber-300 hover:underline">
                  {update.behind} update baru
                </a>
              ) : (
                <span className="text-emerald-400/80">{update?.isGitRepo ? "Sinkron" : "Lokal"}</span>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Mobile topbar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-studio-950/90 px-4 py-3 backdrop-blur-xl lg:hidden">
          <a href="#/dashboard" className="flex items-center gap-2 font-display font-extrabold text-white">
            <Sparkles className="h-5 w-5 text-amber-400" />
            Studio Produksi
          </a>
          <div className="flex items-center gap-2">
            <a href="#/updates" className="btn-secondary relative !px-2.5 !py-2">
              <RefreshCw className="h-4 w-4" />
              {!!update?.updateAvailable && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400" />
              )}
            </a>
            <a href="#/settings" className="btn-secondary !px-2.5 !py-2">
              <Settings className="h-4 w-4" />
            </a>
            <a href="#/new" className="btn-primary !px-3 !py-2">
              <Plus className="h-4 w-4" />
              Baru
            </a>
          </div>
        </header>

        {update?.updateAvailable && route.name !== "updates" && (
          <div className="border-b border-amber-400/20 bg-gradient-to-r from-amber-500/15 via-amber-400/10 to-violet-500/10 px-4 py-2.5 lg:px-8">
            <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-amber-100">
                ✨ <strong>{update.behind} pembaruan</strong> tersedia di GitHub Anda ({update.remote}/{update.branch}). Sinkronkan agar fitur lokal sama dengan GitHub.
              </span>
              <a href="#/updates" className="font-bold text-amber-300 hover:underline">
                Lihat & Tarik Pembaruan →
              </a>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
};
