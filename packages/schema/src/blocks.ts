import type { GroupField } from "./fields.ts";

/**
 * Page-builder blocks (P12). Built-in home sections read their own entries; blocks carry their data
 * in the layout (`sections[i].props`). One superset group serves every block kind; the console shows
 * only the fields of the selected kind (BLOCK_FIELDS).
 */
export const SECTION_TYPES = ["hero", "products", "applications", "insights", "partners", "certifications"] as const;
export const BLOCK_KINDS = ["richText", "imageText", "cta", "faq", "form", "spacer", "product3d", "gallery", "stats", "logos", "testimonial", "video", "tabs", "compare", "timeline"] as const;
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
    shoulderPart: { kind: "text", localized: false, max: 40, label: "Shoulder (part id from the 3D studio)" },
    closurePart: { kind: "text", localized: false, max: 40, label: "Closure or nozzle (part id from the 3D studio)" },
    // Phase 5 blocks: each list has only the fields its block shows.
    gallery: { kind: "list", label: "Gallery pictures", max: 24, of: { kind: "group", fields: { image: { kind: "image", label: "Picture" }, caption: L("Caption", false, 200) } } },
    columns: { kind: "enum", values: ["2", "3", "4"], label: "Columns" },
    stats: { kind: "list", label: "Figures", max: 8, of: { kind: "group", fields: { value: L("Figure (e.g. 20+)", false, 20), label: L("What it counts", false, 120) } } },
    logos: { kind: "list", label: "Logos", max: 40, of: { kind: "group", fields: { image: { kind: "image", label: "Logo" }, name: L("Name", false, 120), href: { kind: "url", label: "Link" } } } },
    quotes: { kind: "list", label: "Quotes", max: 12, of: { kind: "group", fields: { quote: L("Quote", true, 1200), name: L("Name", false, 120), role: L("Role and company", false, 160), image: { kind: "image", label: "Photo" } } } },
    video: { kind: "text", localized: false, max: 300, label: "Video file (/media/… or /videos/…, MP4 or WebM)" },
    tabs: { kind: "list", label: "Tabs", max: 8, of: { kind: "group", fields: { title: L("Tab title", false, 80), body: L("Text", true, 3000) } } },
    compareHead: { kind: "list", label: "Column titles", max: 5, of: L("Column", false, 80) },
    compareRows: { kind: "list", label: "Rows", max: 30, of: { kind: "group", fields: { label: L("Row", false, 120), cells: { kind: "list", label: "Cells (in column order)", max: 5, of: L("Cell", false, 200) } } } },
    events: { kind: "list", label: "Milestones", max: 30, of: { kind: "group", fields: { year: L("Year or date", false, 30), title: L("Title", false, 160), body: L("Text", true, 1200) } } },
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
  product3d: ["eyebrow", "title", "body", "display", "bodyPart", "shoulderPart", "closurePart", "image", "imageSide", "button", "tone"],
  gallery: ["eyebrow", "title", "gallery", "columns", "tone"],
  stats: ["eyebrow", "title", "stats", "tone"],
  logos: ["eyebrow", "title", "logos", "tone"],
  testimonial: ["eyebrow", "title", "quotes", "tone"],
  video: ["eyebrow", "title", "body", "video", "image", "tone"],
  tabs: ["eyebrow", "title", "tabs", "tone"],
  compare: ["eyebrow", "title", "body", "compareHead", "compareRows", "tone"],
  timeline: ["eyebrow", "title", "events", "tone"],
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
  shoulderPart?: string;
  closurePart?: string;
  gallery?: { image?: Img; caption?: L10n }[];
  columns?: "2" | "3" | "4";
  stats?: { value?: L10n; label?: L10n }[];
  logos?: { image?: Img; name?: L10n; href?: string }[];
  quotes?: { quote?: L10n; name?: L10n; role?: L10n; image?: Img }[];
  /** A site path to an MP4 or WebM file; `image` is its poster. */
  video?: string;
  tabs?: { title?: L10n; body?: L10n }[];
  compareHead?: L10n[];
  compareRows?: { label?: L10n; cells?: L10n[] }[];
  events?: { year?: L10n; title?: L10n; body?: L10n }[];
};
type Img = { src: string; width?: number; height?: number; alt?: L10n };
/** Spacing steps a section can add above or below itself. */
export const SECTION_SPACES = ["none", "s", "m", "l", "xl"] as const;
export type SectionSpace = (typeof SECTION_SPACES)[number];
/**
 * How a section sits on the page (phase 3): background, extra space, where it hides and its link
 * anchor. Spacing and hiding can differ per device (tablet and mobile override desktop).
 */
