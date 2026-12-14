"use client";

import { LOADER_SCOPES, LOADER_STYLES, LOGO_MARK as M, loaderOf, type LoaderSettings, type LoaderStyle } from "@arapoush/schema";
import { ArrowSquareOut } from "@phosphor-icons/react";
import { EntryBar } from "@/components/EntryBar";
import { ErrorNote, Loading, PageHead } from "@/components/ui";
import { canWrite, useApi, useMe } from "@/lib/hooks";
import { useEntry } from "@/lib/useEntry";

const NAMES: Record<LoaderStyle, string> = { logo: "لوگوی سینماتیک", extrusion: "لایه‌ها", minimal: "ساده و سریع", none: "بدون لودینگ" };
const TIMES: Record<LoaderStyle, string> = { logo: "حدود ۲٫۵ تا ۳ ثانیه", extrusion: "حدود ۲٫۵ ثانیه", minimal: "حدود ۱ ثانیه", none: "بی‌درنگ" };

/** A looping thumbnail of each model (console only; the site plays the real one). */
function Thumb({ style }: { style: LoaderStyle }) {
  if (style === "none")
    return (
      <span className="lp-thumb lp-none" aria-hidden>
        <i />
        <i />
        <i />
      </span>
    );
  if (style === "extrusion")
    return (
      <span className="lp-thumb lp-extrusion" aria-hidden>
        <i />
        <i />
        <i />
      </span>
    );
  return (
    <span className={`lp-thumb lp-${style}`} aria-hidden>
      <svg viewBox={M.viewBox}>
        <path className="lp-ring" d={M.ring} pathLength={1} />
        <path className="lp-flag" d={M.flag} />
      </svg>
    </span>
  );
}

/** The site's first-visit loading screen (`global.site` → `loader`): model and where it shows. */
export default function LoaderPage() {
  const me = useMe();
  const e = useEntry("global.site");
  // The site's address for the preview link (only for operators who can read the settings).
  const settings = useApi<{ status: { env: { siteUrl: string } } }>("/v1/manage/settings");
  if (e.view.error) return <ErrorNote error={e.view.error} />;
  if (!e.data) return <Loading rows={6} />;
  const dis = !canWrite(me);
  const loader = loaderOf(e.data.loader as LoaderSettings | undefined);
  const set = (v: Partial<LoaderSettings>) => e.setData({ ...e.data!, loader: { ...loader, ...v } });
  const site = settings.data?.status.env.siteUrl?.replace(/\/$/, "");

  return (
    <>
      <PageHead title="لودینگ سایت" sub="صفحه‌ای که بازدیدکننده در اولین ورود، تا آماده شدن سایت، می‌بیند" />
      <EntryBar e={e} type="global.site" label="لودینگ سایت" />
      <div className="stack">
        <section className="card" aria-labelledby="lp-h">
          <div className="card-head">
            <h2 id="lp-h">مدل لودینگ</h2>
            {site && (
              <a className="btn sm ghost" href={`${site}/fa?loader`} target="_blank" rel="noopener">
                <ArrowSquareOut size={14} aria-hidden /> دیدن روی سایت (نسخهٔ منتشرشده)
              </a>
            )}
          </div>
          <div className="card-body stack">
            <p className="small muted">
              هر بازدیدکننده لودینگ را فقط یک بار در هر نشست می‌بیند. اگر سایت زودتر آماده شود لودینگ کوتاه می‌شود، و اگر کندتر باشد بیش از چهار ثانیه منتظر نمی‌ماند. با یک کلیک یا لمس روی آن جلو می‌رود. کسانی که در سیستم‌عامل «کاهش حرکت» را روشن کرده‌اند لودینگ نمی‌بینند.
            </p>
            <div className="lp-grid" role="radiogroup" aria-label="مدل لودینگ">
              {(Object.keys(LOADER_STYLES) as LoaderStyle[]).map((k) => (
                <label key={k} className={`lp-option ${loader.style === k ? "on" : ""}`}>
                  <input type="radio" name="loader-style" value={k} checked={loader.style === k} disabled={dis} onChange={() => set({ style: k })} />
                  <Thumb style={k} />
                  <span className="lp-text">
                    <strong>{NAMES[k]}</strong>
                    {k === "logo" && <span className="badge accent">پیشنهادی</span>}
                    <span className="small muted">{LOADER_STYLES[k]}</span>
                    <span className="small muted">مدت: {TIMES[k]}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </section>
        <section className="card" aria-labelledby="lp-scope">
          <div className="card-head">
            <h2 id="lp-scope">کجا نمایش داده شود</h2>
          </div>
          <div className="card-body stack" role="radiogroup" aria-labelledby="lp-scope">
            {(Object.keys(LOADER_SCOPES) as (keyof typeof LOADER_SCOPES)[]).map((k) => (
              <label key={k} className="row" style={{ gap: 8 }}>
                <input type="radio" name="loader-scope" value={k} checked={loader.scope === k} disabled={dis || loader.style === "none"} onChange={() => set({ scope: k })} />
                <span>{LOADER_SCOPES[k]}</span>
              </label>
            ))}
            <p className="small muted">با «اولین صفحه» کسی که از گوگل مستقیم به صفحهٔ محصول می‌آید هم لودینگ را می‌بیند. «فقط صفحهٔ اصلی» صفحه‌های داخلی را سریع‌تر نگه می‌دارد.</p>
          </div>
        </section>
      </div>
    </>
  );
}
