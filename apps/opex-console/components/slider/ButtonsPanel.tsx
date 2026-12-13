"use client";

import { useState } from "react";
import { ctaButtonsOf, CTA_ICONS, type CtaButton, type Ctas, type Device } from "@arapoush/schema";
import { ArrowDown, ArrowUp, CaretDown, CaretLeft, Copy as CopyIcon, Plus, Trash } from "@phosphor-icons/react";
import { useApi } from "@/lib/hooks";
import { useFeedback } from "@/components/ux/Feedback";
import { pickL, type L as Loc } from "@/lib/tickets";
import { Colour, Num, Pick, Row, Seg, Texts, Toggle } from "./fields";
import { DEVICE_LABEL, L, overridden, read, reset, uniqueKey, write } from "./model";

const ACTION_LABEL = { inquiry: "باز کردن فرم استعلام قیمت", form: "باز کردن یک فرم دیگر", link: "رفتن به یک لینک یا صفحه", section: "رفتن به یک بخش از همین صفحه" } as const;
const STYLE_LABEL = { solid: "پررنگ (اصلی)", light: "روشن", ghost: "شفاف", outline: "خط‌دور", link: "لینک متنی" } as const;
const ICON_LABEL: Record<(typeof CTA_ICONS)[number], string> = { arrow: "فلش (بعد از متن)", play: "پخش (قبل از متن)", none: "بدون آیکون" };
const DEPARTMENTS = [
  ["sales", "فروش و سفارش"],
  ["design", "طراحی و گرافیک"],
  ["lab", "آزمایشگاه"],
  ["qc", "کنترل کیفیت"],
  ["other", "سایر موارد"],
] as const;
/** Sections of the home page (their ids); any other id can be typed. */
const SECTIONS = [
  ["products", "محصولات"],
  ["applications", "کاربردها"],
  ["insights", "مقاله‌ها"],
  ["partners", "مشتریان"],
  ["certifications", "گواهینامه‌ها"],
  ["contact", "تماس (پایین صفحه)"],
] as const;
/** Site pages a link can go to (the visitor's language is added on the site). */
const PAGES = [
  ["/about", "درباره ما"],
  ["/contact", "تماس با ما"],
  ["/products/multi-layer-tube", "تیوب چندلایه"],
  ["/products/effervescent-tube", "تیوب قرص جوشان"],
  ["/printing", "چاپ"],
  ["/applications", "کاربردها"],
  ["/blog", "مجله"],
] as const;

type FormRow = { slug: string; status: string; title: Loc };

/** Drops the legacy "second button" switch once the buttons are stored as a list. */
function withoutLegacy(c: Ctas): Ctas {
  const strip = <T extends object>(o: T | undefined): T | undefined => {
    if (!o) return undefined;
    const rest = { ...o } as T & { secondary?: boolean };
    delete rest.secondary;
    return Object.keys(rest).length ? rest : undefined;
  };
  const out = strip(c) ?? {};
  const tablet = strip(c.tablet);
  const mobile = strip(c.mobile);
  delete out.tablet;
  delete out.mobile;
  return { ...out, ...(tablet ? { tablet } : {}), ...(mobile ? { mobile } : {}) };
}

/**
 * The slide's buttons: how they sit (apart or joined, side by side or stacked, gap), and each
 * button's text, look, colours and what it does (request form, another form, a link or a section).
 * Layout and hiding follow the device being edited; texts, actions and colours are for all devices.
 */