export type SectionLook = {
  background?: string;
  backgroundImage?: { src: string; width?: number; height?: number };
  /** Text colour family on the background: light text on a dark background, or dark text. */
  ink?: "auto" | "light" | "dark";
  spaceBefore?: SectionSpace;
  spaceAfter?: SectionSpace;
  width?: "full" | "contained";
  /** `#anchor` other links can jump to (letters, digits, dashes). */
  anchor?: string;
  hideOn?: ("desktop" | "tablet" | "mobile")[];
  hideLocales?: ("fa" | "en" | "tr")[];
  tablet?: { spaceBefore?: SectionSpace; spaceAfter?: SectionSpace };
  mobile?: { spaceBefore?: SectionSpace; spaceAfter?: SectionSpace };
};
/** `type` is a built-in section of its page or a block kind; `style` picks a variant of a built-in section; `look` places it on the page. */
export type LayoutSection = { id: string; type: SectionType | BlockKind | (string & {}); enabled: boolean; style?: string; props?: BlockProps; look?: SectionLook };

const space = (label: string) => ({ kind: "enum" as const, values: [...SECTION_SPACES], label });
/** The `look` field of every section list (console: «ظاهر بخش»). */
export const SECTION_LOOK: GroupField = {
  kind: "group",
  label: "Section look",
  fields: {
    background: { kind: "text", localized: false, max: 40, label: "Background colour" },
    backgroundImage: { kind: "image", label: "Background image" },
    ink: { kind: "enum", values: ["auto", "light", "dark"], label: "Text colour" },
    spaceBefore: space("Space above"),
    spaceAfter: space("Space below"),
    width: { kind: "enum", values: ["full", "contained"], label: "Width" },
    anchor: { kind: "text", localized: false, max: 40, label: "Anchor (#link)" },
    hideOn: { kind: "list", label: "Hidden on", max: 3, of: { kind: "enum", values: ["desktop", "tablet", "mobile"], label: "Device" } },
    hideLocales: { kind: "list", label: "Hidden in", max: 3, of: { kind: "enum", values: ["fa", "en", "tr"], label: "Language" } },
    tablet: { kind: "group", label: "Tablet", fields: { spaceBefore: space("Space above"), spaceAfter: space("Space below") } },
    mobile: { kind: "group", label: "Mobile", fields: { spaceBefore: space("Space above"), spaceAfter: space("Space below") } },
  },
};

/** A section anchor as the page can use it in an `id` (empty when unusable). */
export const anchorOf = (look: SectionLook | undefined) => (look?.anchor ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);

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
    gallery: { title: { fa: "گالری", en: "Gallery" }, gallery: [], columns: "3", tone: "light" },
    stats: {
      title: { fa: "آراپوش در یک نگاه", en: "Arapoush at a glance" },
      stats: [
        { value: { fa: "۲۰+", en: "20+" }, label: { fa: "سال تجربه", en: "years of experience" } },
        { value: { fa: "۵۰۰+", en: "500+" }, label: { fa: "مشتری", en: "customers" } },
        { value: { fa: "۹۹٪", en: "99%" }, label: { fa: "تحویل به‌موقع", en: "on-time delivery" } },
      ],
      tone: "light",
    },
    logos: { title: { fa: "مشتریان ما", en: "Our customers" }, logos: [], tone: "light" },
    testimonial: { title: { fa: "مشتریان دربارهٔ ما", en: "What customers say" }, quotes: [{ quote: { fa: "متن نظر مشتری.", en: "The customer's words." }, name: { fa: "نام", en: "Name" }, role: { fa: "سمت، شرکت", en: "Role, company" } }], tone: "light" },
    video: { title: { fa: "ویدیو", en: "Video" }, tone: "dark" },
    tabs: { title: { fa: "بیشتر بدانید", en: "Learn more" }, tabs: [{ title: { fa: "تب اول", en: "First tab" }, body: { fa: "متن تب اول.", en: "First tab text." } }, { title: { fa: "تب دوم", en: "Second tab" }, body: { fa: "متن تب دوم.", en: "Second tab text." } }], tone: "light" },
    compare: {
      title: { fa: "مقایسه", en: "Comparison" },
      compareHead: [{ fa: "گزینهٔ الف", en: "Option A" }, { fa: "گزینهٔ ب", en: "Option B" }],
      compareRows: [{ label: { fa: "ویژگی", en: "Feature" }, cells: [{ fa: "بله", en: "Yes" }, { fa: "خیر", en: "No" }] }],
      tone: "light",
    },
    timeline: { title: { fa: "مسیر ما", en: "Our journey" }, events: [{ year: { fa: "۱۳۸۳", en: "2004" }, title: { fa: "آغاز", en: "The start" }, body: { fa: "شرح کوتاه.", en: "A short note." } }], tone: "light" },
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

