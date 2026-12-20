import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { testApp, signIn, as, type Operator } from "../testing.ts";
import { ai as engine } from "./engine.ts";
import { resolveAi } from "./settings.ts";

test("AI: settings with encrypted keys, status, suggestions, drafts from links, cover images", async () => {
  const real = { ...engine };
  const asked: { system: string; user: string }[] = [];
  // Fake services: the JSON call answers by the schema it is given.
  engine.json = (async (_ai: unknown, _log: unknown, o: { system: string; user: string; schema: { shape?: Record<string, unknown> } }) => {
    asked.push({ system: o.system, user: o.user });
    const keys = Object.keys(o.schema.shape ?? {});
    if (keys.includes("body"))
      return {
        title: "تیوب چندلایه چیست؟",
        slugEnglish: "What is a Multi-layer Tube",
        excerpt: "پاسخ کوتاه.",
        body: [
          { kind: "h2", text: "لایه‌ها", items: [] },
          { kind: "p", text: "متن **پررنگ**.", items: [] },
          { kind: "ul", text: "", items: ["PE", "EVOH"] },
          { kind: "tip", text: "نکته", items: [] },
        ],
        keyTakeaways: ["یک"],
        faq: [{ q: "چرا؟", a: "چون." }],
        keyphrase: "تیوب چندلایه",
        keywords: ["تیوب", "تیوب"],
        seoTitle: "تیوب چندلایه",
        seoDescription: "توضیح",
        sourcesUsed: [{ title: "Bad", url: "javascript:alert(1)" }],
      };
    if (keys.includes("slugEnglish")) return { slugEnglish: "multi-layer-tubes-guide", keyphrase: "تیوب", keywords: ["الف", "ب"], tags: ["بسته‌بندی"], seoTitle: "ت", seoDescription: "د", excerpt: "خ" };
    return { ok: true };
  }) as typeof engine.json;
  engine.readPage = async (url: string) => {
    if (url.includes("broken")) throw new Error("HTTP 404");
    return { url, title: "Tube guide", text: "Laminated tubes ".repeat(40) };
  };
  const listed: { source: string; key: string }[] = [];
  engine.models = async (source, key) => (listed.push({ source, key }), [{ id: "deepseek-flash", name: "DeepSeek Flash", contextWindow: 1_000_000, maxOutput: 384_000, vision: true, thinking: true }]);
  engine.image = async () => sharp({ create: { width: 30, height: 20, channels: 3, background: "#1c3a6e" } }).png().toBuffer();

  const t = await testApp();
  try {
    const admin = await signIn(t.app, t);
    const author = await signIn(t.app, t, "blog_author");
    const req = (op: Operator, method: string, url: string, payload?: unknown) => t.app.inject({ method: method as "GET", url, headers: as(op), payload: payload as object });

    // Nothing set up: the editor sees it, and the tools answer AI_OFF.
    assert.deepEqual((await req(author, "GET", "/v1/manage/ai/status")).json(), { text: false, provider: null, search: false, image: false });
    assert.equal((await req(author, "POST", "/v1/manage/blog/ai/suggest", { locale: "fa", title: "x" })).json().code, "AI_OFF");
    assert.equal((await req(author, "POST", "/v1/manage/blog/ai/cover", { title: "x" })).json().code, "AI_IMAGE_OFF");

    // Settings: only admins change them; keys are stored encrypted and come back masked.
    assert.equal((await req(author, "PUT", "/v1/manage/ai/settings", { text: { provider: "deepseek", apiKey: "sk-x", model: "" } })).statusCode, 403);
    const saved = await req(admin, "PUT", "/v1/manage/ai/settings", { text: { provider: "deepseek", apiKey: "sk-deep", model: "" }, image: { provider: "openai", apiKey: "sk-img", model: "" } });
    assert.equal(saved.statusCode, 200, saved.body);
    assert.equal(saved.json().text.apiKey, "••••••");
    const [row] = await t.db.q<{ data: { text: { apiKey: string } } }>(`SELECT data FROM site_settings WHERE section = 'ai'`);
    assert.ok(row!.data.text.apiKey.startsWith("enc:") && !row!.data.text.apiKey.includes("sk-deep"));
    // A masked key keeps the stored one.
    await req(admin, "PUT", "/v1/manage/ai/settings", { text: { provider: "deepseek", apiKey: "••••••", model: "deepseek-reasoner" }, image: { provider: "openai", apiKey: "••••••", model: "" } });
    const resolved = await resolveAi(t);
    assert.equal(resolved.text?.apiKey, "sk-deep");
    assert.equal(resolved.text?.model, "deepseek-flash", "retired DeepSeek names move to the current model");
    assert.equal(resolved.image?.model, "gpt-image-1");
    assert.deepEqual((await req(author, "GET", "/v1/manage/ai/status")).json(), { text: true, provider: "deepseek", search: false, image: true });
    assert.equal((await req(admin, "POST", "/v1/manage/ai/test")).json().ok, true);

    // Model lists come from the provider: with the saved key, or a key typed before saving.
    const ml = await req(admin, "POST", "/v1/manage/ai/models", { source: "deepseek", apiKey: "••••••" });
    assert.equal(ml.statusCode, 200, ml.body);
    assert.equal(ml.json().models[0].id, "deepseek-flash");
    assert.equal(ml.json().models[0].vision, true);
    await req(admin, "POST", "/v1/manage/ai/models", { source: "openai", apiKey: "sk-typed" });
    assert.deepEqual(listed, [{ source: "deepseek", key: "sk-deep" }, { source: "openai", key: "sk-typed" }]);
    assert.equal((await req(admin, "POST", "/v1/manage/ai/models", { source: "openai" })).json().code, "AI_NO_KEY", "the saved key belongs to DeepSeek");
    assert.equal((await req(admin, "POST", "/v1/manage/ai/models", { source: "openai-image" })).statusCode, 200);
    assert.equal((await req(author, "POST", "/v1/manage/ai/models", { source: "deepseek" })).statusCode, 403);

    // Suggestions: an ASCII slug, deduplicated keywords.
    const s = await req(author, "POST", "/v1/manage/blog/ai/suggest", { locale: "fa", title: "راهنمای تیوب چندلایه", text: "متن", tags: ["بسته‌بندی"] });
    assert.equal(s.statusCode, 200, s.body);
    assert.equal(s.json().slug, "multi-layer-tubes-guide");
    assert.deepEqual(s.json().tags, ["بسته‌بندی"]);

    // Draft from links: unreadable links are reported, the rest become sources; blocks are valid.
    const d = await req(author, "POST", "/v1/manage/blog/ai/draft", { locale: "fa", mode: "links", links: ["https://example.com/a", "https://example.com/broken"] });
    assert.equal(d.statusCode, 200, d.body);
    const tr = d.json().translation;
    assert.equal(tr.slug, "what-is-a-multi-layer-tube");
    assert.deepEqual(tr.body.map((b: { kind: string }) => b.kind), ["h", "p", "list", "callout"]);
    assert.deepEqual(tr.sources, [{ title: "Tube guide", url: "https://example.com/a" }], "unsafe source URLs are dropped");
    assert.deepEqual(tr.keywords, ["تیوب"]);
    assert.equal(d.json().warnings.length, 1);
    assert.ok(asked.at(-1)!.user.includes("Laminated tubes"));
    // Persian text follows the persian-writing rules (on by default); the operator can add house rules or switch them off.
    assert.match(asked.at(-1)!.system, /Persian writing rules/);
    assert.match(asked.at(-1)!.system, /semi-formal journal prose/);
    assert.match(asked.at(-2)!.system, /Persian writing rules/, "SEO suggestions too");
    assert.equal(saved.json().writing.persian, true);
    const w = await req(admin, "PUT", "/v1/manage/ai/settings", { text: { provider: "deepseek", apiKey: "••••••", model: "" }, image: { provider: "openai", apiKey: "••••••", model: "" }, writing: { persian: true, notes: "  واژه‌ی «تیوب» را به‌جای «تیوپ» بنویس.  " } });
    assert.equal(w.statusCode, 200, w.body);
    assert.equal(w.json().writing.notes, "واژه‌ی «تیوب» را به‌جای «تیوپ» بنویس.");
    assert.equal((await req(admin, "GET", "/v1/manage/ai/settings")).json().config.writing.persian, true);
    await req(author, "POST", "/v1/manage/blog/ai/suggest", { locale: "fa", title: "ت" });
    assert.match(asked.at(-1)!.system, /House rules from the editors[^]*«تیوب»/);
    await req(author, "POST", "/v1/manage/blog/ai/suggest", { locale: "en", title: "t" });
    assert.doesNotMatch(asked.at(-1)!.system, /Persian writing rules/, "only Persian text gets them");
    await req(admin, "PUT", "/v1/manage/ai/settings", { text: { provider: "deepseek", apiKey: "••••••", model: "" }, image: { provider: "openai", apiKey: "••••••", model: "" }, writing: { persian: false, notes: "" } });
    await req(author, "POST", "/v1/manage/blog/ai/suggest", { locale: "fa", title: "ت" });
    assert.doesNotMatch(asked.at(-1)!.system, /Persian writing rules/, "switched off");
    assert.equal((await resolveAi(t)).text?.writing?.persian, false);
    // Topic research needs Claude's web search.
    engine.research = real.research;
    assert.equal((await req(author, "POST", "/v1/manage/blog/ai/draft", { locale: "fa", mode: "topic", topic: "EVOH barrier" })).json().code, "AI_NO_SEARCH");
    assert.equal((await req(author, "POST", "/v1/manage/blog/ai/draft", { locale: "fa", mode: "links", links: [] })).json().code, "AI_NO_INPUT");

    // Cover: a generated image lands in the media library.
    const c = await req(author, "POST", "/v1/manage/blog/ai/cover", { title: "تیوب چندلایه" });
    assert.equal(c.statusCode, 200, c.body);
    assert.match(c.json().image.src, /^\/media\/ast_[0-9A-Z]{26}\.\w+$/);
    assert.equal(c.json().image.width, 30);
  } finally {
    Object.assign(engine, real);
    await t.app.close();
  }
});
