"use client";

import { CheckCircle, LockSimple } from "@phosphor-icons/react";

/** `GET /v1/manage/license`. */
export type License = {
  mode: "unlicensed" | "licensed" | "invalid";
  licensee: string | null;
  expiresAt: string | null;
  expired: boolean;
  reason: string | null;
  modules: { key: string; label: { en: string; fa: string }; requires: string[]; licensed: boolean }[];
};

const date = (v: string) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(new Date(v));

/** The product's modules: active ones first, the rest marked with how to get them. */
export default function ModuleList({ data }: { data: License }) {
  const on = data.modules.filter((m) => m.licensed);
  const off = data.modules.filter((m) => !m.licensed);
  const name = (k: string) => data.modules.find((m) => m.key === k)?.label.fa ?? k;
  return (
    <section className="card" aria-labelledby="modules-h">
      <div className="card-head">
        <h2 id="modules-h">ماژول‌ها</h2>
        {data.mode === "licensed" && data.licensee && <span className="badge accent">{data.licensee}</span>}
      </div>
      <div className="card-body stack">
        {data.mode === "unlicensed" && <p className="muted small">هنوز مجوزی نصب نشده و همهٔ ماژول‌ها باز است.</p>}
        {data.mode === "invalid" && (
          <p className="note bad" role="alert">
            مجوز این نصب معتبر نیست، پس فقط هستهٔ کنسول کار می‌کند. با پشتیبانی تماس بگیرید.
          </p>
        )}
        {data.expiresAt && (
          <p className={data.expired ? "note bad" : "muted small"} role={data.expired ? "alert" : undefined}>
            {data.expired ? `اشتراک در ${date(data.expiresAt)} تمام شده و کنسول فقط‌خواندنی است.` : `اعتبار اشتراک تا ${date(data.expiresAt)}`}
          </p>
        )}
        <ul className="module-list" aria-label="ماژول‌های فعال">
          {on.map((m) => (
            <li key={m.key}>
              <CheckCircle size={20} weight="fill" className="ok" aria-hidden />
              <span>{m.label.fa}</span>
              <span className="badge ok">فعال</span>
            </li>
          ))}
        </ul>
        {off.length > 0 && (
          <>
            <h3 className="small muted" style={{ margin: 0 }}>
              در اشتراک شما نیست
            </h3>
            <ul className="module-list" aria-label="ماژول‌های غیرفعال">
              {off.map((m) => (
                <li key={m.key}>
                  <LockSimple size={20} className="muted" aria-hidden />
                  <span>
                    {m.label.fa}
                    {m.requires.filter((r) => r !== "core").length > 0 && (
                      <span className="small muted"> · نیازمند {m.requires.filter((r) => r !== "core").map(name).join("، ")}</span>
                    )}
                  </span>
                  <span className="badge">غیرفعال</span>
                </li>
              ))}
            </ul>
            <p className="small muted">برای فعال کردن هر ماژول با پشتیبانی تماس بگیرید؛ بعد از خرید، بدون نصب دوباره باز می‌شود.</p>
          </>
        )}
      </div>
    </section>
  );
}
