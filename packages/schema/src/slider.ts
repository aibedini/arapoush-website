import type { Field, GroupField, ImageValue, Localized } from "./fields.ts";

/**
 * Slider builder (hero slideshow). A slide is a background (image, video or colour, each one per
 * device), the designed slots of the hero (copy, product, buttons, wordmark) and free layers
 * (text, image, button, shape) that sit anywhere with their own stacking order.
 *
 * Responsive values cascade like Slider Revolution: the top-level value is the desktop one, `tablet`
 * overrides it and `mobile` overrides the tablet result. Only changed values are stored.
 *
 * List items are keyed by `key`, not `id`: every `id` field is locked for non-super-admins
 * (overrides.ts), and operators must be able to add slides and layers.
 */

export const DEVICES = ["desktop", "tablet", "mobile"] as const;
export type Device = (typeof DEVICES)[number];
/** Widths the site switches at (Hero.module.css): tablet below 1100px, mobile below 768px. */
export const DEVICE_MEDIA: Record<Exclude<Device, "desktop">, string> = { tablet: "(max-width: 1099px)", mobile: "(max-width: 767px)" };

export const SLIDE_TRANSITIONS = ["wipe", "fade", "slide", "zoom", "circle", "curtain", "none"] as const;
export type SlideTransition = (typeof SLIDE_TRANSITIONS)[number];
export const LAYER_ANIMATIONS = ["none", "fade", "up", "down", "start", "end", "zoom", "mask"] as const;
export type LayerAnimation = (typeof LAYER_ANIMATIONS)[number];
/** Phase 6: how an entrance moves (GSAP eases on the site), the motion a layer keeps while its slide shows, and its exit. */
export const LAYER_EASES = ["smooth", "snappy", "soft", "bounce", "elastic", "linear"] as const;
export type LayerEase = (typeof LAYER_EASES)[number];
export const LAYER_LOOPS = ["none", "float", "pulse", "sway", "spin"] as const;
export type LayerLoop = (typeof LAYER_LOOPS)[number];
export const ANCHORS = ["top-start", "top-center", "top-end", "center-start", "center", "center-end", "bottom-start", "bottom-center", "bottom-end"] as const;
export type Anchor = (typeof ANCHORS)[number];
export const LAYER_KINDS = ["text", "image", "button", "shape"] as const;
export type LayerKind = (typeof LAYER_KINDS)[number];

type L10n = Localized;

/** Whether a slide shows now and in this language (schedule and languages, phase 6). */
export function slideLive(s: Pick<Slide, "enabled" | "from" | "until" | "locales">, locale: string, now = Date.now()): boolean {
  if (s.enabled === false) return false;
  if (s.locales?.length && !s.locales.includes(locale as "fa")) return false;
  const at = (v?: string) => (v ? Date.parse(v) : NaN);
  if (Number.isFinite(at(s.from)) && now < at(s.from)) return false;
  if (Number.isFinite(at(s.until)) && now >= at(s.until)) return false;
  return true;
}
/** `T` with `tablet` and `mobile` overrides of its responsive part `R`. */
type Responsive<T, R> = T & R & { tablet?: Partial<R>; mobile?: Partial<R> };

export type BackgroundStyle = {
  image?: ImageValue;
  /** Right-to-left artwork (Persian lettering); desktop only, used instead of `image` in fa. */
  video?: string;
  /** Turns the video off on this device (the image shows). */
  noVideo?: boolean;
  /** Focal point in % (object-position): keeps the subject in frame when the crop changes. */
  focusX?: number;
  focusY?: number;
  /** A colour over the image (with alpha, e.g. #0a274780). */
  overlay?: string;
  /** The soft wash behind the copy on tablet and phone: by tone, or off. */
  wash?: "auto" | "light" | "dark" | "none";
};
export type Background = Responsive<{ imageRtl?: ImageValue; color?: string; mirrorRtl?: boolean; kenBurns?: boolean }, BackgroundStyle>;

