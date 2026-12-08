"use client";

import { useMemo, useState } from "react";

export type ReleaseChange = { type: string; text: string; pr?: number };
export type Release = { version: string; date: string; title: string; changes: ReleaseChange[] };

const TYPE: Record<string, [label: string, tone: string]> = {
  feat: ["ویژگی تازه", "accent"],
  fix: ["رفع اشکال", "ok"],
  perf: ["سرعت", "warn"],
  docs: ["مستندات", ""],
  chore: ["نگهداری", ""],
};
const day = new Intl.DateTimeFormat("fa-IR", { dateStyle: "full", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", timeZone: "UTC" });
const num = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const REPO = "https://github.com/aibedini/arapoush-website";
const utc = (d: string) => new Date(`${d}T00:00:00Z`);

/**
 * The platform's release history (`GET /v1/manage/releases`, permission `releases.read`): by date,
 * newest first, grouped by month and day, each change with its version and pull request; or by
 * version. Filters: change type, words, and a date range.
 */
export function ReleaseHistory({ releases }: { releases: Release[] }) {
  const [view, setView] = useState<"date" | "version">("date");
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    return releases
      .filter((r) => (!from || r.date >= from) && (!to || r.date <= to))
      .map((r) => ({ ...r, changes: r.changes.filter((c) => (!type || c.type === type) && (!words || `${c.text} ${r.title} ${r.version} ${c.pr ?? ""}`.toLowerCase().includes(words))) }))
      .filter((r) => r.changes.length > 0);
  }, [releases, type, q, from, to]);
  const count = shown.reduce((n, r) => n + r.changes.length, 0);

  // Date view: month → day → changes of every release merged that day (several versions can share a day).
  const months = useMemo(() => {
    const m = new Map<string, Map<string, Release[]>>();
    for (const r of [...shown].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))) {
      const key = r.date.slice(0, 7);
      const days = m.get(key) ?? new Map<string, Release[]>();
      days.set(r.date, [...(days.get(r.date) ?? []), r]);
      m.set(key, days);
    }
    return [...m.entries()];
  }, [shown]);

  const Item = ({ c, version }: { c: ReleaseChange; version?: string }) => {
    const [label, tone] = TYPE[c.type] ?? [c.type, ""];
    return (
      <li>
        <span className={`badge ${tone}`}>{label}</span>
        <span>
          {c.text}
          {version && (
            <>
              {" "}
              <bdi dir="ltr" className="small muted">
                v{version}
              </bdi>
            </>
          )}
          {c.pr && (
            <>
              {" "}
              <a href={`${REPO}/pull/${c.pr}`} target="_blank" rel="noopener" className="small">
                (PR {num.format(c.pr)})
              </a>
            </>
          )}
        </span>
      </li>
    );
  };

  return (
    <div className="releases">
      <div className="card">
        <div className="card-body rel-filters" role="search" aria-label="جست‌وجو در تغییرات">
          <div className="tabs rel-view" role="tablist" aria-label="نمایش">
            <button type="button" role="tab" aria-selected={view === "date"} onClick={() => setView("date")}>
              بر اساس تاریخ
            </button>
            <button type="button" role="tab" aria-selected={view === "version"} onClick={() => setView("version")}>
              بر اساس نسخه
            </button>
          </div>
          <label className="f">
            <span>نوع تغییر</span>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">همه</option>
              {Object.entries(TYPE).map(([k, [label]]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="f">
            <span>جست‌وجو</span>
            <input type="search" value={q} placeholder="مثلاً استودیو یا ۲۸" onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className="f">
            <span>از تاریخ</span>
            <input type="date" dir="ltr" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="f">
            <span>تا تاریخ</span>
            <input type="date" dir="ltr" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </label>
          <p className="small muted" role="status" style={{ margin: 0 }}>
            {num.format(count)} تغییر در {num.format(shown.length)} نسخه
          </p>
        </div>
      </div>

      {shown.length === 0 && <div className="card empty">تغییری با این فیلترها پیدا نشد.</div>}

      {view === "date"
        ? months.map(([key, days]) => (
            <section key={key} className="card" aria-labelledby={`m-${key}`}>
              <div className="card-head">
                <h2 id={`m-${key}`}>{month.format(utc(`${key}-01`))}</h2>
              </div>
              <div className="card-body rel-days">
                {[...days.entries()].map(([date, rs]) => (
                  <div key={date} className="rel-day">
                    <h3>
                      <time dateTime={date}>{day.format(utc(date))}</time>
                      {rs.map((r) => (
                        <span key={r.version} className={`badge ${r.version === releases[0]?.version ? "ok" : ""}`}>
                          <bdi dir="ltr">v{r.version}</bdi>
                          {r.version === releases[0]?.version && " · فعلی"}
                        </span>
                      ))}
                    </h3>
                    {rs.map((r) => (
                      <div key={r.version}>
                        <p className="small muted" style={{ margin: "0 0 6px" }}>
                          {r.title}
                        </p>
                        <ul>
                          {r.changes.map((c, j) => (
                            <Item key={j} c={c} version={rs.length > 1 ? r.version : undefined} />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          ))
        : shown.map((r) => (
            <section key={r.version} className="card" aria-labelledby={`v-${r.version}`}>
              <div className="card-head">
                <h2 id={`v-${r.version}`}>
                  <bdi dir="ltr">v{r.version}</bdi>
                  <span>{r.title}</span>
                </h2>
                <span className="row small muted">
                  {r.version === releases[0]?.version && <span className="badge ok">نسخهٔ فعلی</span>}
                  <time dateTime={r.date}>{day.format(utc(r.date))}</time>
                </span>
              </div>
              <div className="card-body">
                <ul>
                  {r.changes.map((c, j) => (
                    <Item key={j} c={c} />
                  ))}
                </ul>
              </div>
            </section>
          ))}
    </div>
  );
}
