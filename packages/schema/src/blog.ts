/**
 * Blog (docs/opex/BLOG-PLAN.md): the post shape and the pure helpers the API, the console and the
 * website share — slugs, the safe inline-markup subset, headings/TOC, reading time and the SEO/GEO
 * checklist. No raw HTML exists anywhere in a post.
 */
import { LOCALES, type ImageValue, type Locale } from "./fields.ts";

export type BlogImage = ImageValue & { alt?: string };

/** Text alignment of one block (logical: start = right in Persian). Missing = the article's default. */
export const BLOG_ALIGNS = ["start", "center", "end", "justify"] as const;
export type BlogAlign = (typeof BLOG_ALIGNS)[number];
export type BlogBlock =
  | { id: string; kind: "p"; text: string; align?: BlogAlign }
  | { id: string; kind: "h"; level: 2 | 3 | 4; text: string; align?: BlogAlign }
  /** `indent[i]` nests item i (0–3 levels under the one before it); missing = flat. */
  | { id: string; kind: "list"; ordered: boolean; items: string[]; indent?: number[]; align?: BlogAlign }
  | { id: string; kind: "image"; image: BlogImage; caption?: string }
  | { id: string; kind: "quote"; text: string; cite?: string; align?: BlogAlign }
  | { id: string; kind: "callout"; tone: "info" | "tip" | "warn"; title?: string; text: string; align?: BlogAlign }
  | { id: string; kind: "table"; head: string[]; rows: string[][]; caption?: string }
  | { id: string; kind: "cta"; text: string; button: string; href: string }
  /** Preformatted text (commands, formulas, specs): shown as typed, never translated. */
  | { id: string; kind: "code"; text: string; lang?: string }
  /** A divider between sections. */
  | { id: string; kind: "hr" };
export type BlogBlockKind = BlogBlock["kind"];
export const BLOG_BLOCK_KINDS: BlogBlockKind[] = ["p", "h", "list", "image", "quote", "callout", "table", "cta", "code", "hr"];

