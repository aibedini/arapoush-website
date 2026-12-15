/**
 * Builds the OPEX content types and their seed data from the website's current sources:
 * the locale dictionaries, content/*.json and the images components use. Run after changing what
 * the site shows:  pnpm --filter @arapoush/schema generate
 *
 * Output (committed): src/generated/schemas.json, src/generated/seed.json
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { asGroup, infer } from "../src/infer.ts";
import { mergeLocales } from "../src/localize.ts";
import { applyOverrides } from "../src/overrides.ts";
import type { ContentType, Field, GroupField, ListField, MapField } from "../src/fields.ts";
import { COLOUR_IDS } from "../src/tubeChart.ts";
import { LIBRARY_FIELD, LIBRARY_KEY, NOTES_FIELD, NOTES_KEY } from "../src/library.ts";
import { LANDING_FIELD, LANDING_KEY } from "../src/landing.ts";
import { ABOUT_SECTIONS, APPLICATIONS_SECTIONS, BLOCK_KINDS, BLOCK_PROPS, BLOG_PAGE_SECTIONS, CONTACT_SECTIONS, EFF_SECTIONS, PRINTING_SECTIONS, SECTION_LOOK, SECTION_STYLES, SECTION_TYPES, TUBE_SECTIONS } from "../src/blocks.ts";
import { effFields } from "../src/effervescent.ts";
import { SLIDER_FIELD } from "../src/slider.ts";
import { FONTS_FIELD } from "../src/fonts.ts";
import { BUTTONS_FIELD } from "../src/buttons.ts";
import { LOADER_FIELD } from "../src/loader.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, "../../../apps/web");
const out = path.resolve(here, "../src/generated");

const { default: fa } = await import(pathToFileURL(path.join(web, "lib/i18n/dictionaries/fa.ts")).href);
const { default: en } = await import(pathToFileURL(path.join(web, "lib/i18n/dictionaries/en.ts")).href);
const { default: tr } = await import(pathToFileURL(path.join(web, "lib/i18n/dictionaries/tr.ts")).href);
const site = await import(pathToFileURL(path.join(web, "lib/site.ts")).href);
const json = (p: string) => {
  const j = JSON.parse(readFileSync(path.join(web, p), "utf8"));
  delete j.$comment;
  return j;
};

const dict = (...sections: string[]) => Object.fromEntries(sections.map((s) => [s, mergeLocales({ fa: fa[s], en: en[s], tr: tr[s] })]));

// Image values carry their real pixel size, read from public/.
const sizes = new Map<string, { width: number; height: number }>();
async function img(src: string, alt?: Record<string, string>) {
  if (!sizes.has(src)) {
    const m = await sharp(path.join(web, "public", src)).metadata();
    sizes.set(src, { width: m.width ?? 0, height: m.height ?? 0 });
  }
  return { src, ...sizes.get(src)!, ...(alt ? { alt } : {}) };
}
const perLocale = async (def: string, faSrc?: string) => ({ default: await img(def), ...(faSrc ? { fa: await img(faSrc) } : {}) });

type Def = { key: string; label: string; singleton?: boolean; data: Record<string, unknown> };

const defs: Def[] = [
  {
    key: "global.site",
    label: "Site: header, footer, contact, closing call to action",
    data: {
      ...dict("meta", "common", "nav", "search", "footer", "cta"),
      contact: { ...site.contact, address: [...site.contact.address] },
      social: { ...site.social },
      links: { brochure: site.links.brochure },
      images: {
        logo: await img("/images/logo.png"),
        logoWhite: await img("/images/logo-white.png"),
        og: await img("/images/og.jpg"),
        footerBg: await img("/images/footer-bg.webp"),
        ctaBg: await img("/images/cta-bg.webp"),
        ctaTube: await perLocale("/images/cta-tube.webp", "/images/fa/cta-tube.webp"),
      },
    },
  },
  { key: "page.home.layout", label: "Home: section order", data: json("content/home-layout.json") },
  // Phase 4: the editors' shared library (console only; the site never reads it).
  { key: LIBRARY_KEY, label: "Editor library: slide templates, saved sections, style presets", data: { slides: [], sections: [], styles: [] } },
  // Phase 7: comments on sections and publish requests (console only).
  { key: NOTES_KEY, label: "Editor notes: comments and publish requests", data: { notes: [] } },
  { key: LANDING_KEY, label: "Landing pages (made in the visual editor)", data: { pages: [] } },
  {
    key: "page.home.hero",
    label: "Home: hero slideshow",
    data: {
      ...dict("hero"),
      images: {
        slides: [
          { id: "products", tone: "light", background: await img("/images/hero-bg.webp"), product: await img("/images/hero-products.webp") },
          {
            id: "packaging",
            tone: "light",
            background: await img("/images/hero-packaging-ltr.webp"),
            backgroundRtl: await img("/images/hero-packaging-rtl.webp"),
            backgroundMobile: await img("/images/hero-packaging-mobile.webp"),
          },
          { id: "tube", tone: "dark", background: await img("/images/cta-bg.webp"), product: await img("/images/cta-tube.webp") },
          { id: "partners", tone: "light", background: await img("/images/partners-bg.webp") },
        ],
      },
    },
  },
  {
    key: "page.home.products",
    label: "Home: our products",
    data: {
      ...dict("products"),
      images: {
        cards: [
          { id: "tube", image: await perLocale("/images/product-tube.webp", "/images/fa/product-tube.webp") },
          { id: "effervescent", image: await perLocale("/images/product-effervescent.webp", "/images/fa/product-effervescent.webp") },
        ],
        tablets: await img("/images/tablets.webp"),
      },
    },
  },
  {
    key: "page.home.applications",
    label: "Home: applications",
    data: {
      ...dict("applications"),
      images: { items: await Promise.all(["cosmetics", "pharma", "hygienic", "food"].map(async (id) => ({ id, image: await img(`/images/app-${id}.webp`) }))) },
    },
  },
  {
    key: "page.home.insights",
    label: "Home: insights and journal",
    data: { ...dict("insights"), images: { articles: await Promise.all([1, 2, 3].map(async (n) => ({ id: `journal-${n}`, image: await img(`/images/journal-${n}.webp`) }))) } },
  },
  {
    key: "page.home.partners",
    label: "Home: trusted partners",
    data: {
      ...dict("partners"),
      images: {
        background: await perLocale("/images/partners-bg.webp", "/images/fa/partners-bg.webp"),
        logos: await Promise.all(
          [
            ["hydroderm", "/images/logo-hydroderm.svg", "Hydroderm"],
            ["cerita", "/images/logo-cerita.png", "Cerita Hair Care"],
            ["jute", "/images/logo-jute.png", "Jute Cosmetics"],
            ["prime", "/images/logo-prime.png", "Prime"],
          ].map(async ([id, src, name]) => ({ id, name, image: await img(src!) })),
        ),
      },
    },
  },
  {
    key: "page.home.certifications",
    label: "Home: certifications",
    data: {
      ...dict("certifications"),
      images: {
        background: await img("/images/cert-bg.webp"),
        seals: await Promise.all(["gmp", "iso", "ifda", "inso"].map(async (id) => ({ id, image: await img(`/images/cert-${id}.webp`) }))),
      },
    },
  },
  {
    key: "product.tube.page",
    label: "Product: multi-layer tube (page copy)",
    data: { ...dict("productTube"), images: json("content/products/multi-layer-tube.json").images, layout: json("content/products/tube-layout.json") },
  },
  {
    key: "product.tube.catalogue",
    label: "Product: multi-layer tube (configurator catalogue)",
    data: (({ images: _images, ...rest }) => rest)(json("content/products/multi-layer-tube.json")),
  },
  {
    key: "product.parts",
    label: "Product parts library (3D studio)",
    data: json("content/products/parts.json"),
  },
  {
    key: "product.effervescent.page",
    label: "Product: effervescent tube",
    data: { ...dict("productEff"), data: json("content/products/effervescent-tube.json"), layout: json("content/products/effervescent-layout.json") },
  },
  {
    key: "page.printing",
    label: "Printing technologies",
    data: {
      ...json("content/printing.json"),
      layout: json("content/printing-layout.json"),
      images: {
        bgLight: await img("/images/printing/bg-light.webp"),
        bgNavy: await img("/images/printing/bg-navy.webp"),
        tubeColour: await img("/images/printing/tube-colour.webp"),
        tubeGold: await img("/images/printing/tube-gold.webp"),
        layers: await img("/images/printing/layers.webp"),
        ctaTube: await img("/images/printing/cta-tube.webp"),
      },
    },
  },
  {
    key: "page.about",
    label: "About Arapoush",
    data: { ...json("content/about.json"), images: { poster: await img("/images/about/hero-poster.webp") }, layout: json("content/about-layout.json") },
  },
  {
    key: "page.applications",
    label: "Applications by industry",
    data: { ...json("content/applications.json"), layout: json("content/applications-layout.json") },
  },
  {
    key: "page.blog",
    label: "Blog: page texts (posts are in the blog section)",
    data: { ...json("content/blog.json"), layout: json("content/blog-layout.json") },
  },
  {
    key: "page.contact",
    label: "Contact page",
    data: {
      ...json("content/contact.json"),
      layout: json("content/contact-layout.json"),
      images: {
        hero: await img("/images/contact/building.webp"),
        places: [
          { id: "office", image: await img("/images/contact/office.webp") },
          { id: "factory", image: await img("/images/about/factory/entrance.webp") },
        ],
      },
    },
  },
];

/** Shapes inference cannot see in the seed data (P12: page-builder blocks in the home layout). */
const DIAMETER: Pick<MapField, "keyPattern" | "keyLabel"> = { keyPattern: "^[0-9]{1,3}$", keyLabel: "Diameter (mm)" };
const SHAPE: Pick<MapField, "keyPattern" | "keyLabel"> = { keyPattern: "^[A-Za-z][A-Za-z0-9-]{0,39}$", keyLabel: "Shape id" };
const plainList: Field = { kind: "list", of: { kind: "text", localized: false, multiline: false } };

