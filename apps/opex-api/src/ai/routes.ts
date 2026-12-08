import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { latinSlug, LOCALE_INFO, type BlogBlock, type Locale } from "@arapoush/schema";
import type { Deps } from "../app.ts";
import { auditNow } from "../audit/audit.ts";
import { requireOperator } from "../auth/guards.ts";
import { actorOf } from "../auth/principal.ts";
import { badRequest, Problem } from "../http/problem.ts";
import { ingest } from "../media/service.ts";
import { assertAi } from "../translate/ai.ts";
import { AI } from "./contract.ts";
import { ai as engine } from "./engine.ts";
import { creditView, metered } from "./credit.ts";
import { aiStatus, loadAiConfig, MASK, resolveAi, saveAiConfig, storedKey, type TextAi } from "./settings.ts";

const BRAND =
  "Arapoush is an Iranian manufacturer of multi-layer (laminated) plastic tubes, seamless extruded tubes, effervescent tablet tubes and tube printing, for cosmetics, pharma, hygiene and food brands. Its journal publishes expert, practical articles for buyers and packaging engineers.";

const cut = (s: string | undefined, n: number) => [...(s ?? "").trim()].slice(0, n).join("");
const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];

const Suggestion = z.object({
  slugEnglish: z.string().describe("3-7 lowercase English words joined by hyphens, a-z and 0-9 only, translated from the title (not transliterated)."),
  keyphrase: z.string().describe("The focus keyphrase searchers would type, in the article's language."),
  keywords: z.array(z.string()).describe("6-10 secondary keywords and close variants, in the article's language."),
  tags: z.array(z.string()).describe("3-6 short tags in the article's language; reuse existing tags when they fit."),
  seoTitle: z.string().describe("At most 60 characters, in the article's language."),
  seoDescription: z.string().describe("140-160 characters, in the article's language, answers the reader's question."),
  excerpt: z.string().describe("Two sentences that directly answer the topic, in the article's language."),
});

const DraftBlock = z.object({
  kind: z.enum(["h2", "h3", "p", "ul", "ol", "quote", "tip", "warning"]),
  text: z.string().describe("Heading or paragraph text; for lists an optional lead-in. Inline **bold**, *italic* and [text](https://…) links are allowed."),
  items: z.array(z.string()).describe("List items (ul/ol); empty for other kinds."),
});
const Draft = z.object({
  title: z.string(),
  slugEnglish: z.string().describe("3-7 lowercase English words joined by hyphens (a-z, 0-9)."),
  excerpt: z.string().describe("Two sentences that answer the topic directly."),
  body: z.array(DraftBlock).describe("The article: start with a short intro paragraph, then H2 sections (with H3 where useful), lists and tips. No H1."),
  keyTakeaways: z.array(z.string()).describe("3-6 one-line takeaways."),
  faq: z.array(z.object({ q: z.string(), a: z.string() })).describe("3-6 real questions buyers ask, with short precise answers."),
  keyphrase: z.string(),
  keywords: z.array(z.string()).describe("6-10 secondary keywords."),
  seoTitle: z.string().describe("At most 60 characters."),
  seoDescription: z.string().describe("140-160 characters."),
  sourcesUsed: z.array(z.object({ title: z.string(), url: z.string() })).describe("The pages the facts come from (https only)."),
});

const LENGTH = { short: "about 600-800 words", medium: "about 1200-1500 words", long: "about 2000-2500 words" };

let blockSeq = 0;
const bid = () => `ai${Date.now().toString(36)}${(blockSeq++).toString(36)}`;
function toBlocks(body: z.infer<typeof DraftBlock>[]): BlogBlock[] {
  const out: BlogBlock[] = [];
  for (const b of body.slice(0, 300)) {
    const text = cut(b.text, 2000);
    if (b.kind === "h2" || b.kind === "h3") text && out.push({ id: bid(), kind: "h", level: b.kind === "h2" ? 2 : 3, text: cut(text, 200) });
    else if (b.kind === "p") text && out.push({ id: bid(), kind: "p", text: cut(text, 5000) });
    else if (b.kind === "quote") text && out.push({ id: bid(), kind: "quote", text });
    else if (b.kind === "tip" || b.kind === "warning") text && out.push({ id: bid(), kind: "callout", tone: b.kind === "tip" ? "tip" : "warn", text });
    else {
      if (text) out.push({ id: bid(), kind: "p", text });
      const items = b.items.map((x) => cut(x, 500)).filter(Boolean).slice(0, 50);
      if (items.length) out.push({ id: bid(), kind: "list", ordered: b.kind === "ol", items });
    }
  }
  return out;
}