// ── Featured image placements: one picture, cropped and fitted per place it appears ──
/** Where the featured image shows: blog list cards, the homepage journal strip, the article header. */
export const COVER_PLACES = ["card", "home", "article"] as const;
export type CoverPlace = (typeof COVER_PLACES)[number];
/** cover = fill the frame and trim; contain = whole crop visible (bands in `bg`); fill = stretch; repeat = tile. */
export const COVER_FITS = ["cover", "contain", "fill", "repeat"] as const;
export type CoverFit = (typeof COVER_FITS)[number];
/** Crop as fractions (0–1) of the picture, so it survives resizing and other renditions. */
export type CoverCrop = { x: number; y: number; w: number; h: number };
export type CoverView = {
  /** Another picture for this place only (missing = the featured image). */
  image?: BlogImage | null;
  crop?: CoverCrop | null;
  fit?: CoverFit;
  /** Band/background colour for contain and repeat (#rrggbb). */
  bg?: string;
  /** repeat: height of one tile as a percentage of the frame (10–100). */
  tile?: number;
};
export type CoverViews = Partial<Record<CoverPlace, CoverView>>;
/** The frame each place usually has (width / height), for the console's preview. The site's frames flex. */
export const COVER_ASPECT: Record<CoverPlace, number> = { card: 16 / 10, home: 467 / 472, article: 2 };
/** One resolved placement: the picture to show and how. Null when the place has no picture. */
export type CoverShow = { image: BlogImage; crop: CoverCrop | null; fit: CoverFit; bg: string | null; tile: number };
export function coverFor(cover: BlogImage | null | undefined, views: CoverViews | null | undefined, place: CoverPlace): CoverShow | null {
  const v = views?.[place] ?? {};
  const image = v.image?.src ? v.image : cover?.src ? cover : null;
  if (!image) return null;
  const c = v.crop;
  const crop = c && c.w > 0 && c.h > 0 && (c.w < 0.999 || c.h < 0.999) ? clampCrop(c) : null;
  return { image, crop, fit: v.fit ?? "cover", bg: v.bg && /^#[0-9a-f]{6}$/i.test(v.bg) ? v.bg : null, tile: Math.min(100, Math.max(10, v.tile ?? 50)) };
}
export function clampCrop(c: CoverCrop): CoverCrop {
  const w = Math.min(1, Math.max(0.02, c.w));
  const h = Math.min(1, Math.max(0.02, c.h));
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return { x: r(Math.min(1 - w, Math.max(0, c.x))), y: r(Math.min(1 - h, Math.max(0, c.y))), w: r(w), h: r(h) };
}

export type BlogFaq = { q: string; a: string };
export type BlogSource = { title: string; url: string };
export type BlogSeo = { title?: string; description?: string; keyphrase?: string; canonical?: string; noindex?: boolean; ogImage?: BlogImage | null };

export type BlogTranslation = {
  enabled: boolean;
  title: string;
  slug: string;
  excerpt: string;
  body: BlogBlock[];
  keyTakeaways: string[];
  faq: BlogFaq[];
  sources: BlogSource[];
  seo: BlogSeo;
  /** Secondary keywords (the focus keyphrase is seo.keyphrase): JSON-LD keywords, article:tag, checks. */
  keywords?: string[];
};

/** Pages a post can point readers to at its end. */
export const BLOG_PRODUCTS = ["tube", "effervescent", "printing", "applications"] as const;
export type BlogProduct = (typeof BLOG_PRODUCTS)[number];

export type BlogPostData = {
  categoryId: string | null;
  tagIds: string[];
  authorId: string | null;
  reviewerId: string | null;
  cover: BlogImage | null;
  /** How the featured image is cropped and fitted per place (missing = cover-fit the whole picture). */
  coverViews?: CoverViews;
  featured: boolean;
  products: BlogProduct[];
  relatedIds: string[];
  /** Comments on this post (when comments are on for the blog). Missing = open. */
  commentsOpen?: boolean;
  /** Email confirmed subscribers when this post is first published. */
  notifySubscribers?: boolean;
  /** Paragraph alignment for this post (missing = the blog's default, BlogSettings.textAlign). */
  textAlign?: "start" | "justify";
  translations: Partial<Record<Locale, BlogTranslation>>;
};

/** Parts of the blog an editor can switch off as a whole (OPEX blog settings). */
export const BLOG_SECTIONS = ["comments", "newsletter", "search", "related", "share", "toc", "takeaways", "faq", "sources", "authorBox", "readingTime", "products", "rss", "homeFeed"] as const;
export type BlogSection = (typeof BLOG_SECTIONS)[number];
export type BlogSettings = {
  enabled: boolean;
  perPage: number;
  sections: Record<BlogSection, boolean>;
  comments: { moderation: "all" | "known" | "none"; closeAfterDays: number; maxLinks: number; requireEmail: boolean };
  /** Paragraph alignment of every article (a post or a block can override it). */
  textAlign?: "start" | "justify";
};
export const DEFAULT_BLOG_SETTINGS: BlogSettings = {
  enabled: true,
  perPage: 12,
  sections: Object.fromEntries(BLOG_SECTIONS.map((k) => [k, true])) as Record<BlogSection, boolean>,
  comments: { moderation: "all", closeAfterDays: 0, maxLinks: 2, requireEmail: true },
  textAlign: "start",
};
/** Whether comments are open on a post: blog switch, post switch and the auto-close age. */
export function commentsOpen(s: BlogSettings, d: Pick<BlogPostData, "commentsOpen">, firstPublishedAt: string | Date | null, now = Date.now()) {
  if (!s.enabled || !s.sections.comments || d.commentsOpen === false) return false;
  if (s.comments.closeAfterDays > 0 && firstPublishedAt && now - new Date(firstPublishedAt).getTime() > s.comments.closeAfterDays * 86_400_000) return false;
  return true;
}

export const emptyTranslation = (): BlogTranslation => ({ enabled: false, title: "", slug: "", excerpt: "", body: [], keyTakeaways: [], faq: [], sources: [], seo: {}, keywords: [] });
export const emptyPost = (): BlogPostData => ({ categoryId: null, tagIds: [], authorId: null, reviewerId: null, cover: null, featured: false, products: [], relatedIds: [], translations: { fa: { ...emptyTranslation(), enabled: true } } });

/** A translation the website shows: switched on and complete enough to be a page. */
export const isLive = (t: BlogTranslation | undefined): t is BlogTranslation => !!t && t.enabled && !!t.title.trim() && !!t.slug && t.body.length > 0;
export const liveLocales = (d: BlogPostData): Locale[] => LOCALES.filter((l) => isLive(d.translations[l]));

/**
 * URL slug. Persian and Turkish letters are kept (they are valid in URLs and read better in search
 * results); spaces, ZWNJ and punctuation become hyphens.
 */
export function slugify(input: string) {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "") // Arabic diacritics
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[‌‍\s_]+/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90)
    .replace(/-$/, "");
}
/** Persian/Arabic letters in Latin (no short vowels are written, so it is a readable fallback only). */
const FA_LATIN: Record<string, string> = {
  "آ": "a", "ا": "a", "أ": "a", "إ": "e", "ب": "b", "پ": "p", "ت": "t", "ث": "s", "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ذ": "z", "ر": "r", "ز": "z", "ژ": "zh",
  "س": "s", "ش": "sh", "ص": "s", "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "gh", "ک": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "و": "v", "ؤ": "o",
  "ه": "h", "ة": "h", "ی": "i", "ئ": "i", "ء": "",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "ı": "i", "ß": "ss", "æ": "ae", "ø": "o",
};
/**
 * An ASCII slug (a-z, 0-9, hyphens): better in shared links and search results than a percent-encoded
 * Persian one. Turkish and accented letters lose their marks; Persian is transliterated. An English
 * title (or the AI's English slug) reads best; this is the fallback.
 */
