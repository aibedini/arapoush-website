"use client";

import { useState } from "react";
import { ClockCounterClockwise, UploadSimple } from "@phosphor-icons/react";
import { can, canWrite, useMe } from "@/lib/hooks";
import type { useEntry } from "@/lib/useEntry";
import { PreviewFrames } from "./PreviewFrames";
import { HistoryPanel } from "./publish/HistoryPanel";
import { PublishReview } from "./publish/PublishReview";
import { libraryId, useNotes } from "@/lib/useLibrary";
import { when } from "@/lib/fa";
import { ErrorNote } from "./ui";
import { useFeedback } from "./ux/Feedback";

const AUTO: Record<string, string> = { pending: "تغییرات ذخیره‌نشده…", saving: "در حال ذخیره…", saved: "پیش‌نویس ذخیره شد", error: "ذخیره نشد" };

/**
 * Save / publish / preview for a dedicated entry page (see lib/useEntry). With autosave on, the
 * bar shows the save state instead of a save button. «انتشار» opens the review of what changes on
 * the site (publish now or at a time); «تاریخچه» lists the versions with compare and restore.
 */
export function EntryBar({ e, type, label = "این بخش" }: { e: ReturnType<typeof useEntry>; type: string; label?: string }) {
  const me = useMe();
  const { toast } = useFeedback();
  const [frames, setFrames] = useState(false);
  const [review, setReview] = useState(false);
  const [history, setHistory] = useState(false);
  const writable = canWrite(me);
  // Phase 7: without the publish permission, «انتشار…» asks a publisher; publishers see open requests.
  const canPublish = can(me, "content.publish");
  const notes = useNotes();
  const page = `entry:${type}`;
  const requests = (notes.notes ?? []).filter((n) => n.kind === "publish" && n.page === page && !n.resolved);
  const autosave = e.auto !== "off";
  const scheduled = e.view.data?.entry.scheduled_at;
  return (
    <div className="entry-bar" role="region" aria-label="ذخیره و انتشار">
      <span className="row" style={{ gap: 6 }}>
        {autosave && e.auto !== "idle" ? (
          <span className={`badge ${e.auto === "error" ? "bad" : e.auto === "saved" && !e.unpublished ? "ok" : "warn"}`} role="status">
            {AUTO[e.auto]}
            {e.auto === "saved" && e.unpublished ? " · منتشرنشده" : ""}
          </span>
        ) : e.dirty ? (
          <span className="badge warn">تغییرات ذخیره‌نشده</span>
        ) : e.unpublished ? (
          <span className="badge warn">پیش‌نویس منتشرنشده</span>
        ) : (
          <span className="badge ok">منتشرشده و به‌روز</span>
        )}
        {scheduled && <span className="badge accent">انتشار زمان‌بندی‌شده</span>}
      </span>
      <ErrorNote error={e.act.error} />
      {e.act.done && !e.dirty && (
        <span className="small" role="status" style={{ color: "var(--ok)" }}>
          {e.act.done}
        </span>
      )}
      <span className="row" style={{ marginInlineStart: "auto" }}>
        <button type="button" className="btn sm ghost" onClick={() => setHistory(true)}>
          <ClockCounterClockwise size={16} aria-hidden /> تاریخچه
        </button>
        <button type="button" className="btn sm" disabled={e.dirty && !autosave} title={e.dirty && !autosave ? "اول ذخیره کنید" : undefined} onClick={async () => (await e.flush(), setFrames(true))}>
          پیش‌نمایش روی سایت
        </button>
        {writable && (
          <>
            {e.dirty && !autosave && (
              <button type="button" className="btn sm ghost" onClick={e.discard}>
                دور ریختن تغییرات
              </button>
            )}
            {!autosave && (
              <button type="button" className="btn sm primary" disabled={!e.dirty || e.act.busy} onClick={e.save}>
                ذخیرهٔ پیش‌نویس
              </button>
            )}
            <button type="button" className={`btn sm ${autosave ? "primary" : ""}`} disabled={(!autosave && e.dirty) || (!e.unpublished && !e.dirty && !scheduled) || e.act.busy} onClick={() => setReview(true)}>
              <UploadSimple size={16} aria-hidden /> {canPublish ? "انتشار…" : "درخواست انتشار…"}
            </button>
          </>
        )}
      </span>
      {canPublish && requests.length > 0 && (
        <span className="badge warn" role="status" title={requests.map((r) => `${r.author}${r.text ? `: ${r.text}` : ""} (${when(r.at)})`).join("\n")}>
          {requests.length.toLocaleString("fa")} درخواست انتشار از {requests.map((r) => r.author).join("، ")}
        </span>
      )}
      <PreviewFrames open={frames} onClose={() => setFrames(false)} type={type} />
      <PublishReview
        open={review}
        onClose={() => setReview(false)}
        entries={[{ key: type, label }]}
        beforeRun={e.flush}
        canPublish={canPublish}
        onRequest={async (_keys, message) => {
          const ok = await notes.update((list) => [...list, { id: libraryId("req"), page, kind: "publish", text: message, author: me?.display ?? "", at: new Date().toISOString(), entries: [type] }]);
          if (!ok) throw new Error("درخواست ذخیره نشد.");
          toast("درخواست انتشار فرستاده شد.", { tone: "ok" });
        }}
        onDone={() => {
          e.view.reload();
          toast("انجام شد؛ سایت تا چند ثانیهٔ دیگر به‌روز می‌شود.", { tone: "ok" });
          if (requests.length) void notes.update((list) => list.map((n) => (n.kind === "publish" && n.page === page && !n.resolved ? { ...n, resolved: true } : n)));
        }}
      />
      <HistoryPanel open={history} onClose={() => setHistory(false)} entries={[{ key: type, label }]} canEdit={writable} onRestored={() => e.view.reload()} />
    </div>
  );
}
