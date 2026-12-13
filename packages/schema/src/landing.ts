import type { Field, GroupField } from "./fields.ts";
import { LOCALES, type Locale, type Localized, type ImageValue } from "./fields.ts";
import { BLOCK_KINDS, BLOCK_PROPS, SECTION_LOOK, newBlock, type LayoutSection, type PageSectionDef } from "./blocks.ts";

/**
 * Landing pages (phase 8): pages operators create in the console, each at `/<locale>/<slug>`, built
 * from a hero, page-builder blocks and the shared closing call to action. They carry their own search
 * fields and join the sitemap, hreflang and llms.txt by themselves.
 */
export const LANDING_KEY = "page.landings";

export type LandingPage = {
  id: string;
  slug: string;
  enabled?: boolean;
  /** Languages the page exists in (empty: all). */
  locales?: Locale[];
  title?: Localized;
  description?: Localized;
  image?: ImageValue | null;
  noindex?: boolean;
  hero?: { eyebrow?: Localized; heading?: Localized; lead?: Localized; image?: ImageValue | null; tone?: "light" | "dark" };
  layout?: { sections?: LayoutSection[] };
};

/** Built-in sections of a landing page (the rest are blocks). */
export const LANDING_SECTIONS = {
  hero: { label: "بالای صفحه", entry: LANDING_KEY, styles: [], paths: ["/hero"] },
  closing: { label: "دعوت پایانی", entry: "global.site", styles: [] },
} as const satisfies Record<string, PageSectionDef>;

/**
 * First path segments the site already uses: a landing page can't take them. Kept in step with
 * apps/web/app/[locale] (a test there checks it).
 */
export const LANDING_RESERVED = ["products", "printing", "about", "applications", "contact", "blog", "forms", "visual", "api", "media", "images", "videos", "fonts", "sitemap.xml", "robots.txt", "llms.txt", "llms-full.txt", "manifest.webmanifest", "opengraph-image", "icon", "apple-icon", "draft", "search", "en", "fa", "tr"] as const;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Why a slug can't be used ("" when it can). `taken` lists the other pages' slugs. */
export function slugProblem(slug: string, taken: readonly string[] = []): string {
  if (!slug) return "نشانی صفحه خالی است.";
  if (slug.length > 60) return "نشانی صفحه بیش از ۶۰ نویسه است.";
  if (!SLUG_PATTERN.test(slug)) return "نشانی فقط حروف کوچک انگلیسی، عدد و خط تیره دارد (مثل spring-offer).";
  if ((LANDING_RESERVED as readonly string[]).includes(slug)) return "این نشانی را خود سایت به کار می‌برد.";
  if (taken.includes(slug)) return "صفحهٔ دیگری همین نشانی را دارد.";
  return "";
}

/** A slug made from a title (latin letters and digits only; "" when nothing usable is left). */
export const landingSlug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const L = (label: string, max: number, multiline = false): Field => ({ kind: "text", localized: true, max, multiline, label });

export const LANDING_PAGE_FIELD: GroupField = {
  kind: "group",
  label: "Landing page",
  fields: {
    id: { kind: "text", localized: false, max: 60, label: "Id", required: true },
    slug: { kind: "text", localized: false, max: 60, label: "Address (slug)", required: true, help: "بخش آخر نشانی صفحه، مثل spring-offer → arapoush.com/fa/spring-offer. فقط حروف کوچک انگلیسی، عدد و خط تیره." },
    enabled: { kind: "boolean", label: "Published on the site" },
    locales: { kind: "list", label: "Languages (empty: all)", max: LOCALES.length, of: { kind: "enum", values: [...LOCALES] } },
    title: { ...L("Search title", 120), help: "عنوان در نتایج گوگل و برگهٔ مرورگر. تا ۶۰ نویسه کامل دیده می‌شود." } as Field,
    description: { ...L("Search description", 300, true), help: "متن زیر عنوان در نتایج جست‌وجو؛ بهتر است ۷۰ تا ۱۶۰ نویسه باشد." } as Field,
    image: { kind: "image", label: "Share image (Open Graph)", help: "۱۲۰۰ × ۶۳۰ پیکسل. خالی بماند: تصویر بالای صفحه یا تصویر اشتراک سایت." },
    noindex: { kind: "boolean", operatorOnly: true, label: "Hide from search engines (noindex)" },
    hero: {
      kind: "group",
      label: "Top of the page",
      fields: {
        eyebrow: L("Eyebrow", 80),
        heading: L("Heading (H1)", 200),
        lead: L("Lead", 600, true),
        image: { kind: "image", label: "Image" },
        tone: { kind: "enum", values: ["light", "dark"], label: "Background" },
      },
    },
    layout: {
      kind: "group",
      label: "Layout",
      fields: {
        sections: {
          kind: "list",
          key: "id",
          max: 40,
          label: "Sections",
          of: {
            kind: "group",
            fields: {
              id: { kind: "text", localized: false, max: 60, label: "Id" },
              type: { kind: "enum", values: [...Object.keys(LANDING_SECTIONS), ...BLOCK_KINDS], label: "Section type" },
              enabled: { kind: "boolean", label: "Shown" },
              props: BLOCK_PROPS,
              look: SECTION_LOOK,
            },
          },
        },
      },
    },
  },
};

