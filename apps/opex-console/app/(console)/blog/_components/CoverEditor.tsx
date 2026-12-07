"use client";

import { useEffect, useRef, useState } from "react";
import { clampCrop, COVER_ASPECT, COVER_FITS, COVER_PLACES, coverFor, type BlogImage, type CoverCrop, type CoverFit, type CoverPlace, type CoverShow, type CoverView, type CoverViews } from "@arapoush/schema";
import { previewSrc } from "@/lib/api";
import { Dialog } from "@/components/ui";
import { ImagePick } from "./BlockEditor";

const PLACE_LABEL: Record<CoverPlace, string> = { card: "کارت‌های مجله", home: "صفحهٔ اصلی", article: "سربرگ مقاله" };
const PLACE_HINT: Record<CoverPlace, string> = {
  card: "فهرست مجله، دسته‌ها و «مقاله‌های مرتبط» (کادر حدود ۱۶ به ۱۰).",
  home: "بخش «مجله» در صفحهٔ اصلی (کادر تقریباً مربع).",
  article: "بالای خود مقاله (کادر پهن، ۲ به ۱).",
};
const FIT_LABEL: Record<CoverFit, [string, string]> = {
  cover: ["پر کردن کادر (cover)", "کادر کامل پر می‌شود؛ اگر شکل کادر فرق کند، لبه‌ها بریده می‌شوند."],
  contain: ["کامل دیده شود (fit)", "کل ناحیهٔ انتخابی دیده می‌شود؛ جای خالی با رنگ زمینه پر می‌شود."],
  fill: ["کشیده (fill)", "ناحیهٔ انتخابی به اندازهٔ کادر کشیده می‌شود (ممکن است تصویر بدشکل شود)."],
  repeat: ["تکرار (repeat)", "ناحیهٔ انتخابی کنار هم تکرار می‌شود؛ برای الگو و بافت."],
};

