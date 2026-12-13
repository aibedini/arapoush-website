"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LIBRARY_KEY, libraryOf, NOTES_KEY, notesOf, type EditorNote, type Library } from "@arapoush/schema";
import { api, ApiError } from "@/lib/api";

type EntryRes = { draft: { id: string; data: Record<string, unknown> } | null };

/**
 * A console-only entry the editors share (phase 4 library, phase 7 notes). Each change saves at once
 * and is published right after (the site never reads it, so there is nothing to review); if
 * publishing needs approval, the draft still holds it. A change made meanwhile by someone else is
 * loaded and this change applied again on top.
 */
function useConsoleEntry<T>(key: string, read: (data: unknown) => T, write: (v: T) => Record<string, unknown>, refreshMs = 0) {
  const path = `/v1/manage/entries/${encodeURIComponent(key)}`;
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const rev = useRef<string | null>(null);
  const latest = useRef<T | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<EntryRes>(path);
      rev.current = r.draft?.id ?? null;
      latest.current = read(r.draft?.data);
      setValue(latest.current);
    } catch (e) {
      setError(e as ApiError);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!refreshMs) return;
    const t = setInterval(() => document.visibilityState === "visible" && void load(), refreshMs);
    return () => clearInterval(t);
  }, [load, refreshMs]);

  /** Applies `fn` to the newest value and saves it; returns false when it could not be saved. */
  const update = useCallback(
    async (fn: (v: T) => T, retry = true): Promise<boolean> => {
      if (!latest.current) return false;
      const next = fn(latest.current);
      latest.current = next;
      setValue(next);
      try {
        const r = await api<{ revision: { id: string } }>(path, { method: "PUT", body: { data: write(next), base_revision_id: rev.current } });
        rev.current = r.revision.id;
        setError(null);
        api(`${path}/publish`, { body: {} }).catch(() => {});
        return true;
      } catch (e) {
        if (retry && (e as ApiError).status === 409) {
          await load();
          return update(fn, false);
        }
        setError(e as ApiError);
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [load, path],
  );
  return { value, update, error, reload: load };
}

type Lib = Required<Library>;
/** The editors' shared library (phase 4): slide templates, saved sections and style presets. */
export function useLibrary() {
  const e = useConsoleEntry<Lib>(LIBRARY_KEY, libraryOf, (v) => v);
  return { lib: e.value, update: e.update, error: e.error, reload: e.reload };
}

/** Comments and publish requests (phase 7), refreshed every minute while the tab is visible. */
export function useNotes() {
  const e = useConsoleEntry<EditorNote[]>(NOTES_KEY, notesOf, (notes) => ({ notes }), 60_000);
  return { notes: e.value, update: e.update, error: e.error, reload: e.reload };
}

/** A short id for a library item or note. */
export const libraryId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
