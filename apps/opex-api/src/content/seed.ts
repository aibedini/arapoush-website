import seed from "@arapoush/schema/generated/seed.json" with { type: "json" };
import { CONTENT_TYPES, EFF_STAGE_RANGES, getAt, IMAGE_FILE, sanitizeText, setAt } from "@arapoush/schema";
import type { Deps } from "../app.ts";
import { audit, SYSTEM_REQUEST } from "../audit/audit.ts";
import { ulid } from "../ids.ts";
import { getEntry, getRevision, publish, registerTypes, saveDraft } from "./service.ts";

const MIGRATION = { kind: "system" as const, id: "system:migration", display: "Initial import from the website" };

/**
 * Creates any missing entry from the website's current content (generated seed) as revision 1 and
 * publishes it, so OPEX starts out serving exactly what the site shows. Existing entries are never
 * touched. Safe to run on every start.
 */
export async function seedContent(deps: Deps): Promise<string[]> {
  const { db, config } = deps;
  const tenant = config.TENANT;
  await registerTypes(db);
  const created: string[] = [];
  for (const t of CONTENT_TYPES) {
    const data = (seed as Record<string, unknown>)[t.key];
    if (!data) continue;
    await db.tx(async (q) => {
      const [exists] = await q(`SELECT 1 FROM entries WHERE tenant_id = $1 AND type_key = $2 AND slug = 'main'`, [tenant, t.key]);
      if (exists) return;
      const id = ulid("ent_");
      await q(`INSERT INTO entries (id, tenant_id, type_key, slug) VALUES ($1,$2,$3,'main')`, [id, tenant, t.key]);
      await audit(q, tenant, { action: "content.entry.create", actor: MIGRATION, request: SYSTEM_REQUEST, resource: { type: "entry", id, entry: t.key } });
      await saveDraft(q, tenant, { typeKey: t.key, data, baseRevisionId: null, actor: MIGRATION, request: SYSTEM_REQUEST, note: "Imported from the website" });
      await publish(q, tenant, { typeKey: t.key, actor: MIGRATION, request: SYSTEM_REQUEST, trigger: "seed" });
      created.push(t.key);
    });
  }
  await backfillContent(deps);
  return created;
}

/**
 * Fields added to an existing type after its entry was imported, filled from the seed so the
 * console shows what the site already draws (the site falls back to the same defaults, so nothing
 * visible changes). An entry with no pending draft gets them published; one with a pending draft
 * gets them in the draft only, so nobody's unpublished work goes live. Safe to run on every start.
 */
export const BACKFILL: { type: string; paths: string[] }[] = [
  { type: "product.effervescent.page", paths: ["/layout", "/data/art", "/data/assembly", "/data/stage", "/data/capModel"] },
  // 2026-12-07 (E6): the stage's glass, tube and tablet sizes and positions, editable in the studio and the visual editor.
  { type: "product.effervescent.page", paths: Object.keys(EFF_STAGE_RANGES).map((k) => `/data/stage/${k}`) },
  // 2026-12-07: text the site had in code, now content so the visual editor can change it.
  { type: "page.home.certifications", paths: [0, 1, 2, 3].map((i) => `/certifications/items[${i}]/code`) },
  { type: "page.about", paths: ["/story/ghost"] },
  // 2026-12-07: the home stat figures (20+, 500+, 2B+, 99%) became content, editable in the console.
  { type: "page.home.partners", paths: [0, 1, 2, 3].flatMap((i) => [`/partners/stats[${i}]/value`, `/partners/stats[${i}]/suffix`]) },
  // 2026-12-13 (editors phase 3): section order, visibility and look of the other pages, for the visual editor.
  ...["page.printing", "page.about", "page.applications", "page.blog", "page.contact"].map((type) => ({ type, paths: ["/layout"] })),
];

/**
 * Image fields that hold something that is not an image (2026-11-29: the visual editor let a 3D
 * model be picked for the effervescent size renders and cap photo; the site showed nothing). They
 * get the seed's image back, matched by size or cap id. Returns the paths it repaired.
 */
