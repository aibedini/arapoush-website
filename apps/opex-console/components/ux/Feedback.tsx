"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@/components/ui";

/**
 * In-app confirmation and short notices (toasts) for the editors.
 *
 * - `confirm()` replaces the browser's `confirm()` box: a console dialog with a clear verb on the
 *   button ("حذف اسلاید", not "OK") that returns a promise.
 * - `toast()` shows a short notice at the bottom; with `undo` it carries a «برگردان» button, so a
 *   delete can happen at once and be taken back instead of being asked about first.
 *
 * Without the provider (a story, a page outside the shell) `confirm` falls back to the browser box
 * and `toast` does nothing, so components can use the hook anywhere.
 */
export type ConfirmOptions = { title: string; body?: React.ReactNode; ok?: string; cancel?: string; danger?: boolean };
export type ToastOptions = { undo?: () => void; tone?: "ok" | "warn" | "bad"; ms?: number };
type Toast = { id: number; text: string } & ToastOptions;
type Api = { confirm: (o: ConfirmOptions) => Promise<boolean>; toast: (text: string, o?: ToastOptions) => void };

const fallback: Api = {
  confirm: async (o) => (typeof window === "undefined" ? false : window.confirm(o.title)),
  toast: () => {},
};
const Ctx = createContext<Api>(fallback);
export const useFeedback = () => useContext(Ctx);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [ask, setAsk] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), []);
  const dismiss = useCallback((id: number) => setToasts((l) => l.filter((t) => t.id !== id)), []);
  const toast = useCallback((text: string, o: ToastOptions = {}) => {
    const id = next.current++;
    setToasts((l) => [...l.slice(-3), { id, text, ...o }]);
  }, []);
  const api = useMemo(() => ({ confirm, toast }), [confirm, toast]);

  const close = (v: boolean) => {
    ask?.resolve(v);
    setAsk(null);
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      <Dialog
        open={!!ask}
        onClose={() => close(false)}
        title={ask?.title ?? ""}
        footer={
          <>
            <button type="button" className="btn" onClick={() => close(false)}>
              {ask?.cancel ?? "انصراف"}
            </button>
            <button type="button" className={`btn ${ask?.danger ? "danger" : "primary"}`} onClick={() => close(true)} autoFocus>
              {ask?.ok ?? "تأیید"}
            </button>
          </>
        }
      >
        {ask?.body ?? <p className="muted small">این کار را می‌شود با واگرد (Ctrl+Z) برگرداند.</p>}
      </Dialog>
      <div className="toasts" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <ToastItem key={t.id} t={t} onDone={() => dismiss(t.id)} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function ToastItem({ t, onDone }: { t: Toast; onDone: () => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const h = setTimeout(onDone, t.ms ?? (t.undo ? 7000 : 4000));
    return () => clearTimeout(h);
  }, [paused, onDone, t.ms, t.undo]);
  return (
    <div className="toast" data-tone={t.tone} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span>{t.text}</span>
      {t.undo && (
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            t.undo!();
            onDone();
          }}
        >
          برگردان
        </button>
      )}
      <button type="button" className="btn ghost sm" onClick={onDone} aria-label="بستن پیام">
        ×
      </button>
    </div>
  );
}
