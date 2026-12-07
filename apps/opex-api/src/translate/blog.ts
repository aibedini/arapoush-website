import type { BlogBlock, BlogPostData } from "@arapoush/schema";

/** Blog posts as translation segments: every string of one translation keyed by where it lives. */
export type Tr = NonNullable<BlogPostData["translations"]["fa"]>;
/** Every translatable string of a translation as key → text (links, images and kinds stay out). */
/** Each field's length limit (blog/contract.ts), so translations are kept within it. */
const TEXT_MAX: Record<string, number> = { p: 5000, h: 200, quote: 2000, callout: 2000, cta: 300 };

export function toSegments(t: Tr) {
  const s: { key: string; text: string; max: number }[] = [];
  const add = (key: string, text: string | undefined, max: number) => text?.trim() && s.push({ key, text, max });
  add("title", t.title, 200);
  add("excerpt", t.excerpt, 600);
  add("seo.title", t.seo.title, 120);
  add("seo.description", t.seo.description, 320);
  add("seo.keyphrase", t.seo.keyphrase, 100);
  (t.keywords ?? []).forEach((k, i) => add(`keywords.${i}`, k, 80));
  t.keyTakeaways.forEach((k, i) => add(`takeaways.${i}`, k, 300));
  t.faq.forEach((f, i) => (add(`faq.${i}.q`, f.q, 300), add(`faq.${i}.a`, f.a, 2000)));
  for (const b of t.body) {
    const k = `body.${b.id}`;
    if (b.kind === "p" || b.kind === "h" || b.kind === "quote" || b.kind === "callout" || b.kind === "cta") add(`${k}.text`, b.text, TEXT_MAX[b.kind]!);
    if (b.kind === "quote") add(`${k}.cite`, b.cite, 200);
    if (b.kind === "callout") add(`${k}.title`, b.title, 150);
    if (b.kind === "cta") add(`${k}.button`, b.button, 60);
    if (b.kind === "list") b.items.forEach((x, i) => add(`${k}.items.${i}`, x, 1000));
    if (b.kind === "image") (add(`${k}.alt`, b.image.alt, 300), add(`${k}.caption`, b.caption, 300));
    if (b.kind === "table") (b.head.forEach((x, i) => add(`${k}.head.${i}`, x, 200)), b.rows.forEach((r, i) => r.forEach((x, j) => add(`${k}.rows.${i}.${j}`, x, 500))), add(`${k}.caption`, b.caption, 300));
  }
  return s;
}
export function fromSegments(t: Tr, m: Map<string, string>) {
  const g = (key: string, old: string) => m.get(key) ?? old;
  const body: BlogBlock[] = t.body.map((b) => {
    const k = `body.${b.id}`;
    switch (b.kind) {
      case "p":
      case "h":
        return { ...b, text: g(`${k}.text`, b.text) };
      case "quote":
        return { ...b, text: g(`${k}.text`, b.text), cite: b.cite ? g(`${k}.cite`, b.cite) : b.cite };
      case "callout":
        return { ...b, text: g(`${k}.text`, b.text), title: b.title ? g(`${k}.title`, b.title) : b.title };
      case "cta":
        return { ...b, text: g(`${k}.text`, b.text), button: g(`${k}.button`, b.button) };
      case "list":
        return { ...b, items: b.items.map((x, i) => g(`${k}.items.${i}`, x)) };
      case "image":
        return { ...b, image: { ...b.image, alt: b.image.alt ? g(`${k}.alt`, b.image.alt) : b.image.alt }, caption: b.caption ? g(`${k}.caption`, b.caption) : b.caption };
      case "code":
      case "hr":
        return b;
      case "table":
        return { ...b, head: b.head.map((x, i) => g(`${k}.head.${i}`, x)), rows: b.rows.map((r, i) => r.map((x, j) => g(`${k}.rows.${i}.${j}`, x))), caption: b.caption ? g(`${k}.caption`, b.caption) : b.caption };
    }
  });
  return {
    title: g("title", t.title),
    excerpt: g("excerpt", t.excerpt),
    body,
    keyTakeaways: t.keyTakeaways.map((x, i) => g(`takeaways.${i}`, x)),
    faq: t.faq.map((f, i) => ({ q: g(`faq.${i}.q`, f.q), a: g(`faq.${i}.a`, f.a) })),
    seo: { title: t.seo.title ? g("seo.title", t.seo.title) : undefined, description: t.seo.description ? g("seo.description", t.seo.description) : undefined, keyphrase: t.seo.keyphrase ? g("seo.keyphrase", t.seo.keyphrase) : undefined },
    keywords: (t.keywords ?? []).map((x, i) => g(`keywords.${i}`, x)),
  };
}