export function ButtonsPanel({ ctas, onChange, device, disabled, locale, slot }: { ctas: Ctas | undefined; onChange: (c: Ctas) => void; device: Device; disabled: boolean; locale: string; slot: React.ReactNode }) {
  const c = ctas ?? {};
  const buttons = ctaButtonsOf(c);
  const [open, setOpen] = useState<string | null>(buttons[0]?.key ?? null);
  const forms = useApi<FormRow[]>("/v1/manage/forms");
  const { toast } = useFeedback();

  const setList = (list: CtaButton[]) => onChange({ ...withoutLegacy(c), buttons: list });
  const setButton = (key: string, fn: (b: CtaButton) => CtaButton) => setList(buttons.map((b) => (b.key === key ? fn(b) : b)));
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= buttons.length) return;
    const list = [...buttons];
    [list[i], list[j]] = [list[j]!, list[i]!];
    setList(list);
  };
  const add = () => {
    const key = uniqueKey("button", buttons.map((b) => b.key));
    setList([...buttons, { key, text: { fa: "دکمهٔ تازه", en: "New button" }, action: "link", href: "/contact", style: buttons.length ? "light" : "solid", icon: "arrow" }]);
    setOpen(key);
  };
  const copy = (b: CtaButton) => {
    const key = uniqueKey("button", buttons.map((x) => x.key));
    const list = [...buttons];
    list.splice(buttons.indexOf(b) + 1, 0, { ...JSON.parse(JSON.stringify(b)), key });
    setList(list);
    setOpen(key);
  };

  const f = {
    v: (k: string) => read(c, device, k),
    over: (k: string) => overridden(c, device, k),
    set: (k: string, v: unknown) => onChange(write(c, device, { [k]: v })),
    reset: (k: string) => onChange(reset(c, device, k)),
  };
  const R = (label: string, k: string, children: React.ReactNode) => (
    <Row label={label} device={device} over={f.over(k)} onReset={() => f.reset(k)}>
      {children}
    </Row>
  );
  const formOptions = (forms.data ?? []).filter((x) => x.status === "published").map((x) => [x.slug, `${pickL(x.title)} (${x.slug})`] as const);

  return (
    <>
      <h4 className="ss-h">چیدمان دکمه‌ها · {DEVICE_LABEL[device]}</h4>
      {R("کنار هم بودن", "join", <Seg value={f.v("join") ?? "separate"} options={[["separate", "جدا از هم"], ["joined", "چسبیده به هم"]] as const} onChange={(x) => f.set("join", x === "separate" ? undefined : x)} disabled={disabled} />)}
      {R("جهت", "direction", <Seg value={f.v("direction") ?? (device === "mobile" ? "column" : "row")} options={[["row", "کنار هم"], ["column", "زیر هم"]] as const} onChange={(x) => f.set("direction", x)} disabled={disabled} />)}
      {f.v("join") !== "joined" && R("فاصلهٔ بین دکمه‌ها (px)", "gap", <Num value={f.v("gap")} min={0} max={120} onChange={(x) => f.set("gap", x)} disabled={disabled} />)}
      {R("چینش", "align", <Seg value={f.v("align") ?? "start"} options={[["start", "ابتدا"], ["center", "وسط"], ["end", "انتها"]] as const} onChange={(x) => f.set("align", x === "start" ? undefined : x)} disabled={disabled} />)}
      {R("جایگاه", "place", <Seg value={f.v("place") ?? "below"} options={[["below", "زیر متن"], ["top", "بالا"]] as const} onChange={(x) => f.set("place", x === "below" ? undefined : x)} disabled={disabled} />)}
      {slot}

      <h4 className="ss-h">دکمه‌ها ({buttons.length.toLocaleString("fa")})</h4>
      {!c.buttons && <p className="small muted">این دو دکمه، دکمه‌های پیش‌فرض سایت‌اند. با اولین تغییر، برای همین اسلاید ذخیره می‌شوند.</p>}
      <div className="ss-btns">
        {buttons.map((b, i) => {
          const isOpen = open === b.key;
          const name = L(b.text, locale) || L(b.text, "fa") || b.key;
          const hidden = read(b, device, "hidden") === true;
          const set = (k: keyof CtaButton, v: unknown) => setButton(b.key, (x) => ({ ...x, [k]: v === "" ? undefined : v }));
          const action = b.action ?? "inquiry";
          return (
            <div key={b.key} className="ss-btn" data-open={isOpen || undefined}>
              <div className="ss-btn-head">
                <button type="button" className="ss-btn-toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : b.key)}>
                  {isOpen ? <CaretDown size={14} aria-hidden /> : <CaretLeft size={14} aria-hidden />}
                  <span className={`ss-btn-chip ss-btn-${b.style ?? "solid"}`}>{name}</span>
                  {hidden && <span className="badge">پنهان در {DEVICE_LABEL[device]}</span>}
                </button>
                <span className="row" style={{ gap: 2 }}>
                  <button type="button" className="btn sm ghost" disabled={disabled || i === 0} onClick={() => move(i, -1)} aria-label={`بالا بردن ${name}`} title="بالا بردن">
                    <ArrowUp size={14} aria-hidden />
                  </button>
                  <button type="button" className="btn sm ghost" disabled={disabled || i === buttons.length - 1} onClick={() => move(i, 1)} aria-label={`پایین بردن ${name}`} title="پایین بردن">
                    <ArrowDown size={14} aria-hidden />
                  </button>
                  <button type="button" className="btn sm ghost" disabled={disabled || buttons.length >= 6} onClick={() => copy(b)} aria-label={`کپی ${name}`} title="کپی">
                    <CopyIcon size={14} aria-hidden />
                  </button>
                  <button type="button" className="btn sm ghost" disabled={disabled} onClick={() => (setList(buttons.filter((x) => x.key !== b.key)), toast(`دکمهٔ «${name}» حذف شد.`, { undo: () => setList(buttons) }))} aria-label={`حذف ${name}`} title="حذف">
                    <Trash size={14} aria-hidden />
                  </button>
                </span>
              </div>
              {isOpen && (
                <div className="ss-fields ss-btn-body">
                  <Row label="متن دکمه" wide>
                    <Texts value={b.text} onChange={(x) => set("text", x)} disabled={disabled} />
                  </Row>
                  <Row label="با کلیک چه شود؟">
                    <Pick value={action} options={Object.entries(ACTION_LABEL) as [keyof typeof ACTION_LABEL, string][]} onChange={(x) => set("action", x ?? "inquiry")} disabled={disabled} />
                  </Row>
                  {action === "inquiry" && (
                    <Row label="بخش انتخاب‌شده در فرم">
                      <Pick value={b.department} options={DEPARTMENTS} empty="بازدیدکننده انتخاب کند" onChange={(x) => set("department", x)} disabled={disabled} />
                    </Row>
                  )}
                  {action === "form" && (
                    <Row label="کدام فرم؟">
                      <Pick value={b.form} options={formOptions} empty={forms.data ? "انتخاب فرم" : "در حال بارگذاری…"} onChange={(x) => set("form", x)} disabled={disabled} />
                    </Row>
                  )}
                  {action === "form" && formOptions.length === 0 && forms.data && <p className="small muted">فرم منتشرشده‌ای نیست. در «فرم‌ها» یک فرم بسازید و منتشر کنید.</p>}
                  {(action === "inquiry" || action === "form") && (
                    <Row label="موضوع درخواست (اختیاری)" wide>
                      <Texts value={b.subject} onChange={(x) => set("subject", x)} disabled={disabled} />
                    </Row>
                  )}
                  {action === "link" && (
                    <>
                      <Row label="صفحهٔ سایت">
                        <Pick value={PAGES.some(([p]) => p === b.href) ? b.href : ""} options={PAGES} empty="لینک دلخواه (پایین)" onChange={(x) => set("href", x)} disabled={disabled} />
                      </Row>
                      <Row label="نشانی لینک">
                        <input dir="ltr" value={b.href ?? ""} placeholder="/contact یا https://…" disabled={disabled} onChange={(e) => set("href", e.target.value)} />
                      </Row>
                      <Row label="باز شدن">
                        <Toggle label="در زبانهٔ تازه" value={b.newTab} onChange={(x) => set("newTab", x || undefined)} disabled={disabled} />
                      </Row>
                    </>
                  )}
                  {action === "section" && (
                    <>
                      <Row label="بخش صفحه">
                        <Pick value={SECTIONS.some(([s]) => s === b.href) ? b.href : ""} options={SECTIONS} empty="شناسهٔ دلخواه (پایین)" onChange={(x) => set("href", x)} disabled={disabled} />
                      </Row>
                      <Row label="شناسهٔ بخش (id)">
                        <input dir="ltr" value={b.href ?? ""} placeholder="products" disabled={disabled} onChange={(e) => set("href", e.target.value.replace(/[^\w-]/g, ""))} />
                      </Row>
                    </>
                  )}
                  <Row label="سبک دکمه">
                    <Pick value={b.style ?? "solid"} options={Object.entries(STYLE_LABEL) as [keyof typeof STYLE_LABEL, string][]} onChange={(x) => set("style", x ?? "solid")} disabled={disabled} />
                  </Row>
                  <Row label="آیکون">
                    <Seg value={b.icon ?? (b.style === "ghost" ? "play" : "arrow")} options={CTA_ICONS.map((k) => [k, ICON_LABEL[k]] as const)} onChange={(x) => set("icon", x)} disabled={disabled} />
                  </Row>
                  <Row label="رنگ متن">
                    <Colour value={b.color} onChange={(x) => set("color", x)} disabled={disabled} />
                  </Row>
                  <Row label="رنگ زمینه">
                    <Colour value={b.background} onChange={(x) => set("background", x)} disabled={disabled} />
                  </Row>
                  <Row label="رنگ حاشیه">
                    <Colour value={b.border} onChange={(x) => set("border", x)} disabled={disabled} />
                  </Row>
                  <Row label="رنگ متن هنگام رفتن ماوس (و لمس)">
                    <Colour value={b.hoverColor} onChange={(x) => set("hoverColor", x)} disabled={disabled} />
                  </Row>
                  <Row label="رنگ زمینه هنگام رفتن ماوس (و لمس)">
                    <Colour value={b.hoverBackground} onChange={(x) => set("hoverBackground", x)} disabled={disabled} />
                  </Row>
                  <Row label={`پنهان در ${DEVICE_LABEL[device]}`} device={device} over={overridden(b, device, "hidden")} onReset={() => setButton(b.key, (x) => reset(x, device, "hidden"))}>
                    <Toggle label="پنهان" value={hidden} onChange={(x) => setButton(b.key, (y) => write(y, device, { hidden: x || undefined }))} disabled={disabled} />
                  </Row>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <button type="button" className="btn sm" disabled={disabled || buttons.length >= 6} onClick={add}>
        <Plus size={14} aria-hidden /> افزودن دکمه
      </button>
    </>
  );
}