export function latinSlug(input: string) {
  const s = slugify(input);
  const latin = [...s].map((c) => FA_LATIN[c] ?? c).join("").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  return slugify(latin.replace(/[^a-z0-9-]+/g, "-"));
}
export const SLUG_RE = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u;
/** Blog paths of their own (/blog/page/2, /blog/category/…): a post cannot use these as its slug. */
export const RESERVED_SLUGS = ["page", "category", "author", "preview", "feed", "search", "newsletter"];
export const validSlug = (s: string) => SLUG_RE.test(s) && !RESERVED_SLUGS.includes(s);

// ── Inline markup ──
// **bold**, *italic*, ++underline++, ~~strike~~, ==highlight==, `code`, ^sup^, ~sub~ and [text](url),
// nested freely ([**a** link](/x), ***both***). A backslash keeps a marker as text (\*). No raw HTML.
export type InlineMark = "b" | "i" | "u" | "s" | "mark" | "code" | "sup" | "sub";
export const INLINE_MARKS: InlineMark[] = ["b", "i", "u", "s", "mark", "code", "sup", "sub"];
export type Inline = { t: "text"; v: string } | { t: Exclude<InlineMark, "code">; c: Inline[] } | { t: "code"; v: string } | { t: "a"; href: string; external: boolean; c: Inline[] };

/** Only site paths, https links and mailto/tel are kept; anything else (javascript:, data:) becomes text. */
export function safeHref(href: string): { href: string; external: boolean } | null {
  const h = href.trim();
  if (/^\/(?!\/)[^\s]*$/.test(h)) return { href: h, external: false };
  if (/^#[\w؀-ۿ-]+$/.test(h)) return { href: h, external: false };
  if (/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(h)) return { href: h, external: true };
  if (/^(mailto|tel):[^\s]+$/i.test(h)) return { href: h, external: true };
  return null;
}

/** Markers, longest first; a marker opens only before a non-space and closes only after one. */
const MARKERS: [string, Exclude<InlineMark, "code">][] = [
  ["**", "b"],
  ["++", "u"],
  ["~~", "s"],
  ["==", "mark"],
  ["*", "i"],
  ["^", "sup"],
  ["~", "sub"],
];
const MARK_OF = Object.fromEntries(MARKERS.map(([k, v]) => [v, k])) as Record<Exclude<InlineMark, "code">, string>;
const ESCAPABLE = "\\*+~=^`[]()_";
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);

