"use client";

import { createContext, useContext, useState } from "react";
import { ArrowDown, ArrowUp, CaretDown, Plus, Trash } from "@phosphor-icons/react";
import type { Field, GroupField, ImageValue, ListField, Localized, MapField } from "@arapoush/schema";
import { previewSrc } from "@/lib/api";
import { LOCALE_LABEL, num } from "@/lib/fa";
import { MediaLibrary, assetUrl, type Asset } from "./MediaLibrary";
import { Dialog } from "./ui";

const LOCALES = ["fa", "en", "tr"] as const;
type Ctx = { canEdit: boolean; superAdmin: boolean };
type Props = { field: Field; value: unknown; orig: unknown; onChange: (v: unknown) => void; name: string; path: string; ctx: Ctx };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Keys are shown as labels when the schema has none: camelCase → words. */
const nice = (k: string) => k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ");

/** Persian names for the field keys and schema labels operators meet most (falls back to the key). */
const FA: Record<string, string> = {
  title: "عنوان", subtitle: "زیرعنوان", heading: "سرتیتر", eyebrow: "برچسب بالای عنوان", lead: "متن معرفی", text: "متن", body: "متن", description: "توضیح",
  label: "برچسب", name: "نام", items: "موارد", slides: "اسلایدها", cards: "کارت‌ها", articles: "مقاله‌ها", image: "تصویر", images: "تصویرها", photo: "عکس",
  alt: "متن جایگزین", href: "پیوند", link: "پیوند", links: "پیوندها", url: "نشانی", cta: "دعوت به اقدام", button: "دکمه", buttons: "دکمه‌ها", viewAll: "دیدن همه",
  meta: "سئو (عنوان و توضیح صفحه)", nav: "منوی بالا", footer: "پانویس", contact: "اطلاعات تماس", social: "شبکه‌های اجتماعی", email: "ایمیل", phone: "تلفن",
  address: "نشانی", hero: "بخش بالای صفحه", products: "محصولات", applications: "کاربردها", partners: "مشتریان", certifications: "گواهینامه‌ها", insights: "مقاله‌ها",
  features: "ویژگی‌ها", sizes: "اندازه‌ها", caps: "درپوش‌ها", variants: "گونه‌ها", logo: "لوگو", logos: "لوگوها", date: "تاریخ", tag: "برچسب", tags: "برچسب‌ها",
  sections: "بخش‌ها", listLabel: "برچسب فهرست (برای صفحه‌خوان)", ariaLabel: "برچسب دسترس‌پذیری", enabled: "نمایش", type: "نوع", props: "محتوای بخش", tone: "زمینه", imageSide: "جای تصویر", form: "فرم (نشانی)", size: "فاصله",
  q: "پرسش", a: "پاسخ", common: "عمومی", search: "جستجو", downloads: "دانلودها", samples: "نمونه‌ها", guide: "راهنمای انتخاب", compare: "مقایسه", tech: "فناوری‌ها",
  configurator: "پیکربندی‌کننده", quote: "درخواست قیمت", note: "یادداشت", caption: "زیرنویس", value: "مقدار", unit: "واحد", id: "شناسه",
  "Block content": "محتوای بخش", "Eyebrow": "برچسب بالای عنوان", "Title": "عنوان", "Text": "متن", "Image": "تصویر", "Image side": "جای تصویر", "Background": "زمینه",
  "Button": "دکمه", "Button label": "متن دکمه", "Button link": "پیوند دکمه", "Questions": "پرسش‌ها", "Question": "پرسش", "Answer": "پاسخ",
  // Phase 5 blocks and phase 3 section look.
  "Gallery pictures": "تصویرهای گالری", "Picture": "تصویر", "Caption": "زیرنویس", "Columns": "تعداد ستون", "Figures": "عددها", "Figure (e.g. 20+)": "عدد (مثلاً ۲۰+)", "What it counts": "توضیح عدد",
  "Logos": "لوگوها", "Logo": "لوگو", "Name": "نام", "Quotes": "نقل‌قول‌ها", "Quote": "نقل‌قول", "Role and company": "سمت و شرکت", "Photo": "عکس",
  "Video file (/media/… or /videos/…, MP4 or WebM)": "فایل ویدیو (/media/… یا /videos/…، MP4 یا WebM)", "Tabs": "تب‌ها", "Tab title": "عنوان تب",
  "Column titles": "عنوان ستون‌ها", "Column": "ستون", "Rows": "ردیف‌ها", "Row": "ردیف", "Cells (in column order)": "خانه‌ها (به ترتیب ستون‌ها)", "Cell": "خانه",
  "Milestones": "رویدادها", "Year or date": "سال یا تاریخ", "Section look": "ظاهر بخش", "Form address (slug)": "فرم (نشانی)",
  "Space": "اندازهٔ فاصله", "Sections": "بخش‌ها", "Section type": "نوع بخش",
  // product3d: the 3D studio's parts.
  "Show (3D, industrial photo or both)": "نمایش (سه‌بعدی، عکس صنعتی یا هر دو)", "Body (part id from the 3D studio)": "بدنه (شناسهٔ قطعه از استودیو سه‌بعدی)",
  "Shoulder (part id from the 3D studio)": "شانه (شناسهٔ قطعه از استودیو سه‌بعدی)", "Closure or nozzle (part id from the 3D studio)": "درب یا نازل (شناسهٔ قطعه از استودیو سه‌بعدی)",
  "Search and sharing (SEO)": "سئو و اشتراک‌گذاری", "Search title": "عنوان در نتایج جست‌وجو", "Search description": "توضیح در نتایج جست‌وجو",
  "Hero: glass, tube and tablets": "صحنهٔ اول: لیوان، تیوب و قرص‌ها", "Show the glass of water": "نمایش لیوان آب",
  "Glass size (% of the drawn glass)": "اندازهٔ کلی لیوان (٪)", "Glass height (%)": "ارتفاع لیوان (٪)", "Glass diameter (%)": "قطر لیوان (٪)",
  "Glass position, sideways (% of the tube height)": "جای لیوان: چپ و راست", "Glass position, front and back (% of the tube height)": "جای لیوان: جلو و عقب",
  "Tube size on stage (%)": "اندازهٔ کلی تیوب روی صحنه (٪)", "Tube height on stage (% of the real height)": "ارتفاع تیوب روی صحنه (٪ ارتفاع واقعی)",
  "Tube diameter on stage (% of the real diameter)": "قطر تیوب روی صحنه (٪ قطر واقعی)", "Tube position in the hero, sideways (% of its height)": "جای تیوب: چپ و راست",
  "Tube position in the hero, up and down (% of its height)": "جای تیوب: بالا و پایین", "Tablet thickness (% of the tube diameter)": "ضخامت قرص (٪ قطر تیوب)",
  "Tablet diameter (% of the tube's bore)": "قطر قرص (٪ دهانهٔ داخلی تیوب)", "Tablets in the tube (0: as many as fit)": "تعداد قرص در تیوب (۰: هر چند تا جا شود)",
  "Tablet colour (hex)": "رنگ قرص (hex)", "Tablet speckle colour (hex)": "رنگ دانه‌های قرص (hex)",
  "Directions buttons": "دکمه‌های مسیریابی", "Map app": "اپ نقشه", "Button text": "متن دکمه", "Link": "پیوند",
  "Pictures": "تصویرهای کارت (یک یا دو تایی)", "Digits of the numbers": "ارقام شماره‌ها", "Locations style": "چیدمان مکان‌ها",
  "Share image (Open Graph)": "تصویر اشتراک‌گذاری (Open Graph)", "Hide from search engines (noindex)": "پنهان از موتورهای جست‌وجو (noindex)",
};
const ENUM_FA: Record<string, string> = { start: "سمت شروع", end: "سمت پایان", light: "روشن", dark: "تیره", s: "کم", m: "متوسط", l: "زیاد", richText: "متن", imageText: "تصویر و متن", cta: "دعوت به اقدام", faq: "پرسش‌های پرتکرار", form: "فرم", spacer: "فاصله", product3d: "محصول سه‌بعدی", gallery: "گالری تصویر", stats: "آمار و ارقام", logos: "لوگوها", testimonial: "نظر مشتری", video: "ویدیو", tabs: "تب‌ها", compare: "جدول مقایسه", timeline: "خط زمانی", both: "سه‌بعدی و عکس", model: "فقط سه‌بعدی", photo: "فقط عکس", hero: "اسلایدر", products: "محصولات", applications: "کاربردها", insights: "مقاله‌ها", partners: "مشتریان", certifications: "گواهینامه‌ها", mapAndPhoto: "نقشه و عکس (دوتایی)", map: "فقط نقشه", latin: "ارقام انگلیسی (021)", persian: "ارقام فارسی (۰۲۱)", google: "گوگل‌مپ", neshan: "نشان", balad: "بلد", waze: "ویز", apple: "اپل مپ", osm: "اوپن‌استریت‌مپ", other: "اپ یا سایت دیگر" };
export const faLabel = (key: string, schemaLabel?: string) => (schemaLabel && FA[schemaLabel]) || FA[key] || schemaLabel || nice(key);

