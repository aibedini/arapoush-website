import { test } from "node:test";
import assert from "node:assert/strict";
import { blogChecks, checkScore, coverFor, emptyPost, emptyTranslation, headings, inlineRuns, isLive, parseInline, runsToInline, stripInline, latinSlug, readingMinutes, safeHref, slugify, validSlug, wordCount, type BlogPostData } from "./blog.ts";

test("slugs keep Persian letters, turn ZWNJ and spaces into hyphens, reserve blog paths", () => {
  assert.equal(slugify("تیوب‌های چندلایه: راهنمای کامل!"), "تیوب-های-چندلایه-راهنمای-کامل");
  assert.equal(slugify("  Çok Katmanlı Tüp  "), "çok-katmanlı-tüp");
  assert.equal(slugify("كيف يعمل؟ ي"), "کیف-یعمل-ی", "Arabic kaf/yeh become Persian");
  assert.equal(validSlug("page"), false);
  assert.equal(validSlug("tube-guide"), true);
  assert.equal(validSlug("Bad Slug"), false);
});

test("inline markup is a safe subset: no javascript: or data: links", () => {
  const out = parseInline("a **b** *c* [d](/fa/x) [e](https://example.com) [f](javascript:alert(1)) [g](data:text/html,x)");
  assert.deepEqual(
    out.filter((x) => x.t !== "text").map((x) => x.t),
    ["b", "i", "a", "a"],
  );
  assert.ok(stripInline("[f](javascript:alert(1))").startsWith("f"), "unsafe link text stays as text");
  assert.ok(!out.some((x) => x.t === "a" && /javascript|data:/.test(x.href)));
  assert.equal(safeHref("//evil.com"), null);
  assert.equal(safeHref("http://insecure.com"), null);
  assert.deepEqual(safeHref("/products/x"), { href: "/products/x", external: false });
});

test("headings get unique anchors; words and reading time are counted", () => {
  const body = [
    { id: "1", kind: "h" as const, level: 2 as const, text: "لایه‌ها" },
    { id: "2", kind: "h" as const, level: 2 as const, text: "لایه‌ها" },
    { id: "3", kind: "p" as const, text: "یک **دو** سه" },
  ];
  assert.deepEqual(headings(body).map((h) => h.anchor), ["لایه-ها", "لایه-ها-2"]);
  assert.equal(wordCount("نیم‌فاصله یک واژه است و dash-word هم"), 7, "ZWNJ and hyphen words count once");
  assert.equal(readingMinutes(body), 1);
});

test("a translation is live only when enabled with title, slug and body; checks score it", () => {
  const t = { ...emptyTranslation(), enabled: true, title: "عنوان", slug: "x", body: [{ id: "p", kind: "p" as const, text: "متن" }] };
  assert.equal(isLive(t), true);
  assert.equal(isLive({ ...t, enabled: false }), false);
  const weak: BlogPostData = { ...emptyPost(), translations: { fa: t } };
  const strong: BlogPostData = {
    ...weak,
    authorId: "a",
    cover: { src: "/media/x.webp" },
    products: ["tube"],
    translations: {
      fa: {
        ...t,
        title: "تیوب چندلایه چیست و چرا ماندگاری را بالا می‌برد",
        slug: "تیوب-چندلایه-چیست",
        excerpt: "تیوب چندلایه از چند لایهٔ پلیمری و یک لایهٔ مانع ساخته می‌شود که جلوی اکسیژن و نور را می‌گیرد و ماندگاری را بالا می‌برد.",
        body: [
          { id: "p", kind: "p", text: `تیوب چندلایه ${"واژه ".repeat(650)}` },
          { id: "h1", kind: "h", level: 2, text: "یک" },
          { id: "h2", kind: "h", level: 3, text: "دو" },
        ],
        keyTakeaways: ["۱", "۲", "۳"],
        faq: [{ q: "?", a: "!" }, { q: "?", a: "!" }],
        sources: [{ title: "s", url: "https://x.com" }],
        seo: { keyphrase: "تیوب چندلایه", description: "تیوب چندلایه چیست؟ ساختار لایه‌ها و دلیل اینکه ماندگاری کرم و دارو را تا دو برابر بیشتر می‌کند." },
      },
    },
  };
  assert.ok(checkScore(blogChecks(strong, "fa")) > checkScore(blogChecks(weak, "fa")) + 30);
  assert.equal(blogChecks(weak, "en")[0]!.key, "missing");
});

test("latinSlug gives ASCII slugs (transliterated Persian, unaccented Turkish)", () => {
  assert.equal(latinSlug("Çok Katmanlı Tüp"), "cok-katmanli-tup");
  assert.equal(latinSlug("Multi-layer tubes: a guide!"), "multi-layer-tubes-a-guide");
  assert.equal(latinSlug("تیوب ۲۰۲۶"), "tivb-2026");
  assert.match(latinSlug("تیوب‌های چندلایه"), /^[a-z0-9-]+$/);
});

test("rich inline markup nests, keeps lone markers as text and round-trips through editor runs", () => {
  assert.deepEqual(parseInline("***x***"), [{ t: "b", c: [{ t: "i", c: [{ t: "text", v: "x" }] }] }]);
  assert.equal(stripInline("C++ and a ~ b ~ c, x == y, ~20%"), "C++ and a ~ b ~ c, x == y, ~20%", "spaced markers are text");
  assert.deepEqual(parseInline("H~2~O x^2^ ~~a~~ ==b== ++c++ `d*e`").filter((x) => x.t !== "text").map((x) => x.t), ["sub", "sup", "s", "mark", "u", "code"]);
  assert.equal(stripInline("\\*not italic\\*"), "*not italic*");
  for (const src of ["a **b** *c* [d](/fa/x)", "***both*** and *a**b***", "[**bold** link](https://x.com) `code` ^2^ H~2~O"]) assert.equal(runsToInline(inlineRuns(src)), src);
  const typed = "5*3 = 15 * y [not a link]";
  assert.equal(stripInline(runsToInline([{ text: typed, marks: [] }])), typed, "typed markers are escaped only where needed");
  assert.equal(runsToInline([{ text: "hello ", marks: ["b"] }, { text: "world", marks: ["b", "i"] }]), "**hello *world***");
});

test("featured image placements fall back to the featured image and clamp crops", () => {
  const cover = { src: "/media/a.webp", width: 1600, height: 900 };
  assert.equal(coverFor(null, undefined, "card"), null);
  assert.deepEqual(coverFor(cover, undefined, "card"), { image: cover, crop: null, fit: "cover", bg: null, tile: 50 });
  const v = coverFor(cover, { home: { image: { src: "/media/b.webp" }, crop: { x: 0.9, y: -1, w: 0.5, h: 0.5 }, fit: "contain", bg: "#ffffff" } }, "home")!;
  assert.equal(v.image.src, "/media/b.webp");
  assert.deepEqual(v.crop, { x: 0.5, y: 0, w: 0.5, h: 0.5 });
  assert.equal(v.fit, "contain");
  assert.equal(coverFor(cover, { article: { crop: { x: 0, y: 0, w: 1, h: 1 } } }, "article")!.crop, null, "a full-picture crop is no crop");
});
