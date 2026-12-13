"use client";

import { useState } from "react";
import { LANDING_TEMPLATES, LOCALES, landingSlug, slugProblem, type Locale } from "@arapoush/schema";
import { Dialog } from "@/components/ui";

const LANG: Record<Locale, string> = { fa: "فارسی", en: "انگلیسی", tr: "ترکی" };

export type NewLanding = { name: string; slug: string; template: string; locales: Locale[] };

/**
 * «صفحهٔ تازه» (phase 8): a landing page from a template. It starts as an unpublished draft; the
 * address is checked against the site's own pages and the other landing pages.
 */
export function NewLandingPage({ open, onClose, taken, onCreate }: { open: boolean; onClose: () => void; taken: string[]; onCreate: (page: NewLanding) => Promise<void> | void }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  /** The address follows a Latin name until it is typed by hand. */
  const [own, setOwn] = useState(false);
  const [template, setTemplate] = useState(LANDING_TEMPLATES[0]!.id);
  const [locales, setLocales] = useState<Locale[]>([]);
  const [busy, setBusy] = useState(false);
  const problem = slugProblem(slug, taken);
  const ready = name.trim() && !problem;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!ready) return;
    setBusy(true);
    try {
      await onCreate({ name: name.trim(), slug, template, locales });
      setName("");
      setSlug("");
      setOwn(false);
      setTouched(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="صفحهٔ فرود تازه" wide>
      <form className="stack new-landing" onSubmit={submit} noValidate>
        <label className="stack" style={{ gap: 4 }}>
          <span className="small" style={{ fontWeight: 600 }}>
            نام صفحه
          </span>
          <input value={name} onChange={(e) => (setName(e.target.value), !own && setSlug(landingSlug(e.target.value)))} placeholder="مثلاً پیشنهاد بهار ۱۴۰۶" required maxLength={120} />
        </label>
        <div className="stack" style={{ gap: 4 }}>
          <label className="small" style={{ fontWeight: 600 }} htmlFor="new-landing-slug-input">
            نشانی صفحه
          </label>
          <span className="slug-field" dir="ltr">
            <span className="muted">/fa/</span>
            <input id="new-landing-slug-input" value={slug} onChange={(e) => (setOwn(true), setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-")))} onBlur={() => setTouched(true)} placeholder="spring-offer" aria-invalid={touched && !!problem} aria-describedby="new-landing-slug" maxLength={60} required />
          </span>
          <span id="new-landing-slug" className={`small ${touched && problem ? "bad-text" : "muted"}`}>
            {touched && problem ? problem : "حروف کوچک انگلیسی، عدد و خط تیره. بعداً هم عوض می‌شود."}
          </span>
        </div>
        <fieldset className="stack" style={{ gap: 8 }}>
          <legend className="small" style={{ fontWeight: 600 }}>
            قالب
          </legend>
          <div className="tpl-grid">
            {LANDING_TEMPLATES.map((t) => (
              <label key={t.id} className="tpl-tile" data-on={template === t.id}>
                <input type="radio" name="landing-template" value={t.id} checked={template === t.id} onChange={() => setTemplate(t.id)} />
                <b>{t.name}</b>
                <span className="small muted">{t.note}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <legend className="small" style={{ fontWeight: 600 }}>
            زبان‌ها (هیچ‌کدام: همه)
          </legend>
          {LOCALES.map((l) => (
            <label key={l} className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={locales.includes(l)} onChange={(e) => setLocales(e.target.checked ? [...locales, l] : locales.filter((x) => x !== l))} />
              {LANG[l]}
            </label>
          ))}
        </fieldset>
        <p className="small muted">صفحه به‌صورت پیش‌نویس و منتشرنشده ساخته می‌شود. پس از چیدن بخش‌ها، در «تنظیمات صفحه» روشنش کنید و منتشر کنید.</p>
        <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="btn ghost" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? "در حال ساخت…" : "ساخت صفحه"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
