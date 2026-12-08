import type { Metadata } from "next";
import { PageHead } from "@/components/ui";
import data from "@/lib/releases.json";

export const metadata: Metadata = { title: "تغییرات" };

type Change = { type: string; text: string; pr?: number };
type Release = { version: string; date: string; title: string; changes: Change[] };

const TYPE: Record<string, [label: string, tone: string]> = {
  feat: ["ویژگی تازه", "accent"],
  fix: ["رفع اشکال", "ok"],
  perf: ["سرعت", "warn"],
  docs: ["مستندات", ""],
  chore: ["نگهداری", ""],
};
const day = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "UTC" });
const num = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const REPO = "https://github.com/aibedini/arapoush-website";

/** Release notes (lib/releases.json): every merge into main adds one version (docs/releases.md). */
export default function ChangesPage() {
  const releases = (data as { releases: Release[] }).releases;
  return (
    <>
      <PageHead title="تغییرات" sub={`نسخهٔ فعلی ${releases[0].version} — هر انتشار روی سرور نسخه را یک واحد بالا می‌برد.`} />
      <div className="releases">
        {releases.map((r, i) => (
          <section key={r.version} className="card" aria-labelledby={`v-${r.version}`}>
            <div className="card-head">
              <h2 id={`v-${r.version}`}>
                <bdi dir="ltr">v{r.version}</bdi>
                <span>{r.title}</span>
              </h2>
              <span className="row small muted">
                {i === 0 && <span className="badge ok">نسخهٔ فعلی</span>}
                <time dateTime={r.date}>{day.format(new Date(`${r.date}T00:00:00Z`))}</time>
              </span>
            </div>
            <div className="card-body">
              <ul>
                {r.changes.map((c, j) => {
                  const [label, tone] = TYPE[c.type] ?? [c.type, ""];
                  return (
                    <li key={j}>
                      <span className={`badge ${tone}`}>{label}</span>
                      <span>
                        {c.text}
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
                })}
              </ul>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