/** Offsets are in % of the slider width (they scale with the screen). */
type SlotStyle = { hidden?: boolean; dx?: number; dy?: number; z?: number };
export type CopyStyle = SlotStyle & {
  color?: string;
  mutedColor?: string;
  leadColor?: string;
  align?: "start" | "center" | "end";
  leadWidth?: number;
  font?: string;
  /** Title and lead text size in px on this device (empty = the designed size). */
  titleSize?: number;
  leadSize?: number;
  titleWeight?: number;
  titleLineHeight?: number;
};
export type Copy = Responsive<{ title?: L10n; lead?: L10n }, CopyStyle>;
export type ProductStyle = SlotStyle & { image?: ImageValue; scale?: number };
export type Product = Responsive<{ alt?: L10n }, ProductStyle>;
export const CTA_ACTIONS = ["inquiry", "form", "link", "section"] as const;
export type CtaAction = (typeof CTA_ACTIONS)[number];
export const CTA_STYLES = ["solid", "light", "ghost", "outline", "link"] as const;
export type CtaStyleKind = (typeof CTA_STYLES)[number];
export const CTA_ICONS = ["arrow", "play", "none"] as const;
export type CtaIcon = (typeof CTA_ICONS)[number];
/** A button of a slide. What it does: open the request form (inquiry) or another form in a dialog, go to a link, or scroll to a section. */
export type CtaButton = Responsive<
  {
    key: string;
    text?: L10n;
    action?: CtaAction;
    /** link: a path (/fa/contact) or a full URL; section: a section id on the page (products). */
    href?: string;
    /** form: the form's address (slug), e.g. "quote". */
    form?: string;
    /** inquiry: the department chosen in the request form. */
    department?: string;
    /** inquiry / form: the subject the request carries. */
    subject?: L10n;
    newTab?: boolean;
    style?: CtaStyleKind;
    icon?: CtaIcon;
    color?: string;
    background?: string;
    border?: string;
    hoverColor?: string;
    hoverBackground?: string;
  },
  { hidden?: boolean }
>;
export type CtasStyle = SlotStyle & {
  /** Legacy: shows the second default button (only while `buttons` is not set). */
  secondary?: boolean;
  place?: "below" | "top";
  /** Buttons apart (with a gap) or joined into one bar. */
  join?: "separate" | "joined";
  direction?: "row" | "column";
  /** Gap between separate buttons (px). */
  gap?: number;
  align?: "start" | "center" | "end";
};
export type Ctas = Responsive<{ buttons?: CtaButton[] }, CtasStyle>;
export type Mark = Responsive<object, { hidden?: boolean }>;

export type LayerStyle = {
  hidden?: boolean;
  /** Position of the anchor point in % of the slide. */
  x?: number;
  y?: number;
  anchor?: Anchor;
  /** % of the slide width; 0 = as wide as the content. */
  width?: number;
  z?: number;
  rotate?: number;
  opacity?: number;
  color?: string;
  background?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  align?: "start" | "center" | "end";
  radius?: number;
  padding?: number;
  font?: string;
  image?: ImageValue;
};
export type Layer = Responsive<
  {
    key: string;
    kind: LayerKind;
    name?: string;
    text?: L10n;
    tag?: "p" | "h2" | "h3" | "span";
    href?: string;
    alt?: L10n;
    animation?: {
      type?: LayerAnimation;
      delay?: number;
      duration?: number;
      ease?: LayerEase;
      /** How it leaves when the slide changes (empty: fades out). */
      out?: LayerAnimation;
      outDuration?: number;
      /** Motion while the slide shows, after the entrance (off with reduced motion). */
      loop?: LayerLoop;
      /** Seconds per loop cycle. */
      loopSeconds?: number;
    };
    /** Builder only: a locked layer cannot be dragged or picked on the stage (the site ignores it). */
    locked?: boolean;
  },
  LayerStyle
>;

