"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LIBRARY_KEY, libraryOf, type Library } from "@arapoush/schema";
import { api, ApiError } from "@/lib/api";

type Lib = Required<Library>;
type EntryRes = { draft: { id: string; data: Record<string, unknown> } | null };
const path = `/v1/manage/entries/${encodeURIComponent(LIBRARY_KEY)}`;

/**
 * The editors' shared library (phase 4): slide templates, saved sections and style presets, kept in
 * the `console.library` entry. Each change saves at once and is published right after (the site
 * never reads it, so there is nothing to review); if publishing needs approval, the draft still holds it.
 */
export function useLibrary() {
  const [lib, setLib] = useState<Lib | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const rev = useRef<string | null>(null);
  const latest = useRef<Lib | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<EntryRes>(path);
      rev.current = r.draft?.id ?? null;
      latest.current = libraryOf(r.draft?.data);
      setLib(latest.current);
    } catch (e) {
      setError(e as ApiError);
    }
  }, []);
  useEffect(() => void load(), [load]);

  /** Applies `fn` to the newest library and saves it; returns false when it could not be saved. */
  const update = useCallback(
    async (fn: (l: Lib) => Lib, retry = true): Promise<boolean> => {
      if (!latest.current) return false;
      const next = fn(latest.current);
      latest.current = next;
      setLib(next);
      try {
        const r = await api<{ revision: { id: string } }>(path, { method: "PUT", body: { data: next, base_revision_id: rev.current } });
        rev.current = r.revision.id;
        setError(null);
        api(`${path}/publish`, { body: {} }).catch(() => {});
        return true;
      } catch (e) {
        // Someone else changed the library meanwhile: take theirs and apply this change again.
        if (retry && (e as ApiError).status === 409) {
          await load();
          return update(fn, false);
        }
        setError(e as ApiError);
        return false;
      }
    },
    [load],
  );

  return { lib, update, error, reload: load };
}

/** A short id for a library item from its name (latin letters and digits, plus a random tail). */
export const libraryId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