export function parseInline(text: string): Inline[] {
  let i = 0;
  const push = (out: Inline[], v: string) => {
    const last = out[out.length - 1];
    if (last?.t === "text") last.v += v;
    else out.push({ t: "text", v });
  };
  const markerAt = (p: number) => MARKERS.find(([m]) => text.startsWith(m, p));
  /** Parses until `close` (or `]` for link text); null when the closer never comes (the opener is then text). */
  const run = (close: string | null, depth: number): Inline[] | null => {
    const out: Inline[] = [];
    while (i < text.length) {
      const ch = text[i]!;
      if (ch === "\\" && i + 1 < text.length && ESCAPABLE.includes(text[i + 1]!)) {
        push(out, text[i + 1]!);
        i += 2;
        continue;
      }
      if (close === "]" && ch === "]") return out;
      const m = markerAt(i);
      if (close && close !== "]" && text.startsWith(close, i) && out.length > 0 && !isSpace(text[i - 1]) && (!m || m[0] === close)) return out;
      if (ch === "`") {
        const end = text.indexOf("`", i + 1);
        if (end > i + 1) {
          out.push({ t: "code", v: text.slice(i + 1, end) });
          i = end + 1;
          continue;
        }
      }
      if (ch === "[" && depth < 6) {
        const save = i;
        i++;
        const label = run("]", depth + 1);
        const tail = label && label.length ? /^\]\(([^)\s]+)\)/.exec(text.slice(i)) : null;
        if (tail) {
          i += tail[0].length;
          const link = safeHref(tail[1]!);
          if (link) out.push({ t: "a", ...link, c: label! });
          else for (const n of label!) n.t === "text" ? push(out, n.v) : out.push(n);
          continue;
        }
        i = save;
      }
      if (m && !isSpace(text[i + m[0].length]) && depth < 12) {
        const save = i;
        i += m[0].length;
        const inner = run(m[0], depth + 1);
        if (inner && text.startsWith(m[0], i)) {
          i += m[0].length;
          out.push({ t: m[1], c: inner });
          continue;
        }
        i = save;
        // Not a pair here: fall through and keep the marker as text.
        if (close && close !== "]" && text.startsWith(close, i) && out.length > 0 && !isSpace(text[i - 1])) return out;
        push(out, m[0]);
        i += m[0].length;
        continue;
      }
      push(out, ch);
      i++;
    }
    return close ? null : out;
  };
  return run(null, 0) ?? [{ t: "text", v: text }];
}