/** Which language(s) the localized inputs show: one at a time keeps long forms readable. */
export type LocaleView = "all" | "fa" | "en" | "tr";
export const LocaleViewContext = createContext<LocaleView>("all");
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** A blank value with the right shape, for new list items. */
export function blank(f: Field): unknown {
  switch (f.kind) {
    case "text":
      return f.localized ? {} : "";
    case "url":
      return f.localized ? {} : "";
    case "number":
      return f.min ?? 0;
    case "boolean":
      return false;
    case "enum":
      return f.values[0] ?? "";
    case "image":
      return f.path ? "" : f.perLocale ? { default: { src: "" } } : { src: "" };
    case "file":
      return { src: "" };
    case "list":
      return [];
    case "group":
      return Object.fromEntries(Object.entries(f.fields).map(([k, c]) => [k, blank(c)]));
    case "map":
      return {};
  }
}

/** Entries keyed by data (diameters, shape ids): one nested editor per key, add and remove keys. */
function MapEditor({ f, value, orig, onChange, path, ctx, disabled, name }: { f: MapField; value: unknown; orig: unknown; onChange: (v: unknown) => void; path: string; ctx: Ctx; disabled: boolean; name: string }) {
  const v = obj(value);
  const o = obj(orig);
  const [key, setKey] = useState("");
  const re = f.keyPattern ? new RegExp(f.keyPattern) : null;
  const keys = Object.keys(v).sort((a, b) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? Number(a) - Number(b) : a.localeCompare(b)));
  const valid = !!key && !(key in v) && (!re || re.test(key));
  const keyName = f.keyLabel ?? "کلید";
  return (
    <div className="stack" style={{ gap: 6 }}>
      {keys.length === 0 && <span className="small muted">خالی</span>}
      {keys.map((k) => (
        <details key={k} className="list-item">
          <summary className="li-head">
            <span>
              {keyName}: <code dir="ltr">{k}</code>
            </span>
            {!same(v[k], o[k]) && <span className="badge warn">تغییر کرده</span>}
          </summary>
          <div className="li-body">
            <FieldEditor field={f.of} value={v[k]} orig={o[k]} name={k} path={`${path}/${k}`} ctx={ctx} inList onChange={(x) => onChange({ ...v, [k]: x })} />
            {!disabled && (
              <button
                type="button"
                className="btn ghost small"
                onClick={() => onChange(Object.fromEntries(Object.entries(v).filter(([x]) => x !== k)))}
              >
                <Trash size={14} aria-hidden /> حذف {keyName} {k}
              </button>
            )}
          </div>
        </details>
      ))}
      {!disabled && (
        <div className="row" style={{ gap: 8 }}>
          <input dir="ltr" style={{ maxInlineSize: 160 }} value={key} aria-label={`${keyName} تازه برای ${name}`} placeholder={keyName} onChange={(e) => setKey(e.target.value.trim())} />
          <button type="button" className="btn ghost small" disabled={!valid} onClick={() => (onChange({ ...v, [key]: blank(f.of) }), setKey(""))}>
            <Plus size={14} aria-hidden /> افزودن
          </button>
        </div>
      )}
    </div>
  );
}