/** Tube catalogue v3: keyed-by-data maps (shape → diameter) that inference reads as fixed groups. */
function tubeCatalogue(g: GroupField): GroupField {
  const item = (name: string) => (g.fields[name] as ListField).of as GroupField;
  const shape = item("shapes");
  const sizes = shape.fields.sizes as GroupField;
  const closure = item("closures");
  const structure = item("structures");
  shape.fields.sizes = { kind: "map", ...DIAMETER, label: "Sizes per diameter", of: Object.values(sizes.fields)[0]! };
  shape.fields.aliases = { ...plainList, label: "Chart wordings" };
  closure.fields.compat = { kind: "map", ...SHAPE, label: "Fits (shape → diameter)", of: { kind: "map", ...DIAMETER, of: { kind: "enum", values: ["chart", "confirm"] } } };
  closure.fields.colours = { kind: "map", ...SHAPE, label: "Colours (shape → diameter)", of: { kind: "map", ...DIAMETER, of: { kind: "list", of: { kind: "enum", values: [...COLOUR_IDS] } } } };
  closure.fields.shoulder = { kind: "enum", values: ["circular", "oval", "eyeNozzle"], label: "Tube shoulder (3D)" };
  // A built-in 3D family or one of `families` (operators add titles such as «نازل»; each maps onto a built-in).
  closure.fields.model = { kind: "text", localized: false, label: "3D family (built-in or a custom family id)" };
  shape.fields.model = { kind: "text", localized: false, label: "3D family (built-in or a custom family id)" };
  const ratio = (label: string, min: number, max: number): Field => ({ kind: "number", min, max, label });
  closure.fields.shape3d = {
    kind: "group",
    label: "3D shape (parametric family)",
    fields: {
      body: { kind: "enum", values: ["round", "octagon"], label: "Body" },
      oval: { kind: "boolean", label: "Oval (follows an oval tube)" },
      width: ratio("Width (× tube radius)", 0.4, 1.4),
      height: ratio("Skirt height (× tube radius)", 0.2, 4),
      top: { kind: "enum", values: ["flat", "dome", "cone", "bullet"], label: "Top" },
      topHeight: ratio("Top height (× tube radius)", 0, 3),
      ribs: { kind: "number", integer: true, min: 0, max: 120, label: "Grip ribs" },
      pump: { kind: "boolean", label: "Airless pump (parting line)" },
    },
  };
  // T3: colour palette, body colours and print methods (ids match page.printing).
  const family = item("colourFamilies");
  family.fields.palette = { ...plainList, label: "Swatches offered (hex)" };
  const print = item("prints");
  print.fields.effect = { kind: "enum", values: ["flat", "halftone", "raised", "foil", "combo"], label: "Look in 3D" };
  print.fields.foil = { kind: "text", localized: false, label: "Foil colour (hex)" };
  print.fields.colours = { kind: "number", integer: true, min: 1, max: 20, label: "Up to this many colours" };
  print.fields.artwork = { kind: "image", path: true, label: "Sample artwork (optional; replaces the drawn sample)" };
  print.fields.shapes = { ...plainList, label: "Only on these shapes (empty: all)" };
  print.fields.diameters = { kind: "list", label: "Only on these diameters (empty: all)", of: { kind: "number", integer: true } };
  // Set by approving a factory model (Catalogue → 3D models); never typed by hand.
  const mm: Field = { kind: "list", of: { kind: "number" } };
  closure.fields.model3d = {
    kind: "group",
    label: "Approved 3D model (from factory CAD)",
    locked: true,
    fields: {
      src: { kind: "text", localized: false, label: "GLB" },
      modelId: { kind: "text", localized: false, label: "Model id" },
      axis: { kind: "enum", values: ["+Y", "-Y", "+X", "-X", "+Z", "-Z"], label: "Opening towards" },
      anchorMm: { ...mm, label: "Anchor (mm)" },
      neckDiameterMm: { kind: "number", label: "Neck Ø (mm)" },
      sizeMm: { ...mm, label: "Size (mm)" },
    },
  };
  // T2.1: factory models made for one tube diameter (shape → diameter → model), also set by approval.
  closure.fields.models3d = { kind: "map", ...SHAPE, label: "Approved 3D models per diameter", locked: true, of: { kind: "map", ...DIAMETER, of: { ...(closure.fields.model3d as GroupField), label: undefined, locked: undefined } } };
  closure.fields.aliases = { ...plainList, label: "Chart wordings" };
  structure.fields.diameters = { kind: "list", label: "Only these diameters (empty: all)", of: { kind: "number", integer: true } };
  structure.fields.closures = { ...plainList, label: "Only with these closures (empty: all)" };
  const locName: Field = { kind: "text", localized: true, label: "Name" };
  const id: Field = { kind: "text", localized: false, label: "Id (latin)" };
  const nums = (label: string): Field => ({ kind: "list", label, of: { kind: "number", integer: true } });
  // Custom titles for the shape and closure 3D families (e.g. «نازل»); `base` is the built-in geometry the
  // drawn fallback uses until a studio assembly is linked.
  g.fields.families = {
    kind: "list",
    key: "id",
    label: "Custom 3D families (shape and closure titles)",
    of: { kind: "group", fields: { id, name: locName, of: { kind: "enum", values: ["shape", "closure"], label: "For" }, base: { kind: "text", localized: false, label: "Built-in geometry it is drawn like" } } },
  };
  // 3D studio links: this closure on this shape, at these diameters and lengths → this studio assembly.
  g.fields.links3d = {
    kind: "list",
    key: "id",
    label: "3D studio links (closure + shape + diameter + length → assembly)",
    of: {
      kind: "group",
      fields: {
        id,
        name: { ...locName, label: "Note" },
        shape: { kind: "text", localized: false, label: "Shape id" },
        closure: { kind: "text", localized: false, label: "Closure id" },
        diameters: nums("Diameters (empty: all)"),
        lengths: nums("Lengths (empty: all)"),
        assembly: { kind: "text", localized: false, label: "Studio assembly id (product.parts → assemblies)" },
      },
    },
  };
  return g;
}