/** The plain words of inline markup. */
export const inlineText = (nodes: Inline[]): string => nodes.map((x) => ("c" in x ? inlineText(x.c) : x.v)).join("");
export const stripInline = (text: string) => inlineText(parseInline(text));
/** Every link in inline markup, nested ones included. */
export const inlineLinks = (nodes: Inline[]): Extract<Inline, { t: "a" }>[] => nodes.flatMap((x) => (x.t === "a" ? [x, ...inlineLinks(x.c)] : "c" in x ? inlineLinks(x.c) : []));
/** Escapes markers so text shows exactly as typed. */
export const escapeInline = (text: string) => text.replace(/[\\*+~=^`[\]_]/g, (c) => `\\${c}`);

/** A run of text with its marks and link, as a rich text editor holds it. */
export type InlineRun = { text: string; marks: InlineMark[]; link?: string };
/** Inline markup → flat runs (the console's rich text editor). */
export function inlineRuns(text: string): InlineRun[] {
  const out: InlineRun[] = [];
  const walk = (nodes: Inline[], marks: InlineMark[], link?: string) => {
    for (const n of nodes) {
      if (n.t === "text") out.push({ text: n.v, marks, link });
      else if (n.t === "code") out.push({ text: n.v, marks: [...marks, "code"], link });
      else if (n.t === "a") walk(n.c, marks, n.href);
      else walk(n.c, [...marks, n.t], link);
    }
  };
  walk(parseInline(text), []);
  return out.filter((r) => r.text);
}
/** Flat runs → inline markup, nesting marks over the longest stretch they share. */
export function runsToInline(runs: InlineRun[]): string {
  const rs = runs.filter((r) => r.text);
  // Links first: consecutive runs with the same link become one [..](..).
  let out = "";
  for (let k = 0; k < rs.length; ) {
    const link = rs[k]!.link;
    let e = k;
    while (e < rs.length && rs[e]!.link === link) e++;
    const inner = wrapMarks(rs.slice(k, e).map((r) => ({ text: r.text, marks: [...new Set(r.marks)] })));
    out += link ? `[${inner}](${link.replace(/[()\s]/g, encodeURIComponent)})` : inner;
    k = e;
  }
  return dropNeedlessEscapes(out);
}
/** Keeps a backslash only where the marker would otherwise start markup (texts read cleaner, also for AI). */
function dropNeedlessEscapes(src: string) {
  if (!src.includes("\\")) return src;
  const want = JSON.stringify(inlineRuns(src));
  let s = src;
  for (let p = s.indexOf("\\"); p !== -1; ) {
    const next = s.slice(0, p) + s.slice(p + 1);
    if (JSON.stringify(inlineRuns(next)) === want) {
      s = next;
      p = s.indexOf("\\", p + 1);
    } else p = s.indexOf("\\", p + 2);
  }
  return s;
}
function wrapMarks(rs: { text: string; marks: InlineMark[] }[]): string {
  let out = "";
  let k = 0;
  while (k < rs.length) {
    const first = rs[k]!;
    if (first.marks.includes("code")) {
      // Code holds plain text; other marks wrap it from outside.
      const rest = first.marks.filter((m) => m !== "code") as Exclude<InlineMark, "code">[];
      const body = "`" + first.text.replace(/`/g, "'") + "`";
      out += rest.reduceRight((acc, m) => MARK_OF[m] + acc + MARK_OF[m], body);
      k++;
      continue;
    }
    if (!first.marks.length) {
      out += escapeInline(first.text);
      k++;
      continue;
    }
    // The mark that covers the longest stretch from here wraps outermost.
    let best: InlineMark = first.marks[0]!;
    let bestLen = 0;
    for (const m of first.marks) {
      let e = k;
      while (e < rs.length && rs[e]!.marks.includes(m)) e++;
      if (e - k > bestLen) [best, bestLen] = [m, e - k];
    }
    const seg = rs.slice(k, k + bestLen).map((r) => ({ text: r.text, marks: r.marks.filter((m) => m !== best) }));
    let inner = wrapMarks(seg);
    // A marker can't sit next to a space: move edge spaces outside it.
    const lead = /^\s*/.exec(inner)![0];
    const trail = /\s*$/.exec(inner.slice(lead.length))![0];
    inner = inner.slice(lead.length, inner.length - trail.length);
    const mk = MARK_OF[best as Exclude<InlineMark, "code">];
    out += inner ? lead + mk + inner + mk + trail : lead + trail;
    k += bestLen;
  }
  return out;
}

