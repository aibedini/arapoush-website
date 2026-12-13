"use client";

import { useState } from "react";
import { ArrowCounterClockwise, Eye, UploadSimple } from "@phosphor-icons/react";
import { api, ApiError } from "@/lib/api";
import type { Change } from "@/lib/changes";
import { ago, num, when } from "@/lib/fa";
import { useApi } from "@/lib/hooks";
import { Dialog, ErrorNote, Loading } from "@/components/ui";
import { useFeedback } from "@/components/ux/Feedback";
import { ChangeList } from "./ChangeList";
import type { ReviewEntry } from "./PublishReview";

type Rev = { id: string; number: number; created_at: string; note: string | null; author: string | null; author_kind: string | null; via_cr_id: string | null; is_draft: boolean; is_published: boolean };

/**
 * Version history of the entries an editor works on: who saved each version and when, what it
 * changed, and two ways back: «بازگرداندن» copies an old version into a new draft (nothing goes
 * live until it is published), «انتشار همین نسخه» publishes it again at once (asks for step-up).
 */
export function HistoryPanel({ open, onClose, entries, canEdit, onRestored }: { open: boolean; onClose: () => void; entries: ReviewEntry[]; canEdit: boolean; onRestored?: (key: string) => void }) {
  const [key, setKey] = useState(entries[0]?.key ?? "");
  const current = entries.find((e) => e.key === key) ?? entries[0];
  const revs = useApi<Rev[]>(open && current ? `/v1/manage/entries/${encodeURIComponent(current.key)}/revisions` : null);
  const [diff, setDiff] = useState<{ rev: Rev; list: Change[] } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const { confirm, toast } = useFeedback();
  const draft = revs.data?.find((r) => r.is_draft);

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  };
  const compare = (r: Rev) =>
    guard(async () => {
      if (!draft) return;
      setDiff({ rev: r, list: await api<Change[]>(`/v1/manage/diff?from=${draft.id}&to=${r.id}`) });
    });
  const restore = async (r: Rev) => {
    if (!current || !(await confirm({ title: `نسخهٔ ${num(r.number)} به پیش‌نویس برگردد؟`, body: <p className="small">محتوای این نسخه پیش‌نویس تازه می‌شود. سایت تا وقتی منتشر نکنید عوض نمی‌شود، و نسخهٔ فعلی هم در تاریخچه می‌ماند.</p>, ok: "بازگرداندن به پیش‌نویس" }))) return;
    await guard(async () => {
      const full = await api<{ data: Record<string, unknown> }>(`/v1/manage/revisions/${encodeURIComponent(r.id)}`);
      await api(`/v1/manage/entries/${encodeURIComponent(current.key)}`, { method: "PUT", body: { data: full.data, base_revision_id: draft?.id ?? null, note: `بازگردانی نسخهٔ ${r.number}` } });
      revs.reload();
      setDiff(null);
      toast(`نسخهٔ ${num(r.number)} در پیش‌نویس گذاشته شد؛ برای نمایش روی سایت منتشر کنید.`, { tone: "ok" });
      onRestored?.(current.key);
    });
  };
  const republish = async (r: Rev) => {
    if (!current || !(await confirm({ title: `نسخهٔ ${num(r.number)} همین الان منتشر شود؟`, body: <p className="small">سایت تا چند ثانیهٔ دیگر همین نسخه را نشان می‌دهد. این کار تأیید دوبارهٔ هویت می‌خواهد.</p>, ok: "انتشار همین نسخه", danger: true }))) return;
    await guard(async () => {
      await api(`/v1/manage/entries/${encodeURIComponent(current.key)}/rollback`, { body: { revision_id: r.id } });
      revs.reload();
      toast(`نسخهٔ ${num(r.number)} دوباره منتشر شد.`, { tone: "ok" });
      onRestored?.(current.key);
    });
  };

  return (
    <Dialog open={open} onClose={onClose} title="تاریخچهٔ نسخه‌ها" wide>
      {entries.length > 1 && (
        <div className="tabs" role="tablist" aria-label="بخش">
          {entries.map((e) => (
            <button key={e.key} type="button" role="tab" aria-selected={e.key === current?.key} onClick={() => (setKey(e.key), setDiff(null))}>
              {e.label}
            </button>
          ))}
        </div>
      )}
      <ErrorNote error={error ?? revs.error} />
      {!revs.data ? (
        <Loading rows={5} />
      ) : !revs.data.length ? (
        <p className="muted">هنوز نسخه‌ای ذخیره نشده است.</p>
      ) : (
        <div className="history">
          <ol className="history-list">
            {revs.data.map((r) => (
              <li key={r.id} aria-current={diff?.rev.id === r.id || undefined}>
                <div className="history-head">
                  <strong>نسخهٔ {num(r.number)}</strong>
                  {r.is_published && <span className="badge ok">روی سایت</span>}
                  {r.is_draft && <span className="badge warn">پیش‌نویس فعلی</span>}
                </div>
                <div className="small muted" title={when(r.created_at)}>
                  {r.author ?? "سیستم"} · {ago(r.created_at)}
                </div>
                {r.note && <div className="small">{r.note}</div>}
                {!r.is_draft && (
                  <div className="row" style={{ gap: 4, marginBlockStart: 4 }}>
                    <button type="button" className="btn sm ghost" disabled={busy || !draft} onClick={() => compare(r)}>
                      <Eye size={14} aria-hidden /> مقایسه
                    </button>
                    {canEdit && (
                      <button type="button" className="btn sm ghost" disabled={busy} onClick={() => restore(r)}>
                        <ArrowCounterClockwise size={14} aria-hidden /> بازگرداندن
                      </button>
                    )}
                    {canEdit && !r.is_published && (
                      <button type="button" className="btn sm ghost" disabled={busy} onClick={() => republish(r)}>
                        <UploadSimple size={14} aria-hidden /> انتشار همین نسخه
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div className="history-diff">
            {diff ? (
              <>
                <h3 className="small" style={{ marginBlockStart: 0 }}>
                  اگر نسخهٔ {num(diff.rev.number)} برگردد، این‌ها عوض می‌شوند:
                </h3>
                <ChangeList list={diff.list} />
              </>
            ) : (
              <p className="small muted">یک نسخه را «مقایسه» کنید تا ببینید با پیش‌نویس فعلی چه فرقی دارد.</p>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