/** Featured image, plus a dialog to crop and fit it per place (blog cards, homepage, article header). */
export function CoverEditor({ cover, views, onChange }: { cover: BlogImage | null; views: CoverViews; onChange: (cover: BlogImage | null, views: CoverViews | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CoverPlace>("card");
  const tuned = COVER_PLACES.filter((p) => views[p] && Object.keys(views[p]!).length > 0);
  const setView = (p: CoverPlace, v: CoverView | null) => {
    const next = { ...views };
    if (v && Object.keys(v).length) next[p] = v;
    else delete next[p];
    onChange(cover, Object.keys(next).length ? next : undefined);
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <ImagePick label="تصویر شاخص" value={cover} onChange={(c) => onChange(c, views)} />
      {(cover || tuned.length > 0) && (
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn sm" onClick={() => setOpen(true)}>
            کراپ و نحوهٔ نمایش در هر قسمت
          </button>
          {tuned.length > 0 && <span className="small muted">تنظیم‌شده: {tuned.map((p) => PLACE_LABEL[p]).join("، ")}</span>}
        </div>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="کراپ و نحوهٔ نمایش تصویر شاخص" wide>
        <div className="stack" style={{ gap: 12 }}>
          <div className="seg" role="group" aria-label="قسمت" style={{ justifySelf: "start" }}>
            {COVER_PLACES.map((p) => (
              <button key={p} type="button" className="btn sm" aria-pressed={place === p} onClick={() => setPlace(p)}>
                {PLACE_LABEL[p]}
              </button>
            ))}
          </div>
          <p className="small muted">{PLACE_HINT[place]} هر قسمت می‌تواند کراپ، حالت و حتی تصویر جدای خودش را داشته باشد.</p>
          <PlaceEditor key={place} place={place} cover={cover} view={views[place] ?? {}} onChange={(v) => setView(place, v)} />
        </div>
      </Dialog>
    </div>
  );
}

function PlaceEditor({ place, cover, view, onChange }: { place: CoverPlace; cover: BlogImage | null; view: CoverView; onChange: (v: CoverView | null) => void }) {
  const own = !!view.image?.src;
  const image = own ? view.image! : cover;
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(image?.width && image.height ? { w: image.width, h: image.height } : null);
  useEffect(() => setNatural(image?.width && image.height ? { w: image.width, h: image.height } : null), [image?.src, image?.width, image?.height]);
  const [lock, setLock] = useState(true);
  const fit = view.fit ?? "cover";
  const set = (patch: Partial<CoverView>) => {
    const v: CoverView = { ...view, ...patch };
    for (const k of Object.keys(v) as (keyof CoverView)[]) if (v[k] === undefined || v[k] === null) delete v[k];
    onChange(v);
  };
  // Crop shape that matches the place's frame, in fractions of this picture.
  const lockRatio = natural ? (COVER_ASPECT[place] * natural.h) / natural.w : null;
  const show = coverFor(cover, { [place]: view }, place);

  return (
    <div className="ce-grid">
      <div className="stack" style={{ gap: 10 }}>
        <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
          <legend className="small muted">تصویر این قسمت</legend>
          <label className="check small">
            <input type="radio" name={`img-${place}`} checked={!own} onChange={() => set({ image: undefined, crop: undefined })} />
            همان تصویر شاخص
          </label>
          <label className="check small">
            <input type="radio" name={`img-${place}`} checked={own} onChange={() => {
                if (!own) set({ image: cover ? { ...cover } : undefined });
              }} disabled={!cover && !own} />
            تصویر دیگری برای این قسمت
          </label>
          {own && <ImagePick label="تصویر ویژهٔ این قسمت" value={view.image ?? null} onChange={(img) => set({ image: img ?? undefined, crop: undefined })} />}
        </fieldset>

        {image?.src ? (
          <>
            <div className="row small" style={{ gap: 12 }}>
              <label className="check">
                <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
                کراپ هم‌شکل کادر این قسمت
              </label>
              <button type="button" className="btn sm ghost" onClick={() => set({ crop: undefined })} disabled={!view.crop}>
                کل تصویر (بدون کراپ)
              </button>
            </div>
            <CropArea src={previewSrc(image.src)} crop={view.crop ?? null} ratio={lock ? lockRatio : null} onLoad={(w, h) => {
                if (!natural) setNatural({ w, h });
              }} onChange={(c) => set({ crop: c })} />
            <p className="small muted">کادر را بکشید تا جابه‌جا شود و گوشه‌ها را برای تغییر اندازه. با صفحه‌کلید: جهت‌ها جابه‌جا می‌کنند و Shift + جهت‌ها اندازه را عوض می‌کنند.</p>
          </>
        ) : (
          <p className="small muted">اول تصویر شاخص را انتخاب کنید.</p>
        )}
      </div>

      <div className="stack" style={{ gap: 10 }}>
        <fieldset className="stack" style={{ gap: 4, border: 0, padding: 0, margin: 0 }}>
          <legend className="small muted">حالت نمایش</legend>
          {COVER_FITS.map((f) => (
            <label key={f} className="check small" style={{ alignItems: "flex-start" }}>
              <input type="radio" name={`fit-${place}`} checked={fit === f} onChange={() => set({ fit: f === "cover" ? undefined : f })} />
              <span>
                <strong>{FIT_LABEL[f][0]}</strong>
                <br />
                <span className="muted">{FIT_LABEL[f][1]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {(fit === "contain" || fit === "repeat") && (
          <label className="row small" style={{ gap: 8 }}>
            <span>رنگ زمینه</span>
            <input type="color" value={view.bg ?? "#f2f5f8"} onChange={(e) => set({ bg: e.target.value })} style={{ inlineSize: 48, blockSize: 30, padding: 0 }} />
            {view.bg && (
              <button type="button" className="btn sm ghost" onClick={() => set({ bg: undefined })}>
                پیش‌فرض
              </button>
            )}
          </label>
        )}
        {fit === "repeat" && (
          <label className="f">
            <span>اندازهٔ هر تکه: {Math.round(view.tile ?? 50)}٪ ارتفاع کادر</span>
            <input type="range" min={10} max={100} step={5} value={view.tile ?? 50} onChange={(e) => set({ tile: Number(e.target.value) })} />
          </label>
        )}
        <div className="stack" style={{ gap: 4 }}>
          <span className="small muted">پیش‌نمایش {PLACE_LABEL[place]}</span>
          <div className="ce-preview" style={{ aspectRatio: String(COVER_ASPECT[place]) }}>
            {show ? <CoverPreview show={show} natural={natural} /> : <span className="small muted">بدون تصویر</span>}
          </div>
          {place === "card" && (
            <>
              <span className="small muted">کارت ویژه (پهن، در صفحهٔ اول مجله)</span>
              <div className="ce-preview" style={{ aspectRatio: "1.9" }}>
                {show && <CoverPreview show={show} natural={natural} />}
              </div>
            </>
          )}
        </div>
        <button type="button" className="btn sm ghost danger" style={{ justifySelf: "start" }} onClick={() => onChange(null)} disabled={Object.keys(view).length === 0}>
          بازنشانی این قسمت
        </button>
      </div>
    </div>
  );
}

/** Drag to move, corner handles to resize; the outside is dimmed. Fractions of the picture. */
function CropArea({ src, crop, ratio, onChange, onLoad }: { src: string; crop: CoverCrop | null; ratio: number | null; onChange: (c: CoverCrop) => void; onLoad: (w: number, h: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const full: CoverCrop = { x: 0, y: 0, w: 1, h: 1 };
  /** The largest box of the locked shape centred on c. */
  const fitRatio = (c: CoverCrop): CoverCrop => {
    if (!ratio) return clampCrop(c);
    let w = c.w;
    let h = w / ratio;
    if (h > 1) {
      h = 1;
      w = ratio;
    }
    if (w > 1) {
      w = 1;
      h = 1 / ratio;
    }
    return clampCrop({ x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h });
  };
  const cur = crop ?? (ratio ? fitRatio(full) : full);
  // Locking on a crop of another shape reshapes it once.
  useEffect(() => {
    if (ratio && crop && Math.abs(crop.w / crop.h - ratio) > 0.01) onChange(fitRatio(crop));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ratio]);

  const drag = (mode: "move" | "nw" | "ne" | "sw" | "se") => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const r = box.current!.getBoundingClientRect();
    const start = { px: e.clientX, py: e.clientY, c: cur };
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - start.px) / r.width;
      const dy = (ev.clientY - start.py) / r.height;
      const c = start.c;
      if (mode === "move") return onChange(clampCrop({ ...c, x: c.x + dx, y: c.y + dy }));
      // Resize from the opposite corner.
      const ax = mode === "nw" || mode === "sw" ? c.x + c.w : c.x;
      const ay = mode === "nw" || mode === "ne" ? c.y + c.h : c.y;
      const px = Math.min(1, Math.max(0, (mode === "nw" || mode === "sw" ? c.x : c.x + c.w) + dx));
      const py = Math.min(1, Math.max(0, (mode === "nw" || mode === "ne" ? c.y : c.y + c.h) + dy));
      let w = Math.max(0.03, Math.abs(px - ax));
      let h = Math.max(0.03, Math.abs(py - ay));
      if (ratio) {
        if (w / h > ratio) w = h * ratio;
        else h = w / ratio;
        const maxW = px < ax ? ax : 1 - ax;
        const maxH = py < ay ? ay : 1 - ay;
        if (w > maxW) {
          w = maxW;
          h = w / ratio;
        }
        if (h > maxH) {
          h = maxH;
          w = h * ratio;
        }
      }
      onChange(clampCrop({ x: px < ax ? ax - w : ax, y: py < ay ? ay - h : ay, w, h }));
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  };
  const key = (e: React.KeyboardEvent) => {
    const step = 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const c = cur;
    if (e.shiftKey) {
      let w = Math.max(0.03, c.w + d[0]! + (ratio ? d[1]! * ratio : 0));
      let h = ratio ? w / ratio : Math.max(0.03, c.h + d[1]!);
      if (ratio && h > 1) {
        h = 1;
        w = ratio;
      }
      onChange(clampCrop({ ...c, w, h }));
    } else onChange(clampCrop({ ...c, x: c.x + d[0]!, y: c.y + d[1]! }));
  };
  const pct = (n: number) => `${n * 100}%`;
  return (
    <div ref={box} className="ce-crop" dir="ltr">
      <img src={src} alt="" draggable={false} onLoad={(e) => onLoad(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)} />
      <div
        className="ce-rect"
        style={{ insetInlineStart: pct(cur.x), insetBlockStart: pct(cur.y), inlineSize: pct(cur.w), blockSize: pct(cur.h) }}
        onPointerDown={drag("move")}
        onKeyDown={key}
        tabIndex={0}
        role="group"
        aria-label={`ناحیهٔ کراپ: ${Math.round(cur.w * 100)}٪ × ${Math.round(cur.h * 100)}٪ از تصویر`}
      >
        {(["nw", "ne", "sw", "se"] as const).map((h) => (
          <span key={h} className="ce-handle" data-h={h} onPointerDown={drag(h)} aria-hidden="true" />
        ))}
      </div>
    </div>
  );
}

/** The site's CoverImage, in the console: same container-unit sizing, plain img. */
function CoverPreview({ show, natural }: { show: CoverShow; natural: { w: number; h: number } | null }) {
  const W = show.image.width ?? natural?.w ?? 1600;
  const H = show.image.height ?? natural?.h ?? 900;
  const src = previewSrc(show.image.src);
  const c = show.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const r = (c.w * W) / (c.h * H);
  const inner: React.CSSProperties = { position: "absolute", width: `${100 / c.w}%`, height: `${100 / c.h}%`, insetInlineStart: `${(-c.x / c.w) * 100}%`, insetBlockStart: `${(-c.y / c.h) * 100}%` };
  const img = <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "fill", display: "block" }} />;
  const frame: React.CSSProperties = { position: "absolute", inset: 0, overflow: "hidden", containerType: "size", background: show.bg ?? undefined, direction: "ltr" };
  if (show.fit === "repeat") {
    const rows = Math.ceil(100 / show.tile);
    const count = Math.min(60, rows * (Math.min(24, Math.ceil(4 / ((show.tile / 100) * r)) + 1)));
    return (
      <div style={frame}>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexWrap: "wrap", alignContent: "flex-start" }}>
          {Array.from({ length: count }, (_, i) => (
            <div key={i} style={{ position: "relative", flex: "none", width: `${show.tile * r}cqh`, height: `${show.tile}cqh`, overflow: "hidden" }}>
              <div style={inner}>{img}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  const size =
    show.fit === "cover"
      ? { width: `max(100cqw, calc(100cqh * ${r}))`, height: `max(100cqh, calc(100cqw / ${r}))` }
      : show.fit === "contain"
        ? { width: `min(100cqw, calc(100cqh * ${r}))`, height: `min(100cqh, calc(100cqw / ${r}))` }
        : { width: "100cqw", height: "100cqh" };
  return (
    <div style={frame}>
      <div style={{ position: "absolute", insetInlineStart: "50%", insetBlockStart: "50%", translate: "-50% -50%", overflow: "hidden", ...size }}>
        <div style={inner}>{img}</div>
      </div>
    </div>
  );
}
