"use client";

import { useEffect, useState } from "react";
import { CalendarBlank, UploadSimple } from "@phosphor-icons/react";
import { api, ApiError } from "@/lib/api";
import type { Change } from "@/lib/changes";
import { num, when } from "@/lib/fa";
import { Dialog, ErrorNote, Loading } from "@/components/ui";
import { ChangeList } from "./ChangeList";

export type ReviewEntry = { key: string; label: string };
type EntryState = { draft_revision_id: string | null; published_revision_id: string | null; scheduled_at: string | null };
type Row = ReviewEntry & { entry: EntryState; changes: Change[] | null; first: boolean };

/** `datetime-local` value for a moment, in the browser's time zone. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/**
 * Review before publishing: every entry of the page with unpublished edits, each with its
 * field-level changes since the live version. The operator keeps or leaves out each entry, then
 * publishes now or at a set time (the API publishes scheduled drafts on its own).
 */
export function PublishReview({ open, onClose, entries, beforeRun, onDone }: { open: boolean; onClose: () => void; entries: ReviewEntry[]; beforeRun?: () => Promise<unknown>; onDone?: (published: string[]) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const keys = entries.map((e) => e.key).join(",");

  useEffect(() => {
    if (!open) return;
    let live = true;
    setRows(null);
    setError(null);
    setDone(null);
    setSkip(new Set());
    (async () => {
      try {
        await beforeRun?.();
        const list = await Promise.all(
          entries.map(async (e): Promise<Row | null> => {
            const v = await api<{ entry: EntryState }>(`/v1/manage/entries/${encodeURIComponent(e.key)}`);
            const { draft_revision_id: d, published_revision_id: p } = v.entry;
            if (!d || d === p) return v.entry.scheduled_at ? { ...e, entry: v.entry, changes: [], first: false } : null;
            const changes = p ? await api<Change[]>(`/v1/manage/diff?from=${p}&to=${d}`) : null;
            return { ...e, entry: v.entry, changes, first: !p };
          }),
        );
        if (live) setRows(list.filter((x): x is Row => !!x));
      } catch (err) {
        if (live) setError(err as ApiError);
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, keys]);

  const pending = (rows ?? []).filter((r) => r.entry.draft_revision_id !== r.entry.published_revision_id);
  const chosen = pending.filter((r) => !skip.has(r.key));
  const toggle = (k: string) => setSkip((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : new Set([...s, k])));

  const run = async (fn: (r: Row) => Promise<unknown>, message: string, list: Row[] = chosen) => {
    setBusy(true);
    setError(null);
    try {
      for (const r of list) await fn(r);
      setDone(message);
      onDone?.(list.map((r) => r.key));
      onClose();
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setBusy(false);
    }
  };
  const publishNow = () => run((r) => api(`/v1/manage/entries/${encodeURIComponent(r.key)}/publish`, { body: {} }), "منتشر شد؛ سایت تا چند ثانیهٔ دیگر به‌روز می‌شود.");
  const schedule = () => {
    const iso = new Date(at).toISOString();
    return run((r) => api(`/v1/manage/entries/${encodeURIComponent(r.key)}/schedule`, { body: { at: iso } }), `انتشار برای ${when(iso)} زمان‌بندی شد.`);
  };
  const unschedule = (r: Row) => run(() => api(`/v1/manage/entries/${encodeURIComponent(r.key)}/schedule`, { body: { at: null } }), "زمان‌بندی لغو شد.", [r]);
  const minAt = localInput(new Date(Date.now() + 2 * 60_000));
  const total = chosen.reduce((n, r) => n + (r.changes?.length ?? 0), 0);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="بررسی پیش از انتشار"
      wide
      footer={
        rows && pending.length > 0 ? (
          <div className="review-foot">
            <label className="row" style={{ gap: 6 }}>
              <CalendarBlank size={16} aria-hidden />
              <span className="small">انتشار در زمان</span>
              <input type="datetime-local" dir="ltr" value={at} min={minAt} onChange={(e) => setAt(e.target.value)} aria-label="زمان انتشار" />
            </label>
            <button type="button" className="btn" disabled={!at || busy || !chosen.length || at < minAt} onClick={schedule}>
              زمان‌بندی
            </button>
            <button type="button" className="btn primary" disabled={busy || !chosen.length} onClick={publishNow}>
              <UploadSimple size={16} aria-hidden /> انتشار الان{chosen.length ? ` (${num(chosen.length)})` : ""}
            </button>
          </div>
        ) : undefined
      }
    >
      <ErrorNote error={error} />
      {done && (
        <p className="note ok" role="status">
          {done}
        </p>
      )}
      {!rows ? (
        <Loading rows={4} />
      ) : !rows.length ? (
        <p className="muted">همه‌چیز منتشر شده است؛ تغییری برای انتشار نیست.</p>
      ) : (
        <>
          {pending.length > 0 && (
            <p className="small muted">
              {num(pending.length)} بخش تغییر منتشرنشده دارد{total ? ` (${num(total)} تغییر در بخش‌های انتخاب‌شده)` : ""}. هر بخشی را که نمی‌خواهید الان منتشر شود، از انتخاب بیرون بیاورید.
            </p>
          )}
          {rows.map((r) => {
            const isPending = r.entry.draft_revision_id !== r.entry.published_revision_id;
            return (
              <section key={r.key} className="review-entry" data-off={skip.has(r.key) || undefined}>
                <header className="row" style={{ justifyContent: "space-between" }}>
                  {isPending ? (
                    <label className="row" style={{ gap: 8 }}>
                      <input type="checkbox" checked={!skip.has(r.key)} onChange={() => toggle(r.key)} />
                      <strong>{r.label}</strong>
                    </label>
                  ) : (
                    <strong>{r.label}</strong>
                  )}
                  <span className="row" style={{ gap: 6 }}>
                    {r.entry.scheduled_at && (
                      <>
                        <span className="badge accent">زمان‌بندی‌شده: {when(r.entry.scheduled_at)}</span>
                        <button type="button" className="btn sm ghost" disabled={busy} onClick={() => unschedule(r)}>
                          لغو زمان‌بندی
                        </button>
                      </>
                    )}
                    {isPending && <span className="badge warn">{r.first ? "نخستین انتشار" : `${num(r.changes?.length ?? 0)} تغییر`}</span>}
                  </span>
                </header>
                {isPending && (r.first ? <p className="small muted">این بخش هنوز هیچ نسخهٔ منتشرشده‌ای ندارد؛ کل محتوایش منتشر می‌شود.</p> : <ChangeList list={r.changes ?? []} limit={25} />)}
              </section>
            );
          })}
        </>
      )}
    </Dialog>
  );
}