export function repairImages(type: string, data: unknown, source: unknown): { data: unknown; repaired: string[] } {
  if (type !== "product.effervescent.page") return { data, repaired: [] };
  const repaired: string[] = [];
  // Not an image file, or (size renders) without the pixel size the lineup scales by.
  const bad = (v: unknown, sized = false) => {
    const o = (v && typeof v === "object" ? v : {}) as { src?: unknown; width?: unknown; height?: unknown };
    return typeof o.src !== "string" || !IMAGE_FILE.test(o.src) || (sized && !(Number(o.width) > 0 && Number(o.height) > 0));
  };
  const fix = (list: string, key: string) => {
    const items = getAt(data, list);
    const seedItems = getAt(source, list);
    if (!Array.isArray(items) || !Array.isArray(seedItems)) return;
    const sized = key === "render";
    items.forEach((it: Record<string, unknown>, i) => {
      if (!it || !bad(it[key], sized)) return;
      // Matched by id, or by position when the id was renamed.
      const was = (seedItems.find((x: Record<string, unknown>) => x?.id === it.id) ?? seedItems[i])?.[key];
      if (!was || bad(was)) return;
      data = setAt(data, `${list}[${i}]/${key}`, structuredClone(was));
      repaired.push(`${list}[id=${String(it.id)}]/${key}`);
    });
  };
  fix("/data/sizes", "render");
  fix("/data/caps/variants", "image");
  fix("/data/caps/variants", "photo");
  return { data, repaired };
}

/**
 * Contact locations (2026-12-08): the three fixed map links (`maps`) became a list of directions
 * buttons (`routes`), and each place chose its pictures (`media`) and digits (`digits`). Entries
 * imported before keep their links (pasted ones carry over) and get the seed's defaults; a place
 * without a photo gets the seed's photo of the same id (the factory). Returns what it changed.
 */
export function migrateLocations(type: string, data: unknown, source: unknown): { data: unknown; migrated: string[] } {
  if (type !== "page.contact" || !Array.isArray(getAt(data, "/locations/places"))) return { data, migrated: [] };
  const seedRoutes = ((getAt(source, "/locations/places") as Record<string, unknown>[] | undefined)?.[0]?.routes ?? []) as { app: string }[];
  const seedPhotos = (getAt(source, "/images/places") ?? []) as { id: string }[];
  const next = structuredClone(data) as Record<string, unknown>;
  const places = getAt(next, "/locations/places") as Record<string, unknown>[];
  const migrated: string[] = [];
  for (const p of places) {
    if (!p || typeof p !== "object") continue;
    const at = `/locations/places[id=${String(p.id)}]`;
    if (p.routes === undefined) {
      const maps = (p.maps ?? {}) as Record<string, string | null | undefined>;
      p.routes = seedRoutes.map((r) => ({ ...structuredClone(r), url: maps[r.app] ?? "" }));
      migrated.push(`${at}/routes`);
    }
    if (p.maps !== undefined) delete p.maps, migrated.push(`${at}/maps (removed)`);
    if (p.media === undefined) (p.media = "mapAndPhoto"), migrated.push(`${at}/media`);
    if (p.digits === undefined) (p.digits = "latin"), migrated.push(`${at}/digits`);
  }
  const photos = getAt(next, "/images/places");
  if (Array.isArray(photos)) {
    for (const p of places) {
      const photo = seedPhotos.find((x) => x.id === p?.id);
      if (!photo || photos.some((x: { id?: string }) => x?.id === p.id)) continue;
      photos.push(structuredClone(photo));
      migrated.push(`/images/places[id=${photo.id}]`);
    }
  }
  return { data: migrated.length ? next : data, migrated };
}

export async function backfillContent(deps: Deps): Promise<string[]> {
  const { db, config } = deps;
  const tenant = config.TENANT;
  const filled: string[] = [];
  const types = [...new Set([...BACKFILL.map((b) => b.type), ...REFRESH.map((r) => r.type), "product.effervescent.page"])];
  for (const type of types) {
    const source = (seed as Record<string, unknown>)[type];
    if (!source) continue;
    const paths = BACKFILL.filter((b) => b.type === type).flatMap((b) => b.paths);
    const refresh = REFRESH.filter((r) => r.type === type);
    // One entry that cannot be filled (its draft fails a newer check) must not stop the API starting.
    await db.tx(async (q) => {
      const [exists] = await q(`SELECT 1 FROM entries WHERE tenant_id = $1 AND type_key = $2 AND slug = 'main'`, [tenant, type]);
      if (!exists) return;
      const e = await getEntry(q, tenant, type, "main", true);
      if (!e.draft_revision_id) return;
      let data = (await getRevision(q, e.draft_revision_id)).data as unknown;
      // Only where the parent is there: a list item an operator removed stays removed.
      const parentOf = (p: string) => p.replace(/\/[^/]+$/, "") || "/";
      const added = paths.filter((p) => getAt(data, p) === undefined && getAt(source, p) !== undefined && getAt(data, parentOf(p)) !== undefined);
      // Stored text went through sanitizeText (Persian letters normalized), so compare both forms.
      const stale = refresh.filter((r) => {
        const now = getAt(data, r.path);
        const next = getAt(source, r.path);
        return typeof next === "string" && now !== next && (now === r.was || now === sanitizeText(r.was, { persian: r.path.endsWith("@fa") }));
      });
      const fixed = repairImages(type, data, source);
      data = fixed.data;
      const moved = migrateLocations(type, data, source);
      data = moved.data;
      if (!added.length && !stale.length && !fixed.repaired.length && !moved.migrated.length) return;
      for (const p of added) data = setAt(data, p, structuredClone(getAt(source, p)));
      for (const r of stale) data = setAt(data, r.path, getAt(source, r.path));
      const live = e.published_revision_id === e.draft_revision_id;
      const note = [added.length ? `New fields: ${added.join(", ")}` : "", stale.length ? `Updated seed copy: ${stale.map((r) => r.path).join(", ")}` : "", fixed.repaired.length ? `Images restored: ${fixed.repaired.join(", ")}` : "", moved.migrated.length ? `Locations: ${moved.migrated.join(", ")}` : ""].filter(Boolean).join("; ");
      await saveDraft(q, tenant, { typeKey: type, data, baseRevisionId: e.draft_revision_id, actor: MIGRATION, request: SYSTEM_REQUEST, note });
      if (live) await publish(q, tenant, { typeKey: type, actor: MIGRATION, request: SYSTEM_REQUEST, trigger: "seed" });
      filled.push(type);
    }).catch((err: unknown) => console.warn(`backfill: ${type} left as it is:`, err instanceof Error ? err.message : err));
  }
  return filled;
}