/** AI settings and the editor's AI tools (suggestions, drafting, cover images). */
export async function aiModule(app: FastifyInstance, deps: Deps) {
  const { db, config } = deps;
  const tenant = config.TENANT;
  const viewer = requireOperator(deps, "viewer");
  const op = requireOperator(deps);

  app.get("/v1/manage/ai/status", { preHandler: viewer }, async () => aiStatus(deps));
  app.get("/v1/manage/ai/credit", { preHandler: viewer }, async () => creditView(db.q, tenant));
  app.get("/v1/manage/ai/settings", { preHandler: viewer }, async () => loadAiConfig(deps));
  app.put("/v1/manage/ai/settings", { preHandler: op }, async (req) => {
    const body = AI.putSettings.body.parse(req.body);
    const saved = await saveAiConfig(deps, body, req.principal!.id);
    await auditNow(db, tenant, { action: "ai.settings", actor: actorOf(req), request: req.info, resource: { type: "settings", id: "ai", text: saved.text.provider, image: saved.image.provider } });
    return saved;
  });
  app.post("/v1/manage/ai/test", { preHandler: op, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const text = (await resolveAi(deps)).text;
    if (!text) return { ok: false, provider: null, model: null, error: "No text service is set up" };
    try {
      const r = await metered(deps, "ai.test", req.principal!.id, () => engine.json(text, req.log, { system: "You check that an API key works.", user: 'Reply with {"ok": true}.', schema: z.object({ ok: z.boolean() }), maxTokens: 2000, effort: "low" }), { check: false });
      return { ok: r.ok === true, provider: text.provider, model: text.model, error: null };
    } catch (e) {
      return { ok: false, provider: text.provider, model: text.model, error: (e as Error).message.slice(0, 300) };
    }
  });

  app.post("/v1/manage/ai/models", { preHandler: op, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req) => {
    const b = AI.models.body.parse(req.body);
    const typed = b.apiKey?.trim();
    const key = typed && typed !== MASK ? typed : await storedKey(deps, b.source === "openai-image" ? "image" : "text", b.source === "openai-image" ? "openai" : b.source);
    const fallback = b.source === "anthropic" ? config.ANTHROPIC_API_KEY : undefined;
    if (!key && !fallback) throw badRequest("AI_NO_KEY", "Enter the API key first");
    return { source: b.source, models: await engine.models(b.source, (key ?? fallback)!, req.log) };
  });

  // ── Blog: suggestions ──
  app.post("/v1/manage/blog/ai/suggest", { preHandler: op, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req) => {
    const b = AI.suggest.body.parse(req.body);
    const ai = await assertAi(deps);
    const lang = LOCALE_INFO[b.locale].name;
    const r = await metered(deps, "blog.suggest", req.principal!.id, () => engine.json(ai, req.log, {
      system: `${BRAND} You are its SEO editor. Suggest search metadata for a journal article. Everything except slugEnglish is in ${lang}.`,
      user: `Title: ${b.title}\nExcerpt: ${b.excerpt}\nExisting tags: ${b.tags.slice(0, 200).join(", ") || "(none)"}\n\nArticle text:\n${b.text.slice(0, 40_000)}`,
      schema: Suggestion,
      effort: "low",
    }));
    await auditNow(db, tenant, { action: "blog.ai.suggest", actor: actorOf(req), request: req.info, resource: { type: "blog_post", locale: b.locale, provider: ai.provider } });
    return {
      slug: latinSlug(r.slugEnglish).slice(0, 90),
      keyphrase: cut(r.keyphrase, 100),
      keywords: uniq(r.keywords.map((x) => cut(x, 80))).slice(0, 15),
      tags: uniq(r.tags.map((x) => cut(x, 60))).slice(0, 8),
      seoTitle: cut(r.seoTitle, 120),
      seoDescription: cut(r.seoDescription, 320),
      excerpt: cut(r.excerpt, 600),
    };
  });

  // ── Blog: a draft from links or from web research ──
  app.post("/v1/manage/blog/ai/draft", { preHandler: op, config: { rateLimit: { max: 6, timeWindow: "1 minute" } } }, async (req) => {
    const b = AI.draft.body.parse(req.body);
    const ai = await assertAi(deps);
    return metered(deps, "blog.draft", req.principal!.id, () => draft(req, b, ai));
  });

  async function draft(req: FastifyRequest, b: z.infer<typeof AI.draft.body>, ai: TextAi) {
    const lang = LOCALE_INFO[b.locale as Locale].name;
    const warnings: string[] = [];
    let material = "";
    let sources: { title: string; url: string }[] = [];
    if (b.mode === "links") {
      const links = uniq(b.links);
      if (!links.length) throw badRequest("AI_NO_INPUT", "Give at least one link");
      const pages = await Promise.all(links.map((u) => engine.readPage(u, config.isProd).catch((e: Error) => (warnings.push(`${u}: ${e.message}`), null))));
      const ok = pages.filter((p): p is NonNullable<typeof p> => !!p && p.text.length > 200);
      if (!ok.length) throw badRequest("AI_NO_INPUT", "None of the links could be read", { warnings });
      material = ok.map((p, i) => `### Source ${i + 1}: ${p.title}\nURL: ${p.url}\n\n${p.text.slice(0, Math.floor(60_000 / ok.length))}`).join("\n\n");
      sources = ok.filter((p) => /^https:\/\//.test(p.url)).map((p) => ({ title: cut(p.title, 300), url: p.url }));
    } else {
      if (!b.topic.trim()) throw badRequest("AI_NO_INPUT", "Describe the topic");
      const r = await engine.research(ai, req.log, { topic: b.topic, language: lang });
      material = `### Web research notes\n${r.notes}`;
      sources = r.sources;
    }
    const d = await engine.json(ai, req.log, {
      system:
        `${BRAND} You write its journal articles in ${lang}, ${LENGTH[b.length]}, for buyers and packaging engineers: accurate, specific, well structured, helpful (answer the question early), no hype or filler, natural ${lang}. ` +
        "Write in your own words from the material; never copy sentences. Use only facts the material supports. Where it fits, mention how Arapoush's tubes relate, without overselling. All text fields are in the article's language except slugEnglish.",
      user: `${b.mode === "topic" ? `Topic: ${b.topic}\n` : ""}${b.notes ? `Editor's instructions: ${b.notes}\n` : ""}\nMaterial:\n${material}`,
      schema: Draft,
      effort: "medium",
      maxTokens: 32000,
    });
    const used = d.sourcesUsed.filter((s) => /^https:\/\/\S+$/.test(s.url)).map((s) => ({ title: cut(s.title, 300) || s.url, url: s.url.slice(0, 500) }));
    const allSources = [...sources, ...used].filter((s, i, a) => a.findIndex((x) => x.url === s.url) === i && s.url.length <= 500).slice(0, 30);
    const body = toBlocks(d.body);
    if (!body.length) throw new Problem(502, "AI_FAILED", "The AI returned an empty article; try again");
    await auditNow(db, tenant, { action: "blog.ai.draft", actor: actorOf(req), request: req.info, resource: { type: "blog_post", locale: b.locale, mode: b.mode, links: b.links.length, provider: ai.provider } });
    return {
      translation: {
        title: cut(d.title, 200),
        slug: latinSlug(d.slugEnglish).slice(0, 90),
        excerpt: cut(d.excerpt, 600),
        body,
        keyTakeaways: d.keyTakeaways.map((x) => cut(x, 300)).filter(Boolean).slice(0, 10),
        faq: d.faq.filter((f) => f.q.trim() && f.a.trim()).slice(0, 20).map((f) => ({ q: cut(f.q, 300), a: cut(f.a, 2000) })),
        sources: allSources,
        seo: { title: cut(d.seoTitle, 120), description: cut(d.seoDescription, 320), keyphrase: cut(d.keyphrase, 100) },
        keywords: uniq(d.keywords.map((x) => cut(x, 80))).slice(0, 15),
      },
      warnings,
    };
  }

  // ── Blog: a generated cover image ──
  app.post("/v1/manage/blog/ai/cover", { preHandler: op, config: { rateLimit: { max: 6, timeWindow: "1 minute" } } }, async (req) => {
    const b = AI.cover.body.parse(req.body);
    const img = (await resolveAi(deps)).image;
    if (!img) throw new Problem(503, "AI_IMAGE_OFF", "No image service is set up (Settings → AI)");
    const prompt =
      `Editorial featured image for a packaging-industry journal article titled "${b.title}". ${b.topic ? `Topic: ${b.topic}. ` : ""}` +
      `${b.style || "Photorealistic studio or factory photography, clean modern composition, soft natural light, brand colours navy blue and warm orange as accents"}. ` +
      "Wide 3:2 landscape. No text, letters, logos, watermarks or brand names anywhere in the image.";
    const buf = await metered(deps, "blog.cover", req.principal!.id, () => engine.image(img, req.log, prompt));
    const asset = await ingest(deps, { buf, name: `ai-cover-${latinSlug(b.title).slice(0, 60) || "image"}.png`, actor: actorOf(req), request: req.info, allow: ["png", "jpeg", "webp"] });
    await auditNow(db, tenant, { action: "blog.ai.cover", actor: actorOf(req), request: req.info, resource: { type: "asset", id: asset.id, model: img.model } });
    return { image: { src: asset.url, ...(asset.width ? { width: asset.width } : {}), ...(asset.height ? { height: asset.height } : {}), alt: cut(b.title, 300) } };
  });
}
