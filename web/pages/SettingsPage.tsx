import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Save,
  ShieldCheck,
  Terminal,
  Wrench,
  XCircle,
} from "lucide-react";
import { api, SystemHealth } from "../api";
import { Spinner, useToast } from "../components/ui";

type SettingsMap = Record<string, { set: boolean; masked: string }>;

const SecretInput: React.FC<{
  settingKey: string;
  label: string;
  description: string;
  settings: SettingsMap | null;
  values: Record<string, string>;
  onChange: (k: string, v: string) => void;
  secret?: boolean;
  placeholder?: string;
}> = ({ settingKey, label, description, settings, values, onChange, secret = true, placeholder }) => {
  const [show, setShow] = useState(false);
  const cur = settings?.[settingKey];
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="label !mb-0">{label}</label>
        {cur?.set ? (
          <span className="badge bg-emerald-500/15 text-emerald-300">Terisi: {secret ? cur.masked : cur.masked}</span>
        ) : (
          <span className="badge bg-white/[0.06] text-slate-400">Belum diisi</span>
        )}
      </div>
      <p className="mb-2 mt-1 text-[11px] text-slate-500">{description}</p>
      <div className="relative">
        <input
          type={secret && !show ? "password" : "text"}
          className="input pr-20"
          placeholder={placeholder || (cur?.set ? "Biarkan kosong jika tidak ingin mengubah" : "Masukkan nilai...")}
          value={values[settingKey] || ""}
          onChange={(e) => onChange(settingKey, e.target.value)}
          autoComplete="off"
        />
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {cur?.set && (
            <button
              type="button"
              onClick={() => onChange(settingKey, "")}
              title="Hapus nilai tersimpan (ketik kosong lalu Simpan dengan centang hapus)"
              className="hidden"
            />
          )}
          {secret && (
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { notify } = useToast();
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [settings, setSettings] = useState<SettingsMap | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [clearKeys, setClearKeys] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [setupLog, setSetupLog] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [h, s] = await Promise.all([api.health(), api.getSettings()]);
      setHealth(h);
      setSettings(s);
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const patch: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(values)) {
        if (v.trim()) patch[k] = v.trim();
      }
      for (const [k, del] of Object.entries(clearKeys)) {
        if (del) patch[k] = "";
      }
      const s = await api.saveSettings(patch);
      setSettings(s);
      setValues({});
      setClearKeys({});
      notify("Pengaturan disimpan ke file .env lokal (aman dari git pull).", "success");
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const runSetup = async () => {
    setSettingUp(true);
    setSetupLog("");
    try {
      const r = await api.runSetup();
      setHealth(r.health);
      setSetupLog(r.output);
      notify("Setup dependensi Python berhasil!", "success");
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setSettingUp(false);
    }
  };

  const pyPackages = health?.python?.packages || {};
  const onChange = (k: string, v: string) => setValues((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-300">
            <KeyRound className="h-3.5 w-3.5" /> Konfigurasi Lokal
          </div>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-white sm:text-3xl">Pengaturan & Kesehatan Sistem</h1>
          <p className="mt-1 text-sm text-slate-400">
            API key disimpan di <code className="font-mono text-slate-300">.env</code> lokal dan tidak pernah ikut ter-push ke GitHub.
          </p>
        </div>
        <button className="btn-secondary" onClick={load} disabled={loading}>
          Segarkan Status
        </button>
      </div>

      {/* Health */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display font-bold text-white">
              <Cpu className="h-4 w-4 text-violet-300" /> Mesin Python & Audio DSP
            </h3>
            {health?.python.ok ? (
              <span className="badge bg-emerald-500/15 text-emerald-300">Siap</span>
            ) : (
              <span className="badge bg-rose-500/15 text-rose-300">Perlu Setup</span>
            )}
          </div>
          <div className="mt-3 space-y-1.5 text-xs text-slate-400">
            <div>Python: <span className="font-mono text-slate-200">{health?.python.version || "tidak ditemukan"}</span> {health?.python.usingVenv && <span className="text-emerald-400">(.venv)</span>}</div>
            <div className="break-all">Path: <span className="font-mono text-[11px] text-slate-500">{health?.python.bin}</span></div>
            <div>
              FFmpeg:{" "}
              {health?.ffmpeg.systemAvailable ? (
                <span className="text-emerald-300">Sistem (PATH)</span>
              ) : health?.ffmpeg.portablePath ? (
                <span className="text-emerald-300">Portable (imageio-ffmpeg) ✓</span>
              ) : (
                <span className="text-amber-300">Belum tersedia</span>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.entries(pyPackages).map(([pkg, ok]) => (
              <span key={pkg} className={`badge ${ok ? "bg-emerald-500/10 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
                {ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                {pkg}
              </span>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <button className="btn-secondary !text-xs" onClick={runSetup} disabled={settingUp}>
              {settingUp ? <Spinner label="Menjalankan setup..." /> : (<><Wrench className="h-3.5 w-3.5" /> Jalankan Setup Python</>)}
            </button>
          </div>
          {setupLog && (
            <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-black/50 p-3 font-mono text-[10px] text-slate-400">{setupLog}</pre>
          )}
        </div>

        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-display font-bold text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-300" /> Proteksi Data & Penyimpanan
          </h3>
          <div className="mt-3 space-y-2 text-xs text-slate-400">
            <div className="flex items-center justify-between">
              <span>Host / Node.js</span>
              <span className="font-mono text-slate-200">{health?.host.platform} • Node {health?.host.node} • {health?.host.cpus} CPU • {health?.host.totalMemGb} GB</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Browser Render 3D (WebGL {health?.browser?.chromiumOptions.gl})</span>
              {health?.browser?.ready ? (
                <span className="badge bg-emerald-500/15 text-emerald-300" title={health.browser.systemChrome || health.browser.cachedPath || ""}>
                  {health.browser.source === "system" ? "Chrome Sistem ✓" : "Headless Shell ✓"}
                </span>
              ) : (
                <span className="badge bg-amber-500/15 text-amber-300">Unduh otomatis saat render</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span>Proteksi .gitignore saat git pull</span>
              {health?.dataProtection.allProtected ? (
                <span className="badge bg-emerald-500/15 text-emerald-300">Aman ({health.dataProtection.protectedCount}/4)</span>
              ) : (
                <span className="badge bg-amber-500/15 text-amber-300">Periksa .gitignore</span>
              )}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4 text-center">
            {[
              { l: "Aset Gambar/Audio", v: health?.storage.projectsMediaMb ?? 0 },
              { l: "Hasil Video (out/)", v: health?.storage.outputsMb ?? 0 },
              { l: "Database Project", v: health?.storage.dataMb ?? 0 },
            ].map((s) => (
              <div key={s.l} className="rounded-xl bg-studio-950/60 p-3">
                <HardDrive className="mx-auto h-4 w-4 text-slate-500" />
                <div className="mt-1 font-display text-lg font-bold text-white">{s.v} <span className="text-xs font-normal text-slate-400">MB</span></div>
                <div className="text-[10px] text-slate-500">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* API Keys */}
      <div className="card space-y-5 p-6">
        <div>
          <h2 className="font-display text-lg font-bold text-white">API Key Text-to-Speech (Opsional)</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            <strong>Edge Neural (Ardi / Gadis Indonesia)</strong> tidak butuh API key — cukup koneksi internet. Isi key di bawah hanya jika ingin memakai provider berbayar tersebut.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <SecretInput settingKey="ELEVENLABS_API_KEY" label="ElevenLabs API Key" description="Untuk suara ultra-realistis + timing kata presisi (multilingual v2)." settings={settings} values={values} onChange={onChange} />
          <SecretInput settingKey="OPENAI_API_KEY" label="OpenAI API Key" description="Untuk suara OpenAI gpt-4o-mini-tts (alloy, onyx, nova, dll)." settings={settings} values={values} onChange={onChange} />
          <SecretInput settingKey="GOOGLE_TTS_API_KEY" label="Google Cloud TTS API Key" description="Untuk Google Wavenet / Chirp3 HD Bahasa Indonesia." settings={settings} values={values} onChange={onChange} />
        </div>

        <div className="border-t border-white/[0.06] pt-5">
          <h3 className="font-display text-sm font-bold text-white">Pengaturan Lanjutan (Render & Git)</h3>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <SecretInput secret={false} settingKey="CHROME_EXECUTABLE" label="Path Chrome (Opsional)" description="Kosongkan agar Remotion mendeteksi Chrome otomatis / mengunduh Headless Shell." settings={settings} values={values} onChange={onChange} placeholder="C:\Program Files\Google\Chrome\Application\chrome.exe" />
            <SecretInput secret={false} settingKey="REMOTION_GL" label="Backend WebGL (Opsional)" description="Default: angle (Windows/Mac) atau swangle (Linux headless)." settings={settings} values={values} onChange={onChange} placeholder="angle / swangle / swiftshader" />
            <SecretInput secret={false} settingKey="GIT_UPDATE_REMOTE" label="Git Remote untuk Cek Pembaruan" description="Default: origin" settings={settings} values={values} onChange={onChange} placeholder="origin" />
            <SecretInput secret={false} settingKey="GIT_UPDATE_BRANCH" label="Git Branch untuk Cek Pembaruan" description="Default: mengikuti upstream branch aktif (biasanya main)" settings={settings} values={values} onChange={onChange} placeholder="main" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
            {["ELEVENLABS_API_KEY", "OPENAI_API_KEY", "GOOGLE_TTS_API_KEY"].map((k) =>
              settings?.[k]?.set ? (
                <label key={k} className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="accent-rose-400"
                    checked={Boolean(clearKeys[k])}
                    onChange={(e) => setClearKeys((p) => ({ ...p, [k]: e.target.checked }))}
                  />
                  Hapus {k.replace("_API_KEY", "")}
                </label>
              ) : null,
            )}
          </div>
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? <Spinner label="Menyimpan..." /> : (<><Save className="h-4 w-4" /> Simpan Pengaturan</>)}
          </button>
        </div>
      </div>

      <div className="card flex items-start gap-3 p-4 text-xs text-slate-400">
        <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
        <div>
          Menjalankan di komputer lokal pertama kali? Cukup <code className="font-mono text-slate-200">git clone &lt;url-repo-github-anda&gt;</code>, lalu <code className="font-mono text-slate-200">npm run setup</code>, lalu <code className="font-mono text-slate-200">npm start</code> dan buka <code className="font-mono text-slate-200">http://localhost:3000</code>.
        </div>
      </div>
    </div>
  );
};