/**
 * Seed copy that was rewritten after the import (2026-11-29: search titles ≤ 60 and descriptions ≤ 160
 * characters). An entry still holding the old seed text gets the new one; text an operator changed is
 * left alone. Same draft rules as BACKFILL.
 */
export const REFRESH: { type: string; path: string; was: string }[] = [
  { type: "page.printing", path: "/meta/title@fa", was: "فناوری‌های چاپ روی تیوب | فلکسو، افست خشک، سیلک، هات استمپ و چاپ ترکیبی | آراپوش گستر" },
  { type: "page.printing", path: "/meta/title@en", was: "Tube Printing Technologies: Flexo, Dry Offset, Silk Screen, Hot Stamp | Arapoush" },
  { type: "page.printing", path: "/meta/title@tr", was: "Tüp Baskı Teknolojileri: Flekso, Kuru Ofset, Serigrafi, Sıcak Baskı | Arapoush" },
  { type: "page.printing", path: "/meta/description@fa", was: "پنج روش چاپ آراپوش روی تیوب و ظرف قرص جوشان: فلکسو ۸ رنگ، افست خشک ۶ رنگ، سیلک اسکرین تا ۵ رنگ، هات استمپ طلایی و نقره‌ای و چاپ ترکیبی تا ۱۱ رنگ. راهنمای انتخاب، مقایسه و مشاوره." },
  { type: "page.printing", path: "/meta/description@en", was: "Arapoush's five ways to print tubes and effervescent containers: 8-colour flexo, 6-colour dry offset, silk screen up to 5 colours, gold and silver hot stamping, and combination printing up to 11 colours. Selection guide, comparison and advice." },
  { type: "page.printing", path: "/meta/description@tr", was: "Arapoush'un tüp ve efervesan kaplarına beş baskı yöntemi: 8 renk flekso, 6 renk kuru ofset, 5 renge kadar serigrafi, altın ve gümüş sıcak baskı ve 11 renge kadar kombine baskı. Seçim rehberi, karşılaştırma ve danışmanlık." },
  { type: "page.applications", path: "/meta/title@fa", was: "کاربردهای تیوب در صنایع آرایشی، بهداشتی، دارویی، غذایی و صنعتی | آراپوش" },
  { type: "page.applications", path: "/meta/title@en", was: "Tube Packaging by Industry: Cosmetic, Hygiene, Pharma, Food, Industrial | Arapoush" },
  { type: "page.applications", path: "/meta/title@tr", was: "Sektörlere Göre Tüp Ambalaj: Kozmetik, Hijyen, İlaç, Gıda, Endüstri | Arapoush" },
  { type: "page.applications", path: "/meta/description@en", was: "Arapoush multi-layer tube packaging for every industry: what each product needs, layer structure, nozzles and caps, printing, sample projects and an industry-specific quote request." },
  { type: "page.applications", path: "/meta/description@tr", was: "Her sektör için Arapoush çok katmanlı tüp ambalaj: her ürünün ihtiyaçları, katman yapısı, nozul ve kapaklar, baskı, örnek projeler ve sektöre özel teklif talebi." },
  { type: "page.about", path: "/meta/title@fa", was: "درباره آراپوش گستر | تاریخچه، کارخانه، گواهینامه‌ها و افتخارات" },
  { type: "page.about", path: "/meta/title@en", was: "About Arapoush Gostar | History, Factory, Certificates and Honours" },
  { type: "page.about", path: "/meta/title@tr", was: "Arapoush Gostar Hakkında | Tarihçe, Fabrika, Sertifikalar ve Ödüller" },
  { type: "page.about", path: "/meta/description@fa", was: "آراپوش گستر از سال 1383 تولیدکننده تیوب‌های پلاستیکی چندلایه بدون درز و ظروف قرص جوشان است: کارخانه در شهرک صنعتی کاسپین قزوین، توان تولید روزانه ۲۵۰.۰۰۰ محصول چاپی، گواهینامه‌های GMP، ایزو 9001:2015 و تایید صلاحیت آزمایشگاه." },
  { type: "page.about", path: "/meta/description@en", was: "Since 2004 Arapoush Gostar has made seamless multi-layer plastic tubes and effervescent tablet containers: a factory in Caspian Industrial Town, Qazvin, 250,000 printed products a day, GMP, ISO 9001:2015 and laboratory accreditation." },
  { type: "page.about", path: "/meta/description@tr", was: "Arapoush Gostar 2004'ten beri dikişsiz çok katmanlı plastik tüpler ve efervesan tablet kapları üretiyor: Kazvin Hazar Sanayi Bölgesi'nde fabrika, günde 250.000 baskılı ürün, GMP, ISO 9001:2015 ve laboratuvar akreditasyonu." },
  { type: "page.contact", path: "/meta/title@fa", was: "تماس با آراپوش گستر | دپارتمان فروش، آزمایشگاه، کنترل کیفیت و استخدام" },
  { type: "page.contact", path: "/meta/title@en", was: "Contact Arapoush Gostar | Sales, Laboratory, Quality Control and Careers" },
  { type: "page.contact", path: "/meta/title@tr", was: "Arapoush Gostar İletişim | Satış, Laboratuvar, Kalite Kontrol ve Kariyer" },
  { type: "page.contact", path: "/meta/description@fa", was: "شماره‌ها، داخلی‌ها و موبایل کارشناسان فروش آراپوش، نشانی دفتر مرکزی تهران و کارخانهٔ قزوین روی گوگل‌مپ، نشان و بلد، فرم درخواست، ارسال رزومه، پرسش‌های متداول و ثبت پیشنهاد یا شکایت." },
  { type: "page.contact", path: "/meta/description@en", was: "Arapoush sales lines, extensions and specialists' mobiles, the Tehran head office and Qazvin factory on Google Maps, Neshan and Balad, a request form, careers, FAQs, and suggestions or complaints." },
  { type: "page.contact", path: "/meta/description@tr", was: "Arapoush satış hatları, dahili numaralar ve uzmanların cep telefonları, Tahran merkez ofisi ve Kazvin fabrikası Google Haritalar, Neshan ve Balad'da, talep formu, kariyer, SSS ve öneri ya da şikâyet." },
  { type: "product.effervescent.page", path: "/productEff/meta/description@fa", was: "تیوب قرص جوشان در پنج اندازه استاندارد (قطر ۲۲ × ۷۸، ۲۷ × ۸۶، ۲۷ × ۱۳۸، ۲۷ × ۱۷۵ و ۳۶ × ۹۶ میلی‌متر) با درب سیلیکاژل‌دار، با و بدون اسپیرال. ظرفیت تولید ۱۰۰٬۰۰۰ عدد در روز." },
  { type: "product.effervescent.page", path: "/productEff/meta/title@en", was: "Effervescent Tablet Tubes with Silica-Gel Caps | Arapoush Gostar" },
  { type: "product.effervescent.page", path: "/productEff/meta/description@en", was: "Effervescent tablet tubes in five standard sizes (Ø22×78, Ø27×86, Ø27×138, Ø27×175, Ø36×96 mm) with silica-gel caps, with or without spiral. 100,000 tubes a day." },
  { type: "product.effervescent.page", path: "/productEff/meta/title@tr", was: "Silika Jel Kapaklı Efervesan Tablet Tüpleri | Arapoush Gostar" },
  // 2026-12-07: hero posters rendered again with the real cap (E5); new names, as /images is cached immutable.
  ...(["wide-ltr", "tall-ltr", "wide-rtl", "tall-rtl"] as const).map((k) => ({ type: "product.effervescent.page", path: `/data/images/posters/${k}/src`, was: `/images/eff/hero-tube-${k}.webp` })),
];