export type Slide = {
  key: string;
  name?: string;
  enabled?: boolean;
  tone?: "light" | "dark";
  /** Overrides the slider's transition for the change *to* this slide. */
  transition?: SlideTransition | "inherit";
  /** Seconds this slide stays (autoplay); 0 = the slider's interval. */
  interval?: number;
  /** Phase 6: shown only from / until these times (ISO, the site checks them at least hourly). */
  from?: string;
  until?: string;
  /** Shown only in these languages (empty: all). */
  locales?: ("fa" | "en" | "tr")[];
  /** Skipped on these devices (not the first slide, which loads with the page). */
  hideOn?: Device[];
  background?: Background;
  copy?: Copy;
  product?: Product;
  ctas?: Ctas;
  mark?: Mark;
  layers?: Layer[];
};
export type SliderSettings = {
  transition?: SlideTransition;
  /** Seconds a transition takes. */
  duration?: number;
  autoplay?: boolean;
  /** Seconds per slide. */
  interval?: number;
  pauseOnHover?: boolean;
  arrows?: boolean;
  numbers?: boolean;
};
export type Slider = { settings?: SliderSettings; slides?: Slide[] };

export const SLIDER_DEFAULTS: Required<SliderSettings> = { transition: "wipe", duration: 1.25, autoplay: true, interval: 7, pauseOnHover: true, arrows: true, numbers: true };

// ── Schema (validated by the API like every other field) ─────────────────────────────────────

const t = (label: string, max = 200): Field => ({ kind: "text", localized: false, max, label });
const L = (label: string, multiline = false, max = 600): Field => ({ kind: "text", localized: true, multiline, max, label });
const n = (label: string, min: number, max: number, integer = false): Field => ({ kind: "number", min, max, integer, label });
const b = (label: string): Field => ({ kind: "boolean", label });
const e = (label: string, values: readonly string[]): Field => ({ kind: "enum", values: [...values], label });
const colour = (label: string): Field => t(label, 40);
const group = (label: string, fields: Record<string, Field>): GroupField => ({ kind: "group", label, fields });
/** The responsive fields again under `tablet` and `mobile`. */
const responsive = (label: string, fixed: Record<string, Field>, fields: Record<string, Field>): GroupField =>
  group(label, { ...fixed, ...fields, tablet: group("Tablet", fields), mobile: group("Mobile", fields) });

const slot = { hidden: b("Hidden"), dx: n("Move across (% of width)", -100, 100), dy: n("Move down (% of width)", -100, 100), z: n("Stacking order", 0, 100, true) };

const BACKGROUND = responsive(
  "Background",
  { imageRtl: { kind: "image", label: "Right-to-left image (Persian)" }, color: colour("Colour"), mirrorRtl: b("Mirror in right-to-left"), kenBurns: b("Slow zoom (Ken Burns)") },
  {
    image: { kind: "image", label: "Image" },
    video: { kind: "file", formats: ["mp4", "webm"], label: "Video (mp4/webm)" },
    noVideo: b("No video on this device"),
    focusX: n("Focus across (%)", 0, 100),
    focusY: n("Focus down (%)", 0, 100),
    overlay: colour("Overlay colour"),
    wash: e("Wash behind the copy", ["auto", "light", "dark", "none"]),
  },
);
const COPY = responsive(
  "Copy",
  { title: L("Title (a second line is muted)", true, 200), lead: L("Lead", true, 400) },
  {
    ...slot,
    color: colour("Title colour"),
    mutedColor: colour("Second line colour"),
    leadColor: colour("Lead colour"),
    align: e("Alignment", ["start", "center", "end"]),
    leadWidth: n("Lead width (%)", 10, 100),
    font: t("Font", 60),
    titleSize: n("Title size (px)", 10, 200),
    leadSize: n("Lead size (px)", 8, 80),
    titleWeight: n("Title weight", 100, 900, true),
    titleLineHeight: n("Title line height", 0.6, 3),
  },
);
const PRODUCT = responsive("Product image", { alt: L("Description (alt)", false, 300) }, { ...slot, image: { kind: "image", label: "Image (transparent PNG or WebP)" }, scale: n("Size (×)", 0.2, 3) });
const CTA_BUTTON = responsive(
  "Button",
  {
    key: { ...t("Key", 40), required: true },
    text: L("Text", false, 120),
    action: e("Action", CTA_ACTIONS),
    href: t("Link or section", 500),
    form: t("Form (slug)", 40),
    department: t("Department", 40),
    subject: L("Subject", false, 200),
    newTab: b("Open in a new tab"),
    style: e("Style", CTA_STYLES),
    icon: e("Icon", CTA_ICONS),
    color: colour("Text colour"),
    background: colour("Background colour"),
    border: colour("Border colour"),
    hoverColor: colour("Text colour on hover"),
    hoverBackground: colour("Background colour on hover"),
  },
  { hidden: b("Hidden") },
);
const CTAS = responsive(
  "Buttons",
  { buttons: { kind: "list", key: "key", max: 6, label: "Buttons", of: CTA_BUTTON } },
  {
    ...slot,
    secondary: b("Show the second button"),
    place: e("Place", ["below", "top"]),
    join: e("Layout", ["separate", "joined"]),
    direction: e("Direction", ["row", "column"]),
    gap: n("Gap (px)", 0, 120),
    align: e("Alignment", ["start", "center", "end"]),
  },
);
const MARK = responsive("Wordmark", {}, { hidden: b("Hidden") });

