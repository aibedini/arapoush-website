import type { Field, GroupField } from "./fields.ts";
import { globMatch } from "./paths.ts";

/**
 * Schema overrides on top of inferred shapes: locks (3D, geometry, brand marks), operator-only
 * logic, labels and limits. `path` is a glob over field paths without selectors (`/shapes/sizes`);
 * `*` crosses any characters, so a pattern of star + "/model" matches a `model` field anywhere.
 */
export type Override = { type: string; path: string; set: Partial<Field> & Record<string, unknown> };

export const OVERRIDES: Override[] = [
  // Brand marks are not edited casually.
  { type: "global.site", path: "/images/logo*", set: { locked: true } },
  { type: "global.site", path: "/common/*", set: { operatorOnly: true } },
  { type: "global.site", path: "/contact/*", set: { operatorOnly: true } },
  { type: "global.site", path: "/social/*", set: { operatorOnly: true } },
  { type: "page.home.layout", path: "/sections", set: { operatorOnly: true } },
  { type: "product.tube.page", path: "/layout/sections", set: { operatorOnly: true } },

  // Tube configurator (v3): sizes, fits and colours come from the size charts (chart import) and are
  // operator data. Closures pick their 3D family and shape (T2); tube shape families, shoulders and ids
  // stay code-owned.
  { type: "product.tube.catalogue", path: "/shapes/model", set: { locked: true } },
  { type: "product.tube.catalogue", path: "/closures/shoulder", set: { locked: true } },
  { type: "product.tube.catalogue", path: "/structures/layers", set: { locked: true } },
  { type: "product.tube.catalogue", path: "*/id", set: { locked: true } },
  { type: "product.tube.catalogue", path: "/version", set: { locked: true } },
  { type: "product.tube.catalogue", path: "/updated", set: { locked: true } },

  // Effervescent: sizes, render marks, cap marker positions and 3D renders are measured or rendered.
  { type: "product.effervescent.page", path: "/data/sizes", set: { locked: true } },
  { type: "product.effervescent.page", path: "/data/defaultSize", set: { locked: true } },
  { type: "product.effervescent.page", path: "/data/renderPxPerMm", set: { locked: true } },
  { type: "product.effervescent.page", path: "/data/caps/variants/parts", set: { locked: true } },
  { type: "product.effervescent.page", path: "/data/caps/variants/image", set: { locked: true } },
  { type: "product.effervescent.page", path: "/data/caps/variants/id", set: { locked: true } },
  { type: "product.effervescent.page", path: "/data/images/poster", set: { locked: true } },
  { type: "product.effervescent.page", path: "/data/images/uses", set: { locked: true } },
  { type: "product.effervescent.page", path: "/data/images/posters", set: { locked: true } },
  // The real cap (E5), converted from Arapoush's CAD file by our team.
  { type: "product.effervescent.page", path: "/data/capModel", set: { locked: true } },
  // Section order and the exploded parts are operator work, like the tube page's layout (E1, E3).
  { type: "product.effervescent.page", path: "/layout/sections", set: { operatorOnly: true } },
  // Phase 3: the other pages' section order and look, edited in the visual editor.
  ...["page.about", "page.printing", "page.applications", "page.contact", "page.blog"].map((type) => ({ type, path: "/layout/sections", set: { operatorOnly: true } })),
  // Landing pages (phase 8): creating, addressing and publishing pages is for operators, not partners.
  { type: "page.landings", path: "/pages", set: { operatorOnly: true } },
  { type: "product.effervescent.page", path: "/data/assembly/parts", set: { operatorOnly: true } },

  // Printing: method ids and the guide's scoring are logic, not copy.
  // Contact page: each section's `style` picks a component variant; ids and form slugs are code-owned.
  { type: "page.contact", path: "/hero/style", set: { kind: "enum", values: ["split", "banner"], localized: undefined, multiline: undefined, label: "Hero style" } },
  { type: "page.contact", path: "/directory/style", set: { kind: "enum", values: ["tabs", "grid"], localized: undefined, multiline: undefined, label: "Departments style" } },
  { type: "page.contact", path: "/locations/style", set: { kind: "enum", values: ["split", "stacked"], localized: undefined, multiline: undefined, label: "Locations style" } },
  { type: "page.contact", path: "/directory/departments/icon", set: { kind: "enum", values: ["cart", "palette", "flask", "shield", "briefcase", "chat", "truck", "user"], localized: undefined, multiline: undefined } },
  { type: "page.contact", path: "/locations/places/geo/*", set: { kind: "number", localized: undefined, multiline: undefined, integer: false } },
  // Locations (2026-12-08): any map apps as directions buttons, one or two pictures, Latin or Persian digits.
  { type: "page.contact", path: "/locations/places/routes", set: { label: "Directions buttons", help: "هر اپ مسیریابی (گوگل‌مپ، نشان، بلد، ویز، …) را اضافه کنید و پیوند مکان را از همان اپ کپی کنید. بدون پیوند، دکمه با مختصات (geo) ساخته می‌شود و گوگل‌مپ نشانی را جست‌وجو می‌کند. ترتیب فهرست ترتیب دکمه‌هاست؛ اولی پیوند نقشهٔ کشیده‌شده هم هست." } },
  { type: "page.contact", path: "/locations/places/routes/app", set: { kind: "enum", values: ["google", "neshan", "balad", "waze", "apple", "osm", "other"], localized: undefined, multiline: undefined, label: "Map app" } },
  { type: "page.contact", path: "/locations/places/routes/name", set: { label: "Button text", help: "خالی بماند: نام اپ." } },
  { type: "page.contact", path: "/locations/places/routes/url", set: { kind: "url", localized: undefined, multiline: undefined, label: "Link" } },
  { type: "page.contact", path: "/locations/places/media", set: { kind: "enum", values: ["mapAndPhoto", "map", "photo"], localized: undefined, multiline: undefined, label: "Pictures", help: "عکس هر مکان در «تصویرها ← places» با همان شناسهٔ مکان است؛ روی عکس در صفحه هم می‌شود کلیک کرد و عوضش کرد." } },
  { type: "page.contact", path: "/locations/places/digits", set: { kind: "enum", values: ["latin", "persian"], localized: undefined, multiline: undefined, label: "Digits of the numbers", help: "تلفن، فکس، تلگرام و کد پستی در صفحهٔ فارسی؛ انگلیسی و ترکی همیشه ارقام انگلیسی دارند." } },
  { type: "page.contact", path: "/feedback/tabs/form", set: { operatorOnly: true } },
  { type: "page.printing", path: "/tech/items/id", set: { locked: true } },
  { type: "page.printing", path: "/tech/items/sample", set: { operatorOnly: true } },
  { type: "page.printing", path: "/guide/questions/options/effects", set: { operatorOnly: true } },
  { type: "page.printing", path: "/guide/questions/options/excludes", set: { operatorOnly: true } },
  { type: "page.printing", path: "/guide/questions/options/asks", set: { operatorOnly: true } },
  { type: "page.printing", path: "/guide/questions/id", set: { locked: true } },
  { type: "page.printing", path: "/guide/questions/options/id", set: { locked: true } },
  { type: "page.printing", path: "/samples/items/method", set: { operatorOnly: true } },
  { type: "page.printing", path: "/compare/rows", set: { operatorOnly: false } },

  // About page: each section's `style` picks a component variant; document kinds drive the filter.
  { type: "page.about", path: "/hero/style", set: { kind: "enum", values: ["cinema", "split"], localized: undefined, multiline: undefined, label: "Hero style" } },
  { type: "page.about", path: "/story/style", set: { kind: "enum", values: ["pinned", "vertical"], localized: undefined, multiline: undefined, label: "Timeline style" } },
  { type: "page.about", path: "/gallery/style", set: { kind: "enum", values: ["filmstrip", "mosaic"], localized: undefined, multiline: undefined, label: "Gallery style" } },
  { type: "page.about", path: "/honours/style", set: { kind: "enum", values: ["wall", "list"], localized: undefined, multiline: undefined, label: "Honours style" } },
  { type: "page.about", path: "/honours/items/kind", set: { kind: "enum", values: ["certificate", "licence", "award"], localized: undefined, multiline: undefined, label: "Document type" } },
  { type: "page.about", path: "/hero/video/mp4", set: { kind: "file", formats: ["mp4"] } },
  { type: "page.about", path: "/hero/video/webm", set: { kind: "file", formats: ["webm"] } },

  // Every list keyed by id keeps its ids stable (grants, paths and the site rely on them).
  { type: "*", path: "*/id", set: { locked: true } },
  // …except the tube catalogue's own 3D studio links and custom family titles: operators add and
  // remove those every day (nothing outside the catalogue refers to their ids).
  { type: "product.tube.catalogue", path: "/links3d/id", set: { locked: false } },
  { type: "product.tube.catalogue", path: "/families/id", set: { locked: false } },
];

/** Applies overrides in order; later rules win. Returns a new schema. */
export function applyOverrides(typeKey: string, schema: GroupField, rules: Override[] = OVERRIDES): GroupField {
  const relevant = rules.filter((r) => globMatch(r.type, typeKey));
  const visit = (f: Field, path: string): Field => {
    let out: Field = f;
    for (const r of relevant) if (globMatch(r.path, path)) out = { ...out, ...r.set } as Field;
    if (out.kind === "group") return { ...out, fields: Object.fromEntries(Object.entries(out.fields).map(([k, c]) => [k, visit(c, `${path}/${k}`)])) };
    if (out.kind === "list") return { ...out, of: visit(out.of, path) };
    if (out.kind === "map") return { ...out, of: visit(out.of, `${path}/*`) };
    return out;
  };
  return visit(schema, "") as GroupField;
}
