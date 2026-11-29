import type { GroupField } from "./fields.ts";

/**
 * Page-builder blocks (P12). Built-in home sections read their own entries; blocks carry their data
 * in the layout (`sections[i].props`). One superset group serves every block kind; the console shows
 * only the fields of the selected kind (BLOCK_FIELDS).
 */
export const SECTION_TYPES = ["hero", "products", "applications", "insights", "partners", "certifications"] as const;
export const BLOCK_KINDS = ["richText", "imageText", "cta", "faq", "form", "spacer", "product3d"] as const;
export type SectionType = (typeof SECTION_TYPES)[number];
export type BlockKind = (typeof BLOCK_KINDS)[number];
export const isBlockKind = (t: string): t is BlockKind => (BLOCK_KINDS as readonly string[]).includes(t);

/** Built-in sections → the entry their copy lives in (the visual editor edits that entry). */
export const SECTION_ENTRY: Record<SectionType, string> = {
  hero: "page.home.hero",
  products: "page.home.products",
  applications: "page.home.applications",
  insights: "page.home.insights",
  partners: "page.home.partners",
  certifications: "page.home.certifications",
};

const L = (label: string, multiline = false, max = 4000) => ({ kind: "text" as const, localized: true, multiline, max, label });

export const BLOCK_PROPS: GroupField = {
  kind: "group",
  label: "Block content",
  fields: {
    eyebrow: L("Eyebrow", false, 80),
    title: L("Title", false, 200),
    body: L("Text", true),
    image: { kind: "image", label: "Image" },
    imageSide: { kind: "enum", values: ["start", "end"], label: "Image side" },
    tone: { kind: "enum", values: ["light", "dark"], label: "Background" },
    button: { kind: "group", label: "Button", fields: { label: L("Button label", false, 60), href: { kind: "url", label: "Button link" } } },
    items: { kind: "list", label: "Questions", max: 30, of: { kind: "group", fields: { q: L("Question", false, 300), a: L("Answer", true, 3000) } } },
    form: { kind: "text", localized: false, max: 40, label: "Form address (slug)" },
    size: { kind: "enum", values: ["s", "m", "l"], label: "Space" },
    display: { kind: "enum", values: ["both", "model", "photo"], label: "Show (3D, industrial photo or both)" },
    bodyPart: { kind: "text", localized: false, max: 40, label: "Body (part id from the 3D studio)" },
    closurePart: { kind: "text", localized: false, max: 40, label: "Closure or nozzle (part id from the 3D studio)" },
  },
};

/** Which block fields each kind uses (the console shows only these). */
export const BLOCK_FIELDS: Record<BlockKind, (keyof typeof BLOCK_PROPS.fields)[]> = {
  richText: ["eyebrow", "title", "body", "tone"],
  imageText: ["eyebrow", "title", "body", "image", "imageSide", "button", "tone"],
  cta: ["title", "body", "button", "tone"],
  faq: ["eyebrow", "title", "items"],
  form: ["eyebrow", "title", "body", "form", "tone"],
  spacer: ["size"],
  product3d: ["eyebrow", "title", "body", "display", "bodyPart", "closurePart", "image", "imageSide", "button", "tone"],
};

export type L10n = Partial<Record<"fa" | "en" | "tr", string>>;
export type BlockProps = {
  eyebrow?: L10n;
  title?: L10n;
  body?: L10n;
  image?: { src: string; width?: number; height?: number; alt?: L10n };
  imageSide?: "start" | "end";
  tone?: "light" | "dark";
  button?: { label?: L10n; href?: string };
  items?: { q?: L10n; a?: L10n }[];
  form?: string;
  size?: "s" | "m" | "l";
  /** product3d: what the visitor sees; parts are `product.parts` ids. */
  display?: "both" | "model" | "photo";
  bodyPart?: string;
  closurePart?: string;
};
/** `type` is a built-in section of its page or a block kind; `style` picks a variant of a built-in section. */
export type LayoutSection = { id: string; type: SectionType | BlockKind | (string & {}); enabled: boolean; style?: string; props?: BlockProps };

/** A new block with sensible starter content. */
export function newBlock(kind: BlockKind, id: string): LayoutSection {
  const base: Record<BlockKind, BlockProps> = {
    richText: { title: { fa: "عنوان تازه", en: "New heading" }, body: { fa: "متن این بخش را بنویسید.", en: "Write this section's text." }, tone: "light" },
    imageText: { title: { fa: "عنوان تازه", en: "New heading" }, body: { fa: "متن کنار تصویر.", en: "Text beside the image." }, imageSide: "end", tone: "light" },
    cta: { title: { fa: "آماده‌اید شروع کنیم؟", en: "Ready to start?" }, body: {}, button: { label: { fa: "تماس با ما", en: "Contact us" }, href: "#contact" }, tone: "dark" },
    faq: { title: { fa: "پرسش‌های پرتکرار", en: "Frequently asked questions" }, items: [{ q: { fa: "پرسش", en: "Question" }, a: { fa: "پاسخ", en: "Answer" } }] },
    form: { title: { fa: "با ما در تماس باشید", en: "Get in touch" }, form: "contact", tone: "light" },
    spacer: { size: "m" },
    product3d: { title: { fa: "محصول را از هر زاویه ببینید", en: "See the product from every side" }, body: { fa: "مدل سه‌بعدی از فایل صنعتی خود قطعه.", en: "A 3D model made from the part's own factory file." }, display: "both", imageSide: "end", tone: "light" },
  };
  return { id, type: kind, enabled: true, props: base[kind] };
}