function Badges({ f }: { f: Field }) {
  return (
    <>
      {f.locked && <span className="badge warn">قفل</span>}
      {f.operatorOnly && <span className="badge accent">فقط اپراتور</span>}
      {f.required && <span className="badge">الزامی</span>}
    </>
  );
}

function LocalizedInput({ f, value, onChange, disabled, name, multiline, ltrOnly, path }: { f: Field; value: unknown; onChange: (v: unknown) => void; disabled: boolean; name: string; multiline?: boolean; ltrOnly?: boolean; path?: string }) {
  const v = obj(value) as Localized;
  const max = f.kind === "text" ? f.max : undefined;
  const view = useContext(LocaleViewContext);
  const shown = view === "all" ? LOCALES : LOCALES.filter((l) => l === view);
  return (
    <div className="locs" data-view={view}>
      {shown.map((l) => {
        const dir = l === "fa" && !ltrOnly ? "rtl" : "ltr";
        const props = {
          dir,
          lang: l,
          disabled,
          maxLength: max,
          "aria-label": `${name} — ${LOCALE_LABEL[l]}${path ? ` (${path})` : ""}`,
          value: v[l] ?? "",
          placeholder: l !== "fa" && !v[l] ? (v.en ?? v.fa ?? "") : undefined,
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            const next = { ...v, [l]: e.target.value };
            if (!e.target.value) delete next[l];
            onChange(next);
          },
        } as const;
        return (
          <label key={l} className="loc">
            <span>
              {LOCALE_LABEL[l]}
              {!v[l] && Object.values(v).some(Boolean) && <span className="badge warn" style={{ marginInlineStart: 6 }}>ترجمه نشده</span>}
            </span>
            {multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
          </label>
        );
      })}
    </div>
  );
}

