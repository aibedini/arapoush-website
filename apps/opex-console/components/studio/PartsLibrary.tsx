"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ArrowsClockwise, CheckCircle, FloppyDisk, PencilSimple, Trash, UploadSimple } from "@phosphor-icons/react";
import { api, ApiError, apiUpload } from "@/lib/api";
import { num } from "@/lib/fa";
import { LookPicker, ModelStudio, type StudioHandle } from "./ModelStudio";
import { neckMount, type Axis, type Look, type ModelInfo, type Mount } from "./studioScene";
import { ErrorNote, Loading } from "../ui";
import { useFeedback } from "../ux/Feedback";

type Kind = string;
type Role = "body" | "shoulder" | "closure" | "insert";
export type KindDef = { id: string; name: Loc; role: Role; builtin?: boolean };
type Loc = { fa?: string; en?: string; tr?: string };
type Suggested = Mount & { confidence: "high" | "low" };
export type Part = {
  id: string;
  line: string;
  kind: Kind;
  name: Loc | null;
  category: string | null;
  look?: Look | null;
  closure_id: string | null;
  source_name: string;
  source_kind: "step" | "glb";
  status: "needs_review" | "approved" | "archived";
  url: string;
  bbox: { min: number[]; max: number[]; size: number[] };
  triangles: number;
  parts: number;
  simplified: boolean;
  mounting: (Mount & { thread?: string }) | null;
  suggested?: Suggested | null;
};
type Line = { id: string; name: Loc };
/**
 * A closure seated on a body, with an optional shoulder (شانه) between them (`product.parts` →
 * `assemblies`); the tube catalogue links these.
 */
export type Assembly = { id: string; line: string; name: Loc; body?: string; shoulder?: string; closure: string };
type Run = (label: string, fn: () => Promise<unknown>) => Promise<void>;

const AXES: Axis[] = ["+Y", "-Y", "+X", "-X", "+Z", "-Z"];
/** Built-in part types; operators add others (pump, dropper, …) in «انواع قطعه». */
export const BUILTIN_KINDS: KindDef[] = [
  { id: "body", name: { fa: "بدنه", en: "Body" }, role: "body", builtin: true },
  { id: "shoulder", name: { fa: "شانه", en: "Shoulder" }, role: "shoulder", builtin: true },
  { id: "closure", name: { fa: "درب", en: "Closure" }, role: "closure", builtin: true },
  { id: "nozzle", name: { fa: "نازل", en: "Nozzle" }, role: "closure", builtin: true },
  { id: "insert", name: { fa: "قطعهٔ داخلی", en: "Insert" }, role: "insert", builtin: true },
];
const ROLES: { id: Role; fa: string }[] = [
  { id: "closure", fa: "روی گلو می‌نشیند (مثل درب و نازل)" },
  { id: "body", fa: "بدنه (گلو یا لبهٔ بالا دارد)" },
  { id: "shoulder", fa: "روی بدنه می‌نشیند و گلوی خودش را دارد (مثل شانه)" },
  { id: "insert", fa: "قطعهٔ داخلی" },
];
const KindsCtx = createContext<KindDef[]>(BUILTIN_KINDS);
function useKinds() {
  const list = useContext(KindsCtx);
  const find = (k: string) => list.find((d) => d.id === k);
  return { list, label: (k: string) => find(k)?.name.fa || find(k)?.name.en || k, role: (k: string): Role => find(k)?.role ?? "closure" };
}
const STATUS: Record<Part["status"], { label: string; cls: string }> = {
  needs_review: { label: "در انتظار بررسی", cls: "warn" },
  approved: { label: "تأییدشده", cls: "ok" },
  archived: { label: "بایگانی", cls: "" },
};
/** Lines the library knows before any part is approved; others are added by typing an id. */
const KNOWN: Line[] = [
  { id: "tube", name: { fa: "تیوب چندلایه" } },
  { id: "effervescent", name: { fa: "تیوب قرص جوشان" } },
  { id: "jar", name: { fa: "ظرف‌ها" } },
];
const LINE_ID = /^[a-z][a-z0-9-]{0,31}$/;
const mm = (n: number) => `${num(Math.round(n * 10) / 10)}`;
const partName = (p: Part) => p.name?.fa || p.name?.en || p.source_name;
/** Where a part is used (`GET …/parts/:id/usage`): assemblies and the catalogue block a delete. */
type Usage = { assemblies: { id: string; name: Loc }[]; catalogue: boolean; pages: { type: string; slug: string; draft: boolean; published: boolean }[] };
const ENTRY_FA: Record<string, string> = {
  "page.home.layout": "صفحهٔ اصلی",
  "page.landings": "صفحه‌های فرود",
  "product.tube.page": "صفحهٔ تیوب",
  "product.effervescent.page": "صفحهٔ تیوب قرص جوشان",
  "page.printing": "صفحهٔ چاپ",
  "page.about": "درباره ما",
  "page.applications": "کاربردها",
  "page.blog": "مجله",
  "page.contact": "تماس",
};
const entryName = (type: string) => ENTRY_FA[type] ?? type;
const sameLook = (a?: Look | null, b?: Look | null) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Reads a file as base64, reporting progress (0–1). */
const toBase64 = (f: File, onProgress?: (p: number) => void) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

/** A body's neck top, or a closure's inner ceiling, from the box alone: a starting point. */
function fromBox(p: Part, axis: Axis, body: boolean): [number, number, number] {
  const c = p.bbox.min.map((v, i) => (v + p.bbox.max[i]!) / 2) as [number, number, number];
  const i = { X: 0, Y: 1, Z: 2 }[axis[1] as "X" | "Y" | "Z"];
  c[i] = body ? (axis[0] === "+" ? p.bbox.max[i]! : p.bbox.min[i]!) : axis[0] === "+" ? p.bbox.min[i]! : p.bbox.max[i]!;
  return c.map((v) => Math.round(v * 100) / 100) as [number, number, number];
}

/**
 * The 3D studio (S2): a workbench like the standalone prototype. The tools sit in a column beside a
 * large stage: upload STEP/GLB, pick the part of the line, name and categorise it, read its checks,
 * click pieces to give them colour and finish, seat a closure on a body of its line, compare with a
 * real photo, and approve it into `product.parts` for the site.
 */