/** A page's section list (T4, E1): built-ins with a style, or page-builder blocks with props. */
function layoutSections(g: GroupField, builtIns: readonly string[]): GroupField {
  const layout = g.fields.layout as GroupField;
  const sections = layout.fields.sections as ListField;
  const item = sections.of as GroupField;
  layout.fields.sections = {
    ...sections,
    label: "Sections",
    of: {
      ...item,
      fields: {
        ...item.fields,
        type: { kind: "enum", values: [...builtIns, ...BLOCK_KINDS], label: "Section type" },
        style: { kind: "enum", values: SECTION_STYLES, label: "Style" },
        props: BLOCK_PROPS,
        look: SECTION_LOOK,
      },
    },
  };
  return g;
}
const tubePage = (g: GroupField) => layoutSections(g, Object.keys(TUBE_SECTIONS));

/** Effervescent page (E1–E3): section list, print artwork and the exploded parts. */
function effPage(g: GroupField): GroupField {
  layoutSections(g, Object.keys(EFF_SECTIONS));
  const data = g.fields.data as GroupField;
  const { art, assembly, stage } = effFields();
  data.fields.art = art;
  data.fields.assembly = assembly;
  data.fields.stage = stage;
  return g;
}

/** Applications page: ids and tags inference reads as free text (empty lists, a hex read as a link). */
function applicationsPage(g: GroupField): GroupField {
  const IDS = ["cosmetics", "hygiene", "pharma", "food", "industrial"];
  const listOf = (path: string[]) => path.reduce<Field>((f, k) => ((f as GroupField).fields?.[k] ?? ((f as ListField).of as GroupField).fields[k])!, g);
  const item = (path: string[]) => (listOf(path) as ListField).of as GroupField;
  const industry = item(["industries", "items"]);
  industry.fields.id = { kind: "enum", values: IDS, label: "Industry id" };
  industry.fields.accent = { kind: "text", localized: false, label: "Accent colour (hex)" };
  industry.fields.configure = { kind: "text", localized: false, label: "Configurator link (query: shape, cap, pr)" };
  const content = item(["finder", "contents"]);
  content.fields.closures = { ...plainList, label: "Closures to suggest (catalogue ids)" };
  const priority = item(["finder", "priorities"]);
  priority.fields.print = { kind: "list", label: "Print methods to suggest", of: { kind: "enum", values: ["flexo", "offset", "silk", "hotstamp", "combination"] } };
  item(["projects", "items"]).fields.industry = { kind: "enum", values: IDS, label: "Industry" };
  item(["faq", "items"]).fields.industries = { kind: "list", label: "Industries (empty: all)", of: { kind: "enum", values: IDS } };
  const spot = item(["engineering", "spots"]);
  spot.fields.x = { kind: "number", min: 0, max: 100, label: "Hotspot x (%)" };
  spot.fields.y = { kind: "number", min: 0, max: 100, label: "Hotspot y (%)" };
  return g;
}

