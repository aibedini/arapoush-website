"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GroupField } from "@arapoush/schema";
import { api } from "./api";
import { useAction, useApi } from "./hooks";

type EntryView = {
  entry: { id: string; type_key: string; draft_revision_id: string | null; published_revision_id: string | null; scheduled_at?: string | null };
  schema: GroupField;
  draft: { id: string; number: number; data: Record<string, unknown> } | null;
};

export type AutosaveState = "off" | "idle" | "pending" | "saving" | "saved" | "error";

/**
 * One content entry being edited on a dedicated page (slider builder, fonts): its draft, local
 * edits, save as draft and publish. Unsaved edits survive a closed tab (kept in this browser).
 *
 * `autosave` (ms): edits are saved as a draft that long after the last change. The saved draft
 * becomes the new base in place, so edits made while a save is on its way are kept, not reloaded over.
 */
export function useEntry(key: string, opts: { autosave?: number } = {}) {
  const view = useApi<EntryView>(`/v1/manage/entries/${encodeURIComponent(key)}`);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [auto, setAuto] = useState<AutosaveState>(opts.autosave ? "idle" : "off");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const act = useAction();
  const backupKey = `opex:unsaved:${key}`;
  /** Set when our own save updated `view.data`: the local edits stay as they are. */
  const own = useRef(false);

  useEffect(() => {
    if (!view.data) return;
    if (own.current) return void (own.current = false);
    const draft = view.data.draft?.data ?? {};
    try {
      const raw = localStorage.getItem(backupKey);
      const b = raw ? (JSON.parse(raw) as { base: string | null; data: Record<string, unknown> }) : null;
      if (b && b.base === (view.data.draft?.id ?? null)) return setData(b.data);
    } catch {}
    setData(draft);
  }, [view.data, backupKey]);

  const orig = useMemo(() => view.data?.draft?.data ?? {}, [view.data]);
  const dirty = !!data && JSON.stringify(data) !== JSON.stringify(orig);
  useEffect(() => {
    try {
      if (dirty && data) localStorage.setItem(backupKey, JSON.stringify({ base: view.data?.draft?.id ?? null, data }));
      else localStorage.removeItem(backupKey);
    } catch {}
  }, [dirty, data, backupKey, view.data]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const inflight = useRef<Promise<unknown> | null>(null);
  const latest = useRef({ data, base: view.data?.draft?.id ?? null });
  latest.current.data = data;
  if (!inflight.current) latest.current.base = view.data?.draft?.id ?? null;
  /** Saves the latest edits as the new draft and makes it the base without reloading over newer edits. */
  const persist = useCallback(async () => {
    const sent = latest.current.data;
    if (!sent) return;
    const r = await api<{ revision: { id: string; number: number } }>(`/v1/manage/entries/${encodeURIComponent(key)}`, { method: "PUT", body: { data: sent, base_revision_id: latest.current.base } });
    latest.current.base = r.revision.id;
    own.current = true;
    view.setData((v) => (v ? { ...v, entry: { ...v.entry, draft_revision_id: r.revision.id }, draft: { id: r.revision.id, number: r.revision.number, data: sent } } : v));
    setSavedAt(new Date());
  }, [key, view]);

  const save = () => act.run(persist, "پیش‌نویس ذخیره شد. برای نمایش روی سایت، منتشر کنید.");

  // Autosave after a pause in editing.
  useEffect(() => {
    if (!opts.autosave || !dirty) return;
    setAuto("pending");
    const t = setTimeout(async () => {
      if (inflight.current) await inflight.current;
      setAuto("saving");
      const p = persist().then(
        () => setAuto("saved"),
        (e) => (setAuto("error"), act.setError(e)),
      );
      inflight.current = p;
      await p;
      inflight.current = null;
    }, opts.autosave);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, dirty, opts.autosave]);

  /** Waits for any save on its way and saves what is left (before publishing). */
  const flush = useCallback(async () => {
    if (inflight.current) await inflight.current;
    if (dirty) await persist();
  }, [dirty, persist]);

  const publish = () =>
    act.run(async () => {
      await flush();
      await api(`/v1/manage/entries/${encodeURIComponent(key)}/publish`, { body: {} });
      view.reload();
    }, "منتشر شد؛ سایت تا چند ثانیهٔ دیگر به‌روز می‌شود.");
  const discard = () => setData(orig);
  const unpublished = !!view.data && view.data.entry.draft_revision_id !== view.data.entry.published_revision_id;

  return { view, data, setData, dirty, save, publish, discard, act, unpublished, flush, auto, savedAt };
}
