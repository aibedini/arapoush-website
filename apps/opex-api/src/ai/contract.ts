import { z } from "zod";
import { LOCALES } from "@arapoush/schema";
import { route } from "../openapi/contract.ts";
import { BlogImage, Translation } from "../blog/contract.ts";
import { AiConfig } from "./settings.ts";

const S = "ai/routes.ts";
const manage = { audience: "manage" as const, auth: "session" as const, source: S, role: "operator" as const };
const settingsTags = ["AI"];
const blogTags = ["Blog"];

const Lang = z.enum(LOCALES);
const Failures = [
  { status: 503, code: "AI_OFF", when: "No AI service is set up (Settings → AI, or ANTHROPIC_API_KEY on the server)." },
  { status: 502, code: "AI_FAILED", when: "The AI service failed or declined; try again." },
  { status: 402, code: "AI_CREDIT_EXHAUSTED", when: "The prepaid AI credit is spent (`balanceUsd`); the vendor tops it up." },
];
const Credit = z.object({
  enforced: z.boolean().describe("AI jobs stop at a zero balance (on since the first top-up)."),
  balanceUsd: z.number().describe("Dollars left: top-ups and adjustments minus usage."),
  toppedUpUsd: z.number(),
  spentUsd: z.number(),
  monthSpentUsd: z.number(),
  warnBelowUsd: z.number(),
  state: z.enum(["unlimited", "ok", "low", "exhausted"]),
  byFeature: z.array(z.object({ feature: z.string(), label: z.string(), usd: z.number(), calls: z.number() })).describe("This month's usage by tool."),
  recent: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["topup", "usage", "adjust"]),
      usd: z.number().describe("Positive for top-ups, negative for usage."),
      feature: z.string().nullable(),
      model: z.string().nullable(),
      inputTokens: z.number(),
      outputTokens: z.number(),
      images: z.number(),
      note: z.string().nullable(),
      at: z.string(),
    }),
  ),
});
const Status = z.object({
  text: z.boolean().describe("A text service is set up (translation, drafting, suggestions)."),
  provider: z.enum(["anthropic", "deepseek", "openai"]).nullable(),
  search: z.boolean().describe("Web research is available (Claude's web search)."),
  image: z.boolean().describe("Cover images can be generated."),
});
const Masked = z.object({
  text: z.object({ provider: z.string(), apiKey: z.string().nullable(), model: z.string() }),
  image: z.object({ provider: z.string(), apiKey: z.string().nullable(), model: z.string() }),
});

