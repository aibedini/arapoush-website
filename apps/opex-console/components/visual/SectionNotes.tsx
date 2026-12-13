"use client";

import { useState } from "react";
import type { EditorNote } from "@arapoush/schema";
import { Check, ArrowCounterClockwise, Trash } from "@phosphor-icons/react";
import { when } from "@/lib/fa";

/**
 * Comments on a page or a section (phase 7): what to change, questions for the team. Anyone who can
 * edit can comment and mark a comment done; only its author removes it.
 */
export function SectionNotes({ notes, me, canEdit, onAdd, onToggle, onRemove, title }: { notes: EditorNote[]; me: string; canEdit: boolean; onAdd: (text: string) => void; onToggle: (id: string) => void; onRemove: (id: string) => void; title: string }) {
  const [text, setText] = useState("");
  const [showDone, setShowDone] = useState(false);
  const open = notes.filter((n) => !n.resolved);
  const done = notes.filter((n) => n.resolved);
  const list = showDone ? [...open, ...done] : open;
  return (
    <section className="notes" aria-label={title}>
      <h3 className="small" style={{ margin: 0 }}>
        {title} {open.length > 0 && <span className="badge warn">{open.length.toLocaleString("fa")}</span>}
      </h3>
      {list.length > 0 && (
        <ol>
          {list.map((n) => (
            <li key={n.id} data-resolved={n.resolved || undefined}>
              <span className="small muted">
                {n.author} · {when(n.at)}
              </span>
              <span style={{ whiteSpace: "pre-wrap" }}>{n.text}</span>
              {canEdit && (
                <span className="row" style={{ gap: 4 }}>
                  <button type="button" className="btn ghost sm" onClick={() => onToggle(n.id)}>
                    {n.resolved ? <ArrowCounterClockwise size={14} aria-hidden /> : <Check size={14} aria-hidden />} {n.resolved ? "باز کردن دوباره" : "انجام شد"}
                  </button>
                  {n.author === me && (
                    <button type="button" className="btn ghost icon-btn sm danger" aria-label="حذف یادداشت" onClick={() => onRemove(n.id)}>
                      <Trash size={14} aria-hidden />
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      {done.length > 0 && (
        <button type="button" className="btn ghost sm" onClick={() => setShowDone((x) => !x)} aria-pressed={showDone}>
          {showDone ? "پنهان کردن انجام‌شده‌ها" : `انجام‌شده‌ها (${done.length.toLocaleString("fa")})`}
        </button>
      )}
      {canEdit && (
        <form
          className="stack"
          style={{ gap: 4 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            onAdd(text.trim());
            setText("");
          }}
        >
          <label className="small" htmlFor="note-text">
            یادداشت تازه
          </label>
          <textarea id="note-text" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="مثلاً: عکس این بخش را با عکس تازهٔ کارخانه عوض کنیم." />
          <button type="submit" className="btn sm" disabled={!text.trim()}>
            افزودن یادداشت
          </button>
        </form>
      )}
    </section>
  );
}
