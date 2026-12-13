"use client";

import { TEXT_FONTS, TEXT_SIZE, TEXT_WEIGHTS, type FontFamily, type TextDevice, type TextStyle } from "@arapoush/schema";
import { useEffect, useState } from "react";
import { ArrowCounterClockwise, DesktopTower, DeviceMobile, DeviceTablet, TextAa, X } from "@phosphor-icons/react";

/** What the page reported about the text being edited (EditBridge `text-focus`). */
export type TextFocus = {
  entry: string;
  /** The field without its language: a style follows the text in every language. */
  path: string;
  text: string;
  /** Other texts on the page with the same words from another field (they get the style too). */
  others: number;
  look: { fontSize: number | null; fontWeight: number | null; color: string; fontFamily: string };
};

const DEVICE: Record<TextDevice, { label: string; icon: typeof DesktopTower }> = {
  desktop: { label: "دسکتاپ", icon: DesktopTower },
  tablet: { label: "تبلت", icon: DeviceTablet },
  mobile: { label: "موبایل", icon: DeviceMobile },
};
const LANG = { fa: "فارسی", en: "انگلیسی", tr: "ترکی" } as const;
const WEIGHT_LABEL: Record<number, string> = { 300: "نازک", 400: "معمولی", 500: "متوسط", 600: "نیمه‌ضخیم", 700: "ضخیم", 800: "خیلی ضخیم", 900: "سیاه" };
/** Site colour tokens with their colour for the swatch (same names as the site's CSS variables). */
export const TEXT_SWATCHES = [
  { id: "navy", label: "سرمه‌ای", colour: "#031d2f" },
  { id: "navy-2", label: "سرمه‌ای روشن", colour: "#0e2b46" },
  { id: "ink", label: "متن تیره", colour: "#1e1e1e" },
  { id: "sky-deep", label: "آبی پررنگ", colour: "#92b6dd" },
  { id: "sky", label: "آبی آسمانی", colour: "#b2c7de" },
  { id: "cream", label: "کرم", colour: "#f3f0ed" },
  { id: "paper", label: "سفید کاغذی", colour: "#fdfcfc" },
] as const;

/** An rgb() colour from the page as #rrggbb for the colour input. */
export function toHex(c: string): string {
  const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c);
  if (!m) return /^#[0-9a-f]{6}$/i.test(c) ? c : "#000000";
  return `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("")}`;
}

/** Removes empty parts so a text without changes is stored as nothing. */
export function cleanTextStyle(s: TextStyle): TextStyle | undefined {
  const out: TextStyle = { entry: s.entry, path: s.path };
  const font = Object.fromEntries(Object.entries(s.font ?? {}).filter(([, v]) => v));
  if (Object.keys(font).length) out.font = font;
  const size = Object.fromEntries(Object.entries(s.size ?? {}).filter(([, v]) => typeof v === "number" && Number.isFinite(v)));
  if (Object.keys(size).length) out.size = size;
  if (s.weight) out.weight = s.weight;
  if (s.color) out.color = s.color;
  return out.font || out.size || out.weight || out.color ? out : undefined;
}

/**
 * «سبک متن»: font (for the language being edited), size (for the device being shown), weight and
 * colour of the text clicked on the page. Empty means as designed; tablet and mobile sizes fall back
 * to the desktop one.
 */
