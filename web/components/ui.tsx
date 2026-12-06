import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Loader2,
  X,
} from "lucide-react";
import type { Project } from "@engine/project/types";

// ---------------- Toast ----------------
type ToastItem = { id: number; type: "success" | "error" | "info"; message: string };
const ToastCtx = createContext<{
  notify: (message: string, type?: ToastItem["type"]) => void;
}>({ notify: () => {} });

export const useToast = () => useContext(ToastCtx);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const notify = useCallback((message: string, type: ToastItem["type"] = "info") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), type === "error" ? 8000 : 4000);
  }, []);

  return (
    <ToastCtx.Provider value={{ notify }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[min(420px,calc(100vw-2rem))] flex-col gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur-xl animate-fade-up ${
              t.type === "success"
                ? "border-emerald-400/30 bg-emerald-950/90 text-emerald-100"
                : t.type === "error"
                  ? "border-rose-400/30 bg-rose-950/90 text-rose-100"
                  : "border-violet-400/30 bg-studio-800/95 text-slate-100"
            }`}
          >
            {t.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : t.type === "error" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
            )}
            <p className="flex-1 whitespace-pre-line text-xs leading-relaxed">{t.message}</p>
            <button
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-white/50 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
};

// ---------------- Copy Button ----------------
export const CopyButton: React.FC<{
  text: string | (() => string);
  label?: string;
  className?: string;
  copiedLabel?: string;
}> = ({ text, label = "Salin", className = "btn-secondary", copiedLabel = "Tersalin!" }) => {
  const [copied, setCopied] = useState(false);
  const { notify } = useToast();
  const doCopy = async () => {
    const value = typeof text === "function" ? text() : text;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    notify("Prompt disalin ke clipboard — siap ditempel ke Google Flow.", "success");
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button type="button" onClick={doCopy} className={className}>
      {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
      {copied ? copiedLabel : label}
    </button>
  );
};

// ---------------- Confirm Dialog ----------------
export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ open, title, description, confirmLabel = "Ya, Lanjutkan", danger, onCancel, onConfirm }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="card w-full max-w-md p-6 shadow-2xl animate-fade-up">
        <h3 className="font-display text-lg font-bold text-white">{title}</h3>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-400">{description}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn-secondary" onClick={onCancel}>
            Batal
          </button>
          <button className={danger ? "btn-danger" : "btn-primary"} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------- Status Badge ----------------
export const StatusBadge: React.FC<{ status: Project["status"] }> = ({ status }) => {
  const map: Record<Project["status"], { label: string; cls: string }> = {
    draft: { label: "Draf", cls: "bg-slate-500/15 text-slate-300 border border-slate-400/20" },
    ready: { label: "Siap Render", cls: "bg-sky-500/15 text-sky-300 border border-sky-400/20" },
    rendering: { label: "Merender", cls: "bg-amber-500/15 text-amber-300 border border-amber-400/25" },
    completed: { label: "Selesai", cls: "bg-emerald-500/15 text-emerald-300 border border-emerald-400/25" },
    error: { label: "Gagal", cls: "bg-rose-500/15 text-rose-300 border border-rose-400/25" },
  };
  const s = map[status] || map.draft;
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
};

export const Spinner: React.FC<{ label?: string; className?: string }> = ({ label, className = "" }) => (
  <span className={`inline-flex items-center gap-2 ${className}`}>
    <Loader2 className="h-4 w-4 animate-spin" />
    {label && <span>{label}</span>}
  </span>
);

export const useDebouncedEffect = (fn: () => void, deps: React.DependencyList, delay = 700) => {
  useEffect(() => {
    const t = setTimeout(fn, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
};