export function PartsLibrary() {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [lines, setLines] = useState<Line[]>(KNOWN);
  const [kinds, setKinds] = useState<KindDef[]>([]);
  const [assemblies, setAssemblies] = useState<Assembly[]>([]);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [line, setLine] = useState("effervescent");
  const [current, setCurrent] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    const [list, entry] = await Promise.all([api<Part[]>("/v1/manage/catalogue/parts"), api<{ draft: { id: string; data: { lines?: Line[]; kinds?: KindDef[]; assemblies?: Assembly[] } } | null }>("/v1/manage/entries/product.parts")]);
    setParts(list);
    setDraftId(entry.draft?.id ?? null);
    setKinds(entry.draft?.data.kinds ?? []);
    setAssemblies(entry.draft?.data.assemblies ?? []);
    const known = new Map(KNOWN.map((l) => [l.id, l]));
    for (const l of entry.draft?.data.lines ?? []) known.set(l.id, l);
    for (const p of list) if (!known.has(p.line)) known.set(p.line, { id: p.line, name: { fa: p.line } });
    setLines([...known.values()]);
    return list;
  }, []);
  useEffect(() => {
    load().catch(setError);
  }, [load]);
  // ?line=tube&part=cad_… (from the tube catalogue) opens that line and part.
  useEffect(() => {
    const u = new URLSearchParams(location.search);
    const l = u.get("line");
    if (l && LINE_ID.test(l)) setLine(l);
    const p = u.get("part");
    if (p) setCurrent(p);
  }, []);

  const run: Run = async (label, fn) => {
    setBusy(label);
    setError(null);
    setDone("");
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy("");
    }
  };

  if (!parts) return error ? <ErrorNote error={error} /> : <Loading rows={4} />;
  const here = parts.filter((p) => p.line === line);
  const part = here.find((p) => p.id === current) ?? here[0] ?? null;
  const lineName = (id: string) => lines.find((l) => l.id === id)?.name.fa ?? id;
  const allKinds = [...BUILTIN_KINDS, ...kinds.filter((k) => !BUILTIN_KINDS.some((b) => b.id === k.id))];
  const roleOf = (p: Part) => allKinds.find((k) => k.id === p.kind)?.role ?? "closure";
  // What the current part can be seen seated on: a shoulder sits on bodies; a closure on bodies or shoulders.
  const bodies = here.filter((b) => b.id !== part?.id && (roleOf(b) === "body" || (roleOf(b) === "shoulder" && part != null && roleOf(part) === "closure")));
  const label = (k: string) => allKinds.find((d) => d.id === k)?.name.fa || k;

  return (
    <KindsCtx.Provider value={allKinds}>
    <div className="stack">
      <div className="row" style={{ alignItems: "end", gap: 12 }}>
        <label className="stack" style={{ gap: 4 }}>
          <span>لاین محصول</span>
          <select value={line} onChange={(e) => (setLine(e.target.value), setCurrent(null))}>
            {lines.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name.fa ?? l.id} ({num(parts.filter((p) => p.line === l.id).length)})
              </option>
            ))}
          </select>
        </label>
        <NewLine
          onAdd={(id) => {
            if (!lines.some((l) => l.id === id)) setLines((ls) => [...ls, { id, name: { fa: id } }]);
            setLine(id);
            setCurrent(null);
          }}
        />
      </div>
      {line === "tube" && (
        <p className="note small">
          بدنه‌ها، شانه‌ها، درب‌ها و نازل‌های تیوب چندلایه را اینجا بارگذاری و تأیید کنید، بعد در «مونتاژها» شانه را روی بدنه و درب را روی شانه (یا مستقیم روی بدنه) سوار کنید. در «کاتالوگ تیوب ← مدل‌های سه‌بعدی» هر مونتاژ به درب، شکل، قطر و طول خودش لینک می‌شود و پیکربندی سایت دقیقاً همان را نشان می‌دهد.
        </p>
      )}
      <ErrorNote error={error} />
      {done && (
        <p className="note ok" role="status">
          {done}
        </p>
      )}

      <div className="wb-grid">
        <div className="wb-col">
          <Upload
            line={line}
            lineName={lineName(line)}
            busy={busy}
            onUploaded={async (id) => {
              setCurrent(id);
              setDone("فایل تبدیل شد. نام، رنگ و اتصال را بررسی و بعد تأیید کنید.");
            }}
            run={run}
            setError={setError}
            reload={load}
          />
          <section className="wb-card" aria-labelledby="wb-list">
            <h2 id="wb-list">قطعه‌های {lineName(line)}</h2>
            {here.length > 0 && <p className="small muted" style={{ margin: 0 }}>برای ویرایش، جایگزینی فایل یا حذف، قطعه را انتخاب کنید.</p>}
            {here.length === 0 ? (
              <p className="small muted">هنوز قطعه‌ای نیست. فایل STEP بدنه، شانه و درب را بالا بارگذاری کنید.</p>
            ) : (
              <ul className="wb-parts">
                {here.map((p) => (
                  <li key={p.id}>
                    <button type="button" aria-current={p.id === part?.id || undefined} onClick={() => setCurrent(p.id)}>
                      <span>
                        {label(p.kind)}: {partName(p)}
                      </span>
                      <span className={`badge ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {part && <PartTools key={part.id} p={part} bodies={bodies} all={here} busy={busy} draftId={draftId} run={run} onDone={setDone} onDeleted={() => setCurrent(null)} />}
          <Assemblies
            line={line}
            parts={here}
            assemblies={assemblies}
            kinds={allKinds}
            current={part}
            draftId={draftId}
            busy={busy}
            run={run}
            onDone={setDone}
            onPreview={(a) => {
              seat(a.closure, a.shoulder ?? a.body ?? "", a.shoulder ? a.body : undefined);
              setCurrent(a.closure);
            }}
          />
          <PartKinds kinds={kinds.filter((k) => !BUILTIN_KINDS.some((b) => b.id === k.id))} parts={parts} draftId={draftId} busy={busy} run={run} onDone={setDone} />
        </div>
        <div className="wb-col">{part ? <PartStage key={part.id} p={part} bodies={bodies} all={here} /> : <div className="wb-stage wb-empty">فایل STEP یا GLB را در ستون کنار بارگذاری کنید تا اینجا سه‌بعدی ببینید.</div>}</div>
      </div>
    </div>
    </KindsCtx.Provider>
  );
}

/**
 * The edits of the current part live in one place so the stage and the tool cards stay in step:
 * the tool cards write them, the stage shows them before anything is saved.
 */
/** `bodyId`: the body (or shoulder) to show the part on; `underId`: the body under that shoulder. */
type Draft = { look: Look | null; mount: Mount | null; bodyId: string; underId?: string; selected: number | null; info: ModelInfo | null };
const drafts = new Map<string, Draft>();
const listeners = new Map<string, Set<() => void>>();
/** Bodies to show a closure on when its draft is first made (an assembly's preview). */
const seatOn = new Map<string, { body: string; under?: string }>();
/** Shows the closure seated on the body or shoulder (an assembly), now or when its stage opens. */
function seat(closure: string, body: string, under?: string) {
  const d = drafts.get(closure);
  if (!d) return void seatOn.set(closure, { body, under });
  drafts.set(closure, { ...d, bodyId: body, underId: under });
  for (const fn of listeners.get(closure) ?? []) fn();
}
function useDraft(p: Part, bodies: Part[]): [Draft, (d: Partial<Draft>) => void] {
  if (!drafts.has(p.id)) {
    const s = p.mounting ?? p.suggested ?? null;
    const seated = seatOn.get(p.id);
    seatOn.delete(p.id);
    drafts.set(p.id, { look: p.look ?? null, mount: s ? { axis: s.axis, anchorMm: s.anchorMm, neckDiameterMm: s.neckDiameterMm, ...(p.mounting?.neck ? { neck: p.mounting.neck } : {}) } : null, bodyId: seated?.body ?? bodies.find((b) => b.status === "approved")?.id ?? bodies[0]?.id ?? "", underId: seated?.under, selected: null, info: null });
  }
  const [, force] = useState(0);
  useEffect(() => {
    const set = listeners.get(p.id) ?? new Set();
    const fn = () => force((n) => n + 1);
    set.add(fn);
    listeners.set(p.id, set);
    return () => void set.delete(fn);
  }, [p.id]);
  const update = (d: Partial<Draft>) => {
    drafts.set(p.id, { ...drafts.get(p.id)!, ...d });
    for (const fn of listeners.get(p.id) ?? []) fn();
  };
  return [drafts.get(p.id)!, update];
}

/** A part's mount for seating others on it: a body's neck, or a shoulder's own neck. */
const baseOf = (b: Part, shoulder: boolean) => (shoulder ? neckMount(b.mounting) : (b.mounting ?? b.suggested ?? null));

function PartStage({ p, bodies, all }: { p: Part; bodies: Part[]; all: Part[] }) {
  const [d, set] = useDraft(p, bodies);
  const { role } = useKinds();
  const studio = useRef<StudioHandle>(null);
  const body = bodies.find((b) => b.id === d.bodyId);
  const onShoulder = !!body && role(body.kind) === "shoulder";
  // A shoulder base shows the body under it: the assembly's, else the first approved body.
  const bodyParts = all.filter((x) => role(x.kind) === "body");
  const under = onShoulder ? (bodyParts.find((x) => x.id === d.underId) ?? bodyParts.find((x) => x.status === "approved")) : undefined;
  return (
    <>
      {role(p.kind) === "body" ? (
        <ModelStudio ref={studio} url={null} title={p.id} badge={p.source_name} mount={null} base={{ url: p.url, mount: d.mount }} look={d.look} onInfo={(info) => set({ info })} />
      ) : (
        <ModelStudio
          ref={studio}
          url={p.url}
          title={p.id}
          badge={p.source_name}
          mount={d.mount}
          base={body ? { url: body.url, mount: baseOf(body, onShoulder), under: under && body.mounting ? { url: under.url, mount: under.mounting ?? under.suggested ?? null, seat: body.mounting } : null } : null}
          look={d.look}
          onSelect={(selected) => set({ selected })}
          onInfo={(info) => set({ info })}
        />
      )}
      <Compare snapshot={() => studio.current?.snapshot() ?? null} />
    </>
  );
}

/** Real photos beside the model, as in the prototype: turn the model to the photo's angle and capture. */
function Compare({ snapshot }: { snapshot: () => string | null }) {
  const [photos, setPhotos] = useState<{ name: string; url: string }[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);
  return (
    <section className="wb-card" aria-labelledby="wb-cmp">
      <h2 id="wb-cmp">مقایسه با عکس واقعی</h2>
      <label className="cm-drop">
        <span>عکس‌های واقعی محصول را اضافه کنید</span>
        <span className="small muted">فقط در همین مرورگر نگه داشته می‌شوند و جایی بارگذاری نمی‌شوند.</span>
        <input
          type="file"
          multiple
          accept="image/*"
          className="sr-only"
          aria-label="انتخاب عکس‌های واقعی"
          onChange={(e) => {
            const next = Array.from(e.target.files ?? []).map((f) => ({ name: f.name, url: URL.createObjectURL(f) }));
            setPhotos((ps) => [...ps, ...next]);
            if (!photo && next[0]) setPhoto(next[0].url);
            e.target.value = "";
          }}
        />
      </label>
      {photos.length > 0 && (
        <>
          <div className="wb-photos">
            {photos.map((ph) => (
              <button key={ph.url} type="button" aria-pressed={photo === ph.url} onClick={() => setPhoto(ph.url)} aria-label={`مقایسه با ${ph.name}`}>
                { }
                <img src={ph.url} alt="" />
              </button>
            ))}
          </div>
          <div className="wb-compare">
            <figure>
              { }
              {photo && <img src={photo} alt="عکس واقعی" />}
              <figcaption>عکس واقعی</figcaption>
            </figure>
            <figure>
              { }
              {shot ? <img src={shot} alt="نمای مدل" /> : <div className="wb-shot-empty" />}
              <figcaption>نمای مدل</figcaption>
            </figure>
          </div>
          <div className="row">
            <button type="button" className="btn sm" onClick={() => setShot(snapshot())}>
              ثبت نما از همین زاویه
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function NewLine({ onAdd }: { onAdd: (id: string) => void }) {
  const [id, setId] = useState("");
  const ok = LINE_ID.test(id);
  return (
    <form
      className="row"
      style={{ alignItems: "end", gap: 8 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onAdd(id);
        setId("");
      }}
    >
      <label className="stack" style={{ gap: 4 }}>
        <span>لاین تازه (شناسهٔ لاتین)</span>
        <input dir="ltr" value={id} placeholder="jar-cosmetic" maxLength={32} aria-invalid={(!!id && !ok) || undefined} onChange={(e) => setId(e.target.value.toLowerCase())} />
      </label>
      <button type="submit" className="btn" disabled={!ok}>
        افزودن لاین
      </button>
    </form>
  );
}

type Stage = "read" | "send" | "convert" | "check" | "preview";
type Progress = { stage: Stage; pct: number; startedAt: number };
/** Share of the bar per stage (percent). */
const STAGES = { read: { from: 0, span: 8 }, send: { from: 8, span: 42 }, convert: { from: 50, span: 45 }, preview: { from: 96, span: 4 } } as const;
const STAGE_LABEL: Record<Stage, string> = {
  read: "۱ از ۴ · خواندن فایل",
  send: "۲ از ۴ · ارسال به سرور",
  convert: "۳ از ۴ · تبدیل STEP به مدل سه‌بعدی و بهینه‌سازی",
  check: "۳ از ۴ · بررسی و بهینه‌سازی GLB",
  preview: "۴ از ۴ · آماده‌سازی پیش‌نمایش",
};
const fa = (n: number) => Math.round(n).toLocaleString("fa-IR");

/** Upload progress: stage, percent and elapsed time (the server stage is an estimate). */
function UploadProgress({ p }: { p: Progress }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const pct = Math.min(100, Math.max(0, p.pct));
  const server = p.stage === "convert" || p.stage === "check";
  const secs = (Date.now() - p.startedAt) / 1000;
  return (
    <span className="stack" style={{ gap: 6, inlineSize: "100%" }} role="status" aria-live="polite">
      <span className="row small" style={{ justifyContent: "space-between" }}>
        <span>{STAGE_LABEL[p.stage]}</span>
        <span className="mono">٪{fa(pct)}</span>
      </span>
      <progress max={100} value={pct} aria-label={`${STAGE_LABEL[p.stage]}، ${fa(pct)} درصد`} style={{ inlineSize: "100%", blockSize: 8 }} />
      {server && <span className="small muted">{secs >= 1 ? `${fa(secs)} ثانیه` : ""} · درصد این مرحله تخمینی است؛ فایل‌های بزرگ STEP تا یکی دو دقیقه طول می‌کشند.</span>}
    </span>
  );
}

function Upload({ line, lineName, busy, run, onUploaded, setError, reload }: { line: string; lineName: string; busy: string; run: Run; onUploaded: (id: string) => void; setError: (e: ApiError | null) => void; reload: () => Promise<Part[]> }) {
  const kinds = useKinds();
  const [kind, setKind] = useState<Kind>("closure");
  const [unit, setUnit] = useState<"m" | "mm">("m");
  const [drag, setDrag] = useState(false);
  const [name, setName] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  const send = (f: File | undefined) => {
    if (!f) return;
    if (!/\.(step|stp|glb)$/i.test(f.name)) return setError(new ApiError(0, "CLIENT", "فقط STEP، STP و GLB پذیرفته می‌شود. فایل SolidWorks را با Save As → STEP خروجی بگیرید."));
    setName(f.name);
    const k = /shoulder|شانه/i.test(f.name) ? "shoulder" : /body|bottle|jar|بدنه|ظرف/i.test(f.name) ? "body" : kind;
    const glb = /\.glb$/i.test(f.name);
    let timer: ReturnType<typeof setInterval> | undefined;
    void run("upload", async () => {
      try {
        setProgress({ stage: "read", pct: 0, startedAt: Date.now() });
        const data = await toBase64(f, (p) => setProgress((s) => s && { ...s, pct: p * STAGES.read.span }));
        setProgress({ stage: "send", pct: STAGES.send.from, startedAt: Date.now() });
        const created = await apiUpload<Part>("/v1/manage/catalogue/parts", { line, kind: k, name: { fa: f.name.replace(/\.(step|stp|glb)$/i, "") }, file_name: f.name, data, unit }, (p) => {
          if (p < 1) return setProgress((s) => s && s.stage === "send" ? { ...s, pct: STAGES.send.from + p * STAGES.send.span } : s);
          // Everything is on the server: conversion has no progress events, so the bar follows an
          // estimate from the file size and slows down as it nears the end (it never claims 100%).
          const startedAt = Date.now();
          const expect = (glb ? 3 : 8) + (f.size / 1_048_576) * (glb ? 0.5 : 2.5);
          setProgress({ stage: glb ? "check" : "convert", pct: STAGES.convert.from, startedAt });
          timer = setInterval(() => {
            const t = (Date.now() - startedAt) / 1000;
            setProgress((s) => s && (s.stage === "convert" || s.stage === "check") ? { ...s, pct: STAGES.convert.from + STAGES.convert.span * (1 - Math.exp(-t / expect)) } : s);
          }, 250);
        });
        clearInterval(timer);
        setProgress({ stage: "preview", pct: STAGES.preview.from, startedAt: Date.now() });
        await reload();
        setProgress({ stage: "preview", pct: 100, startedAt: Date.now() });
        onUploaded(created.id);
      } finally {
        clearInterval(timer);
        setProgress(null);
      }
    });
  };
  return (
    <section className="wb-card" aria-labelledby="wb-up">
      <h2 id="wb-up">۱. فایل سه‌بعدی برای {lineName}</h2>
      <label
        className="cm-drop"
        data-drag={drag || undefined}
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          send(e.dataTransfer.files[0]);
        }}
      >
        <UploadSimple size={26} aria-hidden />
        <strong>{progress ? name : "فایل را اینجا رها کنید یا کلیک کنید"}</strong>
        {progress ? <UploadProgress p={progress} /> : <span className="small muted">STEP، STP یا GLB · تا ۲۵ مگابایت · ابعاد دقیق از خود فایل</span>}
        <input type="file" className="sr-only" accept=".step,.stp,.glb,model/gltf-binary" aria-label="انتخاب فایل STEP یا GLB" disabled={!!busy} onChange={(e) => (send(e.target.files?.[0]), (e.target.value = ""))} />
      </label>
      <div className="row" style={{ alignItems: "center", gap: 8 }}>
        <label className="row" style={{ gap: 6 }}>
          <span className="small">نوع قطعه</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {kinds.list.map((k) => (
              <option key={k.id} value={k.id}>
                {kinds.label(k.id)}
              </option>
            ))}
          </select>
        </label>
        <label className="row" style={{ gap: 6 }}>
          <span className="small">واحد GLB</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value as "m" | "mm")}>
            <option value="m">متر</option>
            <option value="mm">میلی‌متر</option>
          </select>
        </label>
      </div>
    </section>
  );
}

function PartTools({ p, bodies, all, busy, draftId, run, onDone, onDeleted }: { p: Part; bodies: Part[]; all: Part[]; busy: string; draftId: string | null; run: Run; onDone: (s: string) => void; onDeleted: () => void }) {
  const [d, set] = useDraft(p, bodies);
  const kinds = useKinds();
  const [kind, setKind] = useState<Kind>(p.kind);
  const isBody = kinds.role(kind) === "body";
  const isShoulder = kinds.role(kind) === "shoulder";
  const onShoulder = kinds.role(bodies.find((b) => b.id === d.bodyId)?.kind ?? "") === "shoulder";
  const bodyParts = all.filter((x) => kinds.role(x.kind) === "body");
  const [fa, setFa] = useState(p.name?.fa ?? "");
  const [en, setEn] = useState(p.name?.en ?? "");
  const [category, setCategory] = useState(p.category ?? "");
  const tubeClosure = !!p.closure_id;
  const m = d.mount;
  const metaSaved = (p.name?.fa ?? "") === fa && (p.name?.en ?? "") === en && (p.category ?? "") === category && p.kind === kind && sameLook(p.look, d.look);
  const mountSaved = !!p.mounting && !!m && p.mounting.axis === m.axis && p.mounting.anchorMm.every((v, i) => v === m.anchorMm[i]) && p.mounting.neckDiameterMm === m.neckDiameterMm && JSON.stringify(p.mounting.neck ?? null) === JSON.stringify(isShoulder ? (m.neck ?? null) : (p.mounting.neck ?? null));
  // A shoulder's neck top: from the saved one, else the far end of the box from its seat.
  const neck = m?.neck;
  const neckFromBox = (): [number, number, number] => fromBox(p, m?.axis ?? "-Y", true);
  const setNeck = (patch: Partial<NonNullable<Mount["neck"]>>) => setMount({ neck: { anchorMm: neck?.anchorMm ?? neckFromBox(), neckDiameterMm: neck?.neckDiameterMm ?? 0, ...patch } });
  const ready = !!m?.neckDiameterMm && (!isShoulder || !!neck?.neckDiameterMm);
  const saveMeta = () => api(`/v1/manage/catalogue/parts/${p.id}`, { method: "PUT", body: { name: { ...(fa ? { fa } : {}), ...(en ? { en } : {}) }, category: category || null, ...(tubeClosure ? {} : { kind }), look: d.look } });
  const saveMount = () => api(`/v1/manage/catalogue/parts/${p.id}/mounting`, { method: "PUT", body: isShoulder ? m : m && { axis: m.axis, anchorMm: m.anchorMm, neckDiameterMm: m.neckDiameterMm } });
  const setMount = (patch: Partial<Mount>) => set({ mount: { axis: m?.axis ?? (isBody ? "+Y" : "-Y"), anchorMm: m?.anchorMm ?? fromBox(p, m?.axis ?? "-Y", isBody), neckDiameterMm: m?.neckDiameterMm ?? 0, ...(m?.neck ? { neck: m.neck } : {}), ...patch } });
  const approve = () =>
    run(`approve`, async () => {
      if (!metaSaved) await saveMeta();
      if (!mountSaved) await saveMount();
      await api(`/v1/manage/catalogue/parts/${p.id}/approve`, { body: { base_revision_id: draftId } });
      onDone("تأیید شد و در پیش‌نویس کتابخانهٔ قطعه‌ها ذخیره شد. برای دیده شدن در سایت، پیش‌نویس «product.parts» را در «محتوا» منتشر کنید.");
    });
  const s = p.suggested;
  const info = d.info;
  const checks: [string, string][] = [
    p.source_kind === "step" ? ["ok", "فایل CAD (STEP) است؛ ابعاد دقیق مهندسی از خود فایل آمده."] : ["ok", "فایل GLB است؛ ابعاد با واحدی که انتخاب کردید خوانده شد."],
    ["warn", "STEP فقط شکل دارد، نه رنگ و جنس. رنگ و جنس هر قطعه را در «رنگ و جنس» تعیین کنید."],
    p.triangles > 500_000 ? ["bad", "بیش از ۵۰۰ هزار مثلث؛ در موبایل کند می‌شود."] : p.triangles > 150_000 ? ["warn", "تعداد مثلث‌ها زیاد است؛ روی موبایل‌های ضعیف ممکن است کند باشد."] : ["ok", "تعداد مثلث‌ها برای سایت و موبایل مناسب است."],
    s ? [s.confidence === "high" ? "ok" : "warn", `دهانه از روی هندسه پیدا شد (${s.confidence === "high" ? "مطمئن" : "نیاز به بررسی"}): رو به ${s.axis}، قطر گلو ${mm(s.neckDiameterMm)} میلی‌متر.`] : ["warn", "دهانه‌ای در هندسه پیدا نشد؛ جهت و محل اتصال را دستی تنظیم کنید."],
  ];

  return (
    <>
      <section className="wb-card" aria-labelledby="wb-meta">
        <h2 id="wb-meta">۲. نام و دسته‌بندی</h2>
        <div className="wb-fields">
          <label>
            <span>نوع قطعه</span>
            <select value={kind} disabled={tubeClosure} title={tubeClosure ? "درب ثبت‌شده برای کاتالوگ تیوب همیشه «درب» می‌ماند." : undefined} onChange={(e) => setKind(e.target.value)}>
              {kinds.list.map((k) => (
                <option key={k.id} value={k.id}>
                  {kinds.label(k.id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>دسته‌بندی</span>
            <input dir="auto" value={category} maxLength={60} placeholder="spiral" onChange={(e) => setCategory(e.target.value)} />
          </label>
          <label>
            <span>نام فارسی</span>
            <input value={fa} maxLength={120} onChange={(e) => setFa(e.target.value)} />
          </label>
          <label>
            <span>نام انگلیسی</span>
            <input dir="ltr" value={en} maxLength={120} onChange={(e) => setEn(e.target.value)} />
          </label>
        </div>
        <div className="row">
          <button type="button" className="btn sm" disabled={metaSaved || !!busy} onClick={() => run("meta", saveMeta)}>
            <FloppyDisk size={16} aria-hidden /> ذخیرهٔ نام، دسته و رنگ
          </button>
        </div>
      </section>

      <section className="wb-card" aria-labelledby="wb-info">
        <h2 id="wb-info">مشخصات مدل</h2>
        <dl className="wb-dl">
          <dt>فایل</dt>
          <dd>{p.source_name}</dd>
          <dt>فرمت</dt>
          <dd>{p.source_kind.toUpperCase()}</dd>
          <dt>مثلث‌ها</dt>
          <dd>{p.triangles.toLocaleString("en")}</dd>
          <dt>قطعه‌ها</dt>
          <dd>{info?.meshes ?? p.parts}</dd>
          <dt>ابعاد (mm)</dt>
          <dd>{p.bbox.size.map((v) => (Math.round(v * 10) / 10).toString()).join(" × ")}</dd>
          <dt>شناسه برای سایت</dt>
          <dd>{p.id}</dd>
        </dl>
        <ul className="wb-checks">
          {checks.map(([k, t]) => (
            <li key={t} className={k}>
              <span className="wb-dot" aria-hidden />
              <span>{t}</span>
            </li>
          ))}
        </ul>
        <a className="small" href={p.url} download={`${p.id}.glb`}>
          دریافت GLB
        </a>
      </section>

      <section className="wb-card" aria-labelledby="wb-look">
        <h2 id="wb-look">۳. رنگ و جنس قطعه‌ها</h2>
        <LookPicker key={d.selected ?? "all"} look={d.look} selected={d.selected} onChange={(look) => set({ look })} />
        {!sameLook(p.look, d.look) && <p className="small muted">رنگ تازه هنوز ذخیره نشده است؛ با «ذخیرهٔ نام، دسته و رنگ» یا «تأیید» ذخیره می‌شود.</p>}
      </section>

      <section className="wb-card" aria-labelledby="wb-mount">
        <h2 id="wb-mount">۴. {isBody ? "گلوی بدنه" : isShoulder ? "نشستن روی بدنه و گلوی شانه" : "اتصال به بدنه"}</h2>
        {!isBody && (
          <label className="row" style={{ gap: 6 }}>
            <span className="small">{isShoulder ? "بدنه برای پیش‌نمایش" : "بدنه یا شانه برای پیش‌نمایش"}</span>
            <select value={d.bodyId} onChange={(e) => set({ bodyId: e.target.value })}>
              <option value="">گلوی نمونه</option>
              {bodies.map((b) => (
                <option key={b.id} value={b.id}>
                  {kinds.label(b.kind)}: {partName(b)}
                </option>
              ))}
            </select>
          </label>
        )}
        {onShoulder && bodyParts.length > 0 && (
          <label className="row" style={{ gap: 6 }}>
            <span className="small">بدنهٔ زیر شانه</span>
            <select value={d.underId ?? bodyParts.find((x) => x.status === "approved")?.id ?? ""} onChange={(e) => set({ underId: e.target.value })}>
              {bodyParts.map((b) => (
                <option key={b.id} value={b.id}>
                  {partName(b)}
                </option>
              ))}
            </select>
          </label>
        )}
        {s && (
          <button type="button" className="btn sm" onClick={() => set({ mount: { axis: s.axis, anchorMm: s.anchorMm, neckDiameterMm: s.neckDiameterMm } })}>
            استفاده از پیشنهاد هندسه
          </button>
        )}
        <div className="wb-fields">
          <label>
            <span>{isBody ? "جهت دهانه (رو به بیرون)" : isShoulder ? "جهت پایین شانه (به سمت بدنه)" : "جهت دهانه (به سمت بدنه)"}</span>
            <select dir="ltr" value={m?.axis ?? (isBody ? "+Y" : "-Y")} onChange={(e) => setMount({ axis: e.target.value as Axis })}>
              {AXES.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{isShoulder ? "قطر بدنه‌ای که روی آن می‌نشیند (mm)" : "قطر گلو (mm)"}</span>
            <input type="number" dir="ltr" step="any" min={1} max={120} value={m?.neckDiameterMm || ""} onChange={(e) => setMount({ neckDiameterMm: Number(e.target.value) })} />
          </label>
          {(["X", "Y", "Z"] as const).map((k, i) => (
            <label key={k}>
              <span>{isShoulder ? "نقطهٔ نشستن روی بدنه" : "نقطهٔ اتصال"} {k} (mm)</span>
              <input
                type="number"
                dir="ltr"
                step="any"
                value={m?.anchorMm[i] ?? ""}
                onChange={(e) => {
                  const a = [...(m?.anchorMm ?? fromBox(p, m?.axis ?? "-Y", isBody))] as [number, number, number];
                  a[i] = Number(e.target.value);
                  setMount({ anchorMm: a });
                }}
              />
            </label>
          ))}
        </div>
        {isShoulder && (
          <fieldset className="wb-fields" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small">گلوی شانه (درب اینجا می‌نشیند)</legend>
            <label>
              <span>قطر گلوی شانه (mm)</span>
              <input type="number" dir="ltr" step="any" min={1} max={120} value={neck?.neckDiameterMm || ""} onChange={(e) => setNeck({ neckDiameterMm: Number(e.target.value) })} />
            </label>
            {(["X", "Y", "Z"] as const).map((k, i) => (
              <label key={k}>
                <span>بالای گلوی شانه {k} (mm)</span>
                <input
                  type="number"
                  dir="ltr"
                  step="any"
                  value={neck?.anchorMm[i] ?? ""}
                  onChange={(e) => {
                    const a = [...(neck?.anchorMm ?? neckFromBox())] as [number, number, number];
                    a[i] = Number(e.target.value);
                    setNeck({ anchorMm: a });
                  }}
                />
              </label>
            ))}
          </fieldset>
        )}
        <p className="small muted">
          {isBody
            ? "نقطهٔ اتصال لبهٔ بالای گلوی بدنه است؛ شانه یا درب همین‌جا می‌نشیند."
            : isShoulder
              ? "شانه مثل درب روی لبهٔ بالای بدنه می‌نشیند (نقطهٔ نشستن)، و درب روی گلوی خود شانه (بالای گلو). «حلقه قطر گلو» را روشن کنید تا گلوی شانه روی صحنه دیده شود."
              : "نقطهٔ اتصال سقف داخلی درب یا نازل است، جایی که لبهٔ گلو به آن می‌رسد. با «برش نیم‌رخ» روی صحنه بررسی کنید."}
        </p>
        <div className="row">
          <button type="button" className="btn sm ghost" onClick={() => setMount({ anchorMm: fromBox(p, m?.axis ?? (isBody ? "+Y" : "-Y"), isBody) })}>
            پیشنهاد از ابعاد
          </button>
          {isShoulder && (
            <button type="button" className="btn sm ghost" onClick={() => setNeck({ anchorMm: neckFromBox() })}>
              گلوی شانه از ابعاد
            </button>
          )}
          <button type="button" className="btn sm" disabled={!ready || mountSaved || !!busy} onClick={() => run("mount", saveMount)}>
            ذخیرهٔ اتصال
          </button>
        </div>
      </section>

      <section className="wb-card" aria-labelledby="wb-ok">
        <h2 id="wb-ok">۵. تأیید برای سایت</h2>
        <p className="small">
          وضعیت: <span className={`badge ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
        </p>
        {p.status === "approved" && (
          <p className="small muted">
            در ویرایشگر بصری، بلوک «محصول سه‌بعدی» را اضافه کنید و شناسهٔ <code dir="ltr">{p.id}</code> را در فیلد {isBody ? "بدنه" : isShoulder ? "شانه" : "درب یا نازل"} بگذارید.
          </p>
        )}
        <button type="button" className="btn primary" disabled={!ready || !!busy || (p.status === "approved" && metaSaved && mountSaved)} aria-busy={busy === "approve" || undefined} onClick={approve}>
          <CheckCircle size={18} aria-hidden /> {p.status === "approved" ? "ذخیرهٔ تغییرات و تأیید دوباره" : "تأیید و افزودن به سایت (پیش‌نویس)"}
        </button>
      </section>
      <PartManage p={p} busy={busy} draftId={draftId} run={run} onDone={onDone} onDeleted={onDeleted} />
    </>
  );
}

/**
 * Replace a part's file (same id, so every link stays) or delete it. A delete first reads where the
 * part is used: assemblies and the tube catalogue block it; pages that show it are named in the
 * question, since their «محصول سه‌بعدی» block falls back to its photo once the part is gone.
 */
function PartManage({ p, busy, draftId, run, onDone, onDeleted }: { p: Part; busy: string; draftId: string | null; run: Run; onDone: (s: string) => void; onDeleted: () => void }) {
  const { confirm } = useFeedback();
  const [unit, setUnit] = useState<"m" | "mm">("m");
  const [sent, setSent] = useState<number | null>(null);
  const tubeClosure = !!p.closure_id;
  const name = partName(p);
  const replace = (f: File | undefined) => {
    if (!f) return;
    if (!/\.(step|stp|glb)$/i.test(f.name)) return void run("replace", async () => Promise.reject(new ApiError(0, "CLIENT", "فقط STEP، STP و GLB پذیرفته می‌شود.")));
    void run("replace", async () => {
      try {
        setSent(0);
        const data = await toBase64(f);
        await apiUpload(`/v1/manage/catalogue/parts/${p.id}/file`, { file_name: f.name, data, unit }, setSent, { method: "PUT" });
        onDone(`فایل «${name}» با ${f.name} جایگزین شد. شناسه و لینک‌ها همان است؛ اتصال را روی صحنه بررسی و دوباره تأیید کنید تا سایت فایل تازه را بگیرد.`);
      } finally {
        setSent(null);
      }
    });
  };
  const remove = () =>
    run("delete", async () => {
      const uses = await api<Usage>(`/v1/manage/catalogue/parts/${p.id}/usage`);
      if (uses.assemblies.length || uses.catalogue) {
        const go = await confirm({
          title: `«${name}» هنوز استفاده می‌شود`,
          body: (
            <div className="stack small" style={{ gap: 6 }}>
              <p style={{ margin: 0 }}>تا وقتی این‌ها به قطعه وصل‌اند حذف نمی‌شود. اول آن‌ها را عوض یا حذف کنید:</p>
              <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                {uses.assemblies.map((a) => (
                  <li key={a.id}>مونتاژ «{a.name.fa || a.name.en || a.id}»</li>
                ))}
                {uses.catalogue && <li>کاتالوگ تیوب (مدل سه‌بعدی یک درب)</li>}
              </ul>
            </div>
          ),
          ok: uses.assemblies.length ? "رفتن به مونتاژها" : "باشه",
        });
        if (go && uses.assemblies.length) document.getElementById("wb-asm")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const ok = await confirm({
        title: `«${name}» حذف شود؟`,
        body: (
          <div className="stack small" style={{ gap: 6 }}>
            <p style={{ margin: 0 }}>
              قطعه از فهرست استودیو برداشته می‌شود{p.status === "approved" ? " و از پیش‌نویس کتابخانهٔ قطعه‌ها هم؛ سایت تا انتشار «product.parts» همان نسخهٔ قبلی را نشان می‌دهد" : ""}.
            </p>
            {uses.pages.length > 0 && (
              <>
                <p style={{ margin: 0 }}>این صفحه‌ها بلوک «محصول سه‌بعدی» با این قطعه دارند؛ بعد از حذف، آن بلوک فقط عکسش را نشان می‌دهد (یا پنهان می‌شود). بهتر است در ویرایشگر بصری قطعهٔ دیگری برایش بگذارید:</p>
                <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                  {uses.pages.map((x) => (
                    <li key={`${x.type}/${x.slug}`}>
                      {entryName(x.type)}
                      {x.slug !== "main" ? ` (${x.slug})` : ""} · {x.published ? "روی سایت" : "پیش‌نویس"}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ),
        ok: "حذف قطعه",
        danger: true,
      });
      if (!ok) return;
      const q = draftId ? `?base_revision_id=${encodeURIComponent(draftId)}` : "";
      const r = await api<{ revision: { id: string } | null }>(`/v1/manage/catalogue/parts/${p.id}${q}`, { method: "DELETE" });
      onDeleted();
      onDone(r.revision ? `«${name}» حذف شد. برای برداشتن آن از سایت، پیش‌نویس «product.parts» را در «محتوا» منتشر کنید.` : `«${name}» حذف شد.`);
    });
  return (
    <section className="wb-card" aria-labelledby="wb-manage">
      <h2 id="wb-manage">۶. جایگزینی فایل یا حذف</h2>
      {tubeClosure ? (
        <p className="small muted">فایل این درب از «کاتالوگ تیوب ← مدل‌های درب» عوض می‌شود.</p>
      ) : (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            فایل تازهٔ همین قطعه را بگذارید: شناسه، نام، رنگ و همهٔ لینک‌ها (مونتاژها، کاتالوگ و بلوک‌های صفحه) می‌مانند و قطعه برای بررسی دوباره برمی‌گردد.
          </p>
          <div className="row" style={{ alignItems: "center", gap: 8 }}>
            <label className="btn sm" aria-disabled={!!busy || undefined}>
              <ArrowsClockwise size={16} aria-hidden /> {sent != null ? (sent < 1 ? `ارسال ٪${fa(sent * 100)}` : "در حال تبدیل…") : "جایگزینی فایل"}
              <input type="file" className="sr-only" accept=".step,.stp,.glb,model/gltf-binary" aria-label={`جایگزینی فایل ${name}`} disabled={!!busy} onChange={(e) => (replace(e.target.files?.[0]), (e.target.value = ""))} />
            </label>
            <label className="row" style={{ gap: 6 }}>
              <span className="small">واحد GLB</span>
              <select value={unit} onChange={(e) => setUnit(e.target.value as "m" | "mm")}>
                <option value="m">متر</option>
                <option value="mm">میلی‌متر</option>
              </select>
            </label>
          </div>
          {sent != null && (
            <p className="small muted" role="status" style={{ margin: 0 }}>
              {sent < 1 ? "فایل در حال ارسال است…" : "فایل رسید؛ تبدیل STEP ممکن است یکی دو دقیقه طول بکشد."}
            </p>
          )}
        </>
      )}
      <div className="row">
        <button type="button" className="btn sm danger" disabled={!!busy} aria-busy={busy === "delete" || undefined} onClick={remove}>
          <Trash size={16} aria-hidden /> حذف {name}
        </button>
      </div>
    </section>
  );
}

/** Part types: the built-in ones, and the ones operators define (a pump, a dropper, a brush…). */
function PartKinds({ kinds, parts, draftId, busy, run, onDone }: { kinds: KindDef[]; parts: Part[]; draftId: string | null; busy: string; run: Run; onDone: (s: string) => void }) {
  const [id, setId] = useState("");
  const [fa, setFa] = useState("");
  const [en, setEn] = useState("");
  const [role, setRole] = useState<Role>("closure");
  const taken = BUILTIN_KINDS.some((k) => k.id === id) || kinds.some((k) => k.id === id);
  const ok = LINE_ID.test(id) && !taken && !!fa.trim();
  const save = (next: KindDef[], msg: string) =>
    run("kinds", async () => {
      await api("/v1/manage/catalogue/parts/kinds", { method: "PUT", body: { kinds: next.map(({ id, name, role }) => ({ id, name, role })), base_revision_id: draftId } });
      onDone(msg);
    });
  // Clear the form once the new type is in the saved list (a failed save keeps what was typed).
  const count = kinds.length;
  useEffect(() => {
    setId("");
    setFa("");
    setEn("");
  }, [count]);
  const roleName = (r: Role) => ROLES.find((x) => x.id === r)?.fa ?? r;
  return (
    <section className="wb-card" aria-labelledby="wb-kinds">
      <h2 id="wb-kinds">انواع قطعه</h2>
      <p className="small muted" style={{ margin: 0 }}>
        بدنه، شانه، درب، نازل و قطعهٔ داخلی همیشه هستند. اگر قطعهٔ دیگری دارید (مثل پمپ یا قطره‌چکان)، اینجا تعریفش کنید تا در بارگذاری انتخاب شود.
      </p>
      <ul className="wb-parts">
        {BUILTIN_KINDS.map((k) => (
          <li key={k.id} className="row" style={{ justifyContent: "space-between", gap: 8 }}>
            <span>{k.name.fa}</span>
            <span className="small muted">{roleName(k.role)}</span>
          </li>
        ))}
        {kinds.map((k) => {
          const used = parts.some((p) => p.kind === k.id && p.status !== "archived");
          return (
            <li key={k.id} className="row" style={{ justifyContent: "space-between", gap: 8 }}>
              <span>
                {k.name.fa || k.id} <code dir="ltr">{k.id}</code>
              </span>
              <span className="row" style={{ gap: 6 }}>
                <span className="small muted">{roleName(k.role)}</span>
                <button
                  type="button"
                  className="btn sm ghost"
                  disabled={used || !!busy}
                  title={used ? "قطعه‌هایی از این نوع هست؛ اول نوعشان را عوض کنید." : undefined}
                  onClick={() => save(kinds.filter((x) => x.id !== k.id), `نوع «${k.name.fa || k.id}» حذف شد.`)}
                >
                  حذف {k.name.fa || k.id}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      <form
        className="stack"
        style={{ gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          const name = { fa: fa.trim(), ...(en.trim() ? { en: en.trim() } : {}) };
          void save([...kinds, { id, name, role }], `نوع «${fa.trim()}» اضافه شد و در بارگذاری قابل انتخاب است.`);
        }}
      >
        <div className="wb-fields">
          <label>
            <span>نام نوع (فارسی)</span>
            <input value={fa} maxLength={120} placeholder="پمپ" onChange={(e) => setFa(e.target.value)} />
          </label>
          <label>
            <span>نام نوع (انگلیسی)</span>
            <input dir="ltr" value={en} maxLength={120} placeholder="Pump" onChange={(e) => setEn(e.target.value)} />
          </label>
          <label>
            <span>شناسهٔ نوع (لاتین)</span>
            <input dir="ltr" value={id} maxLength={32} placeholder="pump" aria-invalid={(!!id && (!LINE_ID.test(id) || taken)) || undefined} onChange={(e) => setId(e.target.value.toLowerCase())} />
          </label>
          <label>
            <span>نقش نوع</span>
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fa}
                </option>
              ))}
            </select>
          </label>
        </div>
        {taken && <p className="small" role="alert">این شناسه قبلاً تعریف شده است.</p>}
        <div className="row">
          <button type="submit" className="btn sm" disabled={!ok || !!busy}>
            افزودن نوع قطعه
          </button>
        </div>
      </form>
    </section>
  );
}

const ASM_ID = /^[A-Za-z][A-Za-z0-9-]{0,47}$/;
const slugOf = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

/**
 * Assemblies: an approved closure (cap, nozzle, pump…) seated on an approved body of the same line,
 * optionally with an approved shoulder (شانه) between them, or alone on the drawn tube. Saved into `product.parts` → `assemblies`; the tube catalogue links each
 * one to a closure, shape, diameters and lengths, and the configurator shows exactly that assembly.
 */
function Assemblies({ line, parts, assemblies, kinds, current, draftId, busy, run, onDone, onPreview }: {
  line: string;
  parts: Part[];
  assemblies: Assembly[];
  kinds: KindDef[];
  current: Part | null;
  draftId: string | null;
  busy: string;
  run: Run;
  onDone: (s: string) => void;
  onPreview: (a: Assembly) => void;
}) {
  const role = (p: Part) => kinds.find((k) => k.id === p.kind)?.role ?? "closure";
  const ok = parts.filter((p) => p.status === "approved");
  const bodies = ok.filter((p) => role(p) === "body");
  const closures = ok.filter((p) => role(p) === "closure");
  const shoulders = ok.filter((p) => role(p) === "shoulder");
  const mine = assemblies.filter((a) => a.line === line);
  const name = (id: string | undefined) => {
    const p = parts.find((x) => x.id === id);
    return p ? partName(p) : id ? `${id} (تأییدنشده یا حذف‌شده)` : "بدون بدنه (تیوب کشیده‌شده)";
  };
  const currentBody = current ? drafts.get(current.id)?.bodyId : undefined;
  const [closure, setClosure] = useState(current && role(current) === "closure" && current.status === "approved" ? current.id : (closures[0]?.id ?? ""));
  const [body, setBody] = useState(currentBody && bodies.some((b) => b.id === currentBody) ? currentBody : (bodies[0]?.id ?? ""));
  const [shoulder, setShoulder] = useState(currentBody && shoulders.some((b) => b.id === currentBody) ? currentBody : "");
  const withShoulder = body && shoulder ? { shoulder } : {};
  const [fa, setFa] = useState("");
  const [en, setEn] = useState("");
  const [id, setId] = useState("");
  /** The assembly being edited: its id stays (the tube catalogue links it by id). */
  const [editing, setEditing] = useState<string | null>(null);
  const { confirm } = useFeedback();
  const autoId = slugOf(en) || slugOf(`${line}-${parts.find((p) => p.id === closure)?.name?.en ?? ""}`) || `${line}-assembly`;
  const finalId = editing ?? (id || autoId);
  const taken = !editing && assemblies.some((a) => a.id === finalId);
  const valid = !!closure && !!fa.trim() && ASM_ID.test(finalId) && !taken;
  const save = (next: Assembly[], msg: string) =>
    run("assemblies", async () => {
      await api("/v1/manage/catalogue/parts/assemblies", { method: "PUT", body: { assemblies: next, base_revision_id: draftId } });
      onDone(msg);
    });
  const reset = () => {
    setEditing(null);
    setFa("");
    setEn("");
    setId("");
  };
  const edit = (a: Assembly) => {
    setEditing(a.id);
    setClosure(a.closure);
    setBody(a.body ?? "");
    setShoulder(a.shoulder ?? "");
    setFa(a.name.fa ?? "");
    setEn(a.name.en ?? "");
    setId(a.id);
    onPreview(a);
    requestAnimationFrame(() => document.getElementById("wb-asm-form")?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };
  const remove = async (a: Assembly) => {
    const n = a.name.fa || a.name.en || a.id;
    const ok = await confirm({
      title: `مونتاژ «${n}» حذف شود؟`,
      body: <p className="small">قطعه‌هایش سر جایشان می‌مانند. اگر کاتالوگ تیوب به این مونتاژ لینک داده باشد، حذف انجام نمی‌شود تا اول لینک را در «کاتالوگ تیوب ← مدل‌های سه‌بعدی» بردارید.</p>,
      ok: "حذف مونتاژ",
      danger: true,
    });
    if (!ok) return;
    if (editing === a.id) reset();
    await save(assemblies.filter((x) => x.id !== a.id), `مونتاژ «${n}» حذف شد.`);
  };
  return (
    <section className="wb-card" aria-labelledby="wb-asm">
      <h2 id="wb-asm">مونتاژها (بدنه، شانه و درب)</h2>
      <p className="small muted" style={{ margin: 0 }}>
        هر مونتاژ یک درب یا نازل تأییدشده است که روی یک بدنهٔ تأییدشده سوار شده، با یک شانهٔ تأییدشده بین آن‌ها اگر بخواهید؛ جای اتصال از «گلوی بدنه»، «نشستن روی بدنه و گلوی شانه» و «اتصال به بدنه» می‌آید. کاتالوگ تیوب همین مونتاژها را به درب، شکل، قطر و طول لینک می‌کند.
      </p>
      {mine.length === 0 ? (
        <p className="small muted">هنوز مونتاژی برای این لاین نیست.</p>
      ) : (
        <ul className="wb-parts">
          {mine.map((a) => (
            <li key={a.id} className="row" style={{ justifyContent: "space-between", gap: 8 }}>
              <span className="stack" style={{ gap: 2 }}>
                <strong>{a.name.fa || a.name.en || a.id}</strong>
                <span className="small muted">
                  {name(a.closure)} ← {a.shoulder ? <>{name(a.shoulder)} ← </> : null}
                  {name(a.body)} · <code dir="ltr">{a.id}</code>
                </span>
              </span>
              <span className="row" style={{ gap: 6 }}>
                <button type="button" className="btn sm" onClick={() => onPreview(a)} aria-label={`پیش‌نمایش ${a.name.fa || a.id}`}>
                  پیش‌نمایش
                </button>
                <button type="button" className="btn sm" disabled={!!busy} aria-pressed={editing === a.id} aria-label={`ویرایش ${a.name.fa || a.id}`} onClick={() => edit(a)}>
                  <PencilSimple size={15} aria-hidden /> ویرایش
                </button>
                <button type="button" className="btn sm ghost danger" disabled={!!busy} aria-label={`حذف ${a.name.fa || a.id}`} onClick={() => void remove(a)}>
                  <Trash size={15} aria-hidden /> حذف
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {closures.length === 0 ? (
        <p className="note small">برای ساخت مونتاژ، اول یک درب یا نازل این لاین را تأیید کنید.</p>
      ) : (
        <form
          id="wb-asm-form"
          className="stack"
          style={{ gap: 8 }}
          aria-label={editing ? `ویرایش مونتاژ ${editing}` : "مونتاژ تازه"}
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            const a: Assembly = { id: finalId, line, name: { fa: fa.trim(), ...(en.trim() ? { en: en.trim() } : {}) }, ...(body ? { body } : {}), ...withShoulder, closure };
            const next = editing ? assemblies.map((x) => (x.id === editing ? a : x)) : [...assemblies, a];
            void save(next, `مونتاژ «${fa.trim()}» ذخیره شد. برای دیده شدن روی سایت، پیش‌نویس «product.parts» و کاتالوگ تیوب را منتشر کنید.`).then(reset);
          }}
        >
          {editing && (
            <p className="note small" style={{ margin: 0 }}>
              در حال ویرایش مونتاژ <code dir="ltr">{editing}</code>؛ شناسه عوض نمی‌شود تا لینک‌های کاتالوگ تیوب سر جایشان بمانند.
            </p>
          )}
          <div className="wb-fields">
            <label>
              <span>درب، نازل یا قطعهٔ رو</span>
              <select value={closure} onChange={(e) => setClosure(e.target.value)}>
                {closures.map((p) => (
                  <option key={p.id} value={p.id}>
                    {partName(p)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>بدنه</span>
              <select value={body} onChange={(e) => setBody(e.target.value)}>
                <option value="">بدون بدنه (روی تیوب کشیده‌شده)</option>
                {bodies.map((p) => (
                  <option key={p.id} value={p.id}>
                    {partName(p)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>شانه</span>
              <select value={shoulder} disabled={!body} title={!body ? "شانه روی بدنه می‌نشیند؛ اول بدنه را انتخاب کنید." : undefined} onChange={(e) => setShoulder(e.target.value)}>
                <option value="">بدون شانه (درب مستقیم روی بدنه)</option>
                {shoulders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {partName(p)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>نام مونتاژ (فارسی)</span>
              <input value={fa} maxLength={120} placeholder="فلیپ‌تاپ ۳۵ روی بدنهٔ گرد" onChange={(e) => setFa(e.target.value)} />
            </label>
            <label>
              <span>نام انگلیسی</span>
              <input dir="ltr" value={en} maxLength={120} placeholder="Flip-top 35 on round body" onChange={(e) => setEn(e.target.value)} />
            </label>
            <label>
              <span>شناسه (لاتین)</span>
              <input dir="ltr" value={id} maxLength={48} placeholder={autoId} readOnly={!!editing} aria-invalid={(!!id && !ASM_ID.test(id)) || taken || undefined} onChange={(e) => setId(e.target.value.trim())} />
            </label>
          </div>
          {taken && (
            <p className="small" role="alert">
              مونتاژی با این شناسه هست.
            </p>
          )}
          <div className="row">
            <button type="button" className="btn sm ghost" disabled={!closure} onClick={() => onPreview({ id: finalId, line, name: { fa }, closure, ...(body ? { body } : {}), ...withShoulder })}>
              پیش‌نمایش روی صحنه
            </button>
            <button type="submit" className="btn sm primary" disabled={!valid || !!busy}>
              {editing ? "ذخیرهٔ تغییرات مونتاژ" : "ذخیرهٔ مونتاژ"}
            </button>
            {editing && (
              <button type="button" className="btn sm ghost" onClick={reset}>
                انصراف از ویرایش
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