/** 3D studio parts (S2): written by approving a factory model, never typed by hand. */
function partsLibrary(g: GroupField): GroupField {
  const mm: Field = { kind: "list", of: { kind: "number" } };
  const name: Field = { kind: "text", localized: true, label: "Name" };
  g.fields.lines = { kind: "list", key: "id", label: "Product lines", of: { kind: "group", fields: { id: { kind: "text", localized: false, label: "Line id" }, name } } };
  // Part types beyond the built-in body, shoulder, closure, nozzle and insert; the role says how a part is placed.
  g.fields.kinds = {
    kind: "list",
    key: "id",
    label: "Part types (besides body, shoulder, closure, nozzle, insert)",
    of: { kind: "group", fields: { id: { kind: "text", localized: false, label: "Type id (latin)" }, name, role: { kind: "enum", values: ["body", "shoulder", "closure", "insert"], label: "Placed as" } } },
  };
  g.fields.parts = {
    kind: "list",
    key: "id",
    label: "Approved parts",
    locked: true,
    of: {
      kind: "group",
      fields: {
        id: { kind: "text", localized: false, label: "Part id" },
        line: { kind: "text", localized: false, label: "Line" },
        kind: { kind: "text", localized: false, label: "Type" },
        role: { kind: "enum", values: ["body", "shoulder", "closure", "insert"], label: "Placed as" },
        category: { kind: "text", localized: false, label: "Category" },
        name,
        src: { kind: "text", localized: false, label: "GLB" },
        axis: { kind: "enum", values: ["+Y", "-Y", "+X", "-X", "+Z", "-Z"], label: "Opening towards" },
        anchorMm: { ...mm, label: "Anchor (mm)" },
        neckDiameterMm: { kind: "number", label: "Neck Ø (mm)" },
        // A shoulder (شانه) sits on the body by axis/anchor and carries this neck for the closure.
        neck: { kind: "group", label: "Shoulder's neck (closures seat here)", fields: { anchorMm: { ...mm, label: "Neck top (mm)" }, neckDiameterMm: { kind: "number", label: "Neck Ø (mm)" } } },
        sizeMm: { ...mm, label: "Size (mm)" },
        look: {
          kind: "group",
          label: "Colour and finish (3D studio)",
          fields: {
            finish: { kind: "enum", values: ["matte", "gloss", "metal", "brushed", "clear", "glass"], label: "Finish" },
            hex: { kind: "text", localized: false, label: "Colour (hex)" },
            meshes: { kind: "list", label: "Per piece", of: { kind: "group", fields: { i: { kind: "number", integer: true, label: "Piece" }, finish: { kind: "enum", values: ["matte", "gloss", "metal", "brushed", "clear", "glass"], label: "Finish" }, hex: { kind: "text", localized: false, label: "Colour (hex)" } } } },
          },
        },
      },
    },
  };
  // Assemblies (3D studio): a body, an optional shoulder and the closure seated on top, as the studio shows them; the tube
  // catalogue links each one to the closure, shape, diameters and lengths it stands for.
  g.fields.assemblies = {
    kind: "list",
    key: "id",
    label: "Assemblies (body + shoulder + closure)",
    of: {
      kind: "group",
      fields: {
        id: { kind: "text", localized: false, label: "Assembly id" },
        line: { kind: "text", localized: false, label: "Line" },
        name,
        body: { kind: "text", localized: false, label: "Body part id (empty: closure only)" },
        shoulder: { kind: "text", localized: false, label: "Shoulder part id (optional; needs a body)" },
        closure: { kind: "text", localized: false, label: "Closure part id" },
      },
    },
  };
  return g;
}