function ImageInput({ value, onChange, disabled, name, asPath }: { value: unknown; onChange: (v: unknown) => void; disabled: boolean; name: string; asPath?: boolean }) {
  const [open, setOpen] = useState(false);
  const img = (asPath ? { src: typeof value === "string" ? value : "" } : obj(value)) as ImageValue;
  const pick = (a: Asset) => {
    setOpen(false);
    onChange(asPath ? assetUrl(a) : { ...img, src: assetUrl(a), width: a.width ?? undefined, height: a.height ?? undefined });
  };
  return (
    <div className="stack">
      <div className="img-field">
        {img.src ? <img className="thumb" src={previewSrc(img.src)} alt="" /> : <div className="thumb" aria-hidden="true" />}
        <div className="stack" style={{ gap: 4, flex: 1, minInlineSize: 200 }}>
          <code className="small">{img.src || "—"}</code>
          {img.width ? (
            <span className="small muted">
              {img.width}×{img.height}
            </span>
          ) : null}
          <div className="row">
            <button type="button" className="btn sm" disabled={disabled} onClick={() => setOpen(true)}>
              انتخاب از رسانه
            </button>
          </div>
        </div>
      </div>
      {!asPath && img.src && (
        <div>
          <div className="small muted">متن جایگزین (alt)</div>
          <LocalizedInput f={{ kind: "text", localized: true, max: 300 }} name={`${name} alt`} value={img.alt} disabled={disabled} onChange={(alt) => onChange({ ...img, alt })} />
        </div>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={`انتخاب تصویر: ${name}`} wide>
        <MediaLibrary onPick={pick} accept="image/*,.svg" kinds={["image/"]} />
      </Dialog>
    </div>
  );
}

function ListEditor({ f, value, orig, onChange, name, path, ctx, disabled }: Props & { f: ListField; disabled: boolean }) {
  const items = Array.isArray(value) ? value : [];
  const origItems = Array.isArray(orig) ? orig : [];
  const set = (i: number, v: unknown) => onChange(items.map((x, j) => (j === i ? v : x)));
  const move = (i: number, d: -1 | 1) => {
    const n = [...items];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    onChange(n);
  };
  const keyOf = (it: unknown, i: number) => (f.key && obj(it)[f.key] !== undefined ? String(obj(it)[f.key]) : String(i + 1));
  const titleOf = (it: unknown) => {
    if (typeof it === "string") return it;
    const o = obj(it);
    if (typeof o.fa === "string" || typeof o.en === "string") return String(o.fa ?? o.en);
    for (const k of ["title", "name", "label", "heading", "q", "text"]) {
      const t = o[k];
      if (typeof t === "string") return t;
      if (Array.isArray(t)) return t.map((x) => (typeof x === "string" ? x : ((x as Localized)?.fa ?? ""))).join(" ");
      if (t && typeof t === "object") return String((t as Localized).fa ?? (t as Localized).en ?? "");
    }
    return "";
  };
  const fixed = f.fixed || disabled;
  return (
    <div>
      {items.map((it, i) => {
        const o = f.key ? origItems.find((x) => obj(x)[f.key!] === obj(it)[f.key!]) : origItems[i];
        // The move/delete buttons sit beside the summary, not inside it: a <summary> is itself a control.
        return (
          <div key={f.key ? keyOf(it, i) : i} className="li-wrap">
            <details className={`list-item${same(it, o) ? "" : " changed"}${fixed ? "" : " has-tools"}`} open={items.length <= 2 || !o}>
              <summary className="li-head">
                <CaretDown size={14} className="li-caret" aria-hidden />
                <span className="li-title small">
                  <b>{num(i + 1)}</b> {titleOf(it) || <span className="muted">بدون عنوان</span>}
                </span>
                {!same(it, o) && <span className="badge warn">تغییر کرده</span>}
              </summary>
              <FieldEditor field={f.of} value={it} orig={o} onChange={(v) => set(i, v)} name={`${name} ${i + 1}`} path={`${path}[${i}]`} ctx={ctx} inList />
            </details>
            {!fixed && (
              <span className="row li-tools">
                <button type="button" className="btn sm ghost icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`بالا بردن مورد ${i + 1}`}>
                  <ArrowUp size={15} aria-hidden />
                </button>
                <button type="button" className="btn sm ghost icon-btn" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={`پایین بردن مورد ${i + 1}`}>
                  <ArrowDown size={15} aria-hidden />
                </button>
                <button type="button" className="btn sm ghost icon-btn danger" disabled={f.min !== undefined && items.length <= f.min} onClick={() => confirm(`مورد ${i + 1} حذف شود؟`) && onChange(items.filter((_, j) => j !== i))} aria-label={`حذف مورد ${i + 1}`}>
                  <Trash size={15} aria-hidden />
                </button>
              </span>
            )}
          </div>
        );
      })}
      {!fixed && (f.max === undefined || items.length < f.max) && (
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const b = blank(f.of);
            if (f.key && b && typeof b === "object") (b as Record<string, unknown>)[f.key] = `new-${Date.now().toString(36)}`;
            onChange([...items, b]);
          }}
        >
          <Plus size={14} aria-hidden /> افزودن مورد
        </button>
      )}
    </div>
  );
}