const LAYER = responsive(
  "Layer",
  {
    key: { ...t("Key", 40), required: true },
    kind: { ...e("Kind", LAYER_KINDS), required: true },
    name: t("Name", 80),
    text: L("Text", true, 2000),
    tag: e("Tag", ["p", "h2", "h3", "span"]),
    href: { kind: "url", label: "Link" },
    alt: L("Description (alt)", false, 300),
    animation: group("Entrance", {
      type: e("Animation", LAYER_ANIMATIONS),
      delay: n("Delay (s)", 0, 10),
      duration: n("Duration (s)", 0.1, 5),
      ease: e("Easing", LAYER_EASES),
      out: e("Exit", LAYER_ANIMATIONS),
      outDuration: n("Exit duration (s)", 0.1, 3),
      loop: e("Motion while shown", LAYER_LOOPS),
      loopSeconds: n("Seconds per motion cycle", 1, 30),
    }),
    locked: b("Locked in the builder"),
  },
  {
    hidden: b("Hidden"),
    x: n("Across (%)", -50, 150),
    y: n("Down (%)", -50, 150),
    anchor: e("Anchor", ANCHORS),
    width: n("Width (% of slide)", 0, 200),
    z: n("Stacking order", 0, 100, true),
    rotate: n("Rotate (°)", -180, 180),
    opacity: n("Opacity", 0, 1),
    color: colour("Text colour"),
    background: colour("Background colour"),
    fontSize: n("Text size (px)", 6, 400),
    fontWeight: n("Weight", 100, 900, true),
    lineHeight: n("Line height", 0.6, 3),
    align: e("Alignment", ["start", "center", "end"]),
    radius: n("Corner radius (px)", 0, 999),
    padding: n("Padding (px)", 0, 200),
    font: t("Font", 60),
    image: { kind: "image", label: "Image" },
  },
);

export const SLIDER_FIELD: GroupField = group("Slider", {
  settings: group("Settings", {
    transition: e("Transition", SLIDE_TRANSITIONS),
    duration: n("Transition time (s)", 0.2, 4),
    autoplay: b("Autoplay"),
    interval: n("Seconds per slide", 2, 60),
    pauseOnHover: b("Pause on hover"),
    arrows: b("Arrows"),
    numbers: b("Slide numbers"),
  }),
  slides: {
    kind: "list",
    key: "key",
    max: 20,
    label: "Slides",
    of: group("Slide", {
      key: { ...t("Key", 40), required: true },
      name: t("Name", 80),
      enabled: b("Shown"),
      tone: e("Tone", ["light", "dark"]),
      transition: e("Transition", ["inherit", ...SLIDE_TRANSITIONS]),
      interval: n("Seconds (0 = slider)", 0, 60),
      from: t("Show from (date and time)", 30),
      until: t("Show until (date and time)", 30),
      locales: { kind: "list", label: "Languages", max: 3, of: e("Language", ["fa", "en", "tr"]) },
      hideOn: { kind: "list", label: "Skipped on", max: 2, of: e("Device", ["tablet", "mobile"]) },
      background: BACKGROUND,
      copy: COPY,
      product: PRODUCT,
      ctas: CTAS,
      mark: MARK,
      layers: { kind: "list", key: "key", max: 40, label: "Layers", of: LAYER },
    }),
  },
});