/**
 * Pages whose sections operators order, hide, restyle and mix with blocks (P12, T4). `path` is
 * where the section list lives in `entry`; each built-in section names the entry its copy lives
 * in (what the visual editor opens), its style variants (first is the default) and, with `fixed`, that it can never be hidden.
 */
/** `paths`: the parts of `entry` this section shows (the visual editor's inspector lists only these; absent: the whole entry). */
export type PageSectionDef = { label: string; entry: string; styles: readonly string[]; fixed?: boolean; paths?: readonly string[] };
export type PageLayoutDef = { entry: string; path: string; sections: Record<string, PageSectionDef> };

export const TUBE_SECTIONS = {
  hero: { label: "بالای صفحه", entry: "product.tube.page", styles: ["media", "compact"] },
  configurator: { label: "پیکربندی تیوب", entry: "product.tube.catalogue", styles: ["viewerStart", "viewerEnd"] },
  samples: { label: "نمونه‌های مرتبط", entry: "product.tube.catalogue", styles: ["grid", "rail"] },
  quote: { label: "استعلام قیمت", entry: "product.tube.page", styles: [] },
  structure: { label: "ساختار لایه‌ها", entry: "product.tube.page", styles: ["split", "stacked"] },
  closing: { label: "دعوت پایانی", entry: "global.site", styles: [] },
} as const satisfies Record<string, PageSectionDef>;
export type TubeSectionType = keyof typeof TUBE_SECTIONS;

/** The effervescent tube page (E1): the 3D story stage always stays, the renderer opens it. */
export const EFF_SECTIONS = {
  stage: {
    label: "داستان سه‌بعدی (بالای صفحه)",
    entry: "product.effervescent.page",
    styles: [],
    fixed: true,
    paths: ["/productEff/eyebrow", "/productEff/title", "/productEff/lead", "/productEff/quote", "/productEff/sizesLink", "/productEff/story", "/productEff/drag", "/productEff/viewerLabel", "/productEff/scatter", "/productEff/tapHint", "/productEff/drop", "/data/defaultSize", "/data/stage", "/data/art", "/data/assembly", "/data/images/poster", "/data/images/posters"],
  },
  sizes: { label: "سایزها و استعلام", entry: "product.effervescent.page", styles: [], paths: ["/productEff/sizes", "/data/sizes", "/data/renderPxPerMm"] },
  caps: { label: "مقایسهٔ درپوش‌ها", entry: "product.effervescent.page", styles: [], paths: ["/productEff/caps", "/data/caps"] },
  uses: { label: "کاربردها", entry: "product.effervescent.page", styles: [], paths: ["/productEff/uses", "/data/images/usesPhoto", "/data/images/usesBg", "/data/images/uses"] },
  making: { label: "ساخت و گواهینامه‌ها", entry: "product.effervescent.page", styles: [], paths: ["/productEff/make", "/data/dailyCapacity", "/data/since"] },
  closing: { label: "دعوت پایانی", entry: "global.site", styles: [] },
} as const satisfies Record<string, PageSectionDef>;
export type EffSectionType = keyof typeof EFF_SECTIONS;

const HOME_LABEL: Record<SectionType, string> = { hero: "اسلایدر بالای صفحه", products: "محصولات", applications: "کاربردها", insights: "مقاله‌ها", partners: "مشتریان", certifications: "گواهینامه‌ها" };

export const PAGE_LAYOUTS: Record<"home" | "tube" | "eff", PageLayoutDef> = {
  home: { entry: "page.home.layout", path: "/sections", sections: Object.fromEntries(SECTION_TYPES.map((t) => [t, { label: HOME_LABEL[t], entry: SECTION_ENTRY[t], styles: [] }])) },
  tube: { entry: "product.tube.page", path: "/layout/sections", sections: TUBE_SECTIONS },
  eff: { entry: "product.effervescent.page", path: "/layout/sections", sections: EFF_SECTIONS },
};
/** Every style value any page uses (the schema enum for `style`). */
export const SECTION_STYLES = [...new Set([...Object.values(TUBE_SECTIONS), ...Object.values(EFF_SECTIONS)].flatMap((s): readonly string[] => s.styles))];