/** Renders one schema field; groups and lists recurse. Changed fields get a marker in the margin. */
/** A CSS colour: swatch picker plus the value as text (empty = the designed default). */
function ColourInput({ value, onChange, disabled, label, path }: { value: unknown; onChange: (v: unknown) => void; disabled: boolean; label: string; path: string }) {
  const v = typeof value === "string" ? value : "";
  const hex = /^#[0-9a-f]{6}/i.test(v) ? v.slice(0, 7) : /^#[0-9a-f]{3}$/i.test(v) ? `#${[...v.slice(1)].map((c) => c + c).join("")}` : "#ffffff";
  return (
    <span className="row" style={{ gap: 8, alignItems: "center" }}>
      <input type="color" value={hex} disabled={disabled} aria-label={`${label}: انتخاب رنگ`} onChange={(e) => onChange(e.target.value)} style={{ inlineSize: 44, blockSize: 32, padding: 0 }} />
      <input dir="ltr" value={v} maxLength={40} placeholder="پیش‌فرض" disabled={disabled} aria-label={`${label} (${path})`} onChange={(e) => onChange(e.target.value.trim() || undefined)} style={{ flex: 1 }} />
      {v && (
        <button type="button" className="btn ghost sm" disabled={disabled} onClick={() => onChange(undefined)}>
          پیش‌فرض
        </button>
      )}
    </span>
  );
}

