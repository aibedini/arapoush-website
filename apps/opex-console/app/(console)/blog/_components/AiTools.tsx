"use client";

import { useState } from "react";
import type { BlogTranslation, Locale } from "@arapoush/schema";
import { api } from "@/lib/api";
import { Dialog } from "@/components/ui";
import { LOCALE_NAME } from "./lib";

export type AiStatus = { text: boolean; provider: "anthropic" | "deepseek" | "openai" | null; search: boolean; image: boolean };
export type Suggestion = { slug: string; keyphrase: string; keywords: string[]; tags: string[]; seoTitle: string; seoDescription: string; excerpt: string };
type Draft = { translation: Omit<BlogTranslation, "enabled">; warnings: string[] };

/** "Write with AI": an article draft from links, or from a topic the AI researches on the web. */
export function AiDraftDialog({ open, onClose, locale, status, onDraft }: { open: boolean; onClose: () => void; locale: Locale; status: AiStatus; onDraft: (d: Draft) => void }) {
  const [mode, setMode] = useState<"links" | "topic">(status.search ? "topic" : "links");
  const [links, setLinks] = useState("");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [length, setLength] = useState<"short" | "medium" | "long">("medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const d = await api<Draft>("/v1/manage/blog/ai/draft", {
        body: { locale, mode, links: links.split(/\s+/).map((x) => x.trim()).filter(Boolean), topic, notes, length },
      });
      onDraft(d);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const ready = mode === "links" ? links.trim().length > 0 : topic.trim().length > 0;
  return (
    <Dialog open={open} onClose={() => !busy && onClose()} title={`نوشتن مقاله با هوش مصنوعی (${LOCALE_NAME[locale]})`} wide>
      <div className="stack">
        <div className="tabs" role="tablist" aria-label="روش">
          <button type="button" role="tab" aria-selected={mode === "links"} onClick={() => setMode("links")}>
            از روی لینک‌ها
          </button>
          <button type="button" role="tab" aria-selected={mode === "topic"} onClick={() => setMode("topic")}>
            از روی موضوع (جست‌وجو در وب)
          </button>
        </div>
        {mode === "links" ? (
          <label className="f">
            <span>لینک صفحه‌ها (هر خط یک لینک، تا ۸ تا)</span>
            <textarea dir="ltr" rows={5} value={links} onChange={(e) => setLinks(e.target.value)} placeholder="https://…" />
          </label>
        ) : (
          <>
            {!status.search && <div className="note warn">جست‌وجوی وب فقط با سرویس Claude کار می‌کند. سرویس فعلی شما {status.provider}؛ از روش «از روی لینک‌ها» استفاده کنید یا در صفحهٔ «هوش مصنوعی» Claude را انتخاب کنید.</div>}
            <label className="f">
              <span>موضوع را توضیح دهید</span>
              <textarea rows={4} value={topic} maxLength={3000} onChange={(e) => setTopic(e.target.value)} placeholder="مثلاً: مقایسهٔ تیوب لمینیت با تیوب اکسترود برای کرم‌های دارویی؛ مزایا، هزینه و ماندگاری" />
            </label>
          </>
        )}
        <label className="f">
          <span>توضیح بیشتر برای نویسنده (اختیاری)</span>
          <textarea rows={2} value={notes} maxLength={3000} onChange={(e) => setNotes(e.target.value)} placeholder="زاویهٔ مقاله، مخاطب، محصولی که باید معرفی شود…" />
        </label>
        <label className="f">
          <span>طول مقاله</span>
          <select value={length} onChange={(e) => setLength(e.target.value as typeof length)}>
            <option value="short">کوتاه (۶۰۰ تا ۸۰۰ کلمه)</option>
            <option value="medium">متوسط (۱۲۰۰ تا ۱۵۰۰ کلمه)</option>
            <option value="long">بلند (۲۰۰۰ تا ۲۵۰۰ کلمه)</option>
          </select>
        </label>
        {error && (
          <div className="note bad" role="alert">
            {error}
          </div>
        )}
        <p className="small muted">نوشتن چند دقیقه طول می‌کشد. متن جای متن فعلی این زبان می‌نشیند ولی ذخیره نمی‌شود تا خودتان بخوانید، ویرایش کنید و «ذخیره» بزنید.</p>
        <div className="row">
          <button type="button" className="btn primary" onClick={run} disabled={busy || !ready || (mode === "topic" && !status.search)}>
            {busy ? "در حال نوشتن…" : "بنویس"}
          </button>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            انصراف
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** AI suggestions shown next to the fields they fill; each one is applied on its own or all at once. */
export function SuggestionPanel({ s, onApply, onClose }: { s: Suggestion; onApply: (part: keyof Suggestion | "all") => void; onClose: () => void }) {
  const rows: [keyof Suggestion, string, string][] = [
    ["slug", "نشانی (slug)", s.slug],
    ["keyphrase", "عبارت کلیدی اصلی", s.keyphrase],
    ["keywords", "کلمات کلیدی فرعی", s.keywords.join("، ")],
    ["tags", "برچسب‌ها", s.tags.join("، ")],
    ["seoTitle", "عنوان سئو", s.seoTitle],
    ["seoDescription", "توضیح متا", s.seoDescription],
    ["excerpt", "خلاصه", s.excerpt],
  ];
  return (
    <div className="note" role="status">
      <strong>پیشنهادهای هوش مصنوعی</strong>
      <dl className="ov-dl small" style={{ marginBlock: 6 }}>
        {rows.map(([k, label, v]) => (
          <div key={k}>
            <dt>{label}</dt>
            <dd className="row" style={{ flexWrap: "nowrap", gap: 6, justifyContent: "space-between" }}>
              <span dir={k === "slug" ? "ltr" : "auto"}>{v || "—"}</span>
              {v && (
                <button type="button" className="btn sm ghost" onClick={() => onApply(k)}>
                  اعمال
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="row">
        <button type="button" className="btn sm primary" onClick={() => onApply("all")}>
          اعمال همه
        </button>
        <button type="button" className="btn sm ghost" onClick={onClose}>
          بستن
        </button>
      </div>
    </div>
  );
}
