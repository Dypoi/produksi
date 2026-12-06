import React, { useCallback, useEffect, useRef, useState } from "react";
import type { RenderJob } from "@engine/project/types";
import { api, DashboardSummary, UpdateStatus } from "./api";
import { Layout, Route, parseHash } from "./components/Layout";
import { ToastProvider } from "./components/ui";
import { Dashboard } from "./pages/Dashboard";
import { NewProject } from "./pages/NewProject";
import { ProjectStudio } from "./pages/ProjectStudio";
import { SettingsPage } from "./pages/SettingsPage";
import { UpdatesPage } from "./pages/UpdatesPage";

const ACTIVE_JOB = new Set(["queued", "preparing", "audio", "bundling", "rendering"]);
const UPDATE_CACHE_KEY = "studio:lastRemoteCheck";
const UPDATE_CACHE_TTL = 5 * 60 * 1000;

const AppInner: React.FC = () => {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [update, setUpdate] = useState<UpdateStatus | null>(null);
  const [activeJobs, setActiveJobs] = useState<RenderJob[]>([]);
  const hasActiveRef = useRef(false);

  useEffect(() => {
    if (!window.location.hash) window.location.hash = "#/dashboard";
    const onHash = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const refreshSummary = useCallback(async (checkRemote = false) => {
    try {
      const s = await api.dashboard(checkRemote);
      setSummary(s);
      setUpdate(s.update);
      const active = s.jobs.filter((j) => ACTIVE_JOB.has(j.status));
      hasActiveRef.current = active.length > 0;
      setActiveJobs(active);
      if (checkRemote) sessionStorage.setItem(UPDATE_CACHE_KEY, String(Date.now()));
    } catch {
      // abaikan jika server sedang restart
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  // Initial load + auto-check GitHub (maks 1x per 5 menit per sesi browser)
  useEffect(() => {
    const last = Number(sessionStorage.getItem(UPDATE_CACHE_KEY) || "0");
    const shouldFetchRemote = Date.now() - last > UPDATE_CACHE_TTL;
    refreshSummary(shouldFetchRemote);
  }, [refreshSummary]);

  // Poll ringan untuk indikator antrean render di sidebar & dashboard
  useEffect(() => {
    const tick = async () => {
      try {
        const jobs = await api.listJobs();
        const active = jobs.filter((j) => ACTIVE_JOB.has(j.status));
        setActiveJobs(active);
        const hadActive = hasActiveRef.current;
        hasActiveRef.current = active.length > 0;
        // Jika ada job yang baru selesai, segarkan daftar project dashboard
        if (hadActive && active.length === 0 && (route.name === "dashboard" || route.name === "projects")) {
          refreshSummary(false);
        }
      } catch {
        // server mungkin sedang restart
      }
    };
    const id = setInterval(tick, hasActiveRef.current ? 3000 : 12000);
    return () => clearInterval(id);
  }, [route.name, refreshSummary]);

  return (
    <Layout route={route} update={update} activeJobs={activeJobs}>
      {route.name === "dashboard" && summary && (
        <Dashboard
          projects={summary.projects}
          jobs={activeJobs.length ? activeJobs : summary.jobs}
          update={update}
          stats={summary.stats}
          loading={loadingSummary}
          onRefresh={() => refreshSummary(false)}
        />
      )}
      {route.name === "projects" && summary && (
        <Dashboard
          projects={summary.projects}
          jobs={activeJobs.length ? activeJobs : summary.jobs}
          update={update}
          stats={summary.stats}
          loading={loadingSummary}
          showAll
          onRefresh={() => refreshSummary(false)}
        />
      )}
      {(route.name === "dashboard" || route.name === "projects") && !summary && (
        <div className="py-20 text-center text-sm text-slate-400">Memuat Dashboard Studio...</div>
      )}
      {route.name === "new" && <NewProject onCreated={() => refreshSummary(false)} />}
      {route.name === "studio" && (
        <ProjectStudio
          key={route.id}
          id={route.id}
          step={route.step}
          onChanged={() => {
            // Segarkan ringan tanpa loading penuh
            api.dashboard(false).then(setSummary).catch(() => {});
          }}
        />
      )}
      {route.name === "updates" && <UpdatesPage initial={update} onUpdated={setUpdate} />}
      {route.name === "settings" && <SettingsPage />}
    </Layout>
  );
};

const App: React.FC = () => (
  <ToastProvider>
    <AppInner />
  </ToastProvider>
);

export default App;
