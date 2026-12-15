"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowSquareOut, Cube, Eye, LinkSimple, Plus, Trash } from "@phosphor-icons/react";
import { num } from "@/lib/fa";
import { ModelStudio } from "@/components/studio/ModelStudio";
import { neckMount, type Mount } from "@/components/studio/studioScene";
import { ClosureModels } from "@/components/ClosureModels";
import { diametersOf, freshId, linkFor, locName, type Catalogue, type Issue, type Link3d, type Loc } from "./model";
import { CheckChips, IssueList, LocFields } from "./parts";

/** A studio part as the console lists it (`GET /v1/manage/catalogue/parts`). */
export type StudioPart = { id: string; line: string; kind: string; name: Loc | null; source_name: string; status: "needs_review" | "approved" | "archived"; url: string; mounting: Mount | null; bbox: { size: number[] } };
export type StudioAssembly = { id: string; line: string; name: Loc; body?: string; shoulder?: string; closure: string };
export type StudioKind = { id: string; role: "body" | "shoulder" | "closure" | "insert" };

type Props = {
  cat: Catalogue;
  set: (fn: (c: Catalogue) => Catalogue) => void;
  disabled: boolean;
  issues: Issue[];
  parts: StudioPart[] | null;
  assemblies: StudioAssembly[];
  kinds: StudioKind[];
  onModelApproved: () => void;
};
type Preview = { title: string; closure?: StudioPart; body?: StudioPart; shoulder?: StudioPart; d?: number };

const BUILTIN_ROLE: Record<string, StudioKind["role"]> = { body: "body", shoulder: "shoulder", closure: "closure", nozzle: "closure", insert: "insert" };
const STATUS: Record<StudioPart["status"], [string, string]> = { needs_review: ["در انتظار بررسی", "warn"], approved: ["تأییدشده", "ok"], archived: ["بایگانی", ""] };
const partName = (p: StudioPart | undefined, fallback = "") => (p ? p.name?.fa || p.name?.en || p.source_name : fallback);

/**
 * The tube catalogue's 3D tab: what the 3D studio holds for the tube line (bodies, closures and
 * nozzles, assemblies), each previewed; and the links that decide what the configurator shows: this
 * closure on this shape, at these diameters and lengths, is this studio assembly. The most specific
 * link wins; without one the closure's older factory model or its parametric shape is drawn.
 */