// ── Buttons ─────────────────────────────────────────────────────────────────────────────────

/** The two buttons every slide had before buttons were editable (request a quote, our story). */
export const DEFAULT_CTA_BUTTONS: CtaButton[] = [
  { key: "quote", text: { fa: "درخواست استعلام قیمت", en: "Request a quote", tr: "Fiyat teklifi isteyin" }, action: "inquiry", style: "solid", icon: "arrow" },
  { key: "story", text: { fa: "داستان ما را ببینید", en: "Watch our story", tr: "Hikâyemizi izleyin" }, action: "link", href: "/about", style: "ghost", icon: "play" },
];

/**
 * A slide's buttons. Slides saved before buttons were editable get the two default buttons, and
 * their per-device "second button" switch becomes the story button's hidden state.
 */
export function ctaButtonsOf(ctas: Ctas | undefined): CtaButton[] {
  if (ctas?.buttons) return ctas.buttons;
  const hide = (o: { secondary?: boolean } | undefined) => (o?.secondary === undefined ? undefined : o.secondary === false);
  const story: CtaButton = { ...DEFAULT_CTA_BUTTONS[1]! };
  const base = hide(ctas);
  const tablet = hide(ctas?.tablet);
  const mobile = hide(ctas?.mobile);
  if (base !== undefined) story.hidden = base;
  if (tablet !== undefined) story.tablet = { hidden: tablet };
  if (mobile !== undefined) story.mobile = { hidden: mobile };
  return [{ ...DEFAULT_CTA_BUTTONS[0]! }, story];
}