/** All readable text of a body (for word counts, summaries and search). */
export function bodyText(body: BlogBlock[]) {
  return body
    .map((b) => {
      switch (b.kind) {
        case "p":
        case "h":
        case "quote":
          return stripInline(b.text);
        case "callout":
          return [b.title ?? "", stripInline(b.text)].join(" ");
        case "list":
          return b.items.map(stripInline).join(" ");
        case "table":
          return [...b.head, ...b.rows.flat()].join(" ");
        case "image":
          return b.caption ?? "";
        case "cta":
          return b.text;
        case "code":
          return b.text;
        case "hr":
          return "";
      }
    })
    .join("\n");
}
export const wordCount = (text: string) => (text.match(/[\p{L}\p{N}]+(?:[‌'’-][\p{L}\p{N}]+)*/gu) ?? []).length;
/** ~200 words a minute, at least one. */
export const readingMinutes = (body: BlogBlock[]) => Math.max(1, Math.round(wordCount(bodyText(body)) / 200));

/** H2/H3 headings with stable, unique anchors (table of contents, deep links for AI answers). */
export function headings(body: BlogBlock[]) {
  const used = new Map<string, number>();
  return body
    .filter((b): b is Extract<BlogBlock, { kind: "h" }> & { level: 2 | 3 } => b.kind === "h" && b.level <= 3)
    .map((b) => {
      const base = slugify(stripInline(b.text)) || "section";
      const n = used.get(base) ?? 0;
      used.set(base, n + 1);
      return { blockId: b.id, level: b.level, text: stripInline(b.text), anchor: n ? `${base}-${n + 1}` : base };
    });
}

/** Internal site links in a body (product pages, other posts). */
export const internalLinks = (body: BlogBlock[]) =>
  body.flatMap((b) => (b.kind === "p" || b.kind === "quote" || b.kind === "callout" ? [b.text] : b.kind === "list" ? b.items : [])).flatMap((t) => inlineLinks(parseInline(t)).filter((x) => !x.external)).length + body.filter((b) => b.kind === "cta").length;

// ── SEO / GEO checklist (shown live in the console) ──
export type BlogCheck = { key: string; area: "seo" | "geo" | "content"; level: "good" | "warn" | "bad"; text: string };
const norm = (s: string) => s.toLowerCase().replace(/[‌]/g, " ").replace(/\s+/g, " ").trim();

/** Persian messages: the console is Persian. */
export function blogChecks(d: BlogPostData, locale: Locale): BlogCheck[] {
  const t = d.translations[locale];
  if (!t) return [{ key: "missing", area: "content", level: "bad", text: "این زبان هنوز نوشته نشده است." }];
  const out: BlogCheck[] = [];
  const add = (key: string, area: BlogCheck["area"], ok: boolean | "warn", good: string, bad: string) =>
    out.push({ key, area, level: ok === true ? "good" : ok === "warn" ? "warn" : "bad", text: ok === true ? good : bad });
  const title = t.seo.title?.trim() || t.title.trim();
  const desc = t.seo.description?.trim() || t.excerpt.trim();
  const text = bodyText(t.body);
  const words = wordCount(text);
  const first = t.body.find((b) => b.kind === "p");
  const kp = norm(t.seo.keyphrase ?? "");
  const range = (n: number, lo: number, hi: number) => (n >= lo && n <= hi ? true : n === 0 ? false : "warn");

  add("title", "seo", range([...title].length, 30, 60), `طول عنوان سئو خوب است (${[...title].length} نویسه).`, `عنوان سئو بهتر است ۳۰ تا ۶۰ نویسه باشد (الان ${[...title].length}).`);
  add("description", "seo", range([...desc].length, 70, 160), `توضیح متا اندازهٔ خوبی دارد (${[...desc].length} نویسه).`, `توضیح متا بهتر است ۷۰ تا ۱۶۰ نویسه باشد (الان ${[...desc].length}).`);
  add("slug", "seo", !!t.slug && validSlug(t.slug) && t.slug.length <= 80 ? true : !t.slug ? false : "warn", "نشانی (slug) کوتاه و تمیز است.", "نشانی (slug) خالی، طولانی یا نامعتبر است.");
  if (!kp) add("keyphrase", "seo", "warn", "", "عبارت کلیدی اصلی را مشخص کنید تا بررسی‌های مربوط به آن انجام شود.");
  else {
    add("kp-title", "seo", norm(title).includes(kp), "عبارت کلیدی در عنوان هست.", "عبارت کلیدی در عنوان نیست.");
    add("kp-desc", "seo", norm(desc).includes(kp) || "warn", "عبارت کلیدی در توضیح متا هست.", "عبارت کلیدی در توضیح متا نیست.");
    add("kp-first", "seo", (first?.kind === "p" && norm(stripInline(first.text)).includes(kp)) || "warn", "عبارت کلیدی در پاراگراف اول آمده.", "عبارت کلیدی را در پاراگراف اول بیاورید.");
    add("kp-slug", "seo", norm(t.slug.replace(/-/g, " ")).includes(kp) || "warn", "عبارت کلیدی در نشانی هست.", "عبارت کلیدی در نشانی (slug) نیست.");
  }
  const kws = (t.keywords ?? []).map(norm).filter(Boolean);
  add("keywords", "seo", kws.length >= 2 || "warn", `کلمات کلیدی فرعی: ${kws.length}.`, "دو یا چند کلمهٔ کلیدی فرعی (مترادف‌ها و عبارت‌های نزدیک) اضافه کنید.");
  if (kp) {
    const h2s = t.body.filter((b) => b.kind === "h").map((b) => norm(stripInline((b as { text: string }).text)));
    add("kp-heading", "seo", h2s.some((h) => h.includes(kp) || kws.some((k) => h.includes(k))) || "warn", "عبارت کلیدی یا مترادفش در یک سرتیتر آمده.", "عبارت کلیدی یا یکی از کلمات فرعی را در یک سرتیتر بیاورید.");
    const total = Math.max(1, words);
    const hits = norm(text).split(kp).length - 1;
    const density = (hits * kp.split(" ").length * 100) / total;
    add("kp-density", "seo", density >= 0.4 && density <= 3 ? true : "warn", `تکرار عبارت کلیدی مناسب است (${density.toFixed(1)}٪).`, density > 3 ? `عبارت کلیدی بیش از حد تکرار شده (${density.toFixed(1)}٪)؛ طبیعی بنویسید.` : `عبارت کلیدی کم تکرار شده (${density.toFixed(1)}٪).`);
  }
  const hs = t.body.filter((b) => b.kind === "h");
  // Each heading goes at most one level deeper than the one before it (H2 → H3 → H4).
  const order = hs.every((h, i) => h.kind === "h" && h.level <= (i === 0 ? 2 : (hs[i - 1] as { level: number }).level + 1));
  add("headings", "content", hs.length >= 2 && order ? true : hs.length ? "warn" : false, "ساختار سرتیترها درست است (H2 → H3 → H4).", hs.length ? "سرتیترها را به ترتیب بیاورید: پیش از H3 یک H2 و پیش از H4 یک H3." : "متن را با سرتیترهای H2 بخش‌بندی کنید.");
  const imgs = t.body.filter((b) => b.kind === "image");
  add("alts", "seo", imgs.every((b) => b.kind === "image" && !!b.image.alt?.trim()), "همهٔ تصویرها متن جایگزین دارند.", "برای همهٔ تصویرها متن جایگزین (alt) بنویسید.");
  add("words", "content", words >= 600 ? true : words >= 300 ? "warn" : false, `حجم متن خوب است (${words} واژه).`, `متن کوتاه است (${words} واژه)؛ برای مقالهٔ مرجع دست‌کم ۶۰۰ واژه پیشنهاد می‌شود.`);
  add("links", "seo", internalLinks(t.body) >= 1 || d.products.length > 0 ? true : "warn", "به صفحه‌های سایت (محصول یا مقاله) پیوند داده شده.", "دست‌کم یک پیوند داخلی به صفحهٔ محصول یا مقالهٔ دیگر بگذارید.");
  add("cover", "seo", !!d.cover, "تصویر شاخص دارد.", "تصویر شاخص بگذارید (در گوگل دیسکاور و شبکه‌های اجتماعی دیده می‌شود).");
  add("excerpt", "geo", t.excerpt.trim().length >= 80 || "warn", "خلاصهٔ پاسخ‌محور دارد.", "یک خلاصهٔ کوتاه و پاسخ‌محور (دو جمله) بنویسید؛ موتورهای هوش مصنوعی آن را نقل می‌کنند.");
  add("takeaways", "geo", t.keyTakeaways.filter((x) => x.trim()).length >= 3 || "warn", "نکته‌های کلیدی (TL;DR) دارد.", "دست‌کم سه نکتهٔ کلیدی بنویسید.");
  add("faq", "geo", t.faq.filter((f) => f.q.trim() && f.a.trim()).length >= 2 || "warn", "پرسش‌های متداول دارد (FAQ schema).", "دو پرسش متداول یا بیشتر اضافه کنید.");
  add("sources", "geo", t.sources.length > 0 || "warn", "منبع‌ها ذکر شده‌اند.", "منبع‌های معتبر (استاندارد، مقاله، گزارش) را ذکر کنید.");
  add("author", "geo", !!d.authorId, "نویسنده مشخص است.", "نویسنده را انتخاب کنید (اعتبار و E-E-A-T).");
  const others = LOCALES.filter((l) => l !== locale && isLive(d.translations[l]));
  add("i18n", "seo", others.length > 0 || "warn", `ترجمه‌های دیگر: ${others.join("، ")} (hreflang خودکار).`, "این مقاله فقط به یک زبان است؛ ترجمه، دیده‌شدن در جست‌وجوی جهانی را بیشتر می‌کند.");
  return out;
}

/** 0–100: good counts full, warn half. */
export const checkScore = (checks: BlogCheck[]) => (checks.length ? Math.round((100 * checks.reduce((s, c) => s + (c.level === "good" ? 1 : c.level === "warn" ? 0.5 : 0), 0)) / checks.length) : 0);