export function TextStyleEditor({
  focus,
  style,
  locale,
  device,
  families,
  canEdit,
  onChange,
  onClose,
}: {
  focus: TextFocus;
  style: TextStyle | undefined;
  locale: "fa" | "en" | "tr";
  device: TextDevice;
  /** Uploaded font families (OPEX → Site → Fonts). */
  families: FontFamily[];
  canEdit: boolean;
  onChange: (style: TextStyle | undefined) => void;
  onClose: () => void;
}) {
  const s: TextStyle = style ?? { entry: focus.entry, path: focus.path };
  const set = (patch: Partial<TextStyle>) => onChange(cleanTextStyle({ ...s, ...patch }));
  const Dev = DEVICE[device];
  const size = s.size?.[device];
  const fallbackSize = device === "desktop" ? focus.look.fontSize : (s.size?.desktop ?? focus.look.fontSize);
  const setSize = (v: number | undefined) => set({ size: { ...s.size, [device]: v === undefined ? undefined : Math.min(TEXT_SIZE.max, Math.max(TEXT_SIZE.min, v)) } });
  // What is typed in the size box: kept as typed ("3" on the way to "36"), stored once it is a size.
  const [typed, setTyped] = useState(size === undefined ? "" : String(size));
  useEffect(() => setTyped((t) => (Number(t) === size || (t === "" && size === undefined) ? t : size === undefined ? "" : String(size))), [size]);
  const onTyped = (v: string) => {
    setTyped(v);
    if (v.trim() === "") return setSize(undefined);
    const n = Number(v);
    if (Number.isFinite(n) && n >= TEXT_SIZE.min && n <= TEXT_SIZE.max) setSize(n);
  };
  const swatch = TEXT_SWATCHES.find((x) => x.id === s.color);
  const pickerValue = swatch ? swatch.colour : s.color && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : toHex(focus.look.color);

  return (
    <fieldset className="look-editor text-style" disabled={!canEdit}>
      <legend>
        <TextAa size={16} aria-hidden /> سبک متن
      </legend>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "start", gap: 8 }}>
        <p className="small text-style-sample" dir="auto">
          «{focus.text}»
        </p>
        <button type="button" className="btn ghost icon-btn sm" aria-label="بستن سبک متن" title="بستن" onClick={onClose}>
          <X size={14} aria-hidden />
        </button>
      </div>
      {focus.others > 0 && (
        <p className="small muted">
          همین متن {focus.others.toLocaleString("fa")} جای دیگر این صفحه هم هست؛ سبک به هر جا که همین واژه‌ها را نشان دهد می‌رسد.
        </p>
      )}

      <label className="look-row">
        <span className="small look-label">فونت ({LANG[locale]})</span>
        <select value={s.font?.[locale] ?? ""} onChange={(e) => set({ font: { ...s.font, [locale]: e.target.value || undefined } })}>
          <option value="">مثل طراحی</option>
          {Object.entries(TEXT_FONTS).map(([id, f]) => (
            <option key={id} value={id}>
              {f.label}
            </option>
          ))}
          {families.length > 0 && (
            <optgroup label="فونت‌های بارگذاری‌شده">
              {families.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>

      <div className="look-device small">
        <Dev.icon size={16} aria-hidden /> اندازه برای {Dev.label}
        {device !== "desktop" && <span className="muted"> (خالی = مثل دسکتاپ)</span>}
      </div>
      <div className="look-row">
        <label className="small look-label" htmlFor="text-size">
          اندازه (پیکسل)
        </label>
        <span className="look-inline">
          <input
            type="range"
            aria-label="اندازه با لغزنده"
            min={TEXT_SIZE.min}
            max={120}
            step={1}
            value={size ?? fallbackSize ?? 16}
            onChange={(e) => setSize(Number(e.target.value))}
          />
          <input id="text-size" type="number" dir="ltr" inputMode="decimal" min={TEXT_SIZE.min} max={TEXT_SIZE.max} step={1} value={typed} placeholder={fallbackSize ? String(Math.round(fallbackSize)) : ""} onChange={(e) => onTyped(e.target.value)} style={{ inlineSize: 72 }} />
        </span>
      </div>

      <label className="look-row">
        <span className="small look-label">ضخامت</span>
        <select value={s.weight ?? ""} onChange={(e) => set({ weight: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">مثل طراحی{focus.look.fontWeight ? ` (${focus.look.fontWeight})` : ""}</option>
          {TEXT_WEIGHTS.map((w) => (
            <option key={w} value={w}>
              {WEIGHT_LABEL[w]} ({w})
            </option>
          ))}
        </select>
      </label>

      <div className="look-row">
        <span className="small look-label" id="text-colour">
          رنگ
        </span>
        <span className="look-swatches" role="radiogroup" aria-labelledby="text-colour">
          <button type="button" role="radio" aria-checked={!s.color} aria-label="مثل طراحی" title="مثل طراحی" className="look-swatch" style={{ background: "transparent" }} onClick={() => set({ color: undefined })} />
          {TEXT_SWATCHES.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={s.color === c.id} aria-label={c.label} title={c.label} className="look-swatch" style={{ background: c.colour }} onClick={() => set({ color: c.id })} />
          ))}
        </span>
        <label className="look-inline small">
          <span>رنگ دلخواه</span>
          <input type="color" value={pickerValue} onChange={(e) => set({ color: e.target.value.toLowerCase() })} aria-label="انتخاب رنگ دلخواه" />
          <input dir="ltr" defaultValue={s.color && !swatch ? s.color : ""} key={s.color ?? ""} placeholder="#0e2b46" maxLength={9} aria-label="رنگ دلخواه (hex)" onBlur={(e) => /^#[0-9a-f]{3,8}$/i.test(e.target.value.trim()) && set({ color: e.target.value.trim().toLowerCase() })} style={{ inlineSize: 90 }} />
        </label>
      </div>

      {style && (
        <button type="button" className="btn ghost sm" onClick={() => onChange(undefined)}>
          <ArrowCounterClockwise size={14} aria-hidden /> برگرداندن به طراحی اصلی
        </button>
      )}
      <p className="small muted">فونت برای هر زبان جدا و اندازه برای هر دستگاه جدا ذخیره می‌شود؛ زبان و دستگاه را از نوار بالا عوض کنید.</p>
    </fieldset>
  );
}