export function FieldEditor({ field: f, value, orig, onChange, name, path, ctx, inList }: Props & { inList?: boolean }) {
  const disabled = !ctx.canEdit || (!!f.locked && !ctx.superAdmin);
  const changed = !same(value, orig);
  const label = faLabel(name.split(" ").pop() ?? name, f.label);

  if (f.kind === "group") {
    const v = obj(value);
    const o = obj(orig);
    const body = Object.entries((f as GroupField).fields).map(([k, c]) => (
      <FieldEditor key={k} field={c} value={v[k]} orig={o[k]} name={k} path={`${path}/${k}`} ctx={ctx} onChange={(x) => onChange({ ...v, [k]: x })} />
    ));
    if (inList) return <div style={{ display: "grid" }}>{body}</div>;
    return (
      <details className="group" open={path.split("/").length <= 2}>
        <summary>
          {label} <Badges f={f} />
          {changed && <span className="badge warn">تغییر کرده</span>}
        </summary>
        <div className="group-body">
          {f.help && <p className="small muted">{f.help}</p>}
          {body}
        </div>
      </details>
    );
  }

  let input: React.ReactNode;
  switch (f.kind) {
    case "text":
      input = f.localized ? (
        <LocalizedInput f={f} value={value} onChange={onChange} disabled={disabled} name={label} path={path} multiline={f.multiline} />
      ) : f.color ? (
        <ColourInput value={value} disabled={disabled} label={label} path={path} onChange={onChange} />
      ) : f.multiline ? (
        <textarea value={String(value ?? "")} maxLength={f.max} disabled={disabled} aria-label={`${label} (${path})`} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input value={String(value ?? "")} maxLength={f.max} disabled={disabled} aria-label={`${label} (${path})`} onChange={(e) => onChange(e.target.value)} />
      );
      break;
    case "url":
      input = f.localized ? (
        <LocalizedInput f={f} value={value} onChange={onChange} disabled={disabled} name={label} path={path} ltrOnly />
      ) : (
        <input dir="ltr" value={String(value ?? "")} disabled={disabled} aria-label={`${label} (${path})`} onChange={(e) => onChange(e.target.value)} />
      );
      break;
    case "number":
      // Sizes and positions of the 3D stage: a slider for feel, the number for an exact value.
      if (f.slider && f.min !== undefined && f.max !== undefined) {
        const n = value === undefined || value === null || value === "" ? undefined : Number(value);
        input = (
          <span className="slider-field">
            <input type="range" min={f.min} max={f.max} step={f.step ?? (f.integer ? 1 : "any")} value={n ?? f.min} disabled={disabled} aria-label={`${label} (${path})`} onChange={(e) => onChange(Number(e.target.value))} />
            <input type="number" dir="ltr" step={f.step ?? (f.integer ? 1 : "any")} min={f.min} max={f.max} value={n ?? ""} placeholder="—" disabled={disabled} aria-label={`${label}: عدد`} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
            {f.unit && <span className="muted small">{f.unit}</span>}
          </span>
        );
        break;
      }
      input = <input type="number" dir="ltr" style={{ maxInlineSize: 180 }} step={f.integer ? 1 : "any"} min={f.min} max={f.max} value={value === undefined || value === null ? "" : Number(value)} disabled={disabled} aria-label={`${label} (${path})`} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />;
      break;
    case "boolean":
      input = (
        <label className="check">
          <input type="checkbox" checked={!!value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
          <span>{label}</span>
        </label>
      );
      break;
    case "enum":
      input = (
        <select style={{ maxInlineSize: 280 }} value={String(value ?? "")} disabled={disabled} aria-label={`${label} (${path})`} onChange={(e) => onChange(e.target.value)}>
          {f.values.map((x) => (
            <option key={x} value={x}>
              {ENUM_FA[x] ?? x}
            </option>
          ))}
        </select>
      );
      break;
    case "image":
      if (f.perLocale) {
        const v = obj(value);
        input = (
          <div className="stack">
            {(["default", ...LOCALES] as const).map((l) => (
              <div key={l}>
                <div className="small muted">{l === "default" ? "پیش‌فرض (همهٔ زبان‌ها)" : `فقط ${LOCALE_LABEL[l]}`}</div>
                <ImageInput
                  value={v[l]}
                  disabled={disabled}
                  name={`${label} ${l}`}
                  onChange={(x) => {
                    const n = { ...v, [l]: x };
                    if (l !== "default" && !(x as ImageValue)?.src) delete n[l];
                    onChange(n);
                  }}
                />
              </div>
            ))}
          </div>
        );
      } else input = <ImageInput value={value} onChange={onChange} disabled={disabled} name={label} asPath={f.path} />;
      break;
    case "file":
      input = <input dir="ltr" value={String(obj(value).src ?? "")} disabled={disabled} aria-label={`${label} (${path})`} onChange={(e) => onChange({ ...obj(value), src: e.target.value })} />;
      break;
    case "list":
      input = <ListEditor f={f} value={value} orig={orig} onChange={onChange} name={label} path={path} ctx={ctx} field={f} disabled={disabled} />;
      break;
    case "map":
      input = <MapEditor f={f} value={value} orig={orig} onChange={onChange} path={path} ctx={ctx} disabled={disabled} name={label} />;
      break;
  }

  return (
    <div className={`fld${changed && f.kind !== "list" ? " changed" : ""}`}>
      {f.kind !== "boolean" && (
        <div className="fld-label">
          <span>{label}</span>
          <Badges f={f} />
          {f.kind === "list" && <span className="badge">{Array.isArray(value) ? value.length : 0} مورد</span>}
        </div>
      )}
      {f.help && <div className="small muted">{f.help}</div>}
      {input}
    </div>
  );
}