/**
 * Search and sharing fields of a page (its `meta` group): the title and description get their
 * limits as help, plus a share image and a noindex switch. `home` is the site-wide default: its share
 * image is images.og and indexing is a site setting, so it gets the help only.
 */
function seoMeta(g: GroupField, at: string[], home = false): GroupField {
  const meta = at.reduce<GroupField>((x, k) => x.fields[k] as GroupField, g);
  const title = meta.fields.title as Field;
  const description = meta.fields.description as Field;
  meta.label = "Search and sharing (SEO)";
  meta.fields.title = { ...title, label: "Search title", help: "عنوان در نتایج گوگل و برگهٔ مرورگر. تا ۶۰ نویسه کامل دیده می‌شود؛ مهم‌ترین واژه‌ها اول بیایند." };
  meta.fields.description = { ...description, label: "Search description", help: "متن زیر عنوان در نتایج جست‌وجو و پیش‌نمایش اشتراک. بهتر است ۷۰ تا ۱۶۰ نویسه باشد و یک واقعیت مشخص (عدد، اندازه، ظرفیت) داشته باشد." };
  if (home) return g;
  meta.fields.image = { kind: "image", label: "Share image (Open Graph)", help: "تصویر پیش‌نمایش در شبکه‌های اجتماعی، پیام‌رسان‌ها و گوگل دیسکاور؛ بهتر است ۱۲۰۰ × ۶۳۰ پیکسل. خالی بماند: تصویر اصلی صفحه. متن جایگزین آن برای نابینایان و موتورهای جست‌وجو خوانده می‌شود." };
  meta.fields.noindex = { kind: "boolean", operatorOnly: true, label: "Hide from search engines (noindex)", help: "روشن: این صفحه در گوگل و دستیارهای هوش مصنوعی نمایش داده نمی‌شود و از نقشهٔ سایت و llms.txt بیرون می‌رود. فقط برای صفحه‌های آزمایشی." };
  return g;
}

