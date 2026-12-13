"use client";

import { LOOK_PRESETS, SECTION_SPACES, type SectionLook, type SectionSpace, type StylePreset } from "@arapoush/schema";
import { BookmarkSimple, DesktopTower, DeviceMobile, DeviceTablet, ImageSquare, X } from "@phosphor-icons/react";

export type Device = "desktop" | "tablet" | "mobile";

const SPACE_LABEL: Record<SectionSpace, string> = { none: "هیچ", s: "کم", m: "متوسط", l: "زیاد", xl: "خیلی زیاد" };
const DEVICE: Record<Device, { label: string; icon: typeof DesktopTower }> = {
  desktop: { label: "دسکتاپ", icon: DesktopTower },
  tablet: { label: "تبلت", icon: DeviceTablet },
  mobile: { label: "موبایل", icon: DeviceMobile },
};
const LOCALES = [
  { id: "fa", label: "فارسی" },
  { id: "en", label: "انگلیسی" },
  { id: "tr", label: "ترکی" },
] as const;
/** Site colour tokens (same names as the site's CSS variables) with their colour for the swatch. */
export const LOOK_SWATCHES = [
  { id: "", label: "بدون رنگ", colour: "transparent" },
  { id: "paper", label: "سفید کاغذی", colour: "#fdfcfc" },
  { id: "cream", label: "کرم", colour: "#f3f0ed" },
  { id: "chip", label: "خاکستری روشن", colour: "#e7e9ee" },
  { id: "sky", label: "آبی آسمانی", colour: "#b2c7de" },
  { id: "navy", label: "سرمه‌ای", colour: "#031d2f" },
  { id: "navy-2", label: "سرمه‌ای روشن", colour: "#0e2b46" },
] as const;

/** Removes empty parts so an untouched look is stored as nothing. */
export function cleanLook(look: SectionLook): SectionLook | undefined {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(look)) {
    if (v === undefined || v === "" || (Array.isArray(v) && !v.length)) continue;
    if (k === "tablet" || k === "mobile") {
      const d = Object.fromEntries(Object.entries(v as object).filter(([, x]) => x !== undefined && x !== ""));
      if (Object.keys(d).length) out[k] = d;
      continue;
    }
    out[k] = v;
  }
  return Object.keys(out).length ? (out as SectionLook) : undefined;
}

/** A short summary of a look for the section list ("hidden on mobile", "navy"). */
export function lookBadges(look: SectionLook | undefined): string[] {
  if (!look) return [];
  const b: string[] = [];
  for (const d of look.hideOn ?? []) b.push(`بدون ${DEVICE[d].label}`);
  for (const l of look.hideLocales ?? []) b.push(`بدون ${LOCALES.find((x) => x.id === l)!.label}`);
  if (look.anchor) b.push(`#${look.anchor}`);
  return b;
}

/**
 * «ظاهر بخش» (phase 3): background, text colour, space above and below, width, anchor, and where the
 * section is hidden. Space is edited for the device the editor shows (tablet and mobile override
 * desktop), so what you set is what you see.
 */