/** About page (phase 3): the film, the story, the factory, honours. */
export const ABOUT_SECTIONS = {
  hero: { label: "فیلم و معرفی", entry: "page.about", styles: [], paths: ["/hero", "/images/poster"] },
  story: { label: "داستان آراپوش", entry: "page.about", styles: [], paths: ["/story"] },
  gallery: { label: "کارخانه", entry: "page.about", styles: [], paths: ["/gallery"] },
  honours: { label: "افتخارات و گواهینامه‌ها", entry: "page.about", styles: [], paths: ["/honours"] },
  closing: { label: "دعوت پایانی", entry: "global.site", styles: [] },
} as const satisfies Record<string, PageSectionDef>;
/** Printing page (phase 3). */
export const PRINTING_SECTIONS = {
  hero: { label: "بالای صفحه", entry: "page.printing", styles: [], paths: ["/hero"] },
  tech: { label: "روش‌های چاپ", entry: "page.printing", styles: [], paths: ["/tech"] },
  guide: { label: "راهنمای انتخاب", entry: "page.printing", styles: [], paths: ["/guide"] },
  samples: { label: "نمونه‌ها", entry: "page.printing", styles: [], paths: ["/samples"] },
  downloads: { label: "دانلودها", entry: "page.printing", styles: [], paths: ["/downloads"] },
  compare: { label: "مقایسهٔ روش‌ها", entry: "page.printing", styles: [], paths: ["/compare"] },
  cta: { label: "دعوت چاپ", entry: "page.printing", styles: [], paths: ["/cta"] },
  closing: { label: "دعوت پایانی", entry: "global.site", styles: [] },
} as const satisfies Record<string, PageSectionDef>;
/** Applications page (phase 3). */
export const APPLICATIONS_SECTIONS = {
  hero: { label: "بالای صفحه", entry: "page.applications", styles: [], paths: ["/hero"] },
  industries: { label: "صنایع", entry: "page.applications", styles: [], paths: ["/industries"] },
  finder: { label: "یابندهٔ تیوب", entry: "page.applications", styles: [], paths: ["/finder"] },
  engineering: { label: "مهندسی", entry: "page.applications", styles: [], paths: ["/engineering"] },
  projects: { label: "پروژه‌ها", entry: "page.applications", styles: [], paths: ["/projects"] },
  quality: { label: "کیفیت", entry: "page.applications", styles: [], paths: ["/quality"] },
  quote: { label: "استعلام", entry: "page.applications", styles: [], paths: ["/quote"] },
  faq: { label: "پرسش‌های پرتکرار", entry: "page.applications", styles: [], paths: ["/faq"] },
  closing: { label: "دعوت پایانی", entry: "global.site", styles: [] },
} as const satisfies Record<string, PageSectionDef>;
/** Contact page (phase 3). */
export const CONTACT_SECTIONS = {
  hero: { label: "بالای صفحه", entry: "page.contact", styles: [], paths: ["/hero", "/images/hero"] },
  directory: { label: "واحدها", entry: "page.contact", styles: [], paths: ["/directory"] },
  locations: { label: "نشانی‌ها", entry: "page.contact", styles: [], paths: ["/locations", "/images/places"] },
  request: { label: "ارسال درخواست", entry: "page.contact", styles: [], paths: ["/request"] },
  careers: { label: "همکاری با ما", entry: "page.contact", styles: [], paths: ["/careers"] },
  feedback: { label: "پیشنهاد و شکایت", entry: "page.contact", styles: [], paths: ["/feedback"] },
  faq: { label: "پرسش‌های پرتکرار", entry: "page.contact", styles: [], paths: ["/faq"] },
  closing: { label: "دعوت پایانی", entry: "global.site", styles: [] },
} as const satisfies Record<string, PageSectionDef>;
/** Magazine index (phase 3): the article list always stays; blocks can go around it. */
export const BLOG_PAGE_SECTIONS = {
  list: { label: "فهرست مقاله‌ها", entry: "page.blog", styles: [], fixed: true, paths: ["/hero", "/labels"] },
  closing: { label: "دعوت پایانی", entry: "global.site", styles: [] },
} as const satisfies Record<string, PageSectionDef>;

const HOME_LABEL: Record<SectionType, string> = { hero: "اسلایدر بالای صفحه", products: "محصولات", applications: "کاربردها", insights: "مقاله‌ها", partners: "مشتریان", certifications: "گواهینامه‌ها" };

export type LayoutPage = "home" | "tube" | "eff" | "about" | "printing" | "applications" | "contact" | "blog";
export const PAGE_LAYOUTS: Record<LayoutPage, PageLayoutDef> = {
  home: { entry: "page.home.layout", path: "/sections", sections: Object.fromEntries(SECTION_TYPES.map((t) => [t, { label: HOME_LABEL[t], entry: SECTION_ENTRY[t], styles: [] }])) },
  tube: { entry: "product.tube.page", path: "/layout/sections", sections: TUBE_SECTIONS },
  eff: { entry: "product.effervescent.page", path: "/layout/sections", sections: EFF_SECTIONS },
  about: { entry: "page.about", path: "/layout/sections", sections: ABOUT_SECTIONS },
  printing: { entry: "page.printing", path: "/layout/sections", sections: PRINTING_SECTIONS },
  applications: { entry: "page.applications", path: "/layout/sections", sections: APPLICATIONS_SECTIONS },
  contact: { entry: "page.contact", path: "/layout/sections", sections: CONTACT_SECTIONS },
  blog: { entry: "page.blog", path: "/layout/sections", sections: BLOG_PAGE_SECTIONS },
};
/** Every style value any page uses (the schema enum for `style`). */
export const SECTION_STYLES = [...new Set([...Object.values(TUBE_SECTIONS), ...Object.values(EFF_SECTIONS)].flatMap((s): readonly string[] => s.styles))];