/** Where each page keeps its `meta` group. */
const SEO_META: Record<string, string[]> = {
  "product.tube.page": ["productTube", "meta"],
  "product.effervescent.page": ["productEff", "meta"],
  "page.printing": ["meta"],
  "page.about": ["meta"],
  "page.applications": ["meta"],
  "page.contact": ["meta"],
  "page.blog": ["meta"],
};

function extend(key: string, g: GroupField): GroupField {
  if (SEO_META[key]) seoMeta(g, SEO_META[key]!);
  if (key === "global.site") {
    seoMeta(g, ["meta"], true);
    const images = g.fields.images as GroupField;
    images.fields.og = { ...(images.fields.og as Field), label: "Share image (Open Graph)", help: "تصویر پیش‌نمایش صفحهٔ اصلی و صفحه‌هایی که تصویر اشتراک خودشان را ندارند؛ ۱۲۰۰ × ۶۳۰ پیکسل." };
  }
  if (key === "product.tube.catalogue") return tubeCatalogue(g);
  if (key === "product.parts") return partsLibrary(g);
  if (key === "page.applications") return layoutSections(applicationsPage(g), Object.keys(APPLICATIONS_SECTIONS));
  if (key === LIBRARY_KEY) return LIBRARY_FIELD;
  if (key === NOTES_KEY) return NOTES_FIELD;
  if (key === LANDING_KEY) return LANDING_FIELD;
  if (key === "page.about") return layoutSections(g, Object.keys(ABOUT_SECTIONS));
  if (key === "page.printing") return layoutSections(g, Object.keys(PRINTING_SECTIONS));
  if (key === "page.contact") return layoutSections(g, Object.keys(CONTACT_SECTIONS));
  if (key === "page.blog") return layoutSections(g, Object.keys(BLOG_PAGE_SECTIONS));
  if (key === "product.tube.page") return tubePage(g);
  if (key === "product.effervescent.page") return effPage(g);
  // Slider builder and site fonts: not in the seed (entries without them read the designed defaults).
  if (key === "page.home.hero") return { ...g, fields: { ...g.fields, slider: SLIDER_FIELD } };
  if (key === "global.site") return { ...g, fields: { ...g.fields, fonts: FONTS_FIELD, buttons: BUTTONS_FIELD, loader: LOADER_FIELD } };
  if (key !== "page.home.layout") return g;
  const sections = g.fields.sections as ListField;
  const item = sections.of as GroupField;
  return {
    ...g,
    fields: {
      ...g.fields,
      sections: { ...sections, label: "Sections", of: { ...item, fields: { ...item.fields, type: { kind: "enum", values: [...SECTION_TYPES, ...BLOCK_KINDS], label: "Section type" }, props: BLOCK_PROPS, look: SECTION_LOOK } } },
    },
  };
}

const types: ContentType[] = defs.map((d) => ({
  key: d.key,
  label: d.label,
  singleton: d.singleton ?? true,
  version: 1,
  schema: applyOverrides(d.key, extend(d.key, asGroup(infer(d.data)))),
}));

mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, "schemas.json"), JSON.stringify(types, null, 1) + "\n");
writeFileSync(path.join(out, "seed.json"), JSON.stringify(Object.fromEntries(defs.map((d) => [d.key, d.data])), null, 1) + "\n");
console.log(`${types.length} content types, ${sizes.size} images measured`);