export function SectionLookEditor({
  look,
  onChange,
  device,
  canEdit,
  onPickImage,
  presets,
}: {
  look: SectionLook | undefined;
  onChange: (look: SectionLook | undefined) => void;
  device: Device;
  canEdit: boolean;
  onPickImage?: () => void;
  /** Style presets saved by the team (phase 4); the built-in ones always show. */
  presets?: { saved: StylePreset[]; save: (look: SectionLook) => void; remove: (id: string) => void };
}) {
  const l = look ?? {};
  const set = (patch: Partial<SectionLook>) => onChange(cleanLook({ ...l, ...patch }));
  const spaceOf = (k: "spaceBefore" | "spaceAfter") => (device === "desktop" ? l[k] : l[device]?.[k]);
  const setSpace = (k: "spaceBefore" | "spaceAfter", v: string) => {
    const value = (v || undefined) as SectionSpace | undefined;
    if (device === "desktop") set({ [k]: value });
    else set({ [device]: { ...l[device], [k]: value } });
  };
  const toggle = <T extends string>(list: T[] | undefined, v: T) => (list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v]);
  const Dev = DEVICE[device];
  const custom = l.background && !LOOK_SWATCHES.some((s) => s.id === l.background) ? l.background : "";

  return (
    <fieldset className="look-editor" disabled={!canEdit}>
      <legend>ظاهر بخش</legend>

      <div className="look-row">
        <span className="small look-label" id="look-presets">سبک‌های آماده</span>
        <span className="look-presets" role="group" aria-labelledby="look-presets">
          {[...LOOK_PRESETS, ...(presets?.saved ?? [])].map((p) => (
            <span key={p.id} className="look-preset">
              <button type="button" className="btn ghost sm" onClick={() => onChange(cleanLook({ ...p.look, anchor: l.anchor, hideOn: l.hideOn, hideLocales: l.hideLocales }))}>
                {p.name}
              </button>
              {presets?.saved.some((x) => x.id === p.id) && (
                <button type="button" className="btn ghost icon-btn sm" aria-label={`حذف سبک «${p.name}»`} onClick={() => presets.remove(p.id)}>
                  <X size={12} aria-hidden />
                </button>
              )}
            </span>
          ))}
          {presets && look && (
            <button type="button" className="btn ghost sm" onClick={() => presets.save(look)}>
              <BookmarkSimple size={14} aria-hidden /> ذخیرهٔ این ظاهر
            </button>
          )}
        </span>
      </div>

      <div className="look-row">
        <span className="small look-label" id="look-bg">رنگ پس‌زمینه</span>
        <span className="look-swatches" role="radiogroup" aria-labelledby="look-bg">
          {LOOK_SWATCHES.map((s) => (
            <button key={s.id || "none"} type="button" role="radio" aria-checked={(l.background ?? "") === s.id} aria-label={s.label} title={s.label} className="look-swatch" style={{ background: s.colour }} onClick={() => set({ background: s.id || undefined })} />
          ))}
        </span>
        <label className="look-inline small">
          <span>رنگ دلخواه (hex)</span>
          <input dir="ltr" defaultValue={custom} key={custom} placeholder="#0e2b46" maxLength={9} onBlur={(e) => /^#[0-9a-f]{3,8}$/i.test(e.target.value.trim()) && set({ background: e.target.value.trim().toLowerCase() })} />
        </label>
      </div>

      <div className="look-row">
        <span className="small look-label">تصویر پس‌زمینه</span>
        {l.backgroundImage ? (
          <span className="look-inline">
            <img src={l.backgroundImage.src} alt="" width={48} height={32} style={{ objectFit: "cover", borderRadius: 4 }} />
            <button type="button" className="btn ghost sm" onClick={() => set({ backgroundImage: undefined })}>
              <X size={14} aria-hidden /> برداشتن تصویر
            </button>
          </span>
        ) : (
          onPickImage && (
            <button type="button" className="btn ghost sm" onClick={onPickImage}>
              <ImageSquare size={14} aria-hidden /> انتخاب تصویر
            </button>
          )
        )}
      </div>

      <label className="look-row">
        <span className="small look-label">رنگ متن</span>
        <select value={l.ink ?? "auto"} onChange={(e) => set({ ink: e.target.value === "auto" ? undefined : (e.target.value as "light" | "dark") })}>
          <option value="auto">مثل خود بخش</option>
          <option value="light">روشن (روی زمینهٔ تیره)</option>
          <option value="dark">تیره (روی زمینهٔ روشن)</option>
        </select>
      </label>

      <div className="look-device small">
        <Dev.icon size={16} aria-hidden /> فاصله‌ها برای {Dev.label}
        {device !== "desktop" && <span className="muted"> (خالی = مثل دسکتاپ)</span>}
      </div>
      {(["spaceBefore", "spaceAfter"] as const).map((k) => (
        <label key={k} className="look-row">
          <span className="small look-label">{k === "spaceBefore" ? "فاصلهٔ بالا" : "فاصلهٔ پایین"}</span>
          <select value={spaceOf(k) ?? ""} onChange={(e) => setSpace(k, e.target.value)}>
            <option value="">{device === "desktop" ? "پیش‌فرض بخش" : "مثل دسکتاپ"}</option>
            {SECTION_SPACES.map((s) => (
              <option key={s} value={s}>
                {SPACE_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      ))}

      <label className="look-row">
        <span className="small look-label">پهنا</span>
        <select value={l.width ?? "full"} onChange={(e) => set({ width: e.target.value === "contained" ? "contained" : undefined })}>
          <option value="full">تمام‌عرض</option>
          <option value="contained">داخل کادر</option>
        </select>
      </label>

      <label className="look-row">
        <span className="small look-label">پیوند مستقیم (#)</span>
        <input dir="ltr" defaultValue={l.anchor ?? ""} key={l.anchor ?? ""} placeholder="our-story" maxLength={40} onBlur={(e) => set({ anchor: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") || undefined })} />
      </label>

      <div className="look-row" role="group" aria-labelledby="look-hide-d">
        <span className="small look-label" id="look-hide-d">پنهان در</span>
        <span className="look-checks">
          {(Object.keys(DEVICE) as Device[]).map((d) => (
            <label key={d} className="small">
              <input type="checkbox" checked={!!l.hideOn?.includes(d)} onChange={() => set({ hideOn: toggle(l.hideOn, d) })} /> {DEVICE[d].label}
            </label>
          ))}
        </span>
      </div>
      <div className="look-row" role="group" aria-labelledby="look-hide-l">
        <span className="small look-label" id="look-hide-l">پنهان در زبان</span>
        <span className="look-checks">
          {LOCALES.map((x) => (
            <label key={x.id} className="small">
              <input type="checkbox" checked={!!l.hideLocales?.includes(x.id)} onChange={() => set({ hideLocales: toggle(l.hideLocales, x.id) })} /> {x.label}
            </label>
          ))}
        </span>
      </div>
    </fieldset>
  );
}