/** Where a button goes. Section ids and form slugs are checked; links must be site paths or http(s). */
export function ctaHref(b: Pick<CtaButton, "action" | "href" | "form">, locale: string, inquiry: string): string {
  const action = b.action ?? "inquiry";
  if (action === "section") {
    const id = typeof b.href === "string" ? b.href.replace(/^#/, "") : "";
    return /^[\w-]{1,60}$/.test(id) ? `#${id}` : "#";
  }
  if (action === "link") {
    const h = typeof b.href === "string" ? b.href.trim() : "";
    if (/^https?:\/\/[^\s"'<>]+$/i.test(h) || /^(\/(?!\/)|#)[^\s"'<>]*$/.test(h) || /^(mailto|tel):[^\s"'<>]+$/i.test(h)) return h;
    return `/${locale}`;
  }
  return inquiry;
}
export const safeFormSlug = (v: unknown): string | undefined => (typeof v === "string" && /^[a-z0-9][a-z0-9-]{1,39}$/.test(v) ? v : undefined);

// ── Reading ─────────────────────────────────────────────────────────────────────────────────

/** The value of a responsive object on one device (desktop → tablet → mobile cascade). */
export function atDevice<T extends { tablet?: unknown; mobile?: unknown }>(v: T | undefined, device: Device): Omit<T, "tablet" | "mobile"> {
  if (!v) return {} as Omit<T, "tablet" | "mobile">;
  const { tablet, mobile, ...base } = v as T & Record<string, unknown>;
  const clean = (o: unknown) => Object.fromEntries(Object.entries((o as Record<string, unknown>) ?? {}).filter(([, x]) => x !== undefined && x !== null && x !== ""));
  if (device === "desktop") return base as Omit<T, "tablet" | "mobile">;
  const t = { ...base, ...clean(tablet) };
  return (device === "tablet" ? t : { ...t, ...clean(mobile) }) as Omit<T, "tablet" | "mobile">;
}

/** Only colours, so content can never smuggle CSS (`red; background:url(…)`). */
export function safeColour(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
  if (/^(rgb|hsl)a?\(\s*[\d.]+%?\s*[, ]\s*[\d.]+%?\s*[, ]\s*[\d.]+%?\s*([,/]\s*[\d.]+%?\s*)?\)$/i.test(s)) return s;
  if (/^(transparent|currentcolor|white|black)$/i.test(s)) return s;
  return undefined;
}
/** Font ids are slugs (built-ins: sans, ui, mark; uploads: their key). */
export const safeFontId = (v: unknown): string | undefined => (typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/i.test(v) ? v : undefined);

export const newKey = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;

/** A new layer with starter content. */
export function newLayer(kind: LayerKind, key = newKey(kind)): Layer {
  const base = { key, kind, x: 50, y: 40, anchor: "center" as Anchor, z: 50, animation: { type: "up" as LayerAnimation, delay: 0.2, duration: 0.8 } };
  if (kind === "text") return { ...base, text: { fa: "متن تازه", en: "New text" }, tag: "p", fontSize: 48, fontWeight: 700, color: "#0e2b46", width: 40, tablet: { fontSize: 36 }, mobile: { fontSize: 26, width: 80 } };
  if (kind === "button") return { ...base, text: { fa: "بیشتر بدانید", en: "Learn more" }, href: "#contact", fontSize: 16, fontWeight: 600, color: "#ffffff", background: "#0e2b46", radius: 999, padding: 16 };
  if (kind === "shape") return { ...base, width: 20, background: "#92b6dd80", radius: 24, animation: { type: "fade", delay: 0, duration: 1 } };
  return { ...base, width: 30, animation: { type: "zoom", delay: 0.3, duration: 1 } };
}

export function newSlide(key = newKey("slide")): Slide {
  return { key, enabled: true, tone: "light", transition: "inherit", background: { color: "#efe7dd" }, copy: { title: { fa: "عنوان تازه\nخط دوم", en: "New title\nsecond line" }, lead: { fa: "متن کوتاه زیر عنوان.", en: "A short line under the title." } }, layers: [] };
}

type LegacyHero = {
  hero?: { slides?: { title?: L10n[]; lead?: L10n; productsAlt?: L10n }[] };
  images?: { slides?: { id: string; tone?: string; background?: ImageValue; backgroundRtl?: ImageValue; backgroundMobile?: ImageValue; product?: ImageValue }[] };
  slider?: Slider;
};

const joinLines = (lines: L10n[] | undefined): L10n | undefined => {
  if (!lines?.length) return undefined;
  const locales = [...new Set(lines.flatMap((l) => Object.keys(l)))] as (keyof L10n)[];
  return Object.fromEntries(locales.map((loc) => [loc, lines.map((l) => l[loc] ?? l.en ?? l.fa ?? "").join("\n")]));
};

/**
 * The slider of a `page.home.hero` entry. Entries made before the slider builder carry slides as
 * copy (`hero.slides`) plus images (`images.slides`); they are read into the same model, with the
 * settings each designed slide had in code, so the site looks the same until someone edits it.
 */
export function sliderOf(data: LegacyHero | undefined): Slider {
  if (data?.slider?.slides?.length) return data.slider;
  const copy = data?.hero?.slides ?? [];
  const slides = (data?.images?.slides ?? []).slice(0, copy.length || undefined).map((s, i): Slide => {
    const c = copy[i] ?? {};
    const packaging = s.id === "packaging";
    const dark = s.tone === "dark";
    return {
      key: s.id,
      enabled: true,
      tone: dark ? "dark" : "light",
      transition: "inherit",
      background: {
        ...(s.background ? { image: s.background } : {}),
        ...(s.backgroundRtl ? { imageRtl: s.backgroundRtl } : {}),
        mirrorRtl: !packaging,
        wash: packaging ? "none" : dark ? "dark" : "auto",
        ...(s.backgroundMobile ? { mobile: { image: s.backgroundMobile, ...(packaging ? { focusX: 50, focusY: 100 } : {}) } } : {}),
      },
      copy: { ...(c.title ? { title: joinLines(c.title) } : {}), ...(c.lead ? { lead: c.lead } : {}), ...(packaging ? { mobile: { leadWidth: 78 } } : {}) },
      product: { ...(s.product ? { image: s.product } : { hidden: true }), ...(c.productsAlt ? { alt: c.productsAlt } : {}) },
      ctas: packaging ? { mobile: { place: "top", secondary: false } } : {},
      mark: packaging ? { hidden: true } : {},
      layers: [],
    };
  });
  return { settings: { ...SLIDER_DEFAULTS }, slides };
}