export const LANDING_FIELD: GroupField = {
  kind: "group",
  label: "Landing pages",
  fields: { pages: { kind: "list", key: "id", max: 60, label: "Pages", of: LANDING_PAGE_FIELD } },
};

const t = (fa: string, en: string) => ({ fa, en });
const blk = (kind: Parameters<typeof newBlock>[0], id: string, props?: LayoutSection["props"]): LayoutSection => {
  const b = newBlock(kind, id);
  return props ? { ...b, props: { ...b.props, ...props } } : b;
};
const closing: LayoutSection = { id: "closing", type: "closing", enabled: true };

/** Starting points for a new landing page. */
export const LANDING_TEMPLATES: { id: string; name: string; note: string; sections: () => LayoutSection[]; hero: LandingPage["hero"] }[] = [
  {
    id: "blank",
    name: "خالی",
    note: "فقط بالای صفحه و دعوت پایانی",
    hero: { heading: t("عنوان صفحه", "Page heading"), lead: t("یک جملهٔ کوتاه دربارهٔ این صفحه.", "One short line about this page."), tone: "light" },
    sections: () => [{ id: "hero", type: "hero", enabled: true }, closing],
  },
  {
    id: "product",
    name: "معرفی محصول",
    note: "تصویر و متن، آمار، مدل سه‌بعدی، پرسش‌ها و فرم",
    hero: { eyebrow: t("محصول تازه", "New product"), heading: t("نام محصول", "Product name"), lead: t("مهم‌ترین مزیت محصول در یک جمله.", "The product's main benefit in one line."), tone: "dark" },
    sections: () => [
      { id: "hero", type: "hero", enabled: true },
      blk("imageText", "intro"),
      blk("stats", "figures"),
      blk("product3d", "model"),
      blk("faq", "faq"),
      blk("form", "inquiry"),
      closing,
    ],
  },
  {
    id: "campaign",
    name: "کمپین و پیشنهاد",
    note: "پیشنهاد، نظر مشتریان، دعوت به اقدام و فرم",
    hero: { eyebrow: t("پیشنهاد ویژه", "Special offer"), heading: t("پیشنهاد این فصل", "This season's offer"), lead: t("چه می‌دهید، تا کی و برای چه کسی.", "What you offer, until when and for whom."), tone: "dark" },
    sections: () => [
      { id: "hero", type: "hero", enabled: true },
      blk("richText", "offer"),
      blk("testimonial", "quotes"),
      blk("cta", "act"),
      blk("form", "inquiry"),
    ],
  },
  {
    id: "event",
    name: "رویداد و نمایشگاه",
    note: "دربارهٔ رویداد، برنامه، گالری و ثبت‌نام",
    hero: { eyebrow: t("نمایشگاه", "Exhibition"), heading: t("ما را در نمایشگاه ببینید", "Meet us at the fair"), lead: t("تاریخ، سالن و غرفه.", "Dates, hall and stand."), tone: "light" },
    sections: () => [
      { id: "hero", type: "hero", enabled: true },
      blk("richText", "about-event"),
      blk("timeline", "schedule", { title: t("برنامه", "Schedule") }),
      blk("gallery", "photos"),
      blk("form", "register", { title: t("ثبت‌نام بازدید", "Book a visit") }),
      closing,
    ],
  },
];

/** A new landing page from a template. */
export function newLanding(template: string, id: string, slug: string, name: string): LandingPage {
  const tpl = LANDING_TEMPLATES.find((x) => x.id === template) ?? LANDING_TEMPLATES[0]!;
  return {
    id,
    slug,
    enabled: false,
    locales: [],
    title: { fa: name },
    description: {},
    hero: { ...tpl.hero, heading: name ? { ...tpl.hero?.heading, fa: name } : tpl.hero?.heading },
    layout: { sections: tpl.sections() },
  };
}

/** The landing entry's pages. */
export const landingsOf = (data: unknown): LandingPage[] => {
  const pages = (data && typeof data === "object" ? (data as { pages?: unknown }).pages : null) ?? [];
  return Array.isArray(pages) ? (pages as LandingPage[]).filter((p) => p && typeof p.slug === "string" && typeof p.id === "string") : [];
};

/** Whether a page is live in a language (published, a usable slug and the language allowed). */
export const landingLive = (p: LandingPage, locale: Locale) =>
  p.enabled === true && !slugProblem(p.slug) && (!p.locales?.length || p.locales.includes(locale));