export function StudioLinks({ cat, set, disabled, issues, parts, assemblies, kinds, onModelApproved }: Props) {
  const tubeParts = useMemo(() => (parts ?? []).filter((p) => p.line === "tube" && p.status !== "archived"), [parts]);
  const role = (p: StudioPart) => BUILTIN_ROLE[p.kind] ?? kinds.find((k) => k.id === p.kind)?.role ?? "closure";
  const bodies = tubeParts.filter((p) => role(p) === "body");
  const closures = tubeParts.filter((p) => role(p) === "closure");
  const shoulders = tubeParts.filter((p) => role(p) === "shoulder");
  const tubeAsm = assemblies.filter((a) => a.line === "tube");
  const part = (id?: string) => (id ? (parts ?? []).find((p) => p.id === id) : undefined);
  const [preview, setPreview] = useState<Preview | null>(null);
  const links = cat.links3d ?? [];
  const showAssembly = (id: string, d?: number) => {
    const a = assemblies.find((x) => x.id === id);
    if (a) setPreview({ title: locName(a.name, a.id), closure: part(a.closure), body: part(a.body), shoulder: a.body ? part(a.shoulder) : undefined, d });
  };

  const patch = (i: number, p: Partial<Link3d>) => set((c) => ({ ...c, links3d: (c.links3d ?? []).map((l, j) => (j === i ? { ...l, ...p } : l)) }));
  const add = (seed?: Partial<Link3d>) =>
    set((c) => {
      const shape = seed?.shape ?? c.shapes[0]?.id ?? "";
      const closure = seed?.closure ?? c.closures.find((x) => Object.keys(x.compat[shape] ?? {}).length)?.id ?? c.closures[0]?.id ?? "";
      const l: Link3d = { id: freshId(`${closure || "link"}-${shape}`.slice(0, 40), (c.links3d ?? []).map((x) => x.id)), shape, closure, assembly: seed?.assembly ?? tubeAsm[0]?.id ?? "", ...(seed?.diameters ? { diameters: seed.diameters } : {}) };
      return { ...c, links3d: [...(c.links3d ?? []), l] };
    });

  // Coverage: every closure × shape × diameter the catalogue offers, and whether a link shows it.
  const coverage = useMemo(() => {
    const rows: { closure: string; shape: string; total: number; linked: number; missing: number[] }[] = [];
    for (const x of cat.closures)
      for (const s of cat.shapes) {
        const ds = Object.keys(x.compat[s.id] ?? {}).map(Number).sort((a, b) => a - b);
        if (!ds.length) continue;
        const missing = ds.filter((d) => !(s.sizes[String(d)] ?? []).some((r) => linkFor(cat, { shape: s.id, closure: x.id, d, l: r.l })));
        rows.push({ closure: x.id, shape: s.id, total: ds.length, linked: ds.length - missing.length, missing });
      }
    return rows;
  }, [cat]);
  const covered = coverage.reduce((n, r) => n + r.linked, 0);
  const total = coverage.reduce((n, r) => n + r.total, 0);

  // Try a configuration: which link the configurator uses.
  const [tShape, setTShape] = useState(cat.shapes[0]?.id ?? "");
  const tDs = diametersOf(cat.shapes.find((s) => s.id === tShape));
  const [tD, setTD] = useState<string>(tDs[0] ?? "");
  const d = tDs.includes(tD) ? tD : (tDs[0] ?? "");
  const tLs = (cat.shapes.find((s) => s.id === tShape)?.sizes[d] ?? []).map((r) => r.l);
  const [tL, setTL] = useState<number>(tLs[0] ?? 0);
  const l = tLs.includes(tL) ? tL : (tLs[0] ?? 0);
  const tCl = cat.closures.filter((x) => x.compat[tShape]?.[d]);
  const [tC, setTC] = useState(tCl[0]?.id ?? "");
  const c = tCl.some((x) => x.id === tC) ? tC : (tCl[0]?.id ?? "");
  const hit = c ? linkFor(cat, { shape: tShape, closure: c, d: Number(d), l }) : undefined;

  return (
    <div className="stack">
      <div className="card">
        <div className="card-head">
          <h2>
            <Cube size={18} aria-hidden /> استودیو سه‌بعدی برای تیوب
          </h2>
          <Link className="btn sm" href="/studio?line=tube">
            <ArrowSquareOut size={16} aria-hidden /> باز کردن استودیو
          </Link>
        </div>
        <div className="card-body stack">
          <p className="small muted" style={{ margin: 0 }}>
            مدل‌ها در استودیو بارگذاری، رنگ‌آمیزی و تأیید می‌شوند و شانه و درب روی بدنه سوار می‌شوند (مونتاژ). اینجا هر مونتاژ را به درب، شکل، قطر و طول خودش لینک می‌کنید؛ پیکربندی سایت دقیقاً همان مونتاژ را نشان می‌دهد.
          </p>
          {parts === null ? (
            <p className="small muted">در حال خواندن استودیو…</p>
          ) : (
            <div className="sl-grid">
              <div className="sl-libs">
                <PartGroup title="بدنه‌ها" items={bodies} empty="هنوز بدنه‌ای برای تیوب در استودیو نیست." onPreview={(p) => setPreview({ title: partName(p), body: p })} />
                <PartGroup title="شانه‌ها" items={shoulders} empty="هنوز شانه‌ای برای تیوب در استودیو نیست." onPreview={(p) => setPreview({ title: partName(p), closure: p })} />
                <PartGroup title="درب‌ها و نازل‌ها" items={closures} empty="هنوز درب یا نازلی برای تیوب در استودیو نیست." onPreview={(p) => setPreview({ title: partName(p), closure: p })} />
                <section aria-labelledby="sl-asm">
                  <h3 id="sl-asm">مونتاژها ({num(tubeAsm.length)})</h3>
                  {tubeAsm.length === 0 ? (
                    <p className="small muted">هنوز مونتاژی نیست. در استودیو، بخش «مونتاژها»، شانه و درب را روی بدنه سوار و ذخیره کنید.</p>
                  ) : (
                    <ul className="sl-list">
                      {tubeAsm.map((a) => {
                        const used = links.filter((x) => x.assembly === a.id).length;
                        return (
                          <li key={a.id}>
                            <button type="button" onClick={() => showAssembly(a.id)} title="پیش‌نمایش سه‌بعدی">
                              <strong>{locName(a.name, a.id)}</strong>
                              <span className="small muted">
                                {partName(part(a.closure), a.closure)} ← {a.shoulder ? `${partName(part(a.shoulder), a.shoulder)} ← ` : ""}
                                {a.body ? partName(part(a.body), a.body) : "تیوب کشیده‌شده"}
                              </span>
                            </button>
                            <span className={`badge ${used ? "ok" : ""}`}>{used ? `${num(used)} لینک` : "بدون لینک"}</span>
                            <button type="button" className="btn sm ghost" disabled={disabled} onClick={() => add({ assembly: a.id })} aria-label={`لینک تازه برای ${locName(a.name, a.id)}`}>
                              <LinkSimple size={14} aria-hidden /> لینک
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
              <div className="sl-stage">
                {preview ? (
                  <ModelStudio
                    key={`${preview.closure?.id}-${preview.shoulder?.id}-${preview.body?.id}`}
                    url={preview.closure?.url ?? null}
                    mount={preview.closure?.mounting ?? null}
                    base={
                      preview.shoulder
                        ? { url: preview.shoulder.url, mount: neckMount(preview.shoulder.mounting), under: preview.body ? { url: preview.body.url, mount: preview.body.mounting, seat: preview.shoulder.mounting } : null }
                        : preview.body
                          ? { url: preview.body.url, mount: preview.body.mounting }
                          : null
                    }
                    tubeDiameter={preview.body ? null : (preview.d ?? null)}
                    title={preview.title}
                    badge={preview.body && preview.closure ? "مونتاژ" : preview.body ? "بدنه" : preview.closure && role(preview.closure) === "shoulder" ? "شانه" : "درب"}
                  />
                ) : (
                  <div className="wb-stage wb-empty">یک بدنه، شانه، درب یا مونتاژ را انتخاب کنید تا اینجا سه‌بعدی ببینید.</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>
            <LinkSimple size={18} aria-hidden /> لینک‌ها: درب + شکل + قطر + طول ← مونتاژ استودیو
          </h2>
          <button type="button" className="btn sm primary" disabled={disabled || !cat.shapes.length || !cat.closures.length} onClick={() => add()}>
            <Plus size={16} aria-hidden /> لینک تازه
          </button>
        </div>
        <div className="card-body stack">
          <IssueList issues={issues} />
          <p className="small muted" style={{ margin: 0 }}>
            قطر یا طول خالی یعنی همه. اگر چند لینک بخورد، دقیق‌ترین برنده است (با طول &gt; با قطر &gt; همه). پوشش فعلی: {num(covered)} از {num(total)} ترکیب درب، شکل و قطر.
          </p>
          {links.length === 0 && <p className="card empty">هنوز لینکی نیست؛ پیکربندی تا آن زمان مدل قدیمی کارخانه یا شکل پارامتری را نشان می‌دهد.</p>}
          {links.map((x, i) => {
            const shape = cat.shapes.find((s) => s.id === x.shape);
            const ds = diametersOf(shape).map(Number);
            const fits = new Set(Object.keys(cat.closures.find((y) => y.id === x.closure)?.compat[x.shape] ?? {}).map(Number));
            const lens = [...new Set((x.diameters?.length ? x.diameters : ds).flatMap((d) => (shape?.sizes[String(d)] ?? []).map((r) => r.l)))].sort((a, b) => a - b);
            const asm = assemblies.find((a) => a.id === x.assembly);
            return (
              <fieldset key={x.id} className="sl-link" aria-label={`لینک ${i + 1}`}>
                <legend>
                  لینک {num(i + 1)} <code dir="ltr">{x.id}</code>
                </legend>
                <div className="cm-grid-3">
                  <label className="f">
                    <span>درب</span>
                    <select value={x.closure} disabled={disabled} onChange={(e) => patch(i, { closure: e.target.value })}>
                      {cat.closures.map((y) => (
                        <option key={y.id} value={y.id}>
                          {locName(y.name, y.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="f">
                    <span>شکل تیوب</span>
                    <select value={x.shape} disabled={disabled} onChange={(e) => patch(i, { shape: e.target.value, diameters: undefined, lengths: undefined })}>
                      {cat.shapes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {locName(s.name, s.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="f">
                    <span>مونتاژ استودیو</span>
                    <select value={x.assembly} disabled={disabled} onChange={(e) => patch(i, { assembly: e.target.value })} aria-invalid={!asm || undefined}>
                      {!asm && <option value={x.assembly}>{x.assembly ? `${x.assembly} (پیدا نشد)` : "انتخاب کنید"}</option>}
                      {tubeAsm.map((a) => (
                        <option key={a.id} value={a.id}>
                          {locName(a.name, a.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <CheckChips
                  legend="قطرها"
                  hint="همه"
                  disabled={disabled}
                  options={ds.map((d) => ({ id: d, label: `Ø${d}${fits.has(d) ? "" : " (درب نمی‌نشیند)"}` }))}
                  value={x.diameters}
                  onChange={(diameters) => patch(i, { diameters: diameters?.sort(byNumN), lengths: x.lengths?.filter((len) => (diameters?.length ? diameters : ds).some((d) => (shape?.sizes[String(d)] ?? []).some((r) => r.l === len))) })}
                />
                <CheckChips legend="طول‌ها (mm)" hint="همه" disabled={disabled} options={lens.map((len) => ({ id: len, label: String(len) }))} value={x.lengths} onChange={(lengths) => patch(i, { lengths: lengths?.sort(byNumN) })} />
                <LocFields legend="یادداشت (اختیاری)" value={x.name} disabled={disabled} onChange={(name) => patch(i, { name: name.fa || name.en || name.tr ? name : undefined })} />
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className="btn sm" disabled={!asm} onClick={() => showAssembly(x.assembly, x.diameters?.[0])}>
                    <Eye size={16} aria-hidden /> پیش‌نمایش مونتاژ
                  </button>
                  <button type="button" className="btn sm ghost" disabled={disabled} onClick={() => set((c) => ({ ...c, links3d: (c.links3d ?? []).filter((_, j) => j !== i) }))} aria-label={`حذف لینک ${i + 1}`}>
                    <Trash size={16} aria-hidden /> حذف
                  </button>
                </div>
              </fieldset>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>پیکربندی چه چیزی نشان می‌دهد؟</h2>
        </div>
        <div className="card-body stack">
          <div className="cm-grid-4">
            <label className="f">
              <span>شکل</span>
              <select value={tShape} onChange={(e) => setTShape(e.target.value)}>
                {cat.shapes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {locName(s.name, s.id)}
                  </option>
                ))}
              </select>
            </label>
            <label className="f">
              <span>قطر</span>
              <select value={d} onChange={(e) => setTD(e.target.value)}>
                {tDs.map((x) => (
                  <option key={x} value={x}>
                    Ø{x}
                  </option>
                ))}
              </select>
            </label>
            <label className="f">
              <span>طول</span>
              <select value={l} onChange={(e) => setTL(Number(e.target.value))}>
                {tLs.map((x) => (
                  <option key={x} value={x}>
                    {x} mm
                  </option>
                ))}
              </select>
            </label>
            <label className="f">
              <span>درب</span>
              <select value={c} onChange={(e) => setTC(e.target.value)}>
                {tCl.map((x) => (
                  <option key={x.id} value={x.id}>
                    {locName(x.name, x.id)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="small" role="status" style={{ margin: 0 }}>
            {!c
              ? "هیچ دربی روی این قطر نمی‌نشیند."
              : hit
                ? `مونتاژ «${locName(assemblies.find((a) => a.id === hit.assembly)?.name, hit.assembly)}» از لینک ${hit.id} نشان داده می‌شود.`
                : "لینکی نمی‌خورد؛ مدل قدیمی کارخانه یا شکل پارامتری درب نشان داده می‌شود."}
          </p>
          {hit && (
            <div className="row">
              <button type="button" className="btn sm" onClick={() => showAssembly(hit.assembly, Number(d))}>
                <Eye size={16} aria-hidden /> پیش‌نمایش همین
              </button>
            </div>
          )}
          {coverage.some((r) => r.missing.length) && (
            <details>
              <summary className="small">ترکیب‌های بدون لینک ({num(total - covered)})</summary>
              <ul className="small sl-missing">
                {coverage
                  .filter((r) => r.missing.length)
                  .map((r) => (
                    <li key={`${r.closure}-${r.shape}`}>
                      {locName(cat.closures.find((x) => x.id === r.closure)?.name, r.closure)} روی {locName(cat.shapes.find((s) => s.id === r.shape)?.name, r.shape)}: {r.missing.map((d) => `Ø${d}`).join("، ")}{" "}
                      <button type="button" className="btn sm ghost" disabled={disabled} onClick={() => add({ closure: r.closure, shape: r.shape, diameters: r.missing })}>
                        <Plus size={14} aria-hidden /> لینک
                      </button>
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </div>
      </div>

      <details className="card">
        <summary className="card-head">
          <h2>مدل‌های قدیمی درب‌ها (بارگذاری مستقیم، پیش از استودیو)</h2>
        </summary>
        <div className="card-body">
          <p className="small muted">این روش قبلی هنوز کار می‌کند و جایی که لینک استودیو نیست به کار می‌رود. برای مدل تازه از استودیو استفاده کنید.</p>
          <ClosureModels onApproved={onModelApproved} />
        </div>
      </details>
    </div>
  );
}

const byNumN = (a: number, b: number) => a - b;

function PartGroup({ title, items, empty, onPreview }: { title: string; items: StudioPart[]; empty: string; onPreview: (p: StudioPart) => void }) {
  return (
    <section aria-label={title}>
      <h3>
        {title} ({num(items.length)})
      </h3>
      {items.length === 0 ? (
        <p className="small muted">{empty}</p>
      ) : (
        <ul className="sl-list">
          {items.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPreview(p)} title="پیش‌نمایش سه‌بعدی">
                <strong>{partName(p)}</strong>
                <span className="small muted" dir="ltr">
                  {p.bbox.size.map((v) => Math.round(v * 10) / 10).join(" × ")} mm
                </span>
              </button>
              <span className={`badge ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span>
              <Link className="btn sm ghost" href={`/studio?line=tube&part=${p.id}`} aria-label={`ویرایش ${partName(p)} در استودیو`}>
                ویرایش
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