export const AI = {
  credit: route({
    ...manage,
    tags: settingsTags,
    id: "aiCredit",
    method: "GET",
    path: "/v1/manage/ai/credit",
    summary: "Prepaid AI credit: balance and usage",
    description: "Every AI call is booked at the provider's list price. The vendor tops up from the server's CLI (`ai-credit:topup`); there is no console route to add credit.",
    role: "viewer",
    responses: {
      200: {
        description: "Balance, this month's usage and the latest entries.",
        schema: Credit,
        example: { enforced: true, balanceUsd: 42.18, toppedUpUsd: 50, spentUsd: 7.82, monthSpentUsd: 3.1, warnBelowUsd: 5, state: "ok", byFeature: [{ feature: "translate", label: "ترجمه", usd: 2.4, calls: 12 }], recent: [] },
      },
    },
  }),
  status: route({
    ...manage,
    tags: settingsTags,
    id: "aiStatus",
    method: "GET",
    path: "/v1/manage/ai/status",
    summary: "Which AI tools the editors can use",
    role: "viewer",
    responses: { 200: { description: "What is switched on.", schema: Status } },
  }),
  getSettings: route({
    ...manage,
    tags: settingsTags,
    id: "aiSettingsGet",
    method: "GET",
    path: "/v1/manage/ai/settings",
    summary: "AI services (text and images); keys masked",
    role: "viewer",
    responses: { 200: { description: "Settings; `env.anthropicKey` says the server's ANTHROPIC_API_KEY is set (used while no text service is chosen).", schema: z.object({ config: Masked, env: z.object({ anthropicKey: z.boolean() }) }) } },
  }),
  putSettings: route({
    ...manage,
    tags: settingsTags,
    id: "aiSettingsPut",
    method: "PUT",
    path: "/v1/manage/ai/settings",
    summary: "Choose the AI services and their keys (Claude, DeepSeek, OpenAI; OpenAI images)",
    description: "Keys are stored encrypted. Send `••••••` to keep a stored key, an empty value or null to remove it.",
    body: AiConfig,
    responses: { 200: { description: "Saved (keys masked).", schema: Masked } },
    audit: ["ai.settings"],
  }),
  test: route({
    ...manage,
    tags: settingsTags,
    id: "aiSettingsTest",
    method: "POST",
    path: "/v1/manage/ai/test",
    summary: "Send one short request to the text service to check the key",
    rateLimit: "10 per minute",
    responses: { 200: { description: "`ok` false carries the reason.", schema: z.object({ ok: z.boolean(), provider: z.string().nullable(), model: z.string().nullable(), error: z.string().nullable() }) } },
  }),
  models: route({
    ...manage,
    tags: settingsTags,
    id: "aiModels",
    method: "POST",
    path: "/v1/manage/ai/models",
    summary: "The models a provider offers now (read from its API), for the settings page's model list",
    description:
      "Asks the provider's own model list (DeepSeek `GET /models`, OpenAI `GET /v1/models`, Anthropic `GET /v1/models`). Give `apiKey` to list with a key that is not saved yet; leave it out (or send `••••••`) to use the saved key of that part. `openai-image` lists OpenAI's image models.",
    body: z.strictObject({
      source: z.enum(["anthropic", "deepseek", "openai", "openai-image"]),
      apiKey: z.string().max(400).optional(),
    }),
    rateLimit: "20 per minute",
    responses: {
      200: {
        description: "The models, newest first.",
        schema: z.object({
          source: z.string(),
          models: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              contextWindow: z.number().int().nullable(),
              maxOutput: z.number().int().nullable().describe("Largest output (max_tokens) the model takes."),
              vision: z.boolean().describe("Reads images."),
              thinking: z.boolean().describe("Has a thinking (reasoning) mode."),
            }),
          ),
        }),
        example: { source: "deepseek", models: [{ id: "deepseek-flash", name: "DeepSeek V4.1 Flash", contextWindow: 1000000, maxOutput: 384000, vision: true, thinking: true }] },
      },
    },
    errors: [{ status: 400, code: "AI_NO_KEY", when: "No key was given and none is saved for that provider." }, { status: 502, code: "AI_FAILED", when: "The provider refused (wrong key) or did not answer." }],
  }),
  suggest: route({
    ...manage,
    tags: blogTags,
    id: "blogAiSuggest",
    method: "POST",
    path: "/v1/manage/blog/ai/suggest",
    summary: "AI suggestions for a post: English slug, focus keyphrase, keywords, tags, SEO title and description",
    description: "Nothing is saved; the editor picks what to keep.",
    body: z.strictObject({
      locale: Lang,
      title: z.string().min(1).max(200),
      excerpt: z.string().max(600).default(""),
      text: z.string().max(60_000).default("").describe("The article's plain text."),
      tags: z.array(z.string().max(60)).max(300).default([]).describe("Existing tag names, so the AI reuses them."),
    }),
    rateLimit: "20 per minute",
    responses: {
      200: {
        description: "Suggestions.",
        schema: z.object({ slug: z.string(), keyphrase: z.string(), keywords: z.array(z.string()), tags: z.array(z.string()), seoTitle: z.string(), seoDescription: z.string(), excerpt: z.string() }),
      },
    },
    errors: Failures,
    audit: ["blog.ai.suggest"],
  }),
  draft: route({
    ...manage,
    tags: blogTags,
    id: "blogAiDraft",
    method: "POST",
    path: "/v1/manage/blog/ai/draft",
    summary: "AI writes an article draft from links, or researches a topic on the web and writes it",
    description:
      "`links`: the pages are read on the server and the article is written from them (they become its sources). `topic`: the AI searches the web first (needs Claude as the service). Nothing is saved; the editor reviews and edits the draft.",
    body: z.strictObject({
      locale: Lang,
      mode: z.enum(["links", "topic"]),
      links: z.array(z.string().url().max(1000)).max(8).default([]),
      topic: z.string().max(3000).default(""),
      notes: z.string().max(3000).default("").describe("Extra instructions: angle, audience, products to mention."),
      length: z.enum(["short", "medium", "long"]).default("medium"),
    }),
    rateLimit: "6 per minute",
    responses: {
      200: {
        description: "The draft (one translation) and anything the editor should know (pages that could not be read).",
        schema: z.object({ translation: Translation.omit({ enabled: true }), warnings: z.array(z.string()) }),
      },
    },
    errors: [
      { status: 400, code: "AI_NO_INPUT", when: "No links (links mode) or no topic (topic mode), or none of the links could be read." },
      { status: 400, code: "AI_NO_SEARCH", when: "Topic mode needs Claude (Anthropic) as the AI service." },
      ...Failures,
    ],
    audit: ["blog.ai.draft"],
  }),
  cover: route({
    ...manage,
    tags: blogTags,
    id: "blogAiCover",
    method: "POST",
    path: "/v1/manage/blog/ai/cover",
    summary: "Generate a featured image for a post and add it to the media library",
    body: z.strictObject({ title: z.string().min(1).max(200), topic: z.string().max(1000).default(""), style: z.string().max(300).default("") }),
    rateLimit: "6 per minute",
    responses: { 200: { description: "The new image (a media asset).", schema: z.object({ image: BlogImage }) } },
    errors: [{ status: 503, code: "AI_IMAGE_OFF", when: "No image service is set up (Settings → AI)." }, ...Failures, { status: 400, code: "MEDIA_REJECTED", when: "The generated file was refused by the media checks." }],
    audit: ["blog.ai.cover", "media.upload"],
  }),
};
